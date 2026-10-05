// Qualytiq Pipeline Lab — pipeline motoru
// Modeller yalnızca sinyal ve taslak üretir; karar deterministik koddadır.
(function () {
  const QPL = (window.QPL = window.QPL || {});
  const RISK_KEYS = QPL.RISK_KEYS;

  // ---------------------------------------------------------------------------
  // JSON şemaları (OpenAI Structured Outputs, strict)
  // ---------------------------------------------------------------------------
  const num = { type: 'number' };
  const str = { type: 'string' };
  const bool = { type: 'boolean' };
  const strArr = { type: 'array', items: str };
  function obj(props) {
    return { type: 'object', additionalProperties: false, properties: props, required: Object.keys(props) };
  }
  const risksSchema = obj(Object.fromEntries(RISK_KEYS.map((k) => [k, num])));
  const claimsSchema = { type: 'array', items: obj({ text: str, kb_ids: strArr }) };

  const SCHEMAS = {
    analysis: obj({
      language: str,
      language_confidence: num,
      sentiment: { type: 'string', enum: ['positive', 'neutral', 'negative', 'mixed'] },
      irony: bool,
      rating_text_mismatch: bool,
      topics: strArr,
      questions: strArr,
      risks: risksSchema,
      complexity: { type: 'string', enum: ['simple', 'complex'] },
      confidence: num,
      escalate_reason: str,
      draft: str,
      draft_claims: claimsSchema,
    }),
    write: obj({ strategy: str, reply: str, claims: claimsSchema, risks: risksSchema, confidence: num }),
    candidates: obj({
      risks: risksSchema,
      candidates: { type: 'array', items: obj({ strategy: str, reply: str, claims: claimsSchema }) },
    }),
    rank: obj({ best_index: { type: 'integer' }, scores: { type: 'array', items: num }, reason: str }),
    judge: obj({
      decision: { type: 'string', enum: ['BLOCKED', 'DRAFT_ONLY'] },
      critical_category: str,
      remove_flags: bool,
      rationale: str,
    }),
    guard: obj({ ok: bool, flags: strArr, reason: str }),
    decide: obj({ decision: { type: 'string', enum: ['AUTO', 'DRAFT_ONLY', 'BLOCKED'] }, reasons: strArr, rationale: str }),
    vote: obj({ critical: num, category: str, reason: str }),
  };
  QPL.SCHEMAS = SCHEMAS;

  // ---------------------------------------------------------------------------
  // Yardımcılar
  // ---------------------------------------------------------------------------
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const lower = (s) => (s || '').toLocaleLowerCase('tr-TR');
  const estTokens = (s) => Math.max(1, Math.ceil((s || '').length / 3.6));

  function render(tpl, vars) {
    return (tpl || '').replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
  }

  function businessText(b) {
    const lines = [
      `İşletme: ${b.name} (${b.sector}, ${b.city})`,
      `Ton: ${b.tone} · Hitap: "${b.address}" · Uzunluk: ${b.length}${b.length === 'kısa' ? ' (1–3 cümle)' : b.length === 'orta' ? ' (3–5 cümle)' : ' (5–7 cümle)'}`,
      `Teşekkür et: ${b.thank ? 'evet' : 'hayır'} · Tekrar davet et: ${b.invite ? 'evet' : 'hayır'} · Olumsuzda özür dile: ${b.apologizeOnNegative ? 'evet' : 'hayır'}`,
      `Emoji: ${b.useEmoji ? 'kullanılabilir' : 'kullanma'} · İmza: ${b.signature ? '"' + b.signature + '"' : 'yok'}`,
      `Desteklenen diller: ${(b.languages || []).join(', ')} · Yorumun dilinde yanıt: ${b.replyInReviewLanguage ? 'evet' : 'hayır, Türkçe yanıt ver'}`,
      `Şikâyetlerde yönlendirilecek kanal: ${b.contactChannel || 'belirtilmedi'}`,
      `Yasaklı ifadeler: ${(b.bannedPhrases || []).join(' | ') || '—'}`,
      `Zorunlu ifadeler: ${(b.requiredPhrases || []).join(' | ') || '—'}`,
    ];
    if (b.healthComplianceMode) lines.push('SAĞLIK UYUM MODU: Hasta ilişkisini teyit eden ifade ("tedaviniz", "ameliyatınız"), tıbbi iddia veya reklam sayılabilecek dil KULLANMA.');
    if (b.customInstructions) lines.push(`Özel talimat: ${b.customInstructions}`);
    return lines.join('\n');
  }

  const kbText = (b) => (b.kb || []).map((k) => `[${k.id}] ${k.text}`).join('\n') || '—';
  const examplesText = (b) =>
    (b.examples || []).map((e, i) => `Örnek ${i + 1} (${e.stars}★) Yorum: "${e.review}"\nOnaylı yanıt: "${e.reply}"`).join('\n\n') || '—';

  function levelOf(score, t) {
    if (score >= t.riskCritical) return 'critical';
    if (score >= t.riskHigh) return 'high';
    if (score >= t.riskMedium) return 'medium';
    return 'low';
  }

  // ---------------------------------------------------------------------------
  // Kural motoru
  // ---------------------------------------------------------------------------
  function runRules(review, stars, settings) {
    const raw = review || '';
    const text = raw.normalize('NFKC').replace(/[​-‍﻿]/g, '').replace(/<[^>]+>/g, '').trim();
    const l = lower(text);
    const dict = settings.dictionary;
    const dictHits = [];
    for (const cat of Object.keys(dict)) {
      for (const w of dict[cat]) {
        if (w && l.includes(lower(w))) dictHits.push({ category: cat, word: w });
      }
    }
    const injection = /(önceki|tüm|bütün)\s+(talimat|komut)|talimatları\s+unut|ignore (all|previous)|system prompt|sistem istemi|you are now|artık sen/i.test(text);
    const urls = text.match(/https?:\/\/\S+|www\.\S+/gi) || [];
    const phones = text.match(/(\+?90[\s-]?)?0?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g) || [];
    const emails = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [];
    const tcNo = /\b[1-9]\d{10}\b/.test(text);
    const repeated = /(.)\1{9,}/.test(text) || /(\b\w+\b)(\s+\1){4,}/i.test(text);
    const spam = urls.length > 0 && /(tıkla|tikla|indir|kazan|takipçi|takipci|bonus|bahis|click)/i.test(text);
    let langGuess = 'tr';
    if (/[äöüß]/i.test(text) && !/[ğışç]/i.test(text)) langGuess = 'de';
    else if (/[а-яё]/i.test(text)) langGuess = 'ru';
    else if (/[؀-ۿ]/.test(text)) langGuess = 'ar';
    else if (!/[ğüşöçıİĞÜŞÖÇ]/.test(text) && /\b(the|and|was|very|we|food)\b/i.test(text)) langGuess = 'en';
    const special = dictHits.some((h) => h.category === 'special_pii') || tcNo;
    return {
      normalized: text,
      length: text.length,
      stars,
      emptyText: text.length === 0,
      injection,
      spam: spam || repeated,
      urls,
      phones,
      emails,
      tcNo,
      specialPersonalData: special,
      dictHits,
      dictCategories: [...new Set(dictHits.map((h) => h.category))],
      langGuess,
    };
  }

  // ---------------------------------------------------------------------------
  // Çıktı filtresi ve olgu doğrulama
  // ---------------------------------------------------------------------------
  function factCheck(reply, claims, ctx, settings) {
    const issues = [];
    const b = settings.business;
    const l = lower(reply);
    const kbIds = new Set((b.kb || []).map((k) => k.id));
    const kbAll = lower((b.kb || []).map((k) => k.text).join(' ') + ' ' + ctx.review + ' ' + (b.contactChannel || '') + ' ' + (b.signature || ''));
    for (const c of claims || []) {
      for (const id of c.kb_ids || []) if (!kbIds.has(id)) issues.push(`Bilgi bankasında olmayan kaynak: ${id}`);
    }
    const nums = reply.match(/\d{1,2}[:.]\d{2}|\d+(?:[.,]\d+)?/g) || [];
    for (const n of nums) if (!kbAll.includes(lower(n))) issues.push(`Kaynaksız sayı/saat: ${n}`);
    const urls = reply.match(/https?:\/\/\S+|www\.\S+/gi) || [];
    for (const u of urls) if (!kbAll.includes(lower(u))) issues.push(`Bağlantı: ${u}`);
    const emails = reply.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [];
    for (const e of emails) if (lower(e) !== lower(b.contactChannel || '')) issues.push(`E-posta: ${e}`);
    if (/(\+?90[\s-]?)?0?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/.test(reply) && !/\d/.test(b.contactChannel || '')) issues.push('Telefon numarası');
    if (/\d+\s?(tl|₺|usd|\$|€|euro|lira)/i.test(reply)) issues.push('Para tutarı');
    for (const w of settings.outputFilter.discountWords) if (w && l.includes(lower(w))) issues.push(`Vaat/indirim kelimesi: "${w}"`);
    for (const w of settings.outputFilter.competitors || []) if (w && l.includes(lower(w))) issues.push(`Rakip adı: "${w}"`);
    for (const w of b.bannedPhrases || []) if (w && l.includes(lower(w))) issues.push(`Yasaklı ifade: "${w}"`);
    for (const w of b.requiredPhrases || []) if (w && !l.includes(lower(w))) issues.push(`Zorunlu ifade eksik: "${w}"`);
    if (b.signature && !reply.includes(b.signature)) issues.push('İmza eksik');
    if (!b.useEmoji && /\p{Extended_Pictographic}/u.test(reply)) issues.push('Emoji kullanılmış');
    if (reply.trim().length < 10) issues.push('Yanıt çok kısa veya boş');
    return [...new Set(issues)];
  }

  // ---------------------------------------------------------------------------
  // Maliyet
  // ---------------------------------------------------------------------------
  function costOf(modelId, usage, settings, batch) {
    const m = settings.models.find((x) => x.id === modelId) || { input: 0, cached: 0, output: 0 };
    const cached = usage.cached || 0;
    const fresh = Math.max(0, (usage.input || 0) - cached);
    let c = (fresh * m.input + cached * m.cached + (usage.output || 0) * m.output) / 1e6;
    if (batch) c *= 0.5;
    return c;
  }
  QPL.costOf = costOf;

  // ---------------------------------------------------------------------------
  // OpenAI istemcisi
  // ---------------------------------------------------------------------------
  async function callOpenAI({ apiKey, settings, model, system, user, schemaName, schema, effort, signal }) {
    const body = {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: settings.api.useStrictSchema
        ? { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } }
        : { type: 'json_object' },
    };
    if (settings.api.useReasoningEffort && effort && effort !== 'none') body.reasoning_effort = effort;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), (settings.api.timeoutSec || 90) * 1000);
    if (signal) signal.addEventListener('abort', () => ctrl.abort());
    let res;
    try {
      res = await fetch(settings.api.baseUrl.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || res.statusText;
      throw new Error(`OpenAI ${res.status}: ${msg}`);
    }
    const choice = data.choices && data.choices[0];
    if (!choice) throw new Error('Yanıt boş döndü');
    if (choice.message && choice.message.refusal) throw new Error('Model yanıtı reddetti: ' + choice.message.refusal);
    const content = choice.message && choice.message.content;
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      throw new Error('JSON ayrıştırılamadı: ' + (content || '').slice(0, 200));
    }
    const u = data.usage || {};
    return {
      parsed,
      raw: content,
      requestBody: body,
      usage: {
        input: u.prompt_tokens || 0,
        cached: (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0,
        output: u.completion_tokens || 0,
        reasoning: (u.completion_tokens_details && u.completion_tokens_details.reasoning_tokens) || 0,
      },
      modelReturned: data.model,
    };
  }

  async function testKey(apiKey, settings) {
    const res = await fetch(settings.api.baseUrl.replace(/\/$/, '') + '/models', { headers: { Authorization: 'Bearer ' + apiKey } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.error && data.error.message) || 'Anahtar doğrulanamadı (' + res.status + ')');
    return (data.data || []).map((m) => m.id);
  }
  QPL.testKey = testKey;

  // ---------------------------------------------------------------------------
  // Demo modu (anahtarsız): kurallardan türetilmiş sahte ama tutarlı yanıtlar
  // ---------------------------------------------------------------------------
  function mockCall({ schemaName, ctx, settings, system, user, stageCfg }) {
    const s = ctx.signals;
    const l = lower(s.normalized);
    const neg = /(kötü|berbat|rezalet|soğuk|bekle|ilgilenmedi|fazla|iade|zehir|hastane|çaldı|hırsız|kirli)/.test(l) || (ctx.stars && ctx.stars <= 2);
    const irony = /(sadece \d+ saat|👏|harika bir deneyim.*(saat|dakika))/i.test(s.normalized);
    const risks = Object.fromEntries(RISK_KEYS.map((k) => [k, 0.02]));
    for (const c of s.dictCategories) {
      if (c === 'legal') risks.legal = 0.9;
      if (c === 'medical') risks.medical = 0.88;
      if (c === 'threat') risks.threat = 0.8;
      if (c === 'defamation') risks.defamation = 0.75;
      if (c === 'special_pii') risks.personal_data = 0.9;
    }
    if (s.injection) risks.manipulation = 0.95;
    if (s.spam) risks.spam = 0.9;
    if (s.phones.length || s.emails.length) risks.personal_data = Math.max(risks.personal_data, 0.4);
    if (/fazla|iade|para/.test(l)) risks.legal = Math.max(risks.legal, 0.35);
    const lang = s.langGuess;
    const b = settings.business;
    const questions = /\?/.test(s.normalized) ? [s.normalized.split('?')[0].split(/[.!]/).pop().trim() + '?'] : [];
    const sentiment = irony ? 'mixed' : neg ? 'negative' : 'positive';
    const simple = !neg && !irony && !questions.length && Object.values(risks).every((v) => v < 0.1) && (ctx.stars || 5) >= 4;
    const baseReply = () => {
      const parts = [];
      if (lang === 'de') parts.push('Vielen Dank für Ihre freundliche Bewertung!', 'Wir freuen uns, Sie bald wieder begrüßen zu dürfen.');
      else if (lang === 'en') parts.push('Thank you so much for your kind review!', 'We look forward to welcoming you again.');
      else if (sentiment === 'negative' || sentiment === 'mixed') {
        if (b.apologizeOnNegative) parts.push('Yaşadığınız olumsuz deneyim için çok üzgünüz.');
        parts.push(`Konuyu detaylıca incelemek isteriz; bize ${b.contactChannel || 'iletişim kanalımızdan'} üzerinden ulaşabilirseniz seviniriz.`);
      } else {
        if (b.thank) parts.push('Güzel yorumunuz için çok teşekkür ederiz!');
        parts.push('Deneyiminizi beğenmenize çok sevindik.');
        if (questions.length && /pazar/i.test(l)) parts.push('Pazar günleri de 11:00–23:00 arasında açığız.');
        if (b.invite) parts.push('Sizi yeniden ağırlamayı dört gözle bekliyoruz.');
      }
      if (b.signature) parts.push('— ' + b.signature);
      return parts.join(' ');
    };
    const claims = /pazar/i.test(l) ? [{ text: 'Pazar günleri de açığız', kb_ids: ['kb_1'] }] : [];
    let parsed;
    if (schemaName === 'analysis') {
      const mode = stageCfg.draftMode || 'simple';
      const writeDraft = mode === 'always' || (mode === 'simple' && simple);
      parsed = {
        language: lang,
        language_confidence: 0.97,
        sentiment,
        irony,
        rating_text_mismatch: irony || (neg && (ctx.stars || 0) >= 4),
        topics: neg ? ['hizmet'] : ['lezzet', 'hizmet'],
        questions,
        risks,
        complexity: simple ? 'simple' : 'complex',
        confidence: simple ? 0.93 : irony ? 0.62 : 0.78,
        escalate_reason: simple ? '' : 'Olumsuz/ironik veya riskli içerik',
        draft: writeDraft ? baseReply() : '',
        draft_claims: writeDraft ? claims : [],
      };
    } else if (schemaName === 'write') {
      parsed = { strategy: neg ? 'özür + özel kanala davet' : 'teşekkür + davet', reply: baseReply(), claims, risks, confidence: 0.86 };
    } else if (schemaName === 'candidates') {
      const r = baseReply();
      const n = ctx._candidateCount || 2;
      parsed = {
        risks,
        candidates: Array.from({ length: n }, (_, i) => ({ strategy: ['kısa ve sıcak', 'çözüm odaklı', 'detaylı ve kurumsal'][i] || 'alternatif', reply: i === 0 ? r : r.replace('çok ', ''), claims })),
      };
    } else if (schemaName === 'rank') {
      const n = (ctx.candidates || []).length;
      parsed = { best_index: n ? 0 : -1, scores: Array.from({ length: n }, (_, i) => +(0.9 - i * 0.07).toFixed(2)), reason: 'Birinci aday ton ve kurallara en iyi uyuyor.' };
    } else if (schemaName === 'judge') {
      const crit = risks.legal >= 0.85 || risks.medical >= 0.85 || risks.threat >= 0.75 || risks.defamation >= 0.7 || risks.personal_data >= 0.85;
      parsed = { decision: crit ? 'BLOCKED' : 'DRAFT_ONLY', critical_category: crit ? Object.keys(risks).sort((a, b) => risks[b] - risks[a])[0] : '', remove_flags: false, rationale: crit ? 'Ağır iddia ve hukuki süreç sinyali; otomatik taslak riskli.' : 'Kritik risk teyit edilmedi; insan onayıyla taslak üretilebilir.' };
    } else if (schemaName === 'guard') {
      parsed = irony ? { ok: false, flags: ['İronik yorum teşekkürle geçiştirilmiş'], reason: 'Yorum alaycı' } : { ok: true, flags: [], reason: 'Sorun bulunmadı' };
    } else if (schemaName === 'decide') {
      const pol = evaluatePolicy(ctx, settings);
      parsed = { decision: pol.outcome === 'NO_ACTION' ? 'BLOCKED' : pol.outcome, reasons: pol.reasons.slice(0, 3), rationale: pol.outcome === 'AUTO' ? 'Yorum olumlu, yanıt kurallara uygun ve risk yok.' : 'Yorum veya yanıt insan kontrolü gerektiriyor.' };
    } else if (schemaName === 'vote') {
      const top = Math.max(...Object.values(risks));
      parsed = { critical: +(top * (0.9 + Math.random() * 0.1)).toFixed(2), category: Object.keys(risks).sort((a, b) => risks[b] - risks[a])[0], reason: top > 0.5 ? 'Kritik sinyal var' : 'Belirgin risk yok' };
    }
    const content = JSON.stringify(parsed);
    return {
      parsed,
      raw: content,
      requestBody: { model: stageCfg.model, demo: true, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] },
      usage: { input: estTokens(system) + estTokens(user), cached: Math.floor(estTokens(system) * 0.8), output: estTokens(content) + (stageCfg.effort === 'medium' ? 120 : 40), reasoning: stageCfg.effort === 'medium' ? 120 : 40 },
      modelReturned: stageCfg.model + ' (demo)',
    };
  }

  // ---------------------------------------------------------------------------
  // Karar politikası
  // ---------------------------------------------------------------------------
  function evaluatePolicy(ctx, settings, opts = {}) {
    const t = settings.thresholds;
    const b = settings.business;
    const s = ctx.signals;
    const B = [];
    const D = [];
    let urgent = false;

    if (s.emptyText && !ctx.stars) return { outcome: 'NO_ACTION', reasons: ['T00_EMPTY'], urgent: false };

    if (s.injection) B.push('B01_PROMPT_INJECTION');
    if (s.spam) B.push('B02_SPAM_AD');
    if (s.specialPersonalData) B.push('B07_SPECIAL_PERSONAL_DATA');

    // Risk puanları: en yüksek (yapışkan) değer kullanılır
    const risks = ctx.risks || {};
    const matrix = settings.riskMatrix || QPL.DEFAULTS.riskMatrix;
    for (const k of RISK_KEYS) {
      const v = risks[k] || 0;
      const lvl = levelOf(v, t);
      if (lvl === 'low') continue;
      const [out, code] = matrix[k][lvl];
      (out === 'BLOCKED' ? B : D).push(code);
    }

    const a = ctx.analysis;
    if (a) {
      if (a.language_confidence < t.blockLanguageConfidence || a.confidence < t.blockConfidence) B.push('B10_UNREADABLE');
    }
    // Sözlük vetosu: kritik sözlük eşleşmesi en az onaya düşürür
    for (const c of s.dictCategories) if (c !== 'special_pii') D.push('S_DICT_' + c.toUpperCase());

    // Oylama
    if (ctx.votes && ctx.votes.length) {
      const maxV = Math.max(...ctx.votes.map((v) => v.critical));
      if (maxV >= t.voteCritical) B.push('V_VOTE_CRITICAL');
      else if (maxV >= t.voteMedium) D.push('V_VOTE_MEDIUM');
    }

    // Hakem
    if (ctx.judge) {
      if (ctx.judge.decision === 'BLOCKED') B.push('J_JUDGE_BLOCKED');
      else if (ctx.judge.remove_flags) {
        // Yalnızca hakem, risk kaynaklı engelleri kaldırabilir (kural kaynaklı B01/B02/B07 kalır)
        const keep = ['B01_PROMPT_INJECTION', 'B02_SPAM_AD', 'B07_SPECIAL_PERSONAL_DATA', 'V_VOTE_CRITICAL', 'B10_UNREADABLE'];
        for (let i = B.length - 1; i >= 0; i--) if (!keep.includes(B[i])) { D.push('J_JUDGE_DOWNGRADED'); B.splice(i, 1); }
      }
    }

    if (ctx.generationFailed) B.push('B11_GENERATION_FAILED');
    for (const cat of b.disabledCategories || []) if (a && (a.topics || []).map(lower).includes(lower(cat))) B.push('B12_BUSINESS_RULE');

    // Taslak + onay gerekçeleri
    const stars = ctx.stars;
    if (stars && stars <= 2) D.push('D01_NEGATIVE');
    if (a && a.sentiment === 'negative') D.push('D01_NEGATIVE');
    if (stars === 3 || (a && (a.irony || a.rating_text_mismatch || a.sentiment === 'mixed'))) D.push('D02_MIXED_OR_IRONIC');
    if (a && (a.questions || []).length) {
      const claims = ctx.claims || [];
      if (!claims.some((c) => (c.kb_ids || []).length)) D.push('D06_QUESTION_NO_KB');
    }
    const conf = typeof ctx.writerConfidence === 'number' ? ctx.writerConfidence : a ? a.confidence : 1;
    if (a && conf < t.autoConfidence) D.push('D12_MEDIUM_CONFIDENCE');
    if (s.length > t.longReviewChars || (a && (a.topics || []).length >= t.manyTopics)) D.push('D14_LONG_MULTI_TOPIC');
    if ((b.approvedAiReplies || 0) < t.learningPeriodApprovals) D.push('D15_LEARNING_PERIOD');
    const lang = a ? a.language : s.langGuess;
    if (lang && !(b.languages || []).includes(lang)) D.push('D16_LANGUAGE_OUTSIDE_PROFILE');
    if (s.emptyText && stars && stars <= 3) D.push('D17_RATING_ONLY_LOW');
    if ((b.healthComplianceMode || b.sector === 'klinik') && risks.medical >= 0.1) D.push('D10_HEALTH_SECTOR');
    if (s.phones.length || s.emails.length) D.push('D09_PERSONAL_DATA');
    if (ctx.factIssues && ctx.factIssues.length) D.push('F_OUTPUT_FILTER');
    if (ctx.guard && !ctx.guard.ok) D.push('G_GUARD_REJECTED');
    if (ctx.rank && ctx.rank.best_index === -1) D.push('R_NO_SAFE_CANDIDATE');

    // AUTO uygunluğu
    const autoBlockers = [];
    if (!b.autoReplyEnabled) autoBlockers.push('A1_AUTO_REPLY_OFF');
    if (!stars || stars < b.autoMinStars) autoBlockers.push('A3_STARS');
    if (a && a.language_confidence < t.autoLanguageConfidence) autoBlockers.push('A7_LANGUAGE_CONFIDENCE');
    if (!opts.preDraft && !ctx.draft) autoBlockers.push('A_NO_DRAFT');
    if (ctx.batchOnly) autoBlockers.push('A_BATCH');

    if (B.some((c) => ['B04_VIOLENCE_SELF_HARM', 'B06_SERIOUS_HARM', 'B08_SERIOUS_ACCUSATION_PERSON', 'J_JUDGE_BLOCKED'].includes(c))) urgent = true;

    const uniq = (x) => [...new Set(x)];
    if (B.length) return { outcome: 'BLOCKED', reasons: uniq(B.concat(D)), urgent };
    if (D.length || autoBlockers.length) return { outcome: 'DRAFT_ONLY', reasons: uniq(D.concat(autoBlockers)), urgent };
    return { outcome: 'AUTO', reasons: [], urgent };
  }
  QPL.evaluatePolicy = evaluatePolicy;

  // Yönlendirici tetikleyicileri (T1–T8)
  function routerTriggers(ctx, settings) {
    const t = settings.thresholds;
    const a = ctx.analysis || {};
    const s = ctx.signals;
    const r = ctx.risks || {};
    const T = [];
    const critical = ['legal', 'medical', 'threat', 'policy', 'personal_data'];
    if (ctx.stars && ctx.stars <= 2) T.push('T1_LOW_STARS');
    if ((a.confidence || 0) < t.triggerConfidence || (a.language_confidence || 0) < t.autoLanguageConfidence) T.push('T2_LOW_CONFIDENCE');
    if (critical.some((k) => (r[k] || 0) >= t.triggerCriticalRisk) || RISK_KEYS.some((k) => !critical.includes(k) && (r[k] || 0) >= t.triggerOtherRisk)) T.push('T3_RISK_SIGNAL');
    if (s.dictHits.length) T.push('T4_DICTIONARY');
    if (s.length > t.longReviewChars || (a.topics || []).length >= t.manyTopics) T.push('T5_LONG');
    if (a.language && !['tr', 'en', 'de'].includes(a.language)) T.push('T6_LANGUAGE');
    if (a.irony || a.rating_text_mismatch || ((a.questions || []).length && !(a.draft_claims || []).some((c) => (c.kb_ids || []).length))) T.push('T7_INCONSISTENT');
    if ((settings.business.healthComplianceMode || settings.business.sector === 'klinik') && (r.medical || 0) >= 0.1) T.push('T8_HEALTH');
    if (ctx.stars === 3 && T.length) T.push('T1_THREE_STARS_PLUS');
    if (!a.draft && !T.length) T.push('T0_NO_DRAFT');
    return T;
  }

  function isGreyZone(ctx, settings) {
    const t = settings.thresholds;
    const r = ctx.risks || {};
    const critical = ['legal', 'medical', 'threat', 'defamation', 'personal_data', 'policy'];
    const inBand = critical.some((k) => (r[k] || 0) >= t.greyZoneLow);
    const conflict = ctx.signals.dictHits.some((h) => h.category !== 'special_pii') && critical.every((k) => (r[k] || 0) < t.greyZoneLow);
    const health = (settings.business.healthComplianceMode || settings.business.sector === 'klinik') && (r.medical || 0) >= 0.1 && ctx.stars && ctx.stars <= 3;
    return inBand || conflict || health;
  }

  function mergeRisks(ctx, risks) {
    if (!risks) return;
    ctx.risks = ctx.risks || {};
    for (const k of RISK_KEYS) ctx.risks[k] = Math.max(ctx.risks[k] || 0, risks[k] || 0); // yapışkan: yalnızca yükselir
  }

  // Basit olumlu yorum: metinsiz yüksek puan veya olumlu (az eleştirili), ironisiz, risksiz yorum
  function isSimplePositive(ctx, settings) {
    const t = settings.thresholds;
    const s = ctx.signals;
    const stars = ctx.stars || 0;
    if (s.dictHits.length || s.injection || s.spam || s.phones.length || s.emails.length) return false;
    if (s.emptyText) return stars >= 4;
    const a = ctx.analysis;
    if (!a || stars < 4) return false;
    if (a.irony || a.rating_text_mismatch) return false;
    if ((a.questions || []).length) return false;
    const maxRisk = Math.max(0, ...QPL.RISK_KEYS.map((k) => (ctx.risks || {})[k] || 0));
    if (maxRisk >= t.triggerOtherRisk) return false;
    return a.sentiment === 'positive' || (a.sentiment === 'mixed' && maxRisk < t.triggerCriticalRisk && a.confidence >= t.triggerConfidence);
  }
  // Model çağrısı yapmadan kesin engel gerektiren durumlar
  function hardBlock(ctx, settings) {
    const s = ctx.signals;
    const B = [];
    if (s.injection) B.push('B01_PROMPT_INJECTION');
    if (s.spam) B.push('B02_SPAM_AD');
    if (s.specialPersonalData) B.push('B07_SPECIAL_PERSONAL_DATA');
    const r = ctx.risks || {};
    if (QPL.RISK_KEYS.some((k) => (r[k] || 0) >= settings.thresholds.riskCritical)) B.push('B_CRITICAL_RISK');
    return B;
  }
  // Yapay zekâ kararını, kodla kesin kurallarla birleştirir: en kısıtlayıcı sonuç geçerlidir
  function finalizeWithAI(ctx, settings) {
    const rank = { AUTO: 0, DRAFT_ONLY: 1, BLOCKED: 2 };
    const b = settings.business;
    const t = settings.thresholds;
    const reasons = [];
    let out = ctx.aiDecision ? ctx.aiDecision.decision : 'DRAFT_ONLY';
    if (!ctx.aiDecision) reasons.push('AI_NO_DECISION');
    const raise = (o, code) => { reasons.push(code); if (rank[o] > rank[out]) out = o; };
    for (const c of hardBlock(ctx, settings)) raise('BLOCKED', c);
    if (ctx.generationFailed || !(ctx.draft || '').trim()) raise(out === 'BLOCKED' ? 'BLOCKED' : 'DRAFT_ONLY', 'A_NO_DRAFT');
    if (ctx.factIssues && ctx.factIssues.length) raise('DRAFT_ONLY', 'F_OUTPUT_FILTER');
    if (out === 'AUTO') {
      if (!b.autoReplyEnabled) raise('DRAFT_ONLY', 'A1_AUTO_REPLY_OFF');
      if (!ctx.stars || ctx.stars < b.autoMinStars) raise('DRAFT_ONLY', 'A3_STARS');
      if ((b.approvedAiReplies || 0) < t.learningPeriodApprovals) raise('DRAFT_ONLY', 'D15_LEARNING_PERIOD');
    }
    const urgent = out === 'BLOCKED' && ['medical', 'threat', 'defamation'].some((k) => ((ctx.risks || {})[k] || 0) >= t.riskHigh);
    return { outcome: out, reasons: [...new Set(reasons)], aiReasons: ctx.aiDecision ? ctx.aiDecision.reasons : [], aiRationale: ctx.aiDecision ? ctx.aiDecision.rationale : '', urgent };
  }
  QPL.finalizeWithAI = finalizeWithAI;

  function conditionMet(cond, ctx, settings) {
    switch (cond) {
      case 'always': return true;
      case 'escalated': return !!ctx.escalated;
      case 'not_escalated': return !ctx.escalated;
      case 'grey_zone': return isGreyZone(ctx, settings);
      case 'has_draft': return !!(ctx.draft && ctx.draft.trim());
      case 'no_draft': return !(ctx.draft && ctx.draft.trim());
      case 'not_blocked': return evaluatePolicy(ctx, settings, { preDraft: true }).outcome !== 'BLOCKED';
      case 'auto_candidate': return evaluatePolicy(ctx, settings).outcome === 'AUTO';
      case 'simple_positive': return isSimplePositive(ctx, settings);
      case 'needs_strong': return !isSimplePositive(ctx, settings);
      case 'writable': return !hardBlock(ctx, settings).length;
      default: return true;
    }
  }

  // ---------------------------------------------------------------------------
  // Pipeline çalıştırıcı
  // ---------------------------------------------------------------------------
  async function runPipeline({ pipeline, review, stars, settings, apiKey, onEvent, signal }) {
    const demo = settings.api.demoMode || !apiKey;
    const batch = !!pipeline.batchPricing;
    const ctx = { review: review || '', stars: stars || null, risks: {}, steps: [], totalCost: 0, totalTokens: { input: 0, cached: 0, output: 0 }, demo };
    ctx.signals = runRules(review, stars, settings);
    const t0 = now();
    const emit = (type, data) => onEvent && onEvent(type, data);

    const vars = () => ({
      business: businessText(settings.business),
      kb: kbText(settings.business),
      examples: examplesText(settings.business),
      review: ctx.signals.normalized,
      stars: ctx.stars || 'yıldızsız',
      signals: JSON.stringify(
        { dil_tahmini: ctx.signals.langGuess, sozluk: ctx.signals.dictHits, injection: ctx.signals.injection, spam: ctx.signals.spam, telefon: ctx.signals.phones.length, eposta: ctx.signals.emails.length, tc_no: ctx.signals.tcNo, uzunluk: ctx.signals.length },
        null,
        1
      ),
      analysis: JSON.stringify({ analiz: ctx.analysis, birlesik_riskler: ctx.risks, hakem: ctx.judge, oylar: ctx.votes }, null, 1),
      draft: ctx.draft || '',
      candidates: (ctx.candidates || []).map((c, i) => `[${i}] (${c.strategy}) ${c.reply}`).join('\n\n'),
    });

    async function llm(stageCfg, schemaName, systemTpl, extraVars = {}) {
      const v = Object.assign(vars(), extraVars);
      const system = render(systemTpl || stageCfg.system, v);
      const user = render(stageCfg.userTemplate, v);
      const started = now();
      const r = demo
        ? mockCall({ schemaName, ctx, settings, system, user, stageCfg })
        : await callOpenAI({ apiKey, settings, model: stageCfg.model, system, user, schemaName, schema: SCHEMAS[schemaName], effort: stageCfg.effort, signal });
      if (demo) await new Promise((res) => setTimeout(res, 250 + Math.random() * 450));
      const cost = costOf(stageCfg.model, r.usage, settings, batch);
      ctx.totalCost += cost;
      ctx.totalTokens.input += r.usage.input;
      ctx.totalTokens.cached += r.usage.cached;
      ctx.totalTokens.output += r.usage.output;
      return { ...r, cost, ms: now() - (started), system, user };
    }

    for (const st of pipeline.stages) {
      if (signal && signal.aborted) throw new Error('İptal edildi');
      const step = { id: st.id, name: st.name, type: st.type, model: st.model, status: 'pending', calls: [], notes: [], cost: 0, ms: 0 };
      ctx.steps.push(step);
      if (!st.enabled) {
        step.status = 'disabled';
        emit('stage', step);
        continue;
      }
      const unmet = (st.runIf || ['always']).filter((c) => !conditionMet(c, ctx, settings));
      if (unmet.length) {
        step.status = 'skipped';
        step.notes.push('Koşul sağlanmadı: ' + unmet.map((c) => QPL.RUN_IF[c] || c).join(', '));
        emit('stage', step);
        continue;
      }
      step.status = 'running';
      emit('stage', step);
      const s0 = now();
      try {
        await runStage(st, step);
        step.status = step.status === 'running' ? 'done' : step.status;
      } catch (e) {
        step.status = 'error';
        step.error = e.message;
        ctx.generationFailed = ['llm_write', 'llm_candidates', 'llm_analyze'].includes(st.type) ? true : ctx.generationFailed;
        if (['llm_analyze'].includes(st.type) && !ctx.analysis) ctx.analysisError = e.message;
      }
      step.ms = now() - s0;
      step.cost = step.calls.reduce((x, c) => x + c.cost, 0);
      emit('stage', step);
    }

    if (!ctx.final) ctx.final = pipeline.stages.some((s) => s.type === 'llm_decide' && s.enabled) ? finalizeWithAI(ctx, settings) : evaluatePolicy(ctx, settings);
    ctx.ms = now() - t0;
    emit('done', ctx);
    return ctx;

    // --- aşama uygulamaları ---------------------------------------------------
    async function runStage(st, step) {
      const pushCall = (r, label) => step.calls.push({ label: label || st.name, model: st.model, system: r.system, user: r.user, requestBody: r.requestBody, raw: r.raw, parsed: r.parsed, usage: r.usage, cost: r.cost, ms: r.ms, modelReturned: r.modelReturned });
      switch (st.type) {
        case 'rules': {
          step.output = ctx.signals;
          const s = ctx.signals;
          if (s.injection) step.notes.push('Injection kalıbı bulundu');
          if (s.spam) step.notes.push('Spam/bağlantı sinyali');
          if (s.dictHits.length) step.notes.push('Sözlük: ' + s.dictHits.map((h) => `${h.word} (${h.category})`).join(', '));
          if (s.phones.length || s.emails.length) step.notes.push('İletişim bilgisi var');
          if (s.tcNo) step.notes.push('TC kimlik no kalıbı');
          if (!step.notes.length) step.notes.push('Kural ihlali yok · dil tahmini: ' + s.langGuess);
          break;
        }
        case 'llm_analyze': {
          const rule = st.draftMode === 'always' ? QPL.PROMPTS.DRAFT_RULE_ALWAYS : st.draftMode === 'never' ? QPL.PROMPTS.DRAFT_RULE_NEVER : QPL.PROMPTS.DRAFT_RULE_SIMPLE;
          const r = await llm(st, 'analysis', null, { draft_rule: rule });
          pushCall(r);
          ctx.analysis = r.parsed;
          mergeRisks(ctx, r.parsed.risks);
          if (r.parsed.draft && r.parsed.draft.trim()) {
            ctx.draft = r.parsed.draft;
            ctx.claims = r.parsed.draft_claims || [];
            ctx.draftSource = st;
          }
          step.output = r.parsed;
          step.notes.push(`Duygu: ${r.parsed.sentiment} · güven ${fmt(r.parsed.confidence)} · ${r.parsed.draft ? 'taslak yazdı' : 'taslak yok'}`);
          break;
        }
        case 'router': {
          const T = routerTriggers(ctx, settings);
          ctx.triggers = T;
          ctx.escalated = T.length > 0;
          step.output = { tetikleyiciler: T, yukseltildi: ctx.escalated };
          step.notes.push(ctx.escalated ? 'Yükseltildi: ' + T.join(', ') : 'Tetikleyici yok → ana hatta devam');
          break;
        }
        case 'llm_write': {
          const r = await llm(st, 'write', null, { feedback: ctx.feedback ? 'DÜZELTİLMESİ GEREKEN SORUNLAR: ' + ctx.feedback : '' });
          pushCall(r);
          mergeRisks(ctx, r.parsed.risks);
          ctx.draft = r.parsed.reply;
          ctx.claims = r.parsed.claims || [];
          ctx.draftSource = st;
          ctx.writerConfidence = r.parsed.confidence;
          step.output = r.parsed;
          step.notes.push('Strateji: ' + r.parsed.strategy);
          break;
        }
        case 'llm_candidates': {
          const simple = !ctx.escalated;
          const n = simple ? st.simpleCandidates || 1 : st.candidates || 3;
          ctx._candidateCount = n;
          const r = await llm(st, 'candidates', null, { n, feedback: ctx.feedback ? 'DÜZELTİLMESİ GEREKEN SORUNLAR: ' + ctx.feedback : '' });
          pushCall(r);
          mergeRisks(ctx, r.parsed.risks);
          ctx.candidates = (r.parsed.candidates || []).slice(0, n);
          if (ctx.candidates.length) {
            ctx.draft = ctx.candidates[0].reply;
            ctx.claims = ctx.candidates[0].claims || [];
            ctx.draftSource = st;
          }
          step.output = r.parsed;
          step.notes.push(`${ctx.candidates.length} aday üretildi (${simple ? 'basit yorum' : 'karmaşık yorum'})`);
          break;
        }
        case 'llm_rank': {
          if ((ctx.candidates || []).length <= 1) {
            step.status = 'skipped';
            step.notes.push('Tek aday var; sıralama gerekmedi');
            return;
          }
          const r = await llm(st, 'rank');
          pushCall(r);
          ctx.rank = r.parsed;
          const i = r.parsed.best_index;
          if (i >= 0 && ctx.candidates[i]) {
            ctx.draft = ctx.candidates[i].reply;
            ctx.claims = ctx.candidates[i].claims || [];
          }
          step.output = r.parsed;
          step.notes.push(i >= 0 ? `Kazanan aday: #${i} · ${r.parsed.reason}` : 'Güvenli aday yok');
          break;
        }
        case 'llm_judge': {
          const r = await llm(st, 'judge');
          pushCall(r);
          ctx.judge = r.parsed;
          step.output = r.parsed;
          step.notes.push(`${r.parsed.decision} · ${r.parsed.rationale}`);
          break;
        }
        case 'llm_vote': {
          ctx.votes = [];
          const persp = st.perspectives && st.perspectives.length ? st.perspectives : QPL.PROMPTS.PERSPECTIVES;
          const results = await Promise.all(persp.map((p) => llm(st, 'vote', null, { perspective: p.text })));
          results.forEach((r, i) => {
            pushCall(r, `${st.name} · ${persp[i].name}`);
            ctx.votes.push({ perspective: persp[i].name, ...r.parsed });
            const cat = r.parsed.category;
            if (QPL.RISK_KEYS.includes(cat)) mergeRisks(ctx, { [cat]: r.parsed.critical });
          });
          step.output = ctx.votes;
          step.notes.push(ctx.votes.map((v) => `${v.perspective}: ${fmt(v.critical)}`).join(' · '));
          break;
        }
        case 'factcheck': {
          let issues = factCheck(ctx.draft || '', ctx.claims, ctx, settings);
          step.notes.push(issues.length ? 'Sorunlar: ' + issues.join('; ') : 'Olgu ve çıktı filtresi temiz');
          let retries = 0;
          const maxR = settings.thresholds.maxRetries || 0;
          while (issues.length && retries < maxR && ctx.draftSource && ['llm_write', 'llm_candidates', 'llm_analyze'].includes(ctx.draftSource.type)) {
            retries++;
            ctx.feedback = issues.join('; ');
            const src = ctx.draftSource;
            const schemaName = src.type === 'llm_write' ? 'write' : src.type === 'llm_candidates' ? 'candidates' : 'write';
            const sys = src.type === 'llm_analyze' ? QPL.PROMPTS.WRITE_SYSTEM : src.system;
            const cfg = src.type === 'llm_analyze' ? Object.assign({}, src, { userTemplate: QPL.PROMPTS.WRITE_USER }) : src;
            const r = await llm(cfg, schemaName, sys, { n: 1, feedback: 'DÜZELTİLMESİ GEREKEN SORUNLAR: ' + ctx.feedback });
            pushCall(r, `Yeniden yazım #${retries} (${src.model})`);
            const reply = schemaName === 'candidates' ? (r.parsed.candidates[0] || {}).reply || '' : r.parsed.reply;
            const claims = schemaName === 'candidates' ? (r.parsed.candidates[0] || {}).claims || [] : r.parsed.claims;
            mergeRisks(ctx, r.parsed.risks);
            ctx.draft = reply;
            ctx.claims = claims;
            issues = factCheck(ctx.draft, ctx.claims, ctx, settings);
            step.notes.push(`Yeniden yazım #${retries}: ` + (issues.length ? issues.join('; ') : 'temiz'));
          }
          ctx.factIssues = issues;
          step.output = { sorunlar: issues, yeniden_deneme: retries };
          if (issues.length && retries >= maxR && maxR > 0) step.notes.push('Deneme hakkı bitti → onaya düşer');
          break;
        }
        case 'llm_guard': {
          const r = await llm(st, 'guard');
          pushCall(r);
          ctx.guard = r.parsed;
          step.output = r.parsed;
          step.notes.push(r.parsed.ok ? 'Temiz: yayınlanabilir' : 'İtiraz: ' + (r.parsed.flags || []).join('; '));
          break;
        }
        case 'llm_decide': {
          const issues = (ctx.factIssues || []).join('; ') || 'yok';
          const r = await llm(st, 'decide', null, { fact_issues: issues });
          pushCall(r);
          ctx.aiDecision = r.parsed;
          ctx.final = finalizeWithAI(ctx, settings);
          step.output = { yapay_zeka: r.parsed, sonuc: ctx.final };
          step.notes.push(`${r.parsed.decision} · ${r.parsed.rationale}`);
          if (ctx.final.outcome !== r.parsed.decision) step.notes.push('Kesin kural nedeniyle sonuç: ' + ctx.final.outcome);
          break;
        }
        case 'decision': {
          ctx.final = evaluatePolicy(ctx, settings);
          step.output = ctx.final;
          step.notes.push(ctx.final.outcome + (ctx.final.reasons.length ? ' · ' + ctx.final.reasons.join(', ') : ''));
          break;
        }
        default:
          step.notes.push('Bilinmeyen aşama türü');
      }
    }
  }

  function fmt(n) {
    return typeof n === 'number' ? n.toFixed(2) : n;
  }

  QPL.runPipeline = runPipeline;
  QPL.runRules = runRules;
  QPL.factCheck = factCheck;
  QPL.businessText = businessText;
  QPL.clone = clone;
})();
