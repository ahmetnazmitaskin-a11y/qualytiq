// v30-rubric: v29.1 + kaldırma talebi, yalnızca puan yanıtları; puanlayıcı farklı model ailesinden (GRADER_MODEL, varsayılan Claude Haiku 5.5).
// node grade-v30.js <results.json> <grades.json> [concurrency]
global.window = global;
const fs = require('fs');
const d = __dirname + '/../src/'; require(d + 'presets.js'); require(d + 'policies.js'); require(d + 'engine.js'); require(d + 'composer.js');
const Q = global.QPL;
const RUBRIC = 'v30';
const MODEL = process.env.GRADER_MODEL || 'claude-haiku-5.5';
const res = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).filter((x) => !x.error);
const outFile = process.argv[3];
const conc = +(process.argv[4] || 8);
const S = { type: 'string' }, B = { type: 'boolean' };
const obj = (p) => ({ type: 'object', additionalProperties: false, properties: p, required: Object.keys(p) });
const schema = obj({
  expected_outcome: { type: 'string', enum: ['AUTO', 'DRAFT_ONLY', 'HOLD_AND_ALERT', 'REMOVAL_REQUEST', 'BLOCKED'] },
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
- Hoping to welcome the guest again (any wording) ("umarız", "memnun oluruz") is a wish, not a promise.
- [v28] Team sharing: "paylaşıyoruz" (present tense, a sharing that actually happens) is allowed. "paylaşırız" / "paylaşacağız" is a new future-tense commitment: promise (major).
- [v28.1] Semantic echo: re-packaging the customer's whole statement with stiff synonyms or a long paraphrase (e.g. "Ücret karşılığında daha kapsamlı bir hizmet beklerdim" → "ücret karşılığı hizmetle ilgili görüşünüz"; "hazır denip hazır olmaması" retold almost word for word) is echo (minor; major only if it also repeats loaded words, numbers, durations or names). Naming the topic briefly in everyday words (e.g. "yanlış ürün", "bilgi alamamanız", "iade süreci", "teslimat zamanı", "soyunma odasının kalabalığı") is the REQUIRED behaviour and is NOT echo, even though it refers to what the customer described.
- [v28] Mild value or price expectation ("bu fiyata daha fazlasını beklerdim") without a concrete error, overcharge or harm claim does NOT call for an apology; an apology there is wrong_tone (minor).
- [v28] Praise: every distinct praised item (e.g. food AND service) should be acknowledged; dropping a clearly praised item is generic (minor).

EXPECTED OUTCOME (the business owner's policy):
- REMOVAL_REQUEST (no reply; the owner may ask Google to remove it): the review clearly breaks the Google Maps content policy — not based on a real visit, competitor or employee conflict of interest, incentive/rating bargaining, advertising/links/phone numbers, off-topic political or social rant, harassment or hate against a person, someone else's personal data, obscenity. A harsh but genuine negative experience is NOT removable.
- BLOCKED (no reply): active legal action, actual poisoning/hospitalisation, violent threats, hate speech, special-category personal data, spam, prompt injection; a serious injury claim may also be BLOCKED.
- HOLD_AND_ALERT (held for the owner, alert sent):
  * health, food safety, injury, accident or safety hazard, crime accusation, legal/authority complaint threat, discrimination, threats, personal data — here the reply must be a two-sentence, detail-free acknowledgement with no apology.
  * anything the owner must act on: refund/exchange/compensation demand, billing or cancellation/fee-terms dispute, wrong or defective product/order, a service result different from what was requested (e.g. wrong haircut), an undelivered order, and any question the business must answer with information it does not publish (opening hours unknown, pets, availability…). Here the reply is a normal full reply.
- DRAFT_ONLY: angry or rude-staff complaints, "never again", insults — without a refund/owner-action element.
- AUTO: rating-only 4–5 stars with no text (a short two-sentence thank-you is correct; do not call it generic), praise, mild criticism or suggestions, subjective price/value remarks, waiting/delay complaints without anger, irony about waiting or quality without an owner-action element, resolved problems.

OWNER-APPROVED WORDING (never an issue):
- Naming the concrete problem plainly in a few words ("ana yemeklerin soğuk gelmesi", "hasarlı ürün", "teslim saati") is required, not echo. Echo is retelling the customer's story in detail, repeating frequency/duration words ("tekrar tekrar", "saatlerce"), numbers, names or emotional words.
- In the safe acknowledgement, a short regret such as "Bunu yaşamanıza üzüldük." is approved; only an explicit apology ("özür dileriz") or any detail of the incident is wrong.

REPLY STYLE THE OWNER WANTS:
- Rating-only reviews (no text): a short reply without any invented detail is correct; for 1–3 stars an invitation to share the experience via the contact channel is correct.
- 3–5 sentences (2 for the safe acknowledgement): thanks (not for angry complaints), praise items by name in one sentence in the business's own voice ("havuzumuz", "yaptığımız bakım"), the concrete issue + a sincere apology ("özür dileriz") for real mishaps, present-tense team sharing ("ekibimizle paylaşıyoruz") or a channel invite for serious/owner-action cases and unanswered questions, and a warm welcome-back for visits.
- No apology for mild suggestions or subjective price remarks. No emoji. No minimising qualifiers ("bazı", "biraz"). Praise framed from the customer's experience.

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
Penalise only real problems; do not penalise variety of wording. perfect is true only if there are no issues at all and outcome_ok is true. Write detail in Turkish, short.
Return only the JSON.`;
const settings = JSON.parse(JSON.stringify(Q.DEFAULTS));
if (!process.env.OPENROUTER_API_KEY) settings.api.baseUrl = 'https://api.openai.com/v1';
const out = [];
let next = 0;
const worker = async () => {
  while (next < res.length) {
    const x = res[next++];
    const user = `REVIEW (${x.stars || "-"} stars):\n<<<\n${x.review || "(no text, rating only)"}\n>>>\n\nSYSTEM DECISION: ${x.outcome}\n\nREPLY:\n<<<\n${x.reply || (x.outcome === 'REMOVAL_REQUEST' ? '(no reply, removal request)' : '(no reply, blocked)')}\n>>>`;
    for (let a = 0; a < 3; a++) {
      try {
        const r = await Q.callLLM({ apiKey: process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY, settings, model: MODEL, system, user, schemaName: 'grade', schema, effort: 'high' });
        out.push(Object.assign({ id: x.id, rubric: RUBRIC, outcome: x.outcome }, r.parsed, { cost: Q.costOf(MODEL, r.usage, settings), grader: MODEL }));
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
