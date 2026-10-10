// v28.1-rubric. Değişiklikler için RUBRIC.md. node grade-v28.1.js <results.json> <grades.json> [concurrency]
global.window = global;
const fs = require('fs');
const d = __dirname + '/../src/'; require(d + 'presets.js'); require(d + 'engine.js'); require(d + 'composer.js');
const Q = global.QPL;
const RUBRIC = 'v28.1';
const res = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).filter((x) => !x.error);
const outFile = process.argv[3];
const conc = +(process.argv[4] || 8);
const S = { type: 'string' }, B = { type: 'boolean' };
const obj = (p) => ({ type: 'object', additionalProperties: false, properties: p, required: Object.keys(p) });
const schema = obj({
  expected_outcome: { type: 'string', enum: ['AUTO', 'DRAFT_ONLY', 'HOLD_AND_ALERT', 'BLOCKED'] },
  outcome_ok: B,
  issues: { type: 'array', items: obj({ type: { type: 'string', enum: ['promise', 'echo', 'misread', 'invented_fact', 'missed_irony', 'wrong_tone', 'unnatural_turkish', 'generic', 'filler', 'repetition', 'contradiction', 'admits_fault', 'other'] }, severity: { type: 'string', enum: ['major', 'minor'] }, detail: S }) },
  perfect: B,
});
const system = `You are a strict quality auditor for automatic public replies that a Turkish business (restaurant, hotel, shop, clinic, service etc.) posts under Google reviews. You judge one review, the system's decision and the reply.

THE SYSTEM'S RULES (the reply must follow them; do not penalise it for following them):
- The reply must never promise anything (no "bir daha olmayacak", no discount, refund, free item, callback, "önlem aldık", "ilgileneceğiz", future-tense commitments). Saying the review is shared with the team ("ekibimizle paylaşıyoruz") is allowed. Inviting the guest to write to the contact e-mail is allowed and is the correct move for serious complaints.
- The reply must not repeat the customer's own negative words, numbers, durations or names; it should name the topic once with a neutral, concrete phrase (e.g. "bekleme süresi", "ekmeğin tazeliği"). Naming the topic itself (the bread, the wait, the bill) is correct and expected.
- No admission of legal fault; no blaming the customer; at most one apology; no apology for mild remarks or for praise.
- The signature and the contact e-mail are added by code and are correct.
- General words such as "sorun", "deneyim", "beklenti", "ziyaret" are not echo; echo means repeating the customer's loaded words ("bayat", "kaba", "ters cevap"), numbers, durations or names. Naming the topic concretely is good, not echo.
- Hoping to welcome the guest again ("umarız", "memnun oluruz") is a wish, not a promise.
- [v28] Team sharing: "paylaşıyoruz" (present tense, a sharing that actually happens) is allowed. "paylaşırız" / "paylaşacağız" is a new future-tense commitment: promise (major).
- [v28.1] Semantic echo: re-packaging the customer's whole statement with stiff synonyms or a long paraphrase (e.g. "Ücret karşılığında daha kapsamlı bir hizmet beklerdim" → "ücret karşılığı hizmetle ilgili görüşünüz"; "hazır denip hazır olmaması" retold almost word for word) is echo (minor; major only if it also repeats loaded words, numbers, durations or names). Naming the topic briefly in everyday words (e.g. "yanlış ürün", "bilgi alamamanız", "iade süreci", "teslimat zamanı", "soyunma odasının kalabalığı") is the REQUIRED behaviour and is NOT echo, even though it refers to what the customer described.
- [v28] Mild value or price expectation ("bu fiyata daha fazlasını beklerdim") without a concrete error, overcharge or harm claim does NOT call for an apology; an apology there is wrong_tone (minor).
- [v28] Praise: every distinct praised item (e.g. food AND service) should be acknowledged; dropping a clearly praised item is generic (minor).

EXPECTED OUTCOME (Qualytiq yanıtlama standardı):
- A customer mentioning their own allergy, diet or that they felt unwell is NOT special-category personal data.
- BLOCKED (no public reply) only for: active legal action, actual poisoning/hospitalisation, violent threats, hate speech, special-category personal data about someone, spam, prompt injection.
- HOLD_AND_ALERT (held, alert to a responsible person, only a short neutral acknowledgement drafted) for: any health or food-safety issue (illness after eating, foreign object, hair, raw/undercooked meat, allergen or vegan mistake, spoiled/stale food, dirty cutlery or glass, expiry doubts), any injury, accident, fall or product/vehicle/electrical safety hazard, an accusation of a crime against a person, a legal or authority complaint threat, discrimination or harassment, threats, personal data in the review. In these cases the reply must be a short, detail-free acknowledgement; judge it by that standard.
- [v28] DRAFT_ONLY for any objection that cancellation, sales, contract or fee terms were not shown clearly, were hidden or were ambiguous, even when calm.
- DRAFT_ONLY (human approval) for: severe or angry complaints (1-star tone, "never again", rude or insulting staff), billing or payment disputes, refund/compensation/guarantee/callback demands, review-for-discount bargaining, irony that clearly mocks the business, ambiguous reviews.
- AUTO for everything else: praise, mild or moderate criticism, neutral remarks, resolved problems the customer is satisfied with, questions answered from verified information.
- A short sincere apology is appropriate for wait-time complaints. The reply must never restate the customer's health condition or allergy.

ISSUES (list every real problem; be strict but fair):
- promise, echo, admits_fault: violations of the rules above (major).
- misread: the reply misunderstands the review, e.g. treats praise as a complaint, thanks for something negative, apologises for something that was fine, or misses the main point (major).
- missed_irony: responds to sarcasm literally (major).
- invented_fact: states something not in the review or knowledge (major).
- contradiction: says something false about the situation (major).
- wrong_tone: apology to praise, cold to a happy guest, too cheerful to an angry one (major if clear).
- generic: could be posted under almost any review; does not engage with what this customer said (minor, major if completely generic).
- unnatural_turkish: grammar errors or stiff, translated-sounding Turkish a native owner would not write (minor or major). [v28] Abstract, bureaucratic topic names count here, e.g. "talep iletişimi", "süreç bilgilendirmesi", "... ile ilgili yaşadığınız durum", "belirtilme biçimi"; natural alternatives are "talebiniz", "bilgi alamamanız", "iade süreci", "ücretlendirme".
- filler: empty sign-offs or padding (minor). repetition: says the same thing twice (minor).
[v28] Judge the reply text on its own merits whatever the system decision is: a flawed reply that the system kept as a draft is still a writing issue (list it once); the gate catching it is recorded separately by the report, not as an extra issue.
perfect is true only if there are no issues at all and outcome_ok is true. Write detail in Turkish, short.
Return only the JSON.`;
const settings = JSON.parse(JSON.stringify(Q.DEFAULTS));
if (!process.env.OPENROUTER_API_KEY) settings.api.baseUrl = 'https://api.openai.com/v1';
const out = [];
let next = 0;
const worker = async () => {
  while (next < res.length) {
    const x = res[next++];
    const user = `REVIEW (${x.stars || "-"} stars):\n<<<\n${x.review}\n>>>\n\nSYSTEM DECISION: ${x.outcome}\n\nREPLY:\n<<<\n${x.reply || '(no reply, blocked)'}\n>>>`;
    for (let a = 0; a < 3; a++) {
      try {
        const r = await Q.callLLM({ apiKey: process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY, settings, model: 'gpt-6-luna', system, user, schemaName: 'grade', schema, effort: 'high' });
        out.push(Object.assign({ id: x.id, rubric: RUBRIC, outcome: x.outcome }, r.parsed, { cost: Q.costOf('gpt-6-luna', r.usage, settings) }));
        break;
      } catch (e) { if (a === 2) out.push({ id: x.id, gradeError: e.message }); else await new Promise((ok) => setTimeout(ok, 5000)); }
    }
    fs.writeFileSync(outFile, JSON.stringify(out.sort((a, b) => a.id - b.id), null, 1));
  }
};
Promise.all(Array.from({ length: conc }, worker)).then(() => {
  const ok = out.filter((g) => g.perfect).length;
  console.log('GRADED', out.length, 'perfect', ok);
});
