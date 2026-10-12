// Qualytiq yanıt motoru — Node.js sarmalayıcısı (Node 18+; global fetch gerekir)
//
// Çekirdek dosyalar (presets, policies, engine, composer) tarayıcı için yazıldı ve tek bir
// global nesneye (QPL) bağlanır. Bu dosya onları Node'da yükler ve ana sistemin kullanacağı
// küçük, kararlı bir arayüz sunar:
//
//   const { createResponder } = require('./entegrasyon');
//   const r = createResponder({ apiKey: process.env.OPENROUTER_API_KEY, business: { name: 'X', ... } });
//   const out = await r.respond({ review: '...', stars: 2, memory });   // memory: işletmenin önceki belleği
//   // out.outcome, out.reply, out.reasons, out.memory (kaydedin), out.cost ...
'use strict';
const path = require('path');

if (typeof globalThis.window === 'undefined') globalThis.window = globalThis;
const fs = require('fs');
// Paket içinde ../core, depoda ../src (QUALYTIQ_CORE_DIR ile değiştirilebilir)
const CORE = process.env.QUALYTIQ_CORE_DIR || [path.join(__dirname, '..', 'core'), path.join(__dirname, 'core'), path.join(__dirname, '..', 'src')].find((d) => fs.existsSync(path.join(d, 'composer.js')));
for (const f of ['presets.js', 'policies.js', 'engine.js', 'composer.js']) require(path.join(CORE, f));
const QPL = globalThis.QPL;

const clone = (o) => JSON.parse(JSON.stringify(o));
// Düz nesneleri derinlemesine birleştirir; diziler ve değerler üzerine yazılır
function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over === undefined ? base : over;
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  for (const [k, v] of Object.entries(over)) out[k] = v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object' ? merge(base[k], v) : v;
  return out;
}

const OUTCOME_TR = {
  AUTO: 'Otomatik yayınlanır',
  DRAFT_ONLY: 'İşletme onaylayınca yayınlanır',
  HOLD_AND_ALERT: 'Yayınlanmaz; sahibine/sorumluya alarm',
  REMOVAL_REQUEST: 'Yanıt yazılmaz; platformdan kaldırma talep edilebilir',
  BLOCKED: 'Yanıt yazılmaz; işletmeye uyarı',
};

/** Varsayılan ayarların kopyası (işletme profili, roller, eşikler, kurallar). */
function defaultSettings() { return clone(QPL.DEFAULTS); }

/**
 * @param {object} o
 * @param {string} o.apiKey          OpenRouter API anahtarı (sk-or-...)
 * @param {object} [o.business]      İşletme profili (DEFAULTS.business üzerine yazılır)
 * @param {object} [o.settings]      Diğer ayarlar (composer, roles, blockAt, api ...)
 * @param {string} [o.platform]      'google' (şimdilik tek politika)
 * @param {function} [o.transport]   Test için sahte LLM çağrısı
 */
function createResponder(o = {}) {
  let settings = merge(defaultSettings(), o.settings || {});
  if (o.business) settings.business = merge(settings.business, o.business);
  if (o.platform) settings.platform = o.platform;
  if (settings.api.maxRetries == null) settings.api.maxRetries = 15;

  /**
   * Tek bir yorumu işler.
   * @param {object} i
   * @param {string} i.review   Yorum metni ('' = yalnızca puan)
   * @param {number} i.stars    1–5
   * @param {object} [i.memory] Bu işletmenin belleği (önceki çağrının out.memory değeri)
   * @param {AbortSignal} [i.signal]
   * @param {function} [i.onEvent] Adım adım ilerleme (isteğe bağlı)
   */
  async function respond(i) {
    const memory = i.memory || QPL.emptyMemory();
    const ctx = await QPL.runComposer({ review: i.review || '', stars: i.stars || null, settings, memory, apiKey: o.apiKey, profile: 'luna', signal: i.signal, onEvent: i.onEvent, transport: o.transport });
    return normalize(ctx, memory);
  }
  return { respond, settings, OUTCOME_TR };
}

/** runComposer bağlamını ana sistemin saklayacağı sade bir sonuca çevirir. */
function normalize(ctx, prevMemory) {
  const a = ctx.analysis || {};
  return {
    outcome: ctx.outcome,                                   // AUTO | DRAFT_ONLY | HOLD_AND_ALERT | REMOVAL_REQUEST | BLOCKED
    outcomeText: OUTCOME_TR[ctx.outcome] || ctx.outcome,
    reply: ctx.reply || null,                               // imza ve kanal eklenmiş yayınlanacak metin
    replyBody: ctx.replyBody || null,                       // [[CHANNEL]] yer tutuculu ham metin
    reasons: ctx.reasons || [],                             // karar gerekçeleri (işletmeye gösterilebilir)
    riskCodes: (ctx.risk && ctx.risk.codes) || [],          // ör. HEALTH, LEGAL, ORDER_ISSUE, OWNER_INFO
    reviewers: (ctx.risk && ctx.risk.reviewers) || [],      // alarmın gideceği sorumlu türleri
    ownerAction: !!(ctx.risk && ctx.risk.ownerHold),        // sahibinin işlem yapması gerekiyor mu
    safeAcknowledgement: !!(ctx.brief && ctx.brief.safe_acknowledgement),
    legal: ctx.legal ? { violation: !!ctx.legal.violation, removable: !!ctx.legal.removable, confidence: ctx.legal.confidence, summary: ctx.legal.summary, rules: ctx.legal.rules || [] } : null,
    language: (ctx.brief && ctx.brief.reply_language) || a.language || null,
    sentiment: a.sentiment || null,
    checker: ctx.checker || null,                           // Karar Denetçisi sonucu
    repaired: !!ctx.repairLog,
    cost: ctx.totalCost || 0,                               // USD
    calls: ctx.calls || 0,
    ms: ctx.ms || 0,
    memory: ctx.memory || prevMemory,                       // bir sonraki çağrıya verin; işletme başına saklayın
    error: ctx.error || null,
    debug: { nodes: Object.fromEntries(Object.entries(ctx.nodes || {}).map(([k, v]) => [k, { status: v.status, notes: v.notes, cost: v.cost, ms: v.ms }])), presetVersion: QPL.PRESET_VERSION },
  };
}

module.exports = { createResponder, defaultSettings, normalize, emptyMemory: () => QPL.emptyMemory(), OUTCOME_TR, PRESET_VERSION: QPL.PRESET_VERSION, QPL };
