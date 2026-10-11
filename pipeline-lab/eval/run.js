// node run.js <reviews.json> <out.json> [ids]  — yorumları (id, stars, review) aynı anda, genel hizmet işletmesi profiliyle cevaplatır
global.window = global;
const fs = require('fs');
const d = __dirname + '/../src/'; require(d + 'presets.js'); require(d + 'policies.js'); require(d + 'engine.js'); require(d + 'composer.js');
const Q = global.QPL;
const all = JSON.parse(fs.readFileSync(process.argv[2]));
const ids = process.argv[4] ? process.argv[4].split(',').map(Number) : all.map((x) => x.id);
const s = JSON.parse(JSON.stringify(Q.DEFAULTS));
Object.assign(s.business, { name: 'Qualytiq Demo', sector: 'genel hizmet işletmesi (restoran, kafe, otel, mağaza, e-ticaret, klinik, kuaför, servis, spor salonu)', city: 'İstanbul', channel: 'destek@qualytiqdemo.com', signature: 'Qualytiq Demo Ekibi', kb: [] });
s.api.maxRetries = 15;
const out = [];
let mem = Q.emptyMemory();
(async () => {
  // Hız sınırı: varsayılan olarak dakikada en fazla 1 yorum (tam işlem), aynı anda tek yorum.
  // RATE_PER_MIN ile değiştirilebilir; CONC verilmezse 1.
  const CONC = +(process.env.CONC || 1);
  const GAP = 60000 / +(process.env.RATE_PER_MIN || 1);
  let nextStart = 0;
  const gate = async () => { const wait = nextStart - Date.now(); nextStart = Math.max(Date.now(), nextStart) + GAP; if (wait > 0) await new Promise((ok) => setTimeout(ok, wait)); };
  const queue = ids.slice();
  const one = async (id) => {
    const r = all.find((x) => x.id === id);
    const t0 = Date.now();
    try {
      const c = await Q.runComposer({ review: r.review, stars: r.stars, settings: s, memory: mem, apiKey: process.env.OPENROUTER_API_KEY, profile: 'luna' });
      if (c.error) throw new Error(c.error);
      if (c.memory) mem = c.memory;
      out.push({ id, stars: r.stars, review: r.review, outcome: c.outcome, reply: c.reply || '', reasons: c.reasons, scores: c.analysis && c.analysis.draft_scores, sec: Math.round((Date.now() - t0) / 1000), cost: c.totalCost, calls: c.calls,
        finalReview: c.finalReview ? { attempts: c.finalReview.attempts, first: c.finalReview.first, final: c.finalReview.final, log: c.finalReview.log } : null,
        audit: (c.reports || []).flatMap((x) => x.auditIssues || []), hard: (c.reports || []).flatMap((x) => x.violations.map((v) => v.rule)), decision: c.decision && c.decision.rationale, legal: c.legal, legalCalls: c.nodes.legal.calls.length, repair: c.repairLog || null, checker: c.checker || null, checkerCalls: c.nodes.checker ? c.nodes.checker.calls.length : 0, deleted: ((c.reports || []).find((x) => x.genome_id === c.chosen) || {}).deleted || [] });
    } catch (e) { out.push({ id, stars: r.stars, review: r.review, error: e.message }); }
  };
  await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) { const id = queue.shift(); await gate(); await one(id); } }));
  fs.writeFileSync(process.argv[3], JSON.stringify(out.sort((a, b) => a.id - b.id), null, 1));
  console.log('DONE', out.length, out.filter((x) => x.error).length, 'hata');
})();
