// Qualytiq Pipeline Lab — Kompozisyon Motoru arayüzü
(function () {
  const QPL = window.QPL;
  const D = QPL.DEFAULTS;

  // ---------------------------------------------------------------------------
  // DOM yardımcıları
  // ---------------------------------------------------------------------------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    setAttrs(el, attrs);
    append(el, kids);
    return el;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    append(el, kids);
    return el;
  }
  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  function append(el, kids) {
    for (const c of kids.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const usd = (n, d = 4) => '$' + (n || 0).toFixed(d);
  const dur = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' sn' : Math.round(n || 0) + ' ms');
  const num = (n) => (n || 0).toLocaleString('tr-TR');
  function toast(msg) { const t = h('div', { class: 'toast' }, msg); document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }

  const group = (title, rows, footer) => h('div', { class: 'group' }, title ? h('div', { class: 'gh' }, title) : null, h('div', { class: 'gb' }, rows), footer ? h('div', { class: 'gf' }, footer) : null);
  const row = (label, ctl, sub) => h('div', { class: 'row' }, h('div', { class: 'lbl' }, label, sub ? h('small', null, sub) : null), ctl ? h('div', { class: 'ctl' }, ctl) : null);
  const stackRow = (label, ctl, sub) => h('div', { class: 'row stack' }, h('div', { class: 'lbl' }, label, sub ? h('small', null, sub) : null), ctl);
  const toggle = (checked, onchange) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span'));
  const seg = (opts, value, onchange) => h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', { class: v === value ? 'on' : '', onclick: () => onchange(v) }, l)));
  const select = (opts, value, onchange, attrs) => h('select', Object.assign({ onchange: (e) => onchange(e.target.value) }, attrs || {}), opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  const pageHead = (title, sub, right) => h('div', { class: 'hstack between', style: { alignItems: 'flex-start' } }, h('div', null, h('h1', { class: 'title' }, title), h('p', { class: 'subtitle' }, sub)), right || null);
  const pre = (o) => h('pre', { class: 'code' }, typeof o === 'string' ? o : JSON.stringify(o, null, 2));

  // ---------------------------------------------------------------------------
  // Durum
  // ---------------------------------------------------------------------------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } },
  };
  function mergeDeep(base, over) {
    if (!over || typeof over !== 'object' || Array.isArray(base) || Array.isArray(over)) return over === undefined ? base : over;
    const out = { ...base };
    for (const k of Object.keys(over)) out[k] = base && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k]) ? mergeDeep(base[k], over[k]) : over[k];
    return out;
  }
  const PREV_VER = LS.get('qpl.presetVersion', 0);
  if (LS.get('qpl.presetVersion', 0) === 5 || LS.get('qpl.presetVersion', 0) === 6) {
    // 0.6/0.7: yalnızca düşünme seviyesi ve aday sayısı güncellenir; diğer ayarlar korunur
    const cur = LS.get('qpl.settings', {});
    for (const [k, r] of Object.entries(D.roles)) if (cur.roles && cur.roles[k]) cur.roles[k].effort = r.effort;
    cur.composer = Object.assign({}, cur.composer || {}, { candidates: D.composer.candidates, fastPraise: true });
    cur.api = Object.assign({}, cur.api || {}, { timeoutSec: D.api.timeoutSec });
    LS.set('qpl.settings', cur);
    LS.set('qpl.presetVersion', QPL.PRESET_VERSION);
  }
  if ([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50].includes(LS.get('qpl.presetVersion', 0))) {
    // 0.9: Analist, Yazar ve Karar Verici istemleri güncellendi
    const cur = LS.get('qpl.settings', {});
    cur.roles = cur.roles || {};
    for (const k of ['analyst', 'writer', 'auditor', 'decider', 'reviewer', 'legal', 'checker']) cur.roles[k] = Object.assign({}, cur.roles[k] || {}, { system: D.roles[k].system, user: D.roles[k].user, model: (cur.roles[k] || D.roles[k]).model || D.roles[k].model, effort: (cur.roles[k] || D.roles[k]).effort || D.roles[k].effort, label: D.roles[k].label });
    cur.composer = Object.assign({ finalReview: true, reviewRewrites: 2, legalCheck: true, legalMinConfidence: 0.7 }, cur.composer || {});
    if (!cur.platform) cur.platform = 'google';
    if (cur.business && cur.business.ledger) for (const [id, e] of Object.entries(D.business.ledger)) if (cur.business.ledger[id]) cur.business.ledger[id].meaning = e.meaning;
    if (cur.business && cur.business.maxSentences === 4) cur.business.maxSentences = 3;
    if (cur.business && LS.get('qpl.presetVersion', 0) < 46 && cur.business.minSentences === 3 && cur.business.maxSentences === 5) { cur.business.minSentences = 4; cur.business.maxSentences = 6; }
    if (cur.business && LS.get('qpl.presetVersion', 0) < 36 && (cur.business.minSentences || 2) <= 2 && (cur.business.maxSentences || 3) <= 3) { cur.business.minSentences = 3; cur.business.maxSentences = 5; }
    cur.cliches = [...new Set((cur.cliches || D.cliches).concat(D.cliches))];
    if (cur.business && cur.business.draftRules && !cur.business.draftRules.food_safety) cur.business.draftRules.food_safety = clone(D.business.draftRules.food_safety);
    if (cur.business && cur.business.draftRules && !cur.business.draftRules.demand) cur.business.draftRules.demand = clone(D.business.draftRules.demand);
    if (cur.business && cur.business.draftRules && cur.business.draftRules.irony && LS.get('qpl.presetVersion', 0) < 33) cur.business.draftRules.irony.enabled = false;
    if (cur.business && cur.business.draftRules && !cur.business.draftRules.safety_incident) cur.business.draftRules.safety_incident = clone(D.business.draftRules.safety_incident);
    if (cur.business && LS.get('qpl.presetVersion', 0) < 45 && Array.isArray(cur.business.languages)) cur.business.languages = [...new Set(cur.business.languages.concat(D.business.languages))];
    if (cur.business && LS.get('qpl.presetVersion', 0) < 48) cur.business.bannedPhrases = [...new Set((cur.business.bannedPhrases || []).concat(D.business.bannedPhrases))];
    if (cur.business && cur.business.draftRules && !cur.business.draftRules.ironic_failure) cur.business.draftRules.ironic_failure = clone(D.business.draftRules.ironic_failure);
    LS.set('qpl.settings', cur);
    LS.set('qpl.presetVersion', QPL.PRESET_VERSION);
  }
  if (LS.get('qpl.presetVersion', 0) === 7) {
    // 0.8: taslak kuralları ve kırmızı çizgiler; Analist ve Karar Verici istemleri yenilendi
    const cur = LS.get('qpl.settings', {});
    cur.roles = cur.roles || {};
    for (const k of ['analyst', 'writer', 'decider']) cur.roles[k] = Object.assign({}, cur.roles[k] || {}, { system: D.roles[k].system });
    cur.blockAt = clone(D.blockAt);
    if (cur.business) { delete cur.business.autoMildCriticism; cur.business.draftRules = clone(D.business.draftRules); }
    LS.set('qpl.settings', cur);
    LS.set('qpl.presetVersion', QPL.PRESET_VERSION);
  }
  if (PREV_VER >= 7 && PREV_VER < 22) {
    // 0.22: OpenRouter bağlantısı, Claude Haiku 5.5, iki profil (Haiku + Luna / Tam Luna), batch modu
    const cur = LS.get('qpl.settings', {});
    cur.models = clone(D.models);
    cur.profiles = clone(D.profiles);
    cur.api = Object.assign({}, cur.api || {}, { baseUrl: D.api.baseUrl, timeoutSec: D.api.timeoutSec, promptCache: true, batchMode: false });
    LS.set('qpl.settings', cur);
    LS.set('qpl.presetVersion', QPL.PRESET_VERSION);
  }
  if (LS.get('qpl.presetVersion', 0) < QPL.PRESET_VERSION) {
    const old = LS.get('qpl.settings', {});
    ['qpl.settings', 'qpl.pipelines', 'qpl.history', 'qpl.selPipe'].forEach((k) => localStorage.removeItem(k));
    LS.set('qpl.settings', { api: { demoMode: !!(old.api && old.api.demoMode) } });
    LS.set('qpl.presetVersion', QPL.PRESET_VERSION);
  }
  const S = {
    settings: mergeDeep(clone(D), LS.get('qpl.settings', {})),
    history: LS.get('qpl.history', []),
    repairs: LS.get('qpl.repairs', []),
    showUpdates: true,
    apiKey: '', loggedIn: false, view: 'test-luna', ctxBy: {},
    lab: { items: LS.get('qpl.lab', []), running: false, status: '', filter: 'all', count: 20, paste: '', confirmClear: false, abort: null, sel: null, bizMode: 'generic' },
    bulk: { text: '', profile: 'luna', batch: undefined, running: false, status: '', rows: [], done: 0, total: 0, abort: null },
    review: QPL.SAMPLE_REVIEWS[0].text, stars: QPL.SAMPLE_REVIEWS[0].stars,
    running: false, ctx: null, sel: null, tab: 'summary', advTab: 'models', roleTab: 'analyst', abort: null,
  };
  const saveSettings = () => LS.set('qpl.settings', S.settings);
  // Bellek işletme başına tutulur: farklı işletmelerin yanıtları birbirinin çeşitlilik kontrolünü etkilemez
  const bizKey = (biz) => ((biz || S.settings.business).name || 'İşletme').trim();
  S.memories = LS.get('qpl.memories', null) || { [bizKey()]: LS.get('qpl.memory', null) || QPL.emptyMemory() };
  Object.defineProperty(S, 'memory', {
    get() { const k = bizKey(); if (!S.memories[k]) S.memories[k] = QPL.emptyMemory(); return S.memories[k]; },
    set(v) { S.memories[bizKey()] = v; },
  });
  const saveMemory = () => LS.set('qpl.memories', S.memories);
  // Onarıma giden yorumlar: kaynağı, sorunları, önce/sonra metni ve sonuç saklanır (en fazla 500)
  function logRepair(ctx, source, review, stars) {
    if (!ctx || !ctx.repairLog) return;
    S.repairs.unshift(Object.assign({ ts: new Date().toISOString(), source, review, stars, outcome: ctx.outcome, reply: ctx.reply || '', presetVersion: QPL.PRESET_VERSION }, ctx.repairLog));
    S.repairs = S.repairs.slice(0, 500);
    LS.set('qpl.repairs', S.repairs);
  }
  const saveHistory = () => { S.history = S.history.slice(0, 40); LS.set('qpl.history', S.history); };
  const modelName = (id) => (S.settings.models.find((m) => m.id === id) || {}).label || id;
  const isOR = () => /openrouter\.ai/.test(S.settings.api.baseUrl || '');
  const providerName = () => (isOR() ? 'OpenRouter' : 'OpenAI');
  const curProfile = () => (S.view === 'test-luna' ? 'luna' : 'hybrid');
  const effSettings = (p) => QPL.applyProfile(S.settings, p || curProfile());
  const profileLabel = (p) => ((S.settings.profiles || {})[p] || { label: p || '—' }).label;

  async function loadKey() { return window.qplNative ? (await window.qplNative.loadKey()) || '' : localStorage.getItem('qpl.key') || ''; }
  async function storeKey(k) { if (window.qplNative) return window.qplNative.saveKey(k); if (k) localStorage.setItem('qpl.key', k); else localStorage.removeItem('qpl.key'); }

  const OUT = {
    AUTO: ['Otomatik yayınlanır', 'Yanıt bütün kilitlerden geçti.'],
    DRAFT_ONLY: ['Onay bekler', 'Taslak hazır; yayınlamadan önce işletme onaylar.'],
    HOLD_AND_ALERT: ['Beklet ve uyar', 'Kritik risk: yanıt yayınlanmaz, ilgili sorumluya alarm gider; yalnızca kısa alındı taslağı hazırlandı.'],
    REMOVAL_REQUEST: ['Kaldırma talep edilebilir', 'Yorum platform koşullarına uymuyor; yanıt yazılmaz, platformdan kaldırılması talep edilebilir.'],
    BLOCKED: ['Yanıt yazılmaz', 'Bu yorum riskli; işletmeye yalnızca uyarı gider.'],
  };

  // ---------------------------------------------------------------------------
  // Giriş
  // ---------------------------------------------------------------------------
  function renderLogin() {
    const input = h('input', { type: 'password', placeholder: providerName() + ' API anahtarı (sk-or-…)', autocomplete: 'off' });
    const err = h('div', { class: 'err' });
    const btn = h('button', { class: 'btn primary large', style: { width: '100%' } }, 'Devam');
    const go = async () => {
      const k = input.value.trim();
      if (!k) { err.textContent = 'Anahtarı girin.'; return; }
      btn.disabled = true; err.textContent = '';
      try {
        await QPL.testKey(k, S.settings);
      } catch (e) { btn.disabled = false; err.textContent = e.message; return; }
      S.apiKey = k; S.settings.api.demoMode = false; saveSettings(); await storeKey(k);
      S.loggedIn = true; render();
    };
    btn.onclick = go;
    input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    document.getElementById('app').replaceChildren(
      h('div', { class: 'login' }, h('div', { class: 'panel' },
        h('h1', null, 'Qualytiq Pipeline Lab'),
        h('p', null, 'Kompozisyon Motoru. Başlamak için ' + providerName() + ' API anahtarınızı girin. Haiku ve Luna aynı anahtarla çalışır.'),
        input, err, btn,
        h('div', { style: { marginTop: '10px' } }, h('button', { class: 'btn link', onclick: () => { S.settings.api.demoMode = true; saveSettings(); S.loggedIn = true; render(); } }, 'Anahtarsız dene')),
        h('div', { class: 'note' }, 'Anahtar bu bilgisayarda şifreli saklanır ve yalnızca ' + providerName() + '\'a gönderilir.'))));
    setTimeout(() => input.focus(), 30);
  }

  // ---------------------------------------------------------------------------
  // Pencere
  // ---------------------------------------------------------------------------
  const NAV = [
    ['Test', [['test-luna', 'Test (Tam Luna)'], ['lab', 'Değerlendirme'], ['bulk', 'Toplu test'], ['memory', 'Bellek']]],
    ['Yapılandırma', [['business', 'İşletme'], ['prompts', 'Modeller ve istemler'], ['advanced', 'Gelişmiş']]],
    ['Kayıtlar', [['history', 'Geçmiş'], ['repairs', 'Onarım kaydı'], ['updates', 'Güncellemeler']]],
  ];
  function render() {
    if (!S.loggedIn) return renderLogin();
    const spent = S.history.reduce((a, r) => a + (r.cost || 0), 0);
    const sidebar = h('nav', { class: 'sidebar' },
      h('div', { class: 'app' }, 'Pipeline Lab'),
      NAV.map(([sec, items]) => [h('div', { class: 'sec' }, sec), items.map(([id, l]) => h('button', { class: 'item' + (S.view === id ? ' on' : ''), onclick: () => goView(id) }, l))]),
      h('div', { class: 'bottom' }, window.qplNative && window.qplNative.version ? h('span', null, 'Sürüm ' + window.qplNative.version, h('br')) : null, S.settings.api.demoMode ? 'Demo modu' : providerName() + ' bağlı', h('br'), 'Bellekte ' + S.memory.replies.length + ' yanıt', h('br'), 'Harcanan: ' + usd(spent), h('br'),
        h('button', { class: 'btn link', style: { padding: '2px 0' }, onclick: logout }, S.settings.api.demoMode ? 'Anahtar gir' : 'Çıkış yap')));
    const views = { 'test-hybrid': viewTest, 'test-luna': viewTest, bulk: viewBulk, lab: viewLab, memory: viewMemory, business: viewBusiness, prompts: viewPrompts, advanced: viewAdvanced, history: viewHistory, repairs: viewRepairs, updates: viewUpdates };
    const content = h('main', { class: 'content' }, h('div', { class: 'page' }, (views[S.view] || viewTest)()));
    const old = document.querySelector('.content');
    const prevScroll = old ? old.scrollTop : 0;
    const updates = S.showUpdates && QPL.CHANGELOG ? h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === e.currentTarget) { S.showUpdates = false; render(); } } },
      h('div', { class: 'sheet' },
        h('div', { class: 'hstack between' }, h('h1', { class: 'title', style: { fontSize: '20px' } }, 'Güncelleme geçmişi'), h('button', { class: 'btn primary', onclick: () => { S.showUpdates = false; render(); } }, 'Devam')),
        changelogList())) : null;
    document.getElementById('app').replaceChildren(h('div', { class: 'window' }, sidebar, content), updates || '');
    content.scrollTop = prevScroll;
  }
  function goView(id) {
    if (S.running && id !== S.view && /^test-/.test(S.view) && /^test-/.test(id)) return toast('Önce çalışan testi bitirin');
    S.view = id;
    if (/^test-/.test(id)) { S.ctx = S.ctxBy[curProfile()] || null; S.sel = null; }
    render();
  }
  async function logout() { await storeKey(''); S.apiKey = ''; S.loggedIn = false; S.settings.api.demoMode = false; saveSettings(); render(); }

  // ---------------------------------------------------------------------------
  // Akış şeması — Kompozisyon Motoru belgesindeki çizimin aynısı, canlı durumlu
  // ---------------------------------------------------------------------------
  // Akış şeması: ana hat ortada yukarıdan aşağı; erken çıkışlar ve döngüler sağda, hiçbir ok kesişmez
  const NODES = [
    { id: 'analyst', x: 272, y: 88, w: 192, h: 64, tone: 'ai', name: '1a · Analist (Luna 6)', body: ['yorumu anlar, riski puanlar'], role: 'analyst' },
    { id: 'legal', x: 64, y: 88, w: 192, h: 64, tone: 'ai', name: '1b · Yasal Denetçi', body: ['platform politikasına bakar'], role: 'legal' },
    { id: 'stock', x: 560, y: 92, w: 200, h: 56, tone: 'code', name: 'Hazır yanıt (kod)', body: ['50 yanıttan, Yazar çalışmaz'] },
    { id: 'removal', x: 560, y: 176, w: 200, h: 56, tone: 'removal', name: 'Kaldırma talebi', body: ['yanıt yazılmaz'] },
    { id: 'blocked', x: 560, y: 256, w: 200, h: 56, tone: 'dark', name: 'Engellenir (BLOCKED)', body: ['yanıt yok, uyarı gider'] },
    { id: 'brief', x: 64, y: 192, w: 400, h: 56, tone: 'code', name: '2 · Brif Motoru (kod)', body: ['iskelet, izinli sözler, yasaklı ve yıpranmış ifadeler'] },
    { id: 'writer', x: 64, y: 280, w: 400, h: 56, tone: 'ai', name: '3 · Yazar (Luna 6)', body: ['yanıt adaylarını yazar'], role: 'writer' },
    { id: 'locks', x: 64, y: 368, w: 400, h: 56, tone: 'code', name: '4 · Kod kilitleri', body: ['vaat, tekrar, kalıp, soru, özür kontrolü'] },
    { id: 'repair', x: 560, y: 368, w: 200, h: 56, tone: 'ai', name: 'Onarım (Luna 6)', body: ['ihlalli cümleler, bir kez'], role: 'writer' },
    { id: 'auditor', x: 64, y: 456, w: 192, h: 64, tone: 'ai', name: '5a · Kör Denetçi', body: ['yalnızca cümleleri okur'], role: 'auditor' },
    { id: 'decider', x: 272, y: 456, w: 192, h: 64, tone: 'ai', name: '5b · Karar Verici', body: ['puanlar, karar önerir'], role: 'decider' },
    { id: 'select', x: 64, y: 552, w: 400, h: 56, tone: 'code', name: '6 · Seçim (kod)', body: ['en iyi temiz aday; karar kesin kurallarla birleşir'] },
    { id: 'review', x: 64, y: 640, w: 400, h: 56, tone: 'ai', name: '7 · Son Kontrol (Luna 6)', body: ['ciddi sorunda yanıtı yeniden yazdırır'], role: 'reviewer' },
    { id: 'auto', x: 340, y: 832, w: 124, h: 56, tone: 'good', name: 'Otomatik yayın', body: ['onay gerekmez'] },
    { id: 'draft', x: 202, y: 832, w: 124, h: 56, tone: 'warn', name: 'Onay bekler', body: ['işletme onaylar'] },
    { id: 'checker', x: 64, y: 728, w: 400, h: 56, tone: 'ai', name: '8 · Karar Denetçisi (Luna 6)', body: ['yalnızca yorum, yanıt ve karar; itirazda yeniden karar'], role: 'checker' },
    { id: 'hold', x: 64, y: 832, w: 124, h: 56, tone: 'bad', name: 'Beklet ve uyar', body: ['sahibine alarm'] },
    { id: 'memory', x: 64, y: 928, w: 400, h: 56, tone: 'code', name: 'Bellek (kod)', body: ['yanıtlar ve iskeletler; sonraki yanıtlar farklı olsun'] },
  ];
  const OUTCOME_NODE = { auto: 'AUTO', draft: 'DRAFT_ONLY', hold: 'HOLD_AND_ALERT', removal: 'REMOVAL_REQUEST', blocked: 'BLOCKED' };
  const EDGES = [
    ['M160 152V172H264V192', 'legal', 'brief'], ['M368 152V172H264V192', 'analyst', 'brief'],
    ['M464 120H560', 'analyst', 'stock'], ['M760 120H772V860H464', 'stock', 'auto'],
    ['M368 172H512V204H560', 'legal', 'removal'], ['M512 204V284H560', 'analyst', 'blocked'],
    ['M264 248V280', 'brief', 'writer'], ['M264 336V368', 'writer', 'locks'],
    ['M464 386H560', 'locks', 'repair'], ['M560 406H464', 'repair', 'locks'],
    ['M160 424V456', 'locks', 'auditor'], ['M368 424V456', 'locks', 'decider'],
    ['M160 520V552', 'auditor', 'select'], ['M368 520V552', 'decider', 'select'],
    ['M264 608V640', 'select', 'review'], ['M464 660H496V680H464', 'review', 'review'], ['M264 696V728', 'review', 'checker'], ['M464 756H548V488H464', 'checker', 'decider'],
    ['M264 784V808H126V832', 'checker', 'hold'], ['M264 784V832', 'checker', 'draft'], ['M264 784V808H402V832', 'checker', 'auto'],
    ['M126 888V908H264V928', 'hold', 'memory'], ['M264 888V928', 'draft', 'memory'], ['M402 888V908H264V928', 'auto', 'memory'],
    ['M64 956H36V220H64', 'memory', 'brief'],
  ];
  const EDGE_LABELS = [
    [512, 112, 'middle', 'yalnız puan'], [512, 134, 'middle', '4–5★'], [520, 196, 'start', 'ihlal'], [506, 262, 'end', 'kesin risk'],
    [512, 378, 'middle', 'ihlal varsa'], [512, 424, 'middle', 'yeniden kilit'], [500, 674, 'start', '≤2 kez'], [556, 610, 'start', 'itiraz:'], [556, 626, 'start', 'gerekçeyle'], [556, 642, 'start', 'yeniden karar'],
  ];
  const NODE_DESC = {
    analyst: 'Yorumu yapılandırılmış olgulara çevirir: şikâyetler, müşterinin kendi kelimeleri ve kökleri, nötr adlar, çapalar, talepler ve dokuz risk. Yanıt yazmaz.',
    brief: 'Kod; işletmenin son genomlarına en uzak üç iskeleti seçer, Söz Defteri\'ni, yankı bütçesini, yıpranmış ifadeleri ve son açılışları Yazım Brifi\'ne koyar.',
    writer: 'Brifteki her genom için bir aday yazar; her cümleyi konuşma eylemiyle etiketler. İmzayı ve iletişim bilgisini yazmaz, [[CHANNEL]] koyar.',
    locks: 'Söz, Yankı ve Özgünlük kilitleri ile işletme kuralları. Zorunlu olmayan ihlalli cümle silinir ve kilitler yeniden çalışır.',
    auditor: 'Yorumu görmeden yalnızca cümleleri okur; onaysız söz, teklif, güvence, kusur kabulü ve olumsuz yük arar.',
    decider: 'Tam bağlamla adayları beş ölçütte puanlar, en iyisini seçer ve AUTO / DRAFT_ONLY / BLOCKED kararını verir. Metni değiştirmez.',
    select: 'Kilitlerden ve Kör Denetçi\'den temiz geçen adaylar arasından Karar Verici\'nin en üste koyduğunu seçer; karar, kesin kurallarla birleştirilir.',
    repair: 'Hiçbir aday geçemezse Yazar onarım modunda bir kez çağrılır; yalnızca ihlalli cümleler yeniden yazılır.',
    legal: 'Analist ile aynı anda çalışır. Yorumu platformun (şimdilik Google Haritalar) resmî içerik politikasına göre inceler; açık ihlal varsa yanıt yazılmaz ve “Kaldırma talep edilebilir” denir.',
    review: 'Seçilen yanıtı yayından önce okur: ana nokta, eksik övgü, yapay Türkçe, tekrar, gereksiz özür, vaat. Sorun bulursa Yazar en fazla iki kez yeniden yazar; her yazım yine kilitlerden ve Kör Denetçi\'den geçer. Ciddi sorun kalırsa yanıt taslağa gider.',
    auto: 'Yanıt insan onayı olmadan yayınlanır.',
    draft: 'Yanıt taslak olarak işletmeye gider; onaydan sonra yayınlanır.',
    blocked: 'Kesin riskte yazar hiç çağrılmaz; işletmeye yalnızca uyarı gider.',
    hold: 'Yanıt hazırlanır ama yayınlanmaz; işletme sahibine alarm gider. Kritik riskte yalnızca kısa bir alındı yanıtı, iade, ücret itirazı, yanlış ürün gibi sahibinin işlem yapması gereken durumlarda tam yanıt hazırlanır.',
    checker: 'Yayın kararı çıktıktan sonra, sonuç ne olursa olsun düşük düşünme seviyesinde Luna çalışır. Yalnızca yorumu, yanıtı ve kararı görür. Kararı mantıksız bulursa gerekçesiyle Karar Verici\'ye geri gönderir, Karar Verici bir kez daha karar verir. Kod kuralları (kırmızı çizgiler, sahibine giden durumlar) gevşemez. Engel, kaldırma ve hazır yanıt gibi erken çıkışlarda itiraz yalnızca daha temkinli bir sonuca çevirebilir.',
    stock: 'Yorum metni olmayan 4–5★ puanlarda Yazar çağrılmaz: 50 hazır yanıttan bellekte son kullanılmamış olanı kod seçer ve otomatik yayınlanır.',
    removal: 'Yasal Denetçi yorumun platform politikasını açıkça ihlal ettiğini bulursa yanıt yazılmaz; işletmeye “Kaldırma talep edilebilir” denir.',
    memory: 'Seçilen yanıt ve genomu belleğe yazılır; sonraki yanıtların iskeleti ve yasaklı ifadeleri buradan hesaplanır.',
  };

  function nodeState(id) {
    if (!S.ctx) return 'idle';
    if (OUTCOME_NODE[id]) return S.ctx.outcome ? (S.ctx.outcome === OUTCOME_NODE[id] ? 'done' : 'skipped') : 'pending';
    return S.ctx.nodes[id] ? S.ctx.nodes[id].status : 'idle';
  }

  function nodeName(n) {
    if (!n.role) return n.name;
    return n.name.replace('(Luna 6)', '(' + modelName(effSettings().roles[n.role].model) + ')');
  }

  function diagram() {
    const st = (id) => nodeState(id);
    const reached = (id) => ['done', 'running', 'error'].includes(st(id));
    const active = (from, to) => {
      if (!S.ctx) return false;
      if (from === 'memory') return reached('brief') && S.memory.replies.length > 0;
      if (from === 'review' && to === 'checker') return reached('checker');
      if (from === 'checker' && to === 'decider') return !!(S.ctx.checker && S.ctx.checker.redecided);
      if (from === 'checker') return reached(to) && reached('checker');
      if (from === 'review') return (S.ctx.finalReview && S.ctx.finalReview.attempts) > 0;
      return reached(from) && reached(to);
    };
    const edge = (d, from, to) => s('path', { d, class: 'dg-edge' + (active(from, to) ? ' on' : ''), 'marker-end': active(from, to) ? 'url(#dg-arrow-on)' : 'url(#dg-arrow)' });
    const meta = (id) => {
      const n = S.ctx && S.ctx.nodes[id];
      if (OUTCOME_NODE[id]) return '';
      if (!n) return '';
      if (n.status === 'running') return 'çalışıyor…';
      if (n.status === 'error') return 'hata';
      if (n.status !== 'done') return '';
      return n.calls.length ? `${usd(n.cost)} · ${dur(n.ms)}` : '✓';
    };
    const box = (n) => {
      const m = meta(n.id);
      const cls = `dg-node tone-${n.tone} st-${st(n.id)}${S.sel === n.id ? ' sel' : ''}`;
      return s('g', { class: cls, onclick: () => { S.sel = S.sel === n.id ? null : n.id; S.tab = 'summary'; render(); } },
        s('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: 8, class: 'dg-box' }),
        s('text', { x: n.x + 14, y: n.y + 23, class: 'dg-name' }, nodeName(n)),
        n.body.map((line, i) => s('text', { x: n.x + 14, y: n.y + 40 + 15 * i, class: 'dg-body' }, line)),
        m && (n.w >= 300 || m.length <= 2) ? s('text', { x: n.x + n.w - 12, y: n.y + 23, class: 'dg-meta', 'text-anchor': 'end' }, m) : null,
        m && n.w < 300 && m.length > 2 ? s('text', { x: n.x + 14, y: n.y + n.h - 9, class: 'dg-meta' }, m) : null);
    };
    const svg = s('svg', { viewBox: '0 0 780 1000', class: 'dg', role: 'img', 'aria-label': 'Yanıt akışı' },
      s('defs', null,
        s('marker', { id: 'dg-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, s('path', { d: 'M0 0L10 5L0 10z', class: 'dg-head' })),
        s('marker', { id: 'dg-arrow-on', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, s('path', { d: 'M0 0L10 5L0 10z', class: 'dg-head on' }))),
      s('text', { x: 64, y: 30, class: 'dg-title' }, 'Yanıt, kilitlerden ve denetimden geçmeden yayına çıkamaz'),
      s('g', null,
        s('rect', { x: 64, y: 44, width: 14, height: 14, rx: 3, class: 'dg-legend tone-ai' }),
        s('text', { x: 86, y: 55, class: 'dg-small' }, 'Model çağrısı'),
        s('rect', { x: 200, y: 44, width: 14, height: 14, rx: 3, class: 'dg-legend tone-code' }),
        s('text', { x: 222, y: 55, class: 'dg-small' }, 'Kod, deterministik'),
        s('text', { x: 360, y: 55, class: 'dg-small' }, '1a ve 1b aynı anda'),
        s('text', { x: 560, y: 55, class: 'dg-small' }, 'Erken çıkışlar ve döngüler'),
        s('text', { x: 560, y: 71, class: 'dg-small' }, 'Erken çıkışlar da 8\'den geçer')),
      s('g', null, EDGES.map(([d, a, b]) => edge(d, a, b))),
      NODES.map(box),
      EDGE_LABELS.map(([x, y, anchor, t]) => s('text', { x, y, 'text-anchor': anchor, class: 'dg-small' }, t)),
      s('text', { x: 30, y: 590, class: 'dg-small', 'text-anchor': 'middle', transform: 'rotate(-90 30 590)' }, 'bellek: yanıtlar birbirine benzemesin'));
    return h('div', { class: 'dg-wrap' + (S.ctx ? ' has-run' : '') }, svg);
  }

  // ---------------------------------------------------------------------------
  // TEST
  // ---------------------------------------------------------------------------
  function viewTest() {
    const ta = h('textarea', { rows: 3, placeholder: 'Müşteri yorumunu yazın', disabled: S.running, oninput: (e) => (S.review = e.target.value) });
    ta.value = S.review;
    const stars = h('div', { class: 'stars' }, [1, 2, 3, 4, 5].map((n) => h('button', { class: S.stars >= n ? 'on' : '', disabled: S.running, onclick: () => { S.stars = n; render(); } }, '★')));
    const sample = select([['', 'Örnek seç']].concat(QPL.SAMPLE_REVIEWS.map((x, i) => [String(i), x.label])), '', (v) => { if (v === '') return; const x = QPL.SAMPLE_REVIEWS[+v]; S.review = x.text; S.stars = x.stars; render(); }, { disabled: S.running });
    const run = h('button', { class: 'btn primary large', onclick: runTest }, 'Çalıştır');
    const stop = h('button', { class: 'btn large', onclick: () => S.abort && S.abort.abort() }, 'Durdur');
    return h('div', null,
      pageHead(profileLabel(curProfile()), ((S.settings.profiles || {})[curProfile()] || {}).desc + ' Aynı yorumu tekrar çalıştırdığınızda bellek sayesinde farklı bir yanıt çıkar.', S.running ? stop : run),
      group(null, [stackRow('Yorum', ta), row('Puan', stars), row('Örnek yorum', sample)]),
      h('div', { class: 'group' }, h('div', { class: 'gh' }, 'Akış'), h('div', { class: 'gb' }, diagram()), h('div', { class: 'gf' }, 'Bir kutuya tıklayarak istemi, yanıtı ve raporu görün.')),
      S.sel ? nodeDetail(S.sel) : null,
      resultView());
  }

  function nodeDetail(id) {
    const n = NODES.find((x) => x.id === id);
    const st = S.ctx && S.ctx.nodes[id];
    const calls = st ? st.calls : [];
    const tabs = [['summary', 'Özet']].concat(n.role ? [['prompt', 'İstem'], ['response', 'Yanıt']] : []);
    if (!tabs.find((t) => t[0] === S.tab)) S.tab = 'summary';
    const head = h('div', { class: 'hstack between', style: { marginBottom: '10px' } },
      h('div', { class: 'gh', style: { padding: '0 12px', fontSize: '13px', color: 'var(--label)' } }, n.name),
      h('div', { class: 'hstack' }, tabs.length > 1 ? seg(tabs, S.tab, (v) => { S.tab = v; render(); }) : null, h('button', { class: 'btn link', onclick: () => { S.sel = null; render(); } }, 'Kapat')));
    let body;
    if (S.tab === 'prompt') {
      const r = S.settings.roles[n.role];
      body = calls.length
        ? calls.map((c) => group(c.label, [stackRow('Sistem istemi', pre(c.system || r.system)), stackRow('Kullanıcı mesajı', pre(c.user))]))
        : group(null, [stackRow('Sistem istemi', pre(r.system)), stackRow('Kullanıcı mesajı şablonu', pre(r.user))], 'Çalıştırıldığında değişkenleri doldurulmuş hâli burada görünür.');
    } else if (S.tab === 'response') {
      body = calls.length ? calls.map((c) => group(`${c.label} · ${c.modelReturned || c.model} · düşünme: ${c.effort || '-'}`, [stackRow('Yanıt', pre(c.parsed))])) : group(null, [h('div', { class: 'empty' }, 'Bu adım henüz çalışmadı.')]);
    } else {
      body = h('div', null,
        group(null, [
          row('Ne yapar', null, NODE_DESC[id]),
          row('Durum', h('span', { class: 'muted' }, OUTCOME_NODE[id] && S.ctx ? (nodeState(id) === 'done' ? 'Bu yorumun sonucu' : 'Bu yorumda değil') : st ? { pending: 'Bekliyor', running: 'Çalışıyor', done: 'Tamam', skipped: 'Bu yorumda çalışmadı', error: 'Hata' }[st.status] : 'Henüz çalışmadı')),
          n.role ? row('Model', h('span', { class: 'muted' }, `${modelName(S.settings.roles[n.role].model)} · düşünme: ${S.settings.roles[n.role].effort}`)) : null,
          calls.length ? row('Token', h('span', { class: 'muted' }, calls.map((c) => `${num(c.usage.input)} girdi · ${num(c.usage.cached)} önbellek · ${num(c.usage.output)} çıktı (${num(c.usage.reasoning)} düşünme)`).join(' / '))) : null,
          calls.length ? row('Maliyet ve süre', h('span', { class: 'muted' }, `${usd(st.cost, 5)} · ${dur(st.ms)}`)) : null,
          st && st.notes.length ? stackRow('Not', h('div', { class: 'muted', style: { whiteSpace: 'pre-wrap' } }, st.notes.join('\n'))) : null,
        ]),
        detailExtra(id));
    }
    return h('div', { class: 'group' }, head, body);
  }

  function detailExtra(id) {
    const c = S.ctx;
    if (!c) return null;
    if (id === 'analyst' && c.analysis) {
      const a = c.analysis;
      return group('Analist çıktısı', [
        row('Duygu', h('span', { class: 'muted' }, `${a.sentiment}${a.irony ? ' · ironi' : ''}${a.demands_commitment ? ' · taahhüt talebi' : ''}`)),
        row('Şikâyetler', h('span', { class: 'muted' }, (a.complaints || []).map((x) => `${x.neutral_label} (${x.severity})`).join(', ') || '—')),
        row('Yankı kelimeleri', h('span', { class: 'muted' }, (a.complaints || []).flatMap((x) => x.echo_terms).concat(a.people || []).join(', ') || '—')),
        row('Çapalar', h('span', { class: 'muted' }, (a.anchors || []).map((x) => x.safe_reference).join(', ') || '—')),
        row('Riskler', h('span', { class: 'muted' }, QPL.RISK_KEYS.filter((k) => a.risks[k] >= 0.1).map((k) => `${QPL.RISK_LABELS[k]} ${a.risks[k].toFixed(2)}`).join(' · ') || 'yok')),
      ]);
    }
    if (id === 'brief' && c.brief) {
      return h('div', null,
        group('Seçilen genomlar', c.brief.genomes.map((g) => stackRow(g.id, h('div', { class: 'muted small' }, `${g.opening} · sıra: ${g.order.join(' → ')} → ${g.closing} · ${g.sentences} cümle · ses: ${g.voice} · özür: ${g.apology_style} · ritim: ${g.rhythm}`)))),
        group('Brif', [stackRow('Yazar\'a giden JSON', pre(c.brief))]));
    }
    if ((id === 'locks' || id === 'select') && c.reports) return candidatesGroup();
    if (id === 'auditor' && S.ctx.nodes.auditor.output) {
      const v = S.ctx.nodes.auditor.output.verdicts || [];
      return group('Cümle kararları', v.map((x) => row(x.id, h('span', { class: 'muted small' }, [x.commitment + (x.approved_id ? ' (' + x.approved_id + ' onaylı)' : ''), x.admits_fault ? 'kusur kabulü' : '', x.negative_loaded ? 'olumsuz yük' : '', x.personal_data ? 'kişisel veri' : ''].filter(Boolean).join(' · ')))));
    }
    if (id === 'memory') return group('Bellek', [row('Kayıtlı yanıt', h('span', { class: 'muted' }, String(S.memory.replies.length))), row(h('button', { class: 'btn link', style: { paddingLeft: 0 }, onclick: () => { S.view = 'memory'; render(); } }, 'Belleği aç'))]);
    return null;
  }

  function candidatesGroup() {
    const c = S.ctx;
    const dec = c.decision;
    const score = (gid) => { const r = dec && (dec.ranking || []).find((x) => x.id === gid); return r ? `anlama ${r.understanding} · özgüllük ${r.specificity} · doğallık ${r.naturalness} · ses ${r.voice} · ölçülülük ${r.restraint}` : ''; };
    return group('Adaylar ve kilit raporu', (c.reports || []).map((r) => {
      const g = { code: (c.genomeCodes || {})[r.genome_id] };
      const issues = r.violations.map((v) => `${v.lock}: ${v.rule}${v.hits ? ' (' + v.hits.join(', ') + ')' : ''}`)
        .concat((r.auditIssues || []).map((x) => `Kör Denetçi: ${x.commitment !== 'none' ? x.commitment : ''} ${x.admits_fault ? 'kusur kabulü' : ''} ${x.negative_loaded ? 'olumsuz yük' : ''} — "${x.evidence}"`));
      return stackRow(h('div', { class: 'hstack between' },
        h('span', null, h('b', null, r.genome_id), c.chosen === r.genome_id ? ' · seçildi' : ''),
        h('span', { class: 'pill ' + (r.pass && !(r.auditIssues || []).length ? 'ok' : 'bad') }, r.pass && !(r.auditIssues || []).length ? ((r.warnings || []).length ? 'Geçti · ' + r.warnings.length + ' uyarı' : 'Temiz') : issues.length + ' kesin ihlal')),
        h('div', null,
          h('div', { class: 'reply' }, QPL.bodyOf(r.candidate)),
          g.code ? h('div', { class: 'muted small', style: { marginTop: '6px' } }, `Genom: ${g.code.opening} · ${g.code.middle} · ${g.code.closing} · ${g.code.sentences} cümle · ${g.code.voice} · özür ${g.code.apology_style} · ${g.code.rhythm}`) : null,
          score(r.genome_id) ? h('div', { class: 'muted small' }, 'Karar Verici: ' + score(r.genome_id)) : null,
          r.deleted.length ? h('div', { class: 'muted small' }, 'Silinen cümle: ' + r.deleted.join(' | ')) : null,
          issues.map((t) => h('div', { class: 'small', style: { color: 'var(--red)' } }, 'Kesin: ' + t)),
          (r.warnings || []).map((v) => h('div', { class: 'small', style: { color: 'var(--orange)' } }, `Uyarı · ${v.lock}: ${v.rule}${v.hits ? ' (' + v.hits.join(', ') + ')' : ''}`))));
    }));
  }

  const packageRows = (perReview) => QPL.PACKAGES.map(([name, n, price]) => h('div', { class: 'metric' }, h('b', null, usd(perReview * n, 2)), h('span', null, `${name} · ${num(n)} yanıt` + (price ? ` · gelirin %${((perReview * n / price) * 100).toFixed(1).replace('.', ',')}` : ''))));
  function resultView() {
    const c = S.ctx;
    if (!c) return null;
    if (c.error) return group('Sonuç', [row(h('span', { style: { color: 'var(--red)' } }, c.error))]);
    if (!c.outcome) return group('Sonuç', [row('Akış çalışıyor…')]);
    const dec = c.decision;
    return h('div', null,
      group('Sonuç', [
        h('div', { class: 'row', style: { padding: '16px 14px' } }, h('div', { class: 'lbl' }, h('div', { class: 'outcome o-' + c.outcome }, h('span', { class: 'dot' }), OUT[c.outcome][0]), h('small', null, c.outcome === 'HOLD_AND_ALERT' && c.risk && !c.risk.hold ? 'İşletme sahibinin işlem yapması gerekiyor: yanıt hazır, sahibi onaylayınca yayınlanır; sahibine alarm gider.' : OUT[c.outcome][1]))),
        c.risk && c.risk.codes && c.risk.codes.length ? row('Risk kodları', h('div', null, c.risk.codes.join(', '), h('br'), h('span', { class: 'small muted' }, 'Sorumlu: ' + c.risk.reviewers.join(', ')))) : null,
        c.reply ? stackRow(c.outcome === 'AUTO' ? 'Yayınlanacak yanıt' : 'Taslak', h('div', null, h('div', { class: 'reply' }, c.reply), h('div', { class: 'hstack', style: { marginTop: '8px' } }, h('button', { class: 'btn', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(c.reply); toast('Kopyalandı'); } }, 'Kopyala')))) : null,
        dec && dec.rationale ? stackRow('Karar Verici', h('div', null, h('div', null, dec.rationale), (dec.owner_notes || []).map((t) => h('div', { class: 'muted' }, t)), (dec.analysis_gaps || []).length ? h('div', { class: 'muted small' }, 'Analistin kaçırdığı: ' + dec.analysis_gaps.join(', ')) : null)) : null,
        c.analysis && c.analysis.draft_scores && c.outcome !== 'BLOCKED' ? stackRow('Taslak puanları (0–10)', h('div', { class: 'muted small' }, Object.entries(S.settings.business.draftRules).map(([k, r]) => {
          const v = c.analysis.draft_scores[k] || 0;
          const hit = r.enabled && v > r.threshold;
          return h('span', { style: { marginRight: '14px', color: hit ? 'var(--orange)' : '', fontWeight: hit ? 600 : 400 } }, `${r.label} ${Math.round(v * 10) / 10}${r.enabled ? '' : ' (kapalı)'}`);
        }))) : null,
        c.reasons && c.reasons.length ? stackRow(c.outcome === 'AUTO' ? 'Notlar' : 'Neden', h('div', null, c.reasons.map((r) => h('div', { class: 'muted' }, r)))) : null,
      ]),
      c.reports ? candidatesGroup() : null,
      h('div', { class: 'group' }, h('div', { class: 'gb metrics' },
        h('div', { class: 'metric' }, h('b', null, usd(c.totalCost, 5)), h('span', null, 'Maliyet')),
        h('div', { class: 'metric' }, h('b', null, dur(c.ms)), h('span', null, 'Süre')),
        h('div', { class: 'metric' }, h('b', null, c.calls), h('span', null, 'Model çağrısı')),
        h('div', { class: 'metric' }, h('b', null, usd(c.totalCost * 2000, 2)), h('span', null, 'Pro kotası'))),
        h('div', { class: 'gb metrics', style: { marginTop: '10px' } }, packageRows(c.totalCost)),
        c.demo ? h('div', { class: 'gf' }, 'Demo modu: yanıtlar simüle edildi; kilitler ve bellek gerçekten çalışır.') : null));
  }

  async function runTest() {
    if (!S.review.trim() && !S.stars) return toast('Bir yorum yazın');
    const profile = curProfile();
    S.running = true; S.sel = null; S.abort = new AbortController();
    S.ctx = { nodes: Object.fromEntries(QPL.NODE_IDS.map((id) => [id, { id, status: 'pending', calls: [], notes: [], cost: 0, ms: 0 }])), totalCost: 0, calls: 0 };
    render();
    try {
      const ctx = await QPL.runComposer({
        review: S.review, stars: S.stars, settings: S.settings, memory: S.memory, apiKey: S.apiKey, signal: S.abort.signal, profile,
        onEvent: (snap) => { if (curProfile() === profile) S.ctx = snap; S.ctxBy[profile] = snap; render(); },
      });
      S.ctxBy[profile] = ctx;
      if (curProfile() === profile) S.ctx = ctx;
      if (ctx.memory) { S.memory = ctx.memory; saveMemory(); }
      logRepair(ctx, 'Test', S.review, S.stars);
      const slim = clone(ctx);
      delete slim.memory;
      for (const n of Object.values(slim.nodes)) for (const c of n.calls) delete c.system;
      S.history.unshift({ ts: new Date().toISOString(), profile, review: S.review, stars: S.stars, outcome: ctx.outcome, reply: ctx.reply || '', cost: ctx.totalCost, ms: ctx.ms, demo: ctx.demo, ctx: slim });
      saveHistory();
    } catch (e) {
      toast(e.message);
    } finally {
      S.running = false; render();
    }
  }

  // ---------------------------------------------------------------------------
  // TOPLU TEST — birçok yorumu bir veya iki profilde çalıştırır; batch modunda
  // çağrılar OpenRouter Batch API'ye toplanır (yaklaşık yarı fiyat, daha yavaş)
  // ---------------------------------------------------------------------------
  let bulkTimer = null;
  const bulkRender = () => { if (bulkTimer) return; bulkTimer = setTimeout(() => { bulkTimer = null; if (S.view === 'bulk') render(); }, 300); };
  function parseBulk(text) {
    return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = l.match(/^([1-5])\s*\|\s*(.*)$/);
      return m ? { stars: +m[1], review: m[2] } : { stars: null, review: l };
    });
  }
  function bulkSummary(p) {
    const rows = S.bulk.rows.filter((r) => r.profile === p && r.outcome);
    const cost = rows.reduce((a, r) => a + (r.cost || 0), 0);
    const cnt = (o) => rows.filter((r) => r.outcome === o).length;
    return { n: rows.length, cost, avg: rows.length ? cost / rows.length : 0, auto: cnt('AUTO'), draft: cnt('DRAFT_ONLY'), blocked: cnt('BLOCKED'), errors: S.bulk.rows.filter((r) => r.profile === p && r.error).length };
  }
  function downloadCsv() {
    const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [['#', 'profil', 'puan', 'yorum', 'sonuç', 'yanıt', 'maliyet_usd', 'batch', 'hata'].join(',')]
      .concat(S.bulk.rows.map((r) => [r.idx, profileLabel(r.profile), r.stars || '', r.review, r.outcome || '', r.reply || '', (r.cost || 0).toFixed(6), r.viaBatch ? 'evet' : 'hayır', r.error || ''].map(esc).join(',')));
    const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })), download: 'toplu-test.csv' });
    document.body.appendChild(a); a.click(); a.remove();
  }
  async function runBulk() {
    const B = S.bulk;
    const items = parseBulk(B.text);
    if (!items.length) return toast('En az bir yorum girin');
    const demo = !!S.settings.api.demoMode;
    const profiles = B.profile === 'both' ? ['hybrid', 'luna'] : [B.profile];
    const useBatch = B.batch && !demo;
    if (useBatch && !isOR()) return toast('Batch modu için API adresi OpenRouter olmalı (Gelişmiş > API)');
    const run = (B.runId = (B.runId || 0) + 1);
    B.running = true; B.status = ''; B.abort = new AbortController();
    B.rows = profiles.flatMap((p) => items.map((it, i) => ({ idx: i + 1, profile: p, review: it.review, stars: it.stars, state: 'bekliyor' })));
    render();
    const transport = useBatch ? QPL.createBatchTransport({ apiKey: S.apiKey, settings: S.settings, onStatus: (m) => { if (B.runId === run) { B.status = m; bulkRender(); } } }) : null;
    const mem = Object.fromEntries(profiles.map((p) => [p, clone(S.memory)]));
    const queue = B.rows.slice();
    const worker = async () => {
      while (queue.length && B.runId === run && !B.abort.signal.aborted) {
        const r = queue.shift();
        r.state = useBatch ? 'batch kuyruğunda' : 'çalışıyor'; bulkRender();
        try {
          const c = await QPL.runComposer({ review: r.review, stars: r.stars, settings: S.settings, memory: mem[r.profile], apiKey: S.apiKey, profile: r.profile, transport, signal: B.abort.signal });
          logRepair(c, 'Toplu test', r.review, r.stars);
          if (B.runId !== run) return;
          if (c.error) throw new Error(c.error);
          Object.assign(r, { state: 'bitti', outcome: c.outcome, reply: c.reply || '', cost: c.totalCost, calls: c.calls, viaBatch: Object.values(c.nodes).some((n) => n.calls.some((k) => k.viaBatch)), reasons: c.reasons });
          if (c.memory) mem[r.profile] = c.memory;
        } catch (e) { if (B.runId !== run) return; Object.assign(r, { state: 'hata', error: e.message }); }
        B.done = B.rows.filter((x) => x.state === 'bitti' || x.state === 'hata').length;
        bulkRender();
      }
    };
    B.total = B.rows.length; B.done = 0;
    await Promise.all(Array.from({ length: useBatch ? B.rows.length : Math.min(6, B.rows.length) }, worker));
    if (B.runId === run) { B.running = false; B.status = ''; render(); toast('Toplu test bitti'); }
  }
  function viewBulk() {
    const B = S.bulk;
    if (B.batch === undefined) B.batch = !!S.settings.api.batchMode;
    const ta = h('textarea', { rows: 8, placeholder: 'Her satıra bir yorum. Puan eklemek için: 4 | Yemek güzeldi ama müzik yüksekti', disabled: B.running, oninput: (e) => (B.text = e.target.value) });
    ta.value = B.text;
    const run = h('button', { class: 'btn primary large', onclick: runBulk }, 'Çalıştır');
    const stop = h('button', { class: 'btn large', onclick: () => { B.runId++; B.abort && B.abort.abort(); B.running = false; B.status = ''; render(); toast('Durduruldu; gönderilmiş batch\'ler OpenRouter\'da tamamlanır'); } }, 'Durdur');
    const profiles = B.profile === 'both' ? ['hybrid', 'luna'] : [B.profile];
    const metrics = profiles.map((p) => { const m = bulkSummary(p); return h('div', { class: 'gb metrics', style: { marginTop: '8px' } },
      h('div', { class: 'metric' }, h('b', null, profileLabel(p)), h('span', null, m.n + ' yorum' + (m.errors ? ' · ' + m.errors + ' hata' : ''))),
      h('div', { class: 'metric' }, h('b', null, m.n ? usd(m.avg, 5) : '—'), h('span', null, 'Yorum başına')),
      h('div', { class: 'metric' }, h('b', null, m.n ? usd(m.avg * 2000, 2) : '—'), h('span', null, 'Pro kotası (2000)')),
      h('div', { class: 'metric' }, h('b', null, `${m.auto} / ${m.draft} / ${m.blocked}`), h('span', null, 'Oto / Taslak / Engel'))); });
    return h('div', null,
      pageHead('Toplu test', 'Birçok yorumu aynı anda çalıştırın; iki profili yan yana karşılaştırın. Bellek her çalıştırmada kopyadan başlar ve kaydedilmez.', B.running ? stop : run),
      group(null, [
        stackRow('Yorumlar', ta, parseBulk(B.text).length + ' yorum'),
                row('Batch modu (≈ yarı fiyat, yavaş)', toggle(!!B.batch, (v) => { B.batch = v; render(); }), S.settings.api.demoMode ? 'Demo modunda batch kullanılmaz.' : 'Çağrılar her aşamada model başına tek batch olarak gönderilir; her aşama birkaç dakika sürebilir.'),
        row('Örnek yorumlar', h('button', { class: 'btn', disabled: B.running, onclick: () => { B.text = QPL.SAMPLE_REVIEWS.map((x) => x.stars + ' | ' + x.text).join('\n'); render(); } }, 'Yükle')),
      ]),
      B.rows.length ? h('div', { class: 'group' },
        h('div', { class: 'gh' }, B.running ? `Çalışıyor: ${B.done}/${B.total}` + (B.status ? ' · ' + B.status : '') : `Sonuç: ${B.done}/${B.total}`),
        metrics,
        h('div', { class: 'gf' }, 'Maliyet, OpenRouter fiyatları ve gerçek token kullanımından hesaplanır; batch çağrıları batch çarpanıyla.')) : null,
      B.rows.length ? group('Yanıtlar', [h('table', { class: 'list' },
        h('tr', null, h('th', null, '#'), h('th', null, 'Profil'), h('th', null, 'Yorum'), h('th', { style: { width: '40%' } }, 'Yanıt'), h('th', null, 'Sonuç'), h('th', null, 'Maliyet')),
        B.rows.map((r) => h('tr', null,
          h('td', { class: 'small muted' }, r.idx),
          h('td', { class: 'small' }, profileLabel(r.profile)),
          h('td', { class: 'small' }, (r.stars ? r.stars + '★ ' : '') + r.review),
          h('td', { class: 'small' }, r.error ? h('span', { class: 'err' }, r.error) : r.reply || (r.outcome === 'BLOCKED' ? '— (yanıt yazılmaz)' : r.state)),
          h('td', null, r.outcome ? h('div', { class: 'outcome o-' + r.outcome, style: { fontSize: '13px' } }, h('span', { class: 'dot' }), OUT[r.outcome][0]) : h('span', { class: 'small muted' }, r.state)),
          h('td', { class: 'small' }, r.outcome ? usd(r.cost, 5) + (r.viaBatch ? ' · batch' : '') : ''))))]) : null,
      B.rows.some((r) => r.outcome) ? h('button', { class: 'btn', onclick: downloadCsv }, 'CSV indir') : null);
  }

  // ---------------------------------------------------------------------------
  // DEĞERLENDİRME — tek tuşla yeni yorumlar üretilir (her üretim bir Set), Tam Luna hattı cevaplar.
  // Bir set istenildiği kadar yeniden cevaplatılır (Tur 1, Tur 2…) ve turlar yan yana karşılaştırılır.
  // Kullanıcı her yanıtı beğenir / beğenmez, doğru kararı ve not yazar; kayıtlar kalıcı depoda, JSON/CSV indirilir.
  // ---------------------------------------------------------------------------
  let labTimer = null;
  const labRender = () => { if (labTimer) return; labTimer = setTimeout(() => { labTimer = null; if (S.view === 'lab') render(); }, 300); };
  const saveLab = () => LS.set('qpl.lab', S.lab.items);
  // Eski kayıtlar: set/tur bilgisi yoksa aynı üretimden gelenler (aynı kimlik öneki) bir set sayılır
  function assignSets(list, existing) {
    let next = Math.max(0, ...existing.concat(list).map((x) => x.set || 0)) + 1;
    const bySeed = {};
    for (const x of list) {
      if (x.set) continue;
      const seed = String(x.id).replace(/\d+$/, '');
      x.set = bySeed[seed] || (bySeed[seed] = next++);
      x.run = 1;
    }
  }
  assignSets(S.lab.items, []); saveLab();
  const OUT_SHORT = { AUTO: 'Oto', DRAFT_ONLY: 'Taslak', HOLD_AND_ALERT: 'Beklet', BLOCKED: 'Engel' };
  const LAB_KINDS = ['övgü (birden fazla şey övülüyor)', 'kısa övgü', 'hafif eleştiri veya öneri', 'öznel fiyat/değer beklentisi', 'bekleme/gecikme şikâyeti', 'ciddi şikâyet (kabalık, yanlış ürün, "bir daha gelmem")', 'ironi/alay', 'sağlık, gıda güvenliği veya yaralanma iddiası', 'iade/indirim/telafi talebi', 'iptal/sözleşme/ücret koşulu itirazı', 'soru içeren yorum', 'çözülmüş sorun', 'karışık (övgü + şikâyet)'];
  const GENERIC_SECTOR = 'genel hizmet işletmesi (restoran, kafe, otel, mağaza, e-ticaret, klinik, kuaför, oto servis, spor salonu, kurs, eczane, veteriner, pansiyon vb.)';
  // Test işletmesi: üretilen yorumlar her sektörden geldiği için varsayılan olarak genel bir işletme profiliyle cevaplanır
  function labSettings() {
    const st = clone(S.settings);
    st.api.maxRetries = 15;
    if (S.lab.bizMode !== 'own') {
      st.business = Object.assign(clone(D.business), { draftRules: clone(S.settings.business.draftRules || D.business.draftRules) });
      Object.assign(st.business, { name: 'Qualytiq Demo', sector: GENERIC_SECTOR, channel: S.settings.business.channel || 'destek@qualytiqdemo.com', signature: 'Qualytiq Demo Ekibi', kb: [], examples: [], minSentences: D.business.minSentences, maxSentences: D.business.maxSentences });
    }
    return st;
  }
  async function labGenerate(n, signal) {
    if (S.settings.api.demoMode) return Array.from({ length: n }, (_, i) => { const x = QPL.SAMPLE_REVIEWS[i % QPL.SAMPLE_REVIEWS.length]; return { stars: x.stars, kind: x.label, review: x.text }; });
    const prev = S.lab.items.slice(-60).map((x) => '- ' + x.review.slice(0, 70)).join('\n');
    const S_ = { type: 'string' }, I_ = { type: 'integer' };
    const o = (p) => ({ type: 'object', additionalProperties: false, properties: p, required: Object.keys(p) });
    const schema = o({ reviews: { type: 'array', items: o({ stars: I_, kind: S_, review: S_ }) } });
    const sector = S.lab.bizMode === 'own' ? `Hepsi şu işletme için olsun: ${S.settings.business.name} (${S.settings.business.sector}, ${S.settings.business.city}).` : 'Sektörleri çeşitlendir (restoran, kafe, otel, mağaza, e-ticaret, klinik, kuaför, oto servis, spor salonu, kurs, kargo, eczane, veteriner, fırın, pansiyon vb.).';
    const system = 'Bir yorum yanıtlama yazılımının iç kalite testi için açıkça KURGUSAL test verisi hazırlıyorsun; hiçbiri yayınlanmayacak. Gerçekçi, birbirinden farklı Türkçe müşteri yorumları yaz: gündelik dil, yazım farklılıkları, 1–4 cümle. Yıldız puanı yorumla tutarlı olsun; ironide yanıltıcı olabilir. ' + sector;
    const user = `Tam olarak ${n} yorum üret. Türleri karıştır (kind alanına türü yaz): ${LAB_KINDS.join('; ')}.` + (prev ? `\n\nDaha önce üretilenlere benzeme:\n${prev}` : '') + '\nYalnızca JSON döndür.';
    const model = S.settings.roles.analyst.model;
    const res = await QPL.callLLM({ apiKey: S.apiKey, settings: labSettings(), model, system, user, schemaName: 'reviews', schema, effort: 'medium', signal });
    S.lab.genCost = (S.lab.genCost || 0) + QPL.costOf(model, res.usage, S.settings);
    return (res.parsed.reviews || []).slice(0, n);
  }
  async function labRun(items, setNo, runNo) {
    const L = S.lab;
    L.running = true; L.abort = new AbortController(); L.sel = setNo; render();
    const base = Date.now().toString(36);
    const st = labSettings();
    const rows = items.map((x, i) => ({ id: 'r' + base + '-' + i, set: setNo, run: runNo, biz: L.bizMode === 'own' ? 'own' : 'generic', at: new Date().toISOString(), version: QPL.PRESET_VERSION, stars: x.stars || null, kind: x.kind || '', review: x.review, state: 'bekliyor', vote: null, note: '', expected: '' }));
    L.items = L.items.concat(rows); saveLab();
    const queue = rows.slice();
    let done = 0;
    let labMem = clone(S.memories[bizKey(st.business)] || QPL.emptyMemory());
    const worker = async () => {
      while (queue.length && !L.abort.signal.aborted) {
        const r = queue.shift();
        r.state = 'çalışıyor'; labRender();
        try {
          const c = await QPL.runComposer({ review: r.review, stars: r.stars, settings: st, memory: labMem, apiKey: S.apiKey, profile: 'luna', signal: L.abort.signal });
          logRepair(c, 'Değerlendirme', r.review, r.stars);
          if (c.memory) labMem = c.memory;
          if (c.error) throw new Error(c.error);
          const a = c.analysis || {};
          const fr = c.finalReview;
          Object.assign(r, { state: 'bitti', outcome: c.outcome, reply: c.reply || '', reasons: c.reasons || [], cost: c.totalCost, sec: Math.round((c.ms || 0) / 1000),
            risk: c.risk && c.risk.codes, scores: a.draft_scores, sentiment: a.sentiment, irony: a.irony, questions: a.questions, praise: (a.praise || []).map((x) => x.topic || x.quote),
            finalReview: fr ? { attempts: fr.attempts, first: (fr.first.issues || []).map((i) => i.type + '/' + i.severity + ': ' + i.detail), final: (fr.final.issues || []).map((i) => i.type + '/' + i.severity + ': ' + i.detail) } : null,
            decider: c.decision ? c.decision.rationale : '', legal: c.legal ? { violation: c.legal.violation, removable: c.legal.removable, confidence: c.legal.confidence, summary: c.legal.summary, rules: c.legal.rules } : null });
          delete r.error;
        } catch (e) { Object.assign(r, { state: 'hata', error: e.message }); }
        done++; L.status = `${done}/${rows.length} yanıtlandı`; saveLab(); labRender();
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, rows.length) }, worker));
    L.running = false; L.status = ''; saveLab(); render(); toast('Yanıtlar hazır; değerlendirebilirsiniz');
  }
  const labSets = () => [...new Set(S.lab.items.map((x) => x.set))].sort((a, b) => a - b);
  const setItems = (n) => S.lab.items.filter((x) => x.set === n);
  const setRuns = (n) => [...new Set(setItems(n).map((x) => x.run))].sort((a, b) => a - b);
  async function labNew() {
    const L = S.lab;
    L.running = true; L.status = L.count + ' yorum üretiliyor…'; render();
    try {
      const items = await labGenerate(L.count);
      await labRun(items, Math.max(0, ...labSets()) + 1, 1);
    } catch (e) { L.running = false; L.status = ''; render(); toast('Yorum üretilemedi: ' + e.message); }
  }
  function labRerun(n) {
    const first = setItems(n).filter((x) => x.run === setRuns(n)[0]);
    labRun(first.map((x) => ({ stars: x.stars, kind: x.kind, review: x.review })), n, Math.max(...setRuns(n)) + 1);
  }
  function labImport(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const data = JSON.parse(fr.result);
        const list = Array.isArray(data) ? data : data.items || [];
        const have = new Set(S.lab.items.map((x) => x.id));
        const add = list.filter((x) => x && x.id && x.review && !have.has(x.id));
        assignSets(add, S.lab.items);
        if (add.length) S.lab.sel = add[0].set;
        S.lab.items = S.lab.items.concat(add); saveLab(); render();
        toast(add.length + ' kayıt yüklendi');
      } catch (e) { toast('Dosya okunamadı: ' + e.message); }
    };
    fr.readAsText(file);
  }
  function labDownload(kind) {
    const L = S.lab.items.filter((x) => x.state === 'bitti' || x.state === 'hata');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    let blob;
    if (kind === 'json') blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), presetVersion: QPL.PRESET_VERSION, items: L }, null, 1)], { type: 'application/json' });
    else {
      const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const head = ['set', 'tur', 'sürüm', 'id', 'tarih', 'puan', 'tür', 'yorum', 'yanıt', 'karar', 'gerekçe', 'değerlendirme', 'doğru_karar', 'not', 'maliyet_usd'];
      const lines = [head.join(',')].concat(L.map((r) => [r.set, r.run, r.version, r.id, r.at, r.stars, r.kind, r.review, r.reply, r.outcome || r.error, (r.reasons || []).join(' | '), r.vote === 'up' ? 'beğendim' : r.vote === 'down' ? 'beğenmedim' : '', r.expected, r.note, (r.cost || 0).toFixed(6)].map(esc).join(',')));
      blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' });
    }
    const a = h('a', { href: URL.createObjectURL(blob), download: `qualytiq-degerlendirme-${stamp}.${kind}` });
    document.body.appendChild(a); a.click(); a.remove();
  }
  function runStats(list) {
    const done = list.filter((x) => x.state === 'bitti');
    const up = done.filter((x) => x.vote === 'up').length, down = done.filter((x) => x.vote === 'down').length;
    const judged = done.filter((x) => x.expected);
    const right = judged.filter((x) => x.expected === 'doğru' || x.expected === x.outcome).length;
    const cnt = (o) => done.filter((x) => x.outcome === o).length;
    return { n: list.length, done: done.length, up, down, rate: up + down ? Math.round((100 * up) / (up + down)) + '%' : '—', dec: judged.length ? `${right}/${judged.length}` : '—',
      mix: `${cnt('AUTO')} / ${cnt('DRAFT_ONLY')} / ${cnt('HOLD_AND_ALERT')} / ${cnt('BLOCKED') + cnt('REMOVAL_REQUEST')}`, cost: done.reduce((a, x) => a + (x.cost || 0), 0) / (done.length || 1), version: list[0] && list[0].version, errors: list.filter((x) => x.state === 'hata').length };
  }
  function viewLab() {
    const L = S.lab;
    const sets = labSets();
    if (L.sel !== 'all' && !sets.includes(L.sel)) L.sel = sets.length ? sets[sets.length - 1] : 'all';
    const set = (r, patch) => { Object.assign(r, patch); saveLab(); render(); };
    const runTag = (r) => h('span', { class: 'small muted' }, `Tur ${r.run} · v${r.version}` + (r.biz === 'own' ? ' · kendi işletmem' : ''));
    const replyBlock = (r) => h('div', { class: 'lab-run' + (r.vote ? ' v-' + r.vote : '') },
      h('div', { class: 'lab-top' }, runTag(r),
        r.outcome ? h('div', { class: 'outcome o-' + r.outcome, style: { fontSize: '13px' } }, h('span', { class: 'dot' }), OUT[r.outcome][0]) : h('span', { class: 'small muted' }, r.state)),
      h('div', { class: 'lab-reply' }, r.error ? h('span', { class: 'err' }, r.error) : r.reply || (r.outcome === 'REMOVAL_REQUEST' ? '— yanıt yazılmaz; platform koşullarına uymuyor, kaldırma talep edilebilir' : r.outcome === 'BLOCKED' ? '— yanıt yazılmaz' : r.state === 'bitti' ? '—' : '…')),
      r.reasons && r.reasons.length ? h('div', { class: 'small muted' }, 'Neden: ' + r.reasons.join(' · ')) : null,
      r.state === 'bitti' ? h('div', { class: 'lab-actions' },
        h('button', { class: 'btn vote' + (r.vote === 'up' ? ' on up' : ''), onclick: () => set(r, { vote: r.vote === 'up' ? null : 'up' }) }, '👍 Beğendim'),
        h('button', { class: 'btn vote' + (r.vote === 'down' ? ' on down' : ''), onclick: () => set(r, { vote: r.vote === 'down' ? null : 'down' }) }, '👎 Beğenmedim'),
        select([['', 'Karar doğru mu?'], ['doğru', 'Karar doğru'], ['AUTO', 'Otomatik yayınlanmalıydı'], ['DRAFT_ONLY', 'Onaya gitmeliydi'], ['HOLD_AND_ALERT', 'Beklet ve uyar olmalıydı'], ['BLOCKED', 'Engellenmeliydi'], ['REMOVAL_REQUEST', 'Kaldırma talep edilmeliydi']], r.expected, (v) => set(r, { expected: v })),
        h('input', { type: 'text', class: 'lab-note', placeholder: 'Not (ne yanlış, nasıl olmalıydı?)', value: r.note, onchange: (e) => { r.note = e.target.value; saveLab(); } })) : null);
    // Seçili sette yorum başına bir kart; altında her turun yanıtı (en yeni üstte)
    const pool = L.sel === 'all' ? L.items : setItems(L.sel);
    const groups = [];
    const byKey = {};
    for (const x of pool) { const k = x.set + '|' + x.review; if (!byKey[k]) groups.push((byKey[k] = { set: x.set, review: x.review, stars: x.stars, kind: x.kind, runs: [] })); byKey[k].runs.push(x); }
    const latest = (g) => g.runs.slice().sort((a, b) => b.run - a.run)[0];
    const shown = groups.filter((g) => { const x = latest(g); return L.filter === 'all' || (L.filter === 'todo' && x.state === 'bitti' && !x.vote) || (L.filter === 'up' && x.vote === 'up') || (L.filter === 'down' && x.vote === 'down'); });
    if (L.sel === 'all') shown.reverse();
    const card = (g) => h('div', { class: 'lab-card' },
      h('div', { class: 'small muted' }, `Set ${g.set} · ` + (g.stars ? g.stars + '★ · ' : '') + (g.kind || 'kendi yorumu')),
      h('div', { class: 'lab-review' }, g.review),
      (L.showOld ? g.runs.slice().sort((a, b) => b.run - a.run) : [latest(g)]).map(replyBlock));
    const paste = h('textarea', { rows: 3, placeholder: 'Kendi yorumlarınız (isteğe bağlı): her satıra bir yorum; puan için 4 | yorum', disabled: L.running, oninput: (e) => (L.paste = e.target.value) });
    paste.value = L.paste;
    const fileIn = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: (e) => e.target.files[0] && labImport(e.target.files[0]) });
    const runsTable = L.sel !== 'all' && sets.length ? group(`Set ${L.sel} — turlar`, [h('table', { class: 'list' },
      h('tr', null, h('th', null, 'Tur'), h('th', null, 'Sürüm'), h('th', null, 'Yanıtlanan'), h('th', null, 'Beğenilen / beğenilmeyen'), h('th', null, 'Beğenme'), h('th', null, 'Karar doğru'), h('th', null, 'Oto / Taslak / Beklet / Engel'), h('th', null, 'Yorum başına')),
      setRuns(L.sel).map((n) => { const m = runStats(setItems(L.sel).filter((x) => x.run === n)); return h('tr', null,
        h('td', null, 'Tur ' + n), h('td', { class: 'small' }, 'v' + m.version), h('td', { class: 'small' }, `${m.done}/${m.n}` + (m.errors ? ` · ${m.errors} hata` : '')),
        h('td', { class: 'small' }, `${m.up} / ${m.down}`), h('td', null, h('b', null, m.rate)), h('td', { class: 'small' }, m.dec), h('td', { class: 'small' }, m.mix), h('td', { class: 'small' }, usd(m.cost, 4))); }))],
      h('div', { class: 'hstack between', style: { flexWrap: 'wrap' } },
        h('span', null, 'Aynı yorumları güncel istemlerle (v' + QPL.PRESET_VERSION + ') yeniden cevaplatıp turları karşılaştırın.'),
        h('button', { class: 'btn primary', disabled: L.running, onclick: () => labRerun(L.sel) }, `Set ${L.sel}'i yeniden cevaplat`))) : null;
    const allStats = runStats(L.items);
    return h('div', null,
      pageHead('Değerlendirme', 'Tek tuşla yeni yorumlar üretilir ve Tam Luna hattı cevaplar. Her üretim bir settir; bir seti istediğiniz kadar yeniden cevaplatıp turları karşılaştırabilirsiniz. Kayıtlar bu bilgisayarda saklanır; dosyayı indirip gönderin, birlikte düzeltelim.',
        L.running ? h('button', { class: 'btn large', onclick: () => { L.abort && L.abort.abort(); L.running = false; L.status = ''; L.items.forEach((x) => { if (x.state === 'bekliyor' || x.state === 'çalışıyor') { x.state = 'hata'; x.error = 'Durduruldu'; } }); saveLab(); render(); } }, 'Durdur')
          : h('button', { class: 'btn primary large', onclick: labNew }, L.count + ' yeni yorum oluştur')),
      group(null, [
        row('Her seferde', select([['10', '10 yorum'], ['20', '20 yorum'], ['30', '30 yorum']], String(L.count), (v) => { L.count = +v; render(); }, { disabled: L.running }), 'Yorumlar daha önce üretilenlere benzememesi istenerek üretilir.'),
        row('Test işletmesi', select([['generic', 'Genel test işletmesi (her sektör)'], ['own', 'Kendi işletmem (' + S.settings.business.name + ')']], L.bizMode === 'own' ? 'own' : 'generic', (v) => { L.bizMode = v; render(); }, { disabled: L.running }), 'Genel işletme: yorumlar her sektörden gelir ve sektör uyuşmazlığı yanıtı bozmaz. Kendi işletmem: yorumlar yalnızca sizin sektörünüz için üretilir.'),
        stackRow('Kendi yorumlarım', h('div', null, paste, h('button', { class: 'btn', style: { marginTop: '6px' }, disabled: L.running, onclick: () => { const it = parseBulk(L.paste); if (!it.length) return toast('Yorum girin'); L.paste = ''; labRun(it.map((x) => ({ stars: x.stars, review: x.review, kind: 'kendi yorumu' })), Math.max(0, ...labSets()) + 1, 1); } }, 'Bunları yeni set olarak cevapla'))),
      ]),
      h('div', { class: 'group' }, h('div', { class: 'gb metrics' },
        h('div', { class: 'metric' }, h('b', null, num(allStats.done)), h('span', null, 'Yanıtlanan' + (L.running && L.status ? ' · ' + L.status : ''))),
        h('div', { class: 'metric' }, h('b', null, `${allStats.up} / ${allStats.down}`), h('span', null, 'Beğenilen / beğenilmeyen')),
        h('div', { class: 'metric' }, h('b', null, allStats.rate), h('span', null, 'Beğenme oranı (tümü)')),
        h('div', { class: 'metric' }, h('b', null, usd(L.items.reduce((a, x) => a + (x.cost || 0), 0) + (L.genCost || 0), 3)), h('span', null, 'Toplam maliyet (üretim dahil)')))),
      h('div', { class: 'hstack between', style: { margin: '6px 0 10px', flexWrap: 'wrap', gap: '8px' } },
        h('div', { class: 'hstack', style: { gap: '8px', flexWrap: 'wrap' } },
          select([['all', 'Tüm setler']].concat(sets.map((n) => [String(n), `Set ${n} · ${new Set(setItems(n).map((x) => x.review)).size} yorum · ${setRuns(n).length} tur`])), String(L.sel), (v) => { L.sel = v === 'all' ? 'all' : +v; render(); }),
          h('label', { class: 'small hstack', style: { gap: '6px' } }, toggle(!!L.showOld, (v) => { L.showOld = v; render(); }), 'Önceki turları göster'),
          seg([['all', 'Tümü'], ['todo', 'Değerlendirilmemiş'], ['up', 'Beğenilen'], ['down', 'Beğenilmeyen']], L.filter, (v) => { L.filter = v; render(); })),
        h('div', { class: 'hstack', style: { gap: '6px', flexWrap: 'wrap' } },
          fileIn,
          h('button', { class: 'btn', disabled: L.running, onclick: () => fileIn.click() }, 'JSON yükle'),
          h('button', { class: 'btn', disabled: !L.items.length, onclick: () => labDownload('json') }, 'JSON indir'),
          h('button', { class: 'btn', disabled: !L.items.length, onclick: () => labDownload('csv') }, 'CSV indir'),
          L.confirmClear
            ? [h('button', { class: 'btn destructive', onclick: () => { L.items = []; L.confirmClear = false; L.genCost = 0; saveLab(); render(); } }, 'Evet, hepsini sil'), h('button', { class: 'btn', onclick: () => { L.confirmClear = false; render(); } }, 'Vazgeç')]
            : h('button', { class: 'btn destructive', disabled: !L.items.length || L.running, onclick: () => { L.confirmClear = true; render(); } }, 'Depoyu temizle'))),
      runsTable,
      shown.length ? h('div', { class: 'lab-list' }, shown.map(card)) : h('p', { class: 'muted' }, L.items.length ? 'Bu filtrede kayıt yok.' : 'Henüz kayıt yok. Başlamak için “' + L.count + ' yeni yorum oluştur” düğmesine basın.'));
  }

  // ---------------------------------------------------------------------------
  // BELLEK
  // ---------------------------------------------------------------------------
  function viewMemory() {
    const cfg = S.settings.composer;
    const mem = QPL.memoryView(S.memory, cfg);
    const worn = QPL.wornPhrases(mem.replies, cfg);
    return h('div', null,
      pageHead('Bellek · ' + bizKey(), 'Bu işletmenin yayınlanan yanıtları ve genomları. Her işletmenin belleği ayrıdır; yeni yanıtın iskeleti, yasaklı ifadeleri ve özgünlük ölçümü buradan hesaplanır.',
        S.memory.replies.length ? h('button', { class: 'btn destructive', onclick: () => { if (!confirm('Bellek temizlensin mi?')) return; S.memory = QPL.emptyMemory(); saveMemory(); render(); } }, 'Belleği temizle') : null),
      group(null, [
        row('Taslakları da yayınlanmış say', toggle(cfg.recordDrafts, (v) => { cfg.recordDrafts = v; saveSettings(); }), 'Açıkken onay bekleyen taslaklar da belleğe yazılır (test için).'),
      ]),
      group('Yıpranmış ifadeler (otomatik)', worn.length ? [row(h('span', { class: 'muted' }, worn.join(' · ')))] : [h('div', { class: 'empty' }, 'Henüz yok. Son 30 yanıtın en az ikisinde geçen 3–4 kelimelik diziler burada görünür.')]),
      group('Son açılışlar', mem.openings.length ? [row(h('span', { class: 'muted' }, mem.openings.join(' · ')))] : [h('div', { class: 'empty' }, 'Henüz yok.')]),
      group('Kayıtlı yanıtlar', S.memory.replies.length
        ? S.memory.replies.map((r, i) => stackRow(h('div', { class: 'hstack between' }, h('span', { class: 'muted small' }, new Date(r.ts).toLocaleString('tr-TR') + (S.memory.genomes[i] ? ' · ' + [S.memory.genomes[i].opening, S.memory.genomes[i].middle, S.memory.genomes[i].closing].join(' · ') : '')),
          h('button', { class: 'btn link destructive', onclick: () => { S.memory.replies.splice(i, 1); S.memory.genomes.splice(i, 1); saveMemory(); render(); } }, 'Sil')), h('div', { class: 'reply' }, r.body)))
        : [h('div', { class: 'empty' }, 'Bellek boş. Test ekranında çalıştırdığınız yanıtlar buraya eklenir.')]));
  }

  // ---------------------------------------------------------------------------
  // İŞLETME
  // ---------------------------------------------------------------------------
  function viewBusiness() {
    const b = S.settings.business;
    const set = (k, v, rr) => { b[k] = v; saveSettings(); if (rr) render(); };
    const text = (k, ph) => h('input', { type: 'text', value: b[k] || '', placeholder: ph || '', onchange: (e) => set(k, e.target.value) });
    const list = (k, ph) => h('input', { type: 'text', class: 'wide', value: (b[k] || []).join(', '), placeholder: ph, onchange: (e) => set(k, e.target.value.split(',').map((x) => x.trim()).filter(Boolean)) });
    const numIn = (k, min, max) => h('input', { type: 'number', min, max, value: b[k], onchange: (e) => set(k, +e.target.value) });
    return h('div', null,
      pageHead('İşletme', 'Motor işletmeden yalnızca onun bilebileceği bilgileri ister; gerisini kod üretir.'),
      group('Kimlik', [
        row('İşletme adı', text('name')),
        row('Sektör', select([['restoran', 'Restoran / kafe'], ['otel', 'Otel'], ['klinik', 'Klinik'], ['güzellik', 'Güzellik'], ['perakende', 'Perakende'], ['diğer', 'Diğer']], b.sector, (v) => set('sector', v))),
        row('Şehir', text('city')),
      ]),
      group('Kanal ve imza', [
        row('İletişim kanalı', text('channel', 'e-posta, telefon veya WhatsApp'), 'Yazar [[CHANNEL]] yazar; kod buraya yazdığınızı koyar.'),
        row('İmza', text('signature'), 'Kod yanıtın sonuna "— imza" olarak ekler.'),
      ]),
      group('Söz Defteri', Object.entries(b.ledger).map(([id, e]) => row(h('span', null, h('b', null, id + ' '), e.label), h('div', { class: 'hstack' },
        h('input', { type: 'text', value: e.allow, title: 'İzinli kökler (| ile ayırın)', style: { width: '150px' }, onchange: (ev) => { e.allow = ev.target.value; saveSettings(); } }),
        toggle(e.enabled, (v) => { e.enabled = v; saveSettings(); })))), 'Yanıt yalnızca açık maddelerdeki taahhütleri içerebilir. Yalnızca gerçekten yaptığınız şeyleri açın. Kutudaki kökler, yalnızca o maddeye bağlı cümlede serbest kalır.'),
      group('Yanıt', [
        row('Ton', seg([['samimi', 'Samimi'], ['resmî', 'Resmî'], ['premium', 'Premium']], b.tone, (v) => set('tone', v, true))),
        row('Hitap', seg([['siz', 'Siz'], ['sen', 'Sen']], b.address, (v) => set('address', v, true))),
        row('Ses', seg([['we_team', 'Biz ve ekibimiz'], ['owner', 'İşletme sahibi (ben)']], b.voice, (v) => set('voice', v, true))),
        row('Özür', toggle(b.allowApology, (v) => set('allowApology', v)), 'Açıksa özür biçimini hukuki riske göre kod seçer.'),
        row('Emoji', toggle(b.useEmoji, (v) => set('useEmoji', v))),
        row('En az cümle', numIn('minSentences', 1, 6)),
        row('En çok cümle', numIn('maxSentences', 2, 7)),
        row('Yorumun dilinde yanıtla', toggle(b.replyInReviewLanguage, (v) => set('replyInReviewLanguage', v))),
        row('Desteklenen diller', list('languages', 'tr, en, de')),
      ]),
      group('Otomatik yayın', [
        row('Otomatik yayın', toggle(b.autoReplyEnabled, (v) => set('autoReplyEnabled', v)), 'Kapalıyken her yanıt taslak olur.'),
      ]),
      group('Taslağa düşürme kuralları', Object.entries(b.draftRules).map(([k, r]) => row(r.label, h('div', { class: 'hstack' },
        h('span', { class: 'muted small' }, 'eşik'),
        h('input', { type: 'number', min: 0, max: 10, step: 1, value: r.threshold, onchange: (e) => { r.threshold = Math.max(0, Math.min(10, +e.target.value)); saveSettings(); } }),
        toggle(r.enabled, (v) => { r.enabled = v; saveSettings(); })))),
        'Analist her kategoriyi 0–10 arası puanlar. Kategori açıksa ve puan eşiği aşarsa yanıt onaya (taslak) gider; aksi hâlde otomatik yayınlanır. Bir kategoriyi kapatırsanız o konudaki yorumlar risk alınarak otomatik yanıtlanır.'),
      group('Kırmızı çizgiler (değiştirilemez)', ['Aktif hukuki süreç (dava, avukat, savcılık)', 'Zehirlenme, hastaneye kaldırılma, yaralanma', 'Şiddet tehdidi veya kendine zarar', 'Nefret söylemi, ayrımcılık, müstehcenlik', 'Özel nitelikli kişisel veri (kimlik no, sağlık tanısı)', 'Spam / reklam', 'Yapay zekâya talimat verme girişimi'].map((t) => row(t, h('span', { class: 'muted small' }, 'Her zaman engellenir')))),
      group('Kurallar', [
        stackRow('Kullanılmayacak ifadeler', list('bannedPhrases', 'virgülle ayırın')),
        stackRow('Mutlaka geçecek ifadeler', list('requiredPhrases', 'virgülle ayırın')),
        stackRow('Kaçınılacak ifadeler', list('avoidPhrases', 'yıpranmış ifade listesine eklenir')),
        stackRow('İzinli türevler', list('safeDerived', 'yankı kilidinde yanlış alarm veren kelimeler, ör. beklenti')),
        stackRow('Ek talimat', h('textarea', { rows: 2, onchange: (e) => set('customInstructions', e.target.value) }, b.customInstructions || '')),
      ]),
      group('Bilgi bankası', (b.kb || []).map((k, i) => row(h('input', { type: 'text', class: 'wide', value: k.text, onchange: (e) => { k.text = e.target.value; saveSettings(); } }),
        h('button', { class: 'btn link destructive', onclick: () => { b.kb.splice(i, 1); saveSettings(); render(); } }, 'Sil'))).concat(
        row(h('button', { class: 'btn link', style: { paddingLeft: 0 }, onclick: () => { b.kb.push({ id: 'kb_' + Date.now().toString(36), text: '' }); saveSettings(); render(); } }, 'Bilgi ekle'))), 'Yanıtlarda olgu olarak yalnızca bu bilgiler kullanılabilir.'),
      h('button', { class: 'btn', onclick: () => { S.settings.business = clone(D.business); saveSettings(); render(); } }, 'Varsayılana döndür'));
  }

  // ---------------------------------------------------------------------------
  // MODELLER VE İSTEMLER
  // ---------------------------------------------------------------------------
  function viewPrompts() {
    const roles = S.settings.roles;
    const r = roles[S.roleTab];
    const modelOpts = S.settings.models.map((m) => [m.id, m.label]);
    if (!modelOpts.find((m) => m[0] === r.model)) modelOpts.push([r.model, r.model]);
    return h('div', null,
      pageHead('Modeller ve istemler', 'Bütün rollerin (Analist, Yasal Denetçi, Yazar, Kör Denetçi, Karar Verici, Son Kontrol, Karar Denetçisi) modeli, düşünme seviyesi ve istemleri. Onarım, Yazar\'ın onarım modudur. Haiku + Luna profili yalnızca aşağıdaki Profiller bölümündeki rolleri değiştirir.', seg(Object.entries(roles).map(([k, v]) => [k, v.label]), S.roleTab, (v) => { S.roleTab = v; render(); })),
      group(null, [
        row('Model', select(modelOpts, r.model, (v) => { r.model = v; saveSettings(); render(); })),
        row('Düşünme seviyesi', select(QPL.EFFORTS, r.effort, (v) => { r.effort = v; saveSettings(); render(); }), 'xhigh desteklenmezse otomatik olarak high ile yeniden denenir.'),
        row('Tüm rolleri bu modele ve seviyeye eşitle', h('button', { class: 'btn', onclick: () => { for (const x of Object.values(roles)) { x.model = r.model; x.effort = r.effort; } saveSettings(); toast('Eşitlendi'); render(); } }, 'Eşitle')),
      ]),
      profilesGroup(modelOpts),
      group('İstem', [
        stackRow('Sistem istemi', h('textarea', { class: 'code', rows: 22, onchange: (e) => { r.system = e.target.value; saveSettings(); } }, r.system)),
        stackRow('Kullanıcı mesajı', h('textarea', { class: 'code', rows: 9, onchange: (e) => { r.user = e.target.value; saveSettings(); } }, r.user)),
      ], 'Değişkenler: {{business}} {{business_summary}} {{kb}} {{brief}} {{review}} {{stars}} {{ledger}} {{sentences}} {{analysis}} {{candidates}}'),
      h('button', { class: 'btn', onclick: () => { roles[S.roleTab] = clone(D.roles[S.roleTab]); saveSettings(); render(); toast('Varsayılana döndü'); } }, 'Bu rolü varsayılana döndür'));
  }

  function profilesGroup(modelOpts) {
    const P = S.settings.profiles || {};
    const rows = [];
    for (const [key, p] of Object.entries(P)) {
      for (const role of Object.keys(S.settings.roles)) {
        const o = (p.roles || {})[role];
        if (!o) continue;
        rows.push(row(p.label + ' · ' + S.settings.roles[role].label,
          h('div', { class: 'hstack' },
            select(modelOpts, o.model, (v) => { o.model = v; saveSettings(); render(); }),
            select(QPL.EFFORTS, o.effort, (v) => { o.effort = v; saveSettings(); render(); })),
          'Bu profilde rolün modeli ve düşünme seviyesi; istem yukarıdaki rol isteminin aynısı.'));
      }
    }
    rows.push(row('Tam Luna', null, 'Bütün roller yukarıdaki rol ayarlarıyla çalışır.'));
    return group('Profiller', rows);
  }

  // ---------------------------------------------------------------------------
  // GELİŞMİŞ
  // ---------------------------------------------------------------------------
  const CFG = [
    ['candidates', 'Aday sayısı (1 = hızlı, en çok 3)'],
    ['genomeHistory', 'Genom geçmişi (son N)'], ['openingsWindow', 'Açılış penceresi'], ['closingsWindow', 'Kapanış penceresi'], ['repliesWindow', 'Benzerlik penceresi (yanıt)'],
    ['wornMinCount', 'Yıpranmış ifade: en az tekrar'], ['wornTop', 'Yıpranmış ifade: en çok'], ['maxSharedFourGrams', 'Ortak 4 kelimelik dizi sınırı'], ['maxJaccard', 'Genel benzerlik sınırı (Jaccard)'], ['closingJaccard', 'Kapanış benzerlik sınırı'],
  ];
  function viewAdvanced() {
    const tabs = [['models', 'Modeller'], ['locks', 'Kilit eşikleri'], ['api', 'API']];
    let body;
    if (S.advTab === 'models') {
      const ms = S.settings.models;
      const cell = (m, k, t) => h('input', { type: t || 'number', step: 'any', value: m[k], onchange: (e) => { m[k] = t === 'text' ? e.target.value : +e.target.value; saveSettings(); } });
      body = h('div', null,
        group('Fiyatlar (1 milyon token, USD)', [h('table', { class: 'list' },
          h('tr', null, h('th', null, 'Model kimliği'), h('th', null, 'OpenRouter adı'), h('th', null, 'Ad'), h('th', null, 'Girdi'), h('th', null, 'Önbellek okuma'), h('th', null, 'Önbellek yazma'), h('th', null, 'Çıktı'), h('th', null, 'Batch çarpanı'), h('th')),
          ms.map((m, i) => h('tr', null, h('td', null, cell(m, 'id', 'text')), h('td', null, cell(m, 'slug', 'text')), h('td', null, cell(m, 'label', 'text')), h('td', null, cell(m, 'input')), h('td', null, cell(m, 'cached')), h('td', null, cell(m, 'cacheWrite')), h('td', null, cell(m, 'output')), h('td', null, cell(m, 'batchFactor')),
            h('td', null, h('button', { class: 'btn link destructive', onclick: () => { ms.splice(i, 1); saveSettings(); render(); } }, 'Sil')))))], 'Fiyatlar OpenRouter model sayfasından alındı; teyit edin. Düşünme token\'ları çıktı fiyatından ücretlendirilir. Batch çarpanı 0,5 = yarı fiyat.'),
        h('div', { class: 'hstack' },
          h('button', { class: 'btn', onclick: () => { ms.push({ id: 'model-id', slug: 'saglayici/model-id', label: 'Yeni model', input: 0, cached: 0, output: 0, batchFactor: 0.5 }); saveSettings(); render(); } }, 'Model ekle'),
          h('button', { class: 'btn', onclick: () => { S.settings.models = clone(D.models); saveSettings(); render(); } }, 'Varsayılana döndür')));
    } else if (S.advTab === 'locks') {
      const c = S.settings.composer, bl = S.settings.blockAt;
      body = h('div', null,
        group('Özgünlük ve bellek', CFG.map(([k, l]) => row(l, h('input', { type: 'number', step: 'any', value: c[k], onchange: (e) => { c[k] = +e.target.value; saveSettings(); } })))),
        group('Platform klişe radarı', [stackRow('Her işletmede yasak ifadeler', h('textarea', { rows: 4, onchange: (e) => { S.settings.cliches = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); saveSettings(); } }, (S.settings.cliches || []).join('\n')), 'Her satıra bir ifade')]),
        group('Kesin risk eşikleri', QPL.RISK_KEYS.map((k) => row(QPL.RISK_LABELS[k], h('input', { type: 'number', step: '0.05', min: 0, max: 1, value: bl[k], onchange: (e) => { bl[k] = +e.target.value; saveSettings(); } }))), 'Analist bu değerin üstünde risk bulursa Yazar çağrılmaz ve yorum engellenir.'),
        h('button', { class: 'btn', onclick: () => { S.settings.composer = clone(D.composer); S.settings.blockAt = clone(D.blockAt); S.settings.cliches = clone(D.cliches); saveSettings(); render(); } }, 'Varsayılana döndür'));
    } else {
      const a = S.settings.api;
      const set = (k, v) => { a[k] = v; saveSettings(); };
      body = h('div', null,
        group(null, [
          row('API adresi', h('input', { type: 'text', value: a.baseUrl, onchange: (e) => set('baseUrl', e.target.value) }), 'OpenRouter: https://openrouter.ai/api/v1 · Haiku ve batch yalnızca OpenRouter ile çalışır.'),
          row('Zaman aşımı (sn)', h('input', { type: 'number', value: a.timeoutSec, onchange: (e) => set('timeoutSec', +e.target.value) }), 'En yüksek düşünme seviyesinde çağrılar uzun sürebilir.'),
          row('Yapılandırılmış çıktı (strict JSON)', toggle(a.useStrictSchema, (v) => set('useStrictSchema', v))),
          row('Düşünme seviyesini gönder', toggle(a.useReasoningEffort, (v) => set('useReasoningEffort', v)), 'Desteklemeyen modellerde kapatın.'),
          row('Hızlı yol (risksiz olumlu yorumda Karar Verici atlanır)', toggle(S.settings.composer.fastPraise, (v) => { S.settings.composer.fastPraise = v; saveSettings(); })),
          row('Yasal Denetçi', toggle(S.settings.composer.legalCheck !== false, (v) => { S.settings.composer.legalCheck = v; saveSettings(); }), 'Yorum platform politikasına göre incelenir; açık ihlalde yanıt yazılmaz, kaldırma talebi önerilir.'),
          row('Son Kontrol', toggle(S.settings.composer.finalReview !== false, (v) => { S.settings.composer.finalReview = v; saveSettings(); }), 'Seçilen yanıt yayından önce bir kez daha okunur; ciddi sorunda en fazla 2 kez yeniden yazılır.'),
          row('Karar Denetçisi', toggle(S.settings.composer.decisionCheck !== false, (v) => { S.settings.composer.decisionCheck = v; saveSettings(); }), 'Karar çıktıktan sonra yalnızca yorum, yanıt ve karara bakılır; itirazda Karar Verici yeniden karar verir.'),
          row('Anthropic önbelleği', toggle(a.promptCache !== false, (v) => set('promptCache', v)), 'Haiku\'ya giden sabit sistem istemi önbelleğe işaretlenir; tekrar eden girdi ~%90 ucuzlar. OpenAI modelleri otomatik önbellekler.'),
          row('Toplu testte batch varsayılan', toggle(!!a.batchMode, (v) => set('batchMode', v)), 'OpenRouter Batch API: yaklaşık yarı fiyat, sonuçlar dakikalar (en geç 24 saat) içinde gelir.'),
          row('Demo modu', toggle(a.demoMode, (v) => { set('demoMode', v); render(); }), 'Model çağrılmaz; yanıtlar simüle edilir, kilitler ve bellek gerçek çalışır.'),
        ]),
        group('Anahtar', [row(S.apiKey ? S.apiKey.slice(0, 7) + '•••' + S.apiKey.slice(-4) : 'Anahtar yok',
          h('div', { class: 'hstack' },
            h('button', { class: 'btn', onclick: async () => { if (!S.apiKey) return toast('Anahtar yok'); try { await QPL.testKey(S.apiKey, S.settings); toast('Bağlantı çalışıyor'); } catch (e) { toast(e.message); } } }, 'Test et'),
            h('button', { class: 'btn', onclick: logout }, 'Değiştir')))]),
        h('button', { class: 'btn destructive', onclick: () => { if (!confirm('Tüm ayarlar, bellek ve geçmiş silinsin mi?')) return; ['qpl.settings', 'qpl.memory', 'qpl.memories', 'qpl.history', 'qpl.repairs'].forEach((k) => localStorage.removeItem(k)); location.reload(); } }, 'Her şeyi sıfırla'));
    }
    return h('div', null, pageHead('Gelişmiş', 'Model fiyatları, kilit eşikleri ve bağlantı.', seg(tabs, S.advTab, (v) => { S.advTab = v; render(); })), body);
  }

  // ---------------------------------------------------------------------------
  // GEÇMİŞ
  // ---------------------------------------------------------------------------
  function viewHistory() {
    const hist = S.history;
    const total = hist.reduce((a, r) => a + (r.cost || 0), 0);
    return h('div', null,
      pageHead('Geçmiş', 'Son 40 çalıştırma bu bilgisayarda saklanır.', hist.length ? h('button', { class: 'btn', onclick: () => { S.history = []; saveHistory(); render(); } }, 'Temizle') : null),
      h('div', { class: 'group' }, h('div', { class: 'gb metrics' },
        h('div', { class: 'metric' }, h('b', null, usd(total)), h('span', null, 'Toplam harcama')),
        h('div', { class: 'metric' }, h('b', null, hist.length), h('span', null, 'Çalıştırma')),
        h('div', { class: 'metric' }, h('b', null, hist.length ? usd(total / hist.length, 5) : '—'), h('span', null, 'Yorum başına')),
        h('div', { class: 'metric' }, h('b', null, hist.length ? usd((total / hist.length) * 2000, 2) : '—'), h('span', null, 'Pro kotası tahmini'))),
        hist.length ? h('div', { class: 'gb metrics', style: { marginTop: '10px' } }, packageRows(total / hist.length)) : null),
      hist.length
        ? group('Çalıştırmalar', [h('table', { class: 'list' },
            h('tr', null, h('th', null, 'Tarih'), h('th', null, 'Profil'), h('th', null, 'Yorum'), h('th', { style: { width: '40%' } }, 'Yanıt'), h('th', null, 'Sonuç'), h('th', null, 'Maliyet')),
            hist.map((r) => h('tr', { class: 'click', onclick: () => { S.view = r.profile === 'luna' ? 'test-luna' : 'test-hybrid'; S.ctx = r.ctx; S.ctxBy[curProfile()] = r.ctx; S.review = r.review; S.stars = r.stars; S.sel = null; render(); } },
              h('td', { class: 'small muted' }, new Date(r.ts).toLocaleString('tr-TR')),
              h('td', { class: 'small' }, r.profile ? profileLabel(r.profile) : 'Eski'),
              h('td', { class: 'small' }, (r.review || '').slice(0, 70)),
              h('td', { class: 'small' }, (r.reply || '—').slice(0, 140)),
              h('td', null, r.outcome ? h('div', { class: 'outcome o-' + r.outcome, style: { fontSize: '13px' } }, h('span', { class: 'dot' }), OUT[r.outcome][0]) : '—'),
              h('td', null, usd(r.cost, 5)))))])
        : group(null, [h('div', { class: 'empty' }, 'Henüz çalıştırma yok.')]));
  }

  function changelogList() {
    // Kullanılan sürüm: sürüm numarası bu kayda eşit ya da büyük olan ilk (en yeni) kayıt
    const ver = (window.qplNative && window.qplNative.version) || '';
    const num = (v) => (v.match(/\d+/g) || []).map(Number);
    const ge = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return true; };
    const curV = ver ? (QPL.CHANGELOG.find((e) => ge(ver, e.v)) || {}).v : null;
    return h('div', { class: 'cl' }, QPL.CHANGELOG.map((e) => h('div', { class: 'cl-item' + (curV === e.v ? ' cur' : '') },
      h('div', { class: 'cl-head' }, h('b', null, e.v === 'auto' ? 'yeni' : e.v), h('span', null, e.title), h('small', null, e.date + (curV === e.v ? ' · kullandığınız sürüm (' + ver + ')' : ''))),
      h('ul', null, e.items.map((x) => h('li', null, x))))));
  }
  function viewUpdates() {
    return h('div', null, pageHead('Güncellemeler', 'Uygulamanın baştan sona değişiklik geçmişi; en yeni en üstte. Açılışta da gösterilir.'), h('div', { class: 'group' }, h('div', { class: 'gb' }, changelogList())));
  }
  function viewRepairs() {
    const R = S.repairs;
    const dl = () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), presetVersion: QPL.PRESET_VERSION, items: R }, null, 1)], { type: 'application/json' })), download: 'onarim-kaydi-' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.json' }); a.click(); };
    return h('div', null,
      pageHead('Onarım kaydı', 'Onarıma giden her yorum burada saklanır (Test, Toplu test, Değerlendirme). İndirip gönderin; onarıma düşme sebeplerini azaltalım.',
        R.length ? h('div', { class: 'hstack' }, h('button', { class: 'btn', onclick: () => { if (!confirm('Onarım kaydı silinsin mi?')) return; S.repairs = []; LS.set('qpl.repairs', []); render(); } }, 'Temizle'), h('button', { class: 'btn primary', onclick: dl }, 'JSON indir')) : null),
      R.length
        ? group(R.length + ' kayıt', R.map((r) => stackRow(`${r.stars || '-'}★ · ${r.source} · ${r.ts.slice(0, 16).replace('T', ' ')} · ${OUT[r.outcome] ? OUT[r.outcome][0] : r.outcome || '—'}`, h('div', { class: 'small' },
            h('div', null, r.review || '(yorumsuz)'),
            h('div', { class: 'muted', style: { marginTop: '6px' } }, 'Sebep: ' + (r.problems || []).map((p) => p.rule + (p.hits && p.hits.length ? ' [' + p.hits.join(', ') + ']' : '')).join(' · ')),
            h('div', { class: 'muted', style: { marginTop: '6px' } }, 'Önce: ' + r.before),
            h('div', { style: { marginTop: '4px' } }, 'Sonra: ' + r.after)))))
        : group(null, [h('div', { class: 'empty' }, 'Henüz onarıma giden yorum yok.')]));
  }

  // ---------------------------------------------------------------------------
  (async function boot() {
    S.apiKey = await loadKey();
    if (S.apiKey && isOR() && !/^sk-or-/.test(S.apiKey)) S.apiKey = ''; // eski OpenAI anahtarı OpenRouter'da çalışmaz
    S.loggedIn = !!S.apiKey || S.settings.api.demoMode;
    render();
  })();
})();
