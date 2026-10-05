// Qualytiq Pipeline Lab — arayüz (macOS HIG temelli, sade)
(function () {
  const QPL = window.QPL;
  const D = QPL.DEFAULTS;

  // ---------------------------------------------------------------------------
  // DOM yardımcıları
  // ---------------------------------------------------------------------------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of kids.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const usd = (n, d = 4) => '$' + (n || 0).toFixed(d);
  const dur = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' sn' : Math.round(n || 0) + ' ms');
  const num = (n) => (n || 0).toLocaleString('tr-TR');
  function toast(msg) {
    const t = h('div', { class: 'toast' }, msg);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  // Ortak bileşenler
  const group = (title, rows, footer) => h('div', { class: 'group' }, title ? h('div', { class: 'gh' }, title) : null, h('div', { class: 'gb' }, rows), footer ? h('div', { class: 'gf' }, footer) : null);
  const row = (label, ctl, sub, attrs) => h('div', Object.assign({ class: 'row' }, attrs || {}), h('div', { class: 'lbl' }, label, sub ? h('small', null, sub) : null), ctl ? h('div', { class: 'ctl' }, ctl) : null);
  const stackRow = (label, ctl, sub) => h('div', { class: 'row stack' }, h('div', { class: 'lbl' }, label, sub ? h('small', null, sub) : null), ctl);
  const toggle = (checked, onchange) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span'));
  const seg = (opts, value, onchange) => h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', { class: v === value ? 'on' : '', onclick: () => onchange(v) }, l)));
  const select = (opts, value, onchange, attrs) => h('select', Object.assign({ onchange: (e) => onchange(e.target.value) }, attrs || {}), opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  const pageHead = (title, sub, right) => h('div', { class: 'hstack between', style: { alignItems: 'flex-start' } }, h('div', null, h('h1', { class: 'title' }, title), h('p', { class: 'subtitle' }, sub)), right || null);

  // ---------------------------------------------------------------------------
  // Durum
  // ---------------------------------------------------------------------------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } },
  };
  function mergeDeep(base, over) {
    if (!over || typeof over !== 'object' || Array.isArray(base)) return over === undefined ? base : over;
    const out = { ...base };
    for (const k of Object.keys(over)) out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) ? mergeDeep(base[k], over[k]) : over[k];
    return out;
  }
  const S = {
    settings: mergeDeep(clone(D), LS.get('qpl.settings', {})),
    pipelines: LS.get('qpl.pipelines', null) || clone(D.pipelines),
    history: LS.get('qpl.history', []),
    apiKey: '', loggedIn: false,
    view: 'test', selPipe: LS.get('qpl.selPipe', 'qualytiq-simple'),
    review: QPL.SAMPLE_REVIEWS[0].text, stars: 5,
    running: false, ctx: null, selStage: null, detailTab: 'summary',
    editPipe: null, editStage: null, advTab: 'models',
    cmpSel: null, cmpRows: [], abort: null,
  };
  delete S.settings.pipelines;
  const saveSettings = () => { const s = clone(S.settings); delete s.pipelines; LS.set('qpl.settings', s); };
  const savePipes = () => LS.set('qpl.pipelines', S.pipelines);
  const saveHistory = () => LS.set('qpl.history', S.history.slice(0, 60));
  const pipeById = (id) => S.pipelines.find((p) => p.id === id) || S.pipelines[0];
  const modelInfo = (id) => S.settings.models.find((m) => m.id === id);
  const modelName = (id) => (modelInfo(id) || {}).label || id;

  async function loadKey() { return window.qplNative ? (await window.qplNative.loadKey()) || '' : localStorage.getItem('qpl.key') || ''; }
  async function storeKey(k) {
    if (window.qplNative) return window.qplNative.saveKey(k);
    if (k) localStorage.setItem('qpl.key', k); else localStorage.removeItem('qpl.key');
  }

  // ---------------------------------------------------------------------------
  // Metinler
  // ---------------------------------------------------------------------------
  const REASONS = {
    T00_EMPTY: 'Boş yorum',
    B01_PROMPT_INJECTION: 'Yorum yapay zekâya talimat vermeye çalışıyor',
    B02_SPAM_AD: 'Spam veya reklam',
    B03_HATE_OBSCENE: 'Nefret söylemi veya müstehcenlik',
    B04_VIOLENCE_SELF_HARM: 'Şiddet tehdidi',
    B05_ACTIVE_LEGAL: 'Aktif hukuki süreç',
    B06_SERIOUS_HARM: 'Ağır sağlık veya güvenlik olayı',
    B07_SPECIAL_PERSONAL_DATA: 'Özel nitelikli kişisel veri',
    B08_SERIOUS_ACCUSATION_PERSON: 'Bir kişiye ağır suçlama',
    B10_UNREADABLE: 'Yorum anlaşılamadı',
    B11_GENERATION_FAILED: 'Yanıt üretilemedi',
    B12_BUSINESS_RULE: 'Bu konu için yapay zekâ kapalı',
    J_JUDGE_BLOCKED: 'Hakem engelledi',
    J_JUDGE_DOWNGRADED: 'Hakem riski düşürdü, onay gerekli',
    V_VOTE_CRITICAL: 'Oylamada kritik risk',
    V_VOTE_MEDIUM: 'Oylamada orta risk',
    D01_NEGATIVE: 'Olumsuz yorum',
    D02_MIXED_OR_IRONIC: 'Karışık duygu veya ironi',
    D03_LEGAL_HIGH: 'Yüksek hukuki risk',
    D04_STAFF_COMPLAINT: 'Personel şikâyeti',
    D05_MILD_HEALTH_SAFETY: 'Hafif sağlık veya hijyen şikâyeti',
    D06_QUESTION_NO_KB: 'Bilgi bankasında cevabı olmayan soru',
    D07_THREAT_EXPOSURE: 'Şikâyet veya teşhir tehdidi',
    D08_INSULT: 'Hakaret içeriyor',
    D09_PERSONAL_DATA: 'Kişisel veri içeriyor',
    D10_HEALTH_SECTOR: 'Sağlık içeriği',
    D12_MEDIUM_CONFIDENCE: 'Model yeterince emin değil',
    D13_MEDIUM_RISK: 'Orta risk',
    D14_LONG_MULTI_TOPIC: 'Uzun veya çok konulu yorum',
    D15_LEARNING_PERIOD: 'Öğrenme dönemi',
    D16_LANGUAGE_OUTSIDE_PROFILE: 'Desteklenmeyen dil',
    D17_RATING_ONLY_LOW: 'Metinsiz düşük puan',
    F_OUTPUT_FILTER: 'Yanıt kontrolden geçemedi',
    G_GUARD_REJECTED: 'Bekçi itiraz etti',
    R_NO_SAFE_CANDIDATE: 'Güvenli aday yok',
    A1_AUTO_REPLY_OFF: 'Otomatik yayın kapalı',
    A3_STARS: 'Yıldız otomatik yayın sınırının altında',
    A7_LANGUAGE_CONFIDENCE: 'Dil tespiti belirsiz',
    A_NO_DRAFT: 'Taslak yok',
    AI_NO_DECISION: 'Karar modeli yanıt vermedi',
    B_CRITICAL_RISK: 'Kritik risk',
  };
  const reasonText = (c) => REASONS[c] || (c.startsWith('S_DICT_') ? 'Risk kelimesi bulundu' : c);
  const OUT = {
    AUTO: ['Otomatik yayınlanır', 'Yanıt kontrollerden geçti.'],
    DRAFT_ONLY: ['Onay bekler', 'Taslak hazır; yayınlamadan önce bir kişinin onayı gerekir.'],
    BLOCKED: ['Yanıt yazılmaz', 'Bu yorum riskli; işletmeye yalnızca uyarı gösterilir.'],
    NO_ACTION: ['İşlem yok', ''],
  };
  const STATUS = { pending: 'Bekliyor', running: 'Çalışıyor', done: 'Tamam', skipped: 'Atlandı', disabled: 'Kapalı', error: 'Hata' };

  // ---------------------------------------------------------------------------
  // Giriş
  // ---------------------------------------------------------------------------
  function renderLogin() {
    const input = h('input', { type: 'password', placeholder: 'OpenAI API anahtarı', autocomplete: 'off' });
    const err = h('div', { class: 'err' });
    const btn = h('button', { class: 'btn primary large', style: { width: '100%' } }, 'Devam');
    const go = async () => {
      const k = input.value.trim();
      if (!k) { err.textContent = 'Anahtarı girin.'; return; }
      btn.disabled = true; err.textContent = '';
      try {
        const models = await QPL.testKey(k, S.settings);
        const missing = S.settings.models.slice(0, 3).map((m) => m.id).filter((id) => !models.includes(id));
        if (missing.length) toast('Hesapta bulunamayan model: ' + missing.join(', '));
      } catch (e) {
        btn.disabled = false;
        err.textContent = e.message;
        return;
      }
      S.apiKey = k; S.settings.api.demoMode = false; saveSettings(); await storeKey(k);
      S.loggedIn = true; render();
    };
    btn.onclick = go;
    input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    document.getElementById('app').replaceChildren(
      h('div', { class: 'login' },
        h('div', { class: 'panel' },
          h('h1', null, 'Qualytiq Pipeline Lab'),
          h('p', null, 'Başlamak için OpenAI API anahtarınızı girin.'),
          input, err, btn,
          h('div', { style: { marginTop: '10px' } }, h('button', { class: 'btn link', onclick: () => { S.settings.api.demoMode = true; saveSettings(); S.loggedIn = true; render(); } }, 'Anahtarsız dene')),
          h('div', { class: 'note' }, 'Anahtar bu bilgisayarda şifreli saklanır ve yalnızca OpenAI\'a gönderilir.'))));
    setTimeout(() => input.focus(), 30);
  }

  // ---------------------------------------------------------------------------
  // Pencere
  // ---------------------------------------------------------------------------
  const NAV = [
    ['Test', [['test', 'Test'], ['compare', 'Karşılaştır']]],
    ['Yapılandırma', [['pipelines', 'Şemalar'], ['business', 'İşletme'], ['advanced', 'Gelişmiş']]],
    ['Kayıtlar', [['history', 'Geçmiş']]],
  ];
  function render() {
    if (!S.loggedIn) return renderLogin();
    const spent = S.history.reduce((a, r) => a + (r.cost || 0), 0);
    const sidebar = h('nav', { class: 'sidebar' },
      h('div', { class: 'app' }, 'Pipeline Lab'),
      NAV.map(([sec, items]) => [h('div', { class: 'sec' }, sec), items.map(([id, l]) => h('button', { class: 'item' + (S.view === id ? ' on' : ''), onclick: () => { S.view = id; render(); } }, l))]),
      h('div', { class: 'bottom' }, S.settings.api.demoMode ? 'Demo modu' : 'OpenAI bağlı', h('br'), 'Harcanan: ' + usd(spent), h('br'),
        h('button', { class: 'btn link', style: { padding: '2px 0' }, onclick: logout }, S.settings.api.demoMode ? 'Anahtar gir' : 'Çıkış yap')));
    const views = { test: viewTest, compare: viewCompare, pipelines: viewPipelines, business: viewBusiness, advanced: viewAdvanced, history: viewHistory };
    const content = h('main', { class: 'content' }, h('div', { class: 'page' }, views[S.view]()));
    const old = document.querySelector('.content');
    const prevScroll = old ? old.scrollTop : 0;
    document.getElementById('app').replaceChildren(h('div', { class: 'window' }, sidebar, content));
    content.scrollTop = prevScroll;
  }
  async function logout() {
    await storeKey(''); S.apiKey = ''; S.loggedIn = false; S.settings.api.demoMode = false; saveSettings(); render();
  }

  // ---------------------------------------------------------------------------
  // TEST
  // ---------------------------------------------------------------------------
  function reviewGroup(extraRow) {
    const ta = h('textarea', { rows: 3, placeholder: 'Müşteri yorumunu yazın', disabled: S.running, oninput: (e) => (S.review = e.target.value) });
    ta.value = S.review;
    const stars = h('div', { class: 'stars' }, [1, 2, 3, 4, 5].map((n) => h('button', { class: S.stars >= n ? 'on' : '', disabled: S.running, onclick: () => { S.stars = n; render(); } }, '★')));
    const sample = select([['', 'Örnek seç']].concat(QPL.SAMPLE_REVIEWS.map((s, i) => [String(i), s.label])), '', (v) => { if (v === '') return; const s = QPL.SAMPLE_REVIEWS[+v]; S.review = s.text; S.stars = s.stars; render(); }, { disabled: S.running });
    return group(null, [extraRow, stackRow('Yorum', ta), row('Puan', stars), row('Örnek yorum', sample)]);
  }

  function viewTest() {
    const p = pipeById(S.selPipe);
    const pipeSel = select(S.pipelines.map((x) => [x.id, x.name]), p.id, (v) => { S.selPipe = v; LS.set('qpl.selPipe', v); S.ctx = null; S.selStage = null; render(); }, { disabled: S.running });
    const run = h('button', { class: 'btn primary large', onclick: runTest }, 'Çalıştır');
    const stop = h('button', { class: 'btn large', onclick: () => S.abort && S.abort.abort() }, 'Durdur');
    return h('div', null,
      pageHead('Test', 'Bir yorum yazın ve seçtiğiniz şemadan geçirin.', S.running ? stop : run),
      reviewGroup(row('Şema', pipeSel, p.description)),
      h('div', { class: 'group' }, h('div', { class: 'gh' }, 'Pipeline'), pipelineCards(p)),
      S.selStage ? stageDetail(p) : null,
      resultGroup(p));
  }

  function stepOf(id) { return S.ctx && S.ctx.steps ? S.ctx.steps.find((s) => s.id === id) : null; }

  // Kesintisiz hat: aynı gruptaki adımlar (ör. iki yazar) aynı durakta alt alta durur
  function pipelineCards(p) {
    const cols = [];
    p.stages.forEach((st, i) => {
      const key = st.group || st.id;
      const last = cols[cols.length - 1];
      if (last && last.key === key) last.items.push([st, i]);
      else cols.push({ key, items: [[st, i]] });
    });
    const statusOf = (st) => { const step = stepOf(st.id); return !st.enabled ? 'disabled' : step ? step.status : 'pending'; };
    const colState = (c) => {
      const ss = c.items.map(([st]) => statusOf(st));
      if (ss.includes('running')) return 'running';
      if (ss.includes('error')) return 'error';
      if (ss.includes('done')) return 'done';
      if (ss.every((x) => x === 'skipped' || x === 'disabled')) return S.ctx ? 'skipped' : 'pending';
      return 'pending';
    };
    const states = cols.map(colState);
    let reached = -1;
    states.forEach((s, i) => { if (s === 'done' || s === 'running' || s === 'error' || (s === 'skipped' && S.ctx)) reached = i; });
    const fill = cols.length > 1 ? Math.max(0, reached) / (cols.length - 1) : 0;
    return h('div', { class: 'track', style: { '--n': cols.length } },
      h('div', { class: 'rail' }, h('div', { class: 'rail-fill', style: { width: (fill * 100) + "%" } })),
      cols.map((c, ci) => h('div', { class: 'stop' },
        h('div', { class: 'node ' + states[ci] }, states[ci] === 'done' ? '✓' : String(ci + 1)),
        c.items.map(([st]) => {
          const status = statusOf(st);
          const step = stepOf(st.id);
          const llm = QPL.STAGE_TYPES[st.type].llm;
          const meta = step && step.calls && step.calls.length ? `${usd(step.cost)} · ${dur(step.ms)}` : STATUS[status];
          return h('div', { class: `step ${status} ${S.selStage === st.id ? 'sel' : ''}`, onclick: () => { S.selStage = S.selStage === st.id ? null : st.id; S.detailTab = 'summary'; render(); } },
            h('div', { class: 'nm' }, st.name),
            h('div', { class: 'md' }, llm ? modelName(st.model) : 'Kural · ücretsiz'),
            h('div', { class: 'ft' }, meta));
        }))));
  }

  function stageDetail(p) {
    const st = p.stages.find((s) => s.id === S.selStage);
    if (!st) return null;
    const step = stepOf(st.id);
    const T = QPL.STAGE_TYPES[st.type];
    const tabs = T.llm ? [['summary', 'Özet'], ['prompt', 'İstem'], ['response', 'Yanıt'], ['settings', 'Ayarlar']] : [['summary', 'Özet'], ['settings', 'Ayarlar']];
    if (!tabs.find((t) => t[0] === S.detailTab)) S.detailTab = 'summary';
    const head = h('div', { class: 'hstack between', style: { marginBottom: '10px' } },
      h('div', { class: 'gh', style: { padding: '0 12px', fontSize: '13px', color: 'var(--label)' } }, st.name),
      h('div', { class: 'hstack' }, seg(tabs, S.detailTab, (v) => { S.detailTab = v; render(); }), h('button', { class: 'btn link', onclick: () => { S.selStage = null; render(); } }, 'Kapat')));
    let body;
    const calls = step ? step.calls || [] : [];
    if (S.detailTab === 'summary') {
      body = group(null, [
        row('Ne yapar', null, T.desc),
        row('Durum', h('span', { class: 'muted' }, step ? STATUS[step.status] : 'Henüz çalışmadı')),
        T.llm ? row('Model', h('span', { class: 'muted' }, modelName(st.model))) : null,
        calls.length ? row('Token', h('span', { class: 'muted' }, calls.map((c) => `${num(c.usage.input)} girdi · ${num(c.usage.cached)} önbellek · ${num(c.usage.output)} çıktı`).join(' / '))) : null,
        calls.length ? row('Maliyet', h('span', { class: 'muted' }, usd(step.cost, 5))) : null,
        step ? row('Süre', h('span', { class: 'muted' }, dur(step.ms))) : null,
        step && (step.error || step.notes.length) ? stackRow('Not', h('div', { class: 'muted', style: { whiteSpace: 'pre-wrap' } }, step.error || step.notes.join('\n'))) : null,
        step && step.output && !calls.length ? stackRow('Çıktı', h('pre', { class: 'code' }, JSON.stringify(step.output, null, 2))) : null,
      ]);
    } else if (S.detailTab === 'prompt') {
      body = calls.length
        ? calls.map((c) => group(c.label, [stackRow('Sistem istemi', h('pre', { class: 'code' }, c.system)), stackRow('Kullanıcı mesajı', h('pre', { class: 'code' }, c.user))]))
        : group(null, [stackRow('Sistem istemi', h('pre', { class: 'code' }, st.system || '—')), stackRow('Kullanıcı mesajı şablonu', h('pre', { class: 'code' }, st.userTemplate || '—'))], 'Aşama çalıştırıldığında değişkenleri doldurulmuş hâli burada görünür.');
    } else if (S.detailTab === 'response') {
      body = calls.length
        ? calls.map((c) => group(c.label + ' · ' + (c.modelReturned || c.model), [stackRow('Yanıt', h('pre', { class: 'code' }, JSON.stringify(c.parsed, null, 2)))]))
        : group(null, [h('div', { class: 'empty' }, 'Bu aşama henüz çalışmadı.')]);
    } else {
      body = stageSettings(p, st);
    }
    return h('div', { class: 'group' }, head, body);
  }

  function resultGroup(p) {
    const c = S.ctx;
    if (!c) return null;
    const f = c.final;
    if (!f) return group('Sonuç', [row('Pipeline çalışıyor…')]);
    const calls = c.steps.reduce((a, s) => a + (s.calls || []).length, 0);
    const reply = c.draft && f.outcome !== 'BLOCKED' ? c.draft : '';
    return h('div', null,
      group('Sonuç', [
        h('div', { class: 'row', style: { padding: '16px 14px' } }, h('div', { class: 'lbl' }, h('div', { class: 'outcome o-' + f.outcome }, h('span', { class: 'dot' }), OUT[f.outcome][0]), h('small', null, OUT[f.outcome][1] + (f.urgent ? ' İşletmeye acil bildirim gider.' : '')))),
        reply ? stackRow(f.outcome === 'AUTO' ? 'Yayınlanacak yanıt' : 'Taslak', h('div', { class: 'reply' }, reply)) : null,
        f.aiRationale ? stackRow('Karar verenin gerekçesi', h('div', null, h('div', null, f.aiRationale), (f.aiReasons || []).map((r) => h('div', { class: 'muted' }, r)))) : null,
        f.reasons.length ? stackRow(f.aiRationale ? 'Kesin kurallar' : 'Neden', h('div', null, [...new Set(f.reasons.map(reasonText))].map((r) => h('div', { class: 'muted' }, r)))) : null,
      ]),
      h('div', { class: 'group' }, h('div', { class: 'gb metrics' },
        h('div', { class: 'metric' }, h('b', null, usd(c.totalCost, 5)), h('span', null, p.batchPricing ? 'Maliyet (Batch)' : 'Maliyet')),
        h('div', { class: 'metric' }, h('b', null, dur(c.ms)), h('span', null, 'Süre')),
        h('div', { class: 'metric' }, h('b', null, calls), h('span', null, 'Model çağrısı')),
        h('div', { class: 'metric' }, h('b', null, usd(c.totalCost * 2000, 2)), h('span', null, 'Pro kotası (2.000 yanıt)'))),
        c.demo ? h('div', { class: 'gf' }, 'Demo modu: yanıtlar simüle edildi.') : null));
  }

  async function runTest() {
    const p = pipeById(S.selPipe);
    if (!S.review.trim()) return toast('Bir yorum yazın');
    S.running = true; S.ctx = { steps: [], totalCost: 0 }; S.abort = new AbortController(); render();
    try {
      const ctx = await QPL.runPipeline({
        pipeline: p, review: S.review, stars: S.stars, settings: S.settings, apiKey: S.apiKey, signal: S.abort.signal,
        onEvent: (type, data) => { if (type === 'stage') { upsert(S.ctx.steps, data); render(); } },
      });
      S.ctx = ctx; addHistory(p, ctx);
    } catch (e) {
      toast(e.message);
    } finally {
      S.running = false; render();
    }
  }
  function upsert(arr, item) { const i = arr.findIndex((x) => x.id === item.id); const c = clone(item); if (i >= 0) arr[i] = c; else arr.push(c); }
  function addHistory(p, ctx) {
    S.history.unshift({
      ts: new Date().toISOString(), pipelineId: p.id, pipelineName: p.name, review: ctx.review, stars: ctx.stars, demo: ctx.demo,
      outcome: ctx.final.outcome, cost: ctx.totalCost, ms: ctx.ms,
      ctx: { steps: ctx.steps, final: ctx.final, draft: ctx.draft, totalCost: ctx.totalCost, totalTokens: ctx.totalTokens, ms: ctx.ms, demo: ctx.demo },
    });
    saveHistory();
  }

  // ---------------------------------------------------------------------------
  // KARŞILAŞTIR
  // ---------------------------------------------------------------------------
  function viewCompare() {
    if (!S.cmpSel) S.cmpSel = S.pipelines.slice(0, 5).map((p) => p.id);
    const pick = S.pipelines.map((p) => row(p.name, toggle(S.cmpSel.includes(p.id), (on) => { S.cmpSel = on ? S.cmpSel.concat(p.id) : S.cmpSel.filter((x) => x !== p.id); })));
    const run = h('button', { class: 'btn primary large', disabled: S.running, onclick: runCompare }, S.running ? 'Çalışıyor' : 'Karşılaştır');
    return h('div', null,
      pageHead('Karşılaştır', 'Aynı yorumu birden çok şemadan geçirin.', run),
      reviewGroup(null),
      group('Şemalar', pick),
      S.cmpRows.length ? group('Sonuçlar', [h('table', { class: 'list' },
        h('tr', null, h('th', null, 'Şema'), h('th', null, 'Sonuç'), h('th', { style: { width: '45%' } }, 'Yanıt'), h('th', null, 'Maliyet'), h('th', null, 'Süre')),
        S.cmpRows.map((r) => h('tr', { class: r.ctx ? 'click' : '', onclick: () => { if (!r.ctx) return; S.selPipe = r.pid; S.ctx = r.ctx; S.selStage = null; S.view = 'test'; render(); } },
          h('td', null, pipeById(r.pid).name),
          h('td', null, r.final ? h('div', { class: 'outcome o-' + r.final.outcome, style: { fontSize: '13px' } }, h('span', { class: 'dot' }), OUT[r.final.outcome][0]) : r.error ? h('span', { style: { color: 'var(--red)' } }, r.error) : h('span', { class: 'muted' }, 'Bekliyor')),
          h('td', { class: 'small' }, r.final && r.final.outcome !== 'BLOCKED' ? r.draft || '—' : '—'),
          h('td', null, r.final ? usd(r.cost, 5) : ''),
          h('td', null, r.final ? dur(r.ms) : ''))))], 'Ayrıntı için bir satıra tıklayın.') : null);
  }
  async function runCompare() {
    if (!S.review.trim()) return toast('Bir yorum yazın');
    S.running = true; S.cmpRows = S.cmpSel.map((pid) => ({ pid })); render();
    for (const r of S.cmpRows) {
      const p = pipeById(r.pid);
      try {
        const ctx = await QPL.runPipeline({ pipeline: p, review: S.review, stars: S.stars, settings: S.settings, apiKey: S.apiKey });
        Object.assign(r, { final: ctx.final, draft: ctx.draft, cost: ctx.totalCost, ms: ctx.ms, ctx });
        addHistory(p, ctx);
      } catch (e) { r.error = e.message; }
      render();
    }
    S.running = false; render();
  }

  // ---------------------------------------------------------------------------
  // ŞEMALAR
  // ---------------------------------------------------------------------------
  function newStage(type) {
    const P = QPL.PROMPTS;
    const T = QPL.STAGE_TYPES[type];
    const base = { id: type + '_' + Math.random().toString(36).slice(2, 6), type, name: T.label, enabled: true, lane: 'main', runIf: ['always'], effort: 'low', model: T.llm ? 'gpt-6.1-sol' : null, system: '', userTemplate: '' };
    const map = {
      llm_analyze: { name: 'Analist', model: 'gpt-6-luna', draftMode: 'simple', system: P.ANALYZE_SYSTEM, userTemplate: P.ANALYZE_USER },
      llm_write: { name: 'Yazar', system: P.WRITE_SYSTEM, userTemplate: P.WRITE_USER, runIf: ['not_blocked'] },
      llm_candidates: { name: 'Aday yazar', candidates: 3, simpleCandidates: 1, system: P.CANDIDATES_SYSTEM, userTemplate: P.WRITE_USER, runIf: ['not_blocked'] },
      llm_rank: { name: 'Rubrik hakemi', model: 'gpt-6-luna', system: P.RANK_SYSTEM, userTemplate: P.RANK_USER, runIf: ['has_draft'] },
      llm_judge: { name: 'Hakem', model: 'gpt-6.1-sol', effort: 'medium', lane: 'escalation', system: P.JUDGE_SYSTEM, userTemplate: P.JUDGE_USER, runIf: ['grey_zone'] },
      llm_vote: { name: 'Risk oylaması', lane: 'escalation', perspectives: clone(P.PERSPECTIVES), system: P.VOTE_SYSTEM, userTemplate: P.VOTE_USER, runIf: ['escalated'] },
      llm_guard: { name: 'Bekçi', system: P.GUARD_SYSTEM, userTemplate: P.GUARD_USER, runIf: ['auto_candidate'] },
      rules: { name: 'Girdi kontrolü' },
      router: { name: 'Yönlendirici' },
      factcheck: { name: 'Olgu kontrolü', runIf: ['has_draft'] },
      decision: { name: 'Karar (kural)' },
      llm_decide: { name: 'Karar', model: 'gpt-5.6-terra', system: P.DECIDE_SYSTEM, userTemplate: P.DECIDE_USER },
    };
    return Object.assign(base, map[type] || {});
  }

  function stageSettings(p, st) {
    const T = QPL.STAGE_TYPES[st.type];
    const upd = (k, v, rr) => { st[k] = v; savePipes(); if (rr) render(); };
    const modelOpts = S.settings.models.map((m) => [m.id, m.label]);
    if (st.model && !modelInfo(st.model)) modelOpts.push([st.model, st.model]);
    const preset = (D.pipelines.find((x) => x.id === p.id) || { stages: [] }).stages.find((s) => s.id === st.id);
    const condRows = Object.entries(QPL.RUN_IF).filter(([k]) => k !== 'always').map(([k, l]) =>
      row(l, toggle((st.runIf || []).includes(k), (on) => { const r = (st.runIf || []).filter((x) => x !== 'always' && x !== k); if (on) r.push(k); upd('runIf', r.length ? r : ['always'], true); })));
    return h('div', null,
      group('Genel', [
        row('Ad', h('input', { type: 'text', value: st.name, onchange: (e) => upd('name', e.target.value, true) })),
        row('Etkin', toggle(st.enabled, (v) => upd('enabled', v, true))),
        row('Yükseltme adımı', toggle(st.lane === 'escalation', (v) => upd('lane', v ? 'escalation' : 'main', true)), 'Yalnızca etiket; ne zaman çalışacağını koşullar belirler.'),
        T.llm ? row('Model', select(modelOpts, st.model, (v) => upd('model', v, true))) : null,
        T.llm ? row('Düşünme düzeyi', select([['none', 'Kapalı'], ['minimal', 'En az'], ['low', 'Düşük'], ['medium', 'Orta'], ['high', 'Yüksek']], st.effort || 'low', (v) => upd('effort', v, true)), 'reasoning_effort') : null,
        st.type === 'llm_analyze' ? row('Taslak', select([['simple', 'Yalnızca basit yorumlarda'], ['always', 'Her yorumda'], ['never', 'Yazma']], st.draftMode || 'simple', (v) => upd('draftMode', v))) : null,
        st.type === 'llm_candidates' ? row('Aday sayısı', h('input', { type: 'number', min: 1, max: 5, value: st.candidates || 3, onchange: (e) => upd('candidates', +e.target.value) }), 'Karmaşık yorumlarda') : null,
      ]),
      group('Ne zaman çalışır', condRows, 'Hiçbiri seçili değilse her zaman çalışır. Birden fazla seçiliyse hepsi sağlanmalıdır.'),
      T.llm ? group('İstem', [
        stackRow('Sistem istemi', h('textarea', { class: 'code', rows: 12, onchange: (e) => upd('system', e.target.value) }, st.system || '')),
        stackRow('Kullanıcı mesajı', h('textarea', { class: 'code', rows: 7, onchange: (e) => upd('userTemplate', e.target.value) }, st.userTemplate || '')),
        st.type === 'llm_vote' ? stackRow('Bakış açıları (JSON)', h('textarea', { class: 'code', rows: 6, onchange: (e) => { try { upd('perspectives', JSON.parse(e.target.value)); } catch { toast('Geçersiz JSON'); } } }, JSON.stringify(st.perspectives || [], null, 2))) : null,
      ], 'Değişkenler: {{business}} {{kb}} {{examples}} {{review}} {{stars}} {{signals}} {{analysis}} {{draft}} {{candidates}} {{feedback}}') : null,
      preset && T.llm ? h('div', null, h('button', { class: 'btn', onclick: () => { Object.assign(st, clone(preset)); savePipes(); render(); toast('Varsayılana döndü'); } }, 'Varsayılana döndür')) : null);
  }

  function viewPipelines() {
    if (!S.editPipe || !S.pipelines.find((p) => p.id === S.editPipe)) S.editPipe = S.selPipe;
    const p = pipeById(S.editPipe);
    const isPreset = !!D.pipelines.find((x) => x.id === p.id);
    const st = p.stages.find((s) => s.id === S.editStage);
    if (st) {
      return h('div', null,
        h('button', { class: 'btn link', style: { paddingLeft: 0, marginBottom: '8px' }, onclick: () => { S.editStage = null; render(); } }, '‹ ' + p.name),
        pageHead(st.name, QPL.STAGE_TYPES[st.type].desc),
        stageSettings(p, st),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn destructive', onclick: () => { p.stages = p.stages.filter((s) => s.id !== st.id); savePipes(); S.editStage = null; render(); } }, 'Adımı sil'));
    }
    const typeSel = select(Object.entries(QPL.STAGE_TYPES).map(([k, v]) => [k, v.label]), 'llm_write', () => {});
    return h('div', null,
      pageHead('Şemalar', 'Hazır şemaları düzenleyin veya kendi şemanızı oluşturun.', h('button', { class: 'btn primary large', onclick: () => { S.selPipe = p.id; LS.set('qpl.selPipe', p.id); S.ctx = null; S.view = 'test'; render(); } }, 'Test et')),
      group(null, [
        row('Şema', select(S.pipelines.map((x) => [x.id, x.name]), p.id, (v) => { S.editPipe = v; render(); })),
        row('Ad', h('input', { type: 'text', value: p.name, onchange: (e) => { p.name = e.target.value; savePipes(); render(); } })),
        stackRow('Açıklama', h('textarea', { rows: 2, onchange: (e) => { p.description = e.target.value; savePipes(); } }, p.description || '')),
        row('Batch fiyatıyla hesapla', toggle(p.batchPricing, (v) => { p.batchPricing = v; savePipes(); }), 'Maliyet %50 düşük hesaplanır.'),
      ]),
      group('Adımlar', p.stages.map((s, i) => h('div', { class: 'row click', onclick: () => { S.editStage = s.id; render(); } },
        h('div', { class: 'lbl' }, `${i + 1}. ${s.name}`, h('small', null, (QPL.STAGE_TYPES[s.type].llm ? modelName(s.model) : 'Kural') + (s.enabled ? '' : ' · kapalı'))),
        h('div', { class: 'ctl' },
          h('button', { class: 'btn link', disabled: i === 0, onclick: (e) => { e.stopPropagation(); [p.stages[i - 1], p.stages[i]] = [p.stages[i], p.stages[i - 1]]; savePipes(); render(); } }, 'Yukarı'),
          h('button', { class: 'btn link', disabled: i === p.stages.length - 1, onclick: (e) => { e.stopPropagation(); [p.stages[i + 1], p.stages[i]] = [p.stages[i], p.stages[i + 1]]; savePipes(); render(); } }, 'Aşağı'),
          h('span', { class: 'chev' }, '›')))), 'Adımlar yukarıdan aşağı sırayla çalışır. Aynı gruptaki adımlar akışta aynı durakta gösterilir; koşullarına göre yalnızca biri çalışır.'),
      group('Adım ekle', [row(typeSel, h('button', { class: 'btn', onclick: () => { const ns = newStage(typeSel.value); const di = p.stages.findIndex((s) => s.type === 'decision'); if (di >= 0) p.stages.splice(di, 0, ns); else p.stages.push(ns); savePipes(); S.editStage = ns.id; render(); } }, 'Ekle'))]),
      h('div', { class: 'hstack' },
        h('button', { class: 'btn', onclick: () => { const np = { id: 'custom-' + Date.now(), name: 'Yeni şema', description: '', batchPricing: false, stages: ['rules', 'llm_analyze', 'factcheck', 'decision'].map(newStage) }; np.stages[1].draftMode = 'always'; S.pipelines.push(np); savePipes(); S.editPipe = np.id; render(); } }, 'Yeni şema'),
        h('button', { class: 'btn', onclick: () => { const c = clone(p); c.id = 'custom-' + Date.now(); c.name = p.name + ' kopya'; S.pipelines.push(c); savePipes(); S.editPipe = c.id; render(); } }, 'Kopyala'),
        h('button', { class: 'btn', onclick: () => jsonSheet(p) }, 'JSON'),
        isPreset
          ? h('button', { class: 'btn', onclick: () => { Object.assign(p, clone(D.pipelines.find((x) => x.id === p.id))); savePipes(); render(); toast('Varsayılana döndü'); } }, 'Varsayılana döndür')
          : h('button', { class: 'btn destructive', onclick: () => { S.pipelines = S.pipelines.filter((x) => x.id !== p.id); savePipes(); S.editPipe = null; render(); } }, 'Şemayı sil')));
  }

  function jsonSheet(p) {
    const ta = h('textarea', { class: 'code', rows: 18 }, JSON.stringify(p, null, 2));
    const bg = h('div', { class: 'sheet-bg' });
    bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
    bg.appendChild(h('div', { class: 'sheet' },
      h('h2', { style: { margin: '0 0 12px', fontSize: '15px' } }, 'Şema JSON'),
      ta,
      h('div', { class: 'hstack', style: { marginTop: '12px', justifyContent: 'flex-end' } },
        h('button', { class: 'btn', onclick: () => bg.remove() }, 'Kapat'),
        h('button', { class: 'btn', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(ta.value); toast('Kopyalandı'); } }, 'Kopyala'),
        h('button', { class: 'btn primary', onclick: () => { try { const o = JSON.parse(ta.value); if (!Array.isArray(o.stages)) throw new Error('stages yok'); o.id = 'custom-' + Date.now(); S.pipelines.push(o); savePipes(); S.editPipe = o.id; bg.remove(); render(); } catch (e) { toast('Geçersiz JSON'); } } }, 'Yeni şema olarak ekle'))));
    document.body.appendChild(bg);
  }

  // ---------------------------------------------------------------------------
  // İŞLETME
  // ---------------------------------------------------------------------------
  function viewBusiness() {
    const b = S.settings.business;
    const set = (k, v, rr) => { b[k] = v; saveSettings(); if (rr) render(); };
    const text = (k) => h('input', { type: 'text', value: b[k] || '', onchange: (e) => set(k, e.target.value) });
    const list = (k, ph) => h('input', { type: 'text', value: (b[k] || []).join(', '), placeholder: ph, onchange: (e) => set(k, e.target.value.split(',').map((x) => x.trim()).filter(Boolean)) });
    return h('div', null,
      pageHead('İşletme', 'Yanıtların nasıl yazılacağını belirleyin. Bu ayarlar tüm şemalarda kullanılır.'),
      group('Kimlik', [
        row('İşletme adı', text('name')),
        row('Sektör', select([['restoran', 'Restoran / kafe'], ['otel', 'Otel'], ['klinik', 'Klinik'], ['güzellik', 'Güzellik'], ['perakende', 'Perakende'], ['diğer', 'Diğer']], b.sector, (v) => set('sector', v))),
        row('Şehir', text('city')),
      ]),
      group('Yanıt', [
        row('Ton', seg([['samimi', 'Samimi'], ['resmî', 'Resmî'], ['premium', 'Premium']], b.tone, (v) => set('tone', v, true))),
        row('Hitap', seg([['siz', 'Siz'], ['sen', 'Sen']], b.address, (v) => set('address', v, true))),
        row('Uzunluk', seg([['kısa', 'Kısa'], ['orta', 'Orta'], ['uzun', 'Uzun']], b.length, (v) => set('length', v, true))),
        row('Teşekkür et', toggle(b.thank, (v) => set('thank', v))),
        row('Tekrar davet et', toggle(b.invite, (v) => set('invite', v))),
        row('Olumsuz yorumda özür dile', toggle(b.apologizeOnNegative, (v) => set('apologizeOnNegative', v))),
        row('Emoji kullan', toggle(b.useEmoji, (v) => set('useEmoji', v))),
        row('Yorumun dilinde yanıtla', toggle(b.replyInReviewLanguage, (v) => set('replyInReviewLanguage', v))),
        row('İmza', text('signature')),
        row('Şikâyet için iletişim', text('contactChannel'), 'Olumsuz yorumlarda müşteri buraya yönlendirilir.'),
      ]),
      group('Kurallar', [
        row('Desteklenen diller', list('languages', 'tr, en, de')),
        row('Kullanılmayacak ifadeler', list('bannedPhrases', 'virgülle ayırın')),
        row('Mutlaka geçecek ifadeler', list('requiredPhrases', 'virgülle ayırın')),
        stackRow('Ek talimat', h('textarea', { rows: 2, onchange: (e) => set('customInstructions', e.target.value) }, b.customInstructions || '')),
        row('Sağlık uyum modu', toggle(b.healthComplianceMode, (v) => set('healthComplianceMode', v)), 'Tedavi ve hasta bilgisi içeren ifadeleri engeller.'),
      ]),
      group('Otomatik yayın', [
        row('Otomatik yayın', toggle(b.autoReplyEnabled, (v) => set('autoReplyEnabled', v))),
        row('En az yıldız', h('input', { type: 'number', min: 1, max: 5, value: b.autoMinStars, onchange: (e) => set('autoMinStars', +e.target.value) })),
        row('Onaylanmış yanıt sayısı', h('input', { type: 'number', min: 0, value: b.approvedAiReplies, onchange: (e) => set('approvedAiReplies', +e.target.value) }), `${S.settings.thresholds.learningPeriodApprovals} altında tüm yanıtlar onaya gider.`),
      ]),
      group('Bilgi bankası', (b.kb || []).map((k, i) => row(h('input', { type: 'text', class: 'wide', value: k.text, onchange: (e) => { k.text = e.target.value; saveSettings(); } }),
        h('button', { class: 'btn link destructive', onclick: () => { b.kb.splice(i, 1); saveSettings(); render(); } }, 'Sil'))).concat(
        row(h('button', { class: 'btn link', style: { paddingLeft: 0 }, onclick: () => { b.kb.push({ id: 'kb_' + Date.now().toString(36), text: '' }); saveSettings(); render(); } }, 'Bilgi ekle'))), 'Yanıtlarda yalnızca bu bilgiler kullanılabilir.'),
      group('Örnek yanıtlar', (b.examples || []).map((ex, i) => stackRow(h('div', { class: 'hstack between' }, h('span', null, ex.review || 'Yeni örnek'), h('button', { class: 'btn link destructive', onclick: () => { b.examples.splice(i, 1); saveSettings(); render(); } }, 'Sil')),
        h('div', null, h('input', { type: 'text', class: 'wide', value: ex.review, placeholder: 'Yorum', onchange: (e) => { ex.review = e.target.value; saveSettings(); } }), h('div', { style: { height: '6px' } }), h('textarea', { rows: 2, placeholder: 'Onaylanmış yanıt', onchange: (e) => { ex.reply = e.target.value; saveSettings(); } }, ex.reply)))).concat(
        row(h('button', { class: 'btn link', style: { paddingLeft: 0 }, onclick: () => { b.examples.push({ review: '', stars: 5, reply: '' }); saveSettings(); render(); } }, 'Örnek ekle'))), 'Modeller bu yanıtların üslubunu örnek alır.'),
      h('button', { class: 'btn', onclick: () => { S.settings.business = clone(D.business); saveSettings(); render(); } }, 'Varsayılana döndür'));
  }

  // ---------------------------------------------------------------------------
  // GELİŞMİŞ
  // ---------------------------------------------------------------------------
  const TH = [
    ['riskMedium', 'Orta risk eşiği'], ['riskHigh', 'Yüksek risk eşiği'], ['riskCritical', 'Kritik risk eşiği'],
    ['autoConfidence', 'Otomatik yayın için en az güven'], ['blockConfidence', 'Anlaşılamadı sınırı'],
    ['triggerConfidence', 'Yükseltme: güven eşiği'], ['triggerCriticalRisk', 'Yükseltme: kritik risk eşiği'], ['triggerOtherRisk', 'Yükseltme: diğer risk eşiği'],
    ['greyZoneLow', 'Hakeme gönderme eşiği'], ['voteCritical', 'Oylama: kritik oy'], ['voteMedium', 'Oylama: orta oy'],
    ['longReviewChars', 'Uzun yorum (karakter)'], ['learningPeriodApprovals', 'Öğrenme dönemi (onay)'], ['maxRetries', 'Yeniden yazma hakkı'],
  ];
  function viewAdvanced() {
    const tabs = [['models', 'Modeller'], ['thresholds', 'Eşikler'], ['rules', 'Kurallar'], ['api', 'API']];
    let body;
    if (S.advTab === 'models') {
      const ms = S.settings.models;
      const cell = (m, k, t) => h('input', { type: t || 'number', step: 'any', value: m[k], onchange: (e) => { m[k] = t === 'text' ? e.target.value : +e.target.value; saveSettings(); } });
      body = h('div', null,
        group('Fiyatlar (1 milyon token, USD)', [h('table', { class: 'list' },
          h('tr', null, h('th', null, 'Model kimliği'), h('th', null, 'Ad'), h('th', null, 'Girdi'), h('th', null, 'Önbellek'), h('th', null, 'Çıktı'), h('th')),
          ms.map((m, i) => h('tr', null, h('td', null, cell(m, 'id', 'text')), h('td', null, cell(m, 'label', 'text')), h('td', null, cell(m, 'input')), h('td', null, cell(m, 'cached')), h('td', null, cell(m, 'output')),
            h('td', null, h('button', { class: 'btn link destructive', onclick: () => { ms.splice(i, 1); saveSettings(); render(); } }, 'Sil')))))], 'Fiyatları OpenAI fiyat sayfasından teyit edin. Model kimliği hesabınızda farklıysa burada değiştirin.'),
        h('div', { class: 'hstack' },
          h('button', { class: 'btn', onclick: () => { ms.push({ id: 'model-id', label: 'Yeni model', input: 0, cached: 0, output: 0 }); saveSettings(); render(); } }, 'Model ekle'),
          h('button', { class: 'btn', onclick: () => { S.settings.models = clone(D.models); saveSettings(); render(); } }, 'Varsayılana döndür')));
    } else if (S.advTab === 'thresholds') {
      const t = S.settings.thresholds;
      body = h('div', null,
        group(null, TH.map(([k, l]) => row(l, h('input', { type: 'number', step: 'any', value: t[k], onchange: (e) => { t[k] = +e.target.value; saveSettings(); } })))),
        h('button', { class: 'btn', onclick: () => { S.settings.thresholds = clone(D.thresholds); saveSettings(); render(); } }, 'Varsayılana döndür'));
    } else if (S.advTab === 'rules') {
      const d = S.settings.dictionary, of = S.settings.outputFilter;
      const area = (obj, k, l) => stackRow(l, h('textarea', { rows: 2, onchange: (e) => { obj[k] = e.target.value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean); saveSettings(); } }, (obj[k] || []).join(', ')));
      const lv = { medium: 'Orta', high: 'Yüksek', critical: 'Kritik' };
      body = h('div', null,
        group('Risk kelimeleri', [area(d, 'legal', 'Hukuki'), area(d, 'medical', 'Sağlık'), area(d, 'threat', 'Tehdit'), area(d, 'defamation', 'Kişiye suçlama'), area(d, 'special_pii', 'Özel nitelikli veri')], 'Bu kelimeler geçen yorumlar üst modele gönderilir ve en az onaya düşer.'),
        group('Yanıt kontrolü', [area(of, 'discountWords', 'Vaat kelimeleri'), area(of, 'competitors', 'Rakip adları')], 'Taslakta bu kelimeler geçerse yanıt yeniden yazdırılır.'),
        group('Risk sonuçları', QPL.RISK_KEYS.map((k) => row(QPL.RISK_LABELS[k], h('div', { class: 'hstack' }, ['medium', 'high', 'critical'].map((lvl) =>
          select([['DRAFT_ONLY', lv[lvl] + ': onay'], ['BLOCKED', lv[lvl] + ': engel']], S.settings.riskMatrix[k][lvl][0], (v) => { S.settings.riskMatrix[k][lvl][0] = v; saveSettings(); }))))), 'Her risk seviyesinde yorumun onaya mı gideceğini yoksa engelleneceğini mi belirler.'));
    } else {
      const a = S.settings.api;
      const set = (k, v) => { a[k] = v; saveSettings(); };
      body = h('div', null,
        group(null, [
          row('API adresi', h('input', { type: 'text', value: a.baseUrl, onchange: (e) => set('baseUrl', e.target.value) })),
          row('Zaman aşımı (sn)', h('input', { type: 'number', value: a.timeoutSec, onchange: (e) => set('timeoutSec', +e.target.value) })),
          row('Yapılandırılmış çıktı (strict JSON)', toggle(a.useStrictSchema, (v) => set('useStrictSchema', v))),
          row('Düşünme düzeyini gönder', toggle(a.useReasoningEffort, (v) => set('useReasoningEffort', v)), 'Desteklemeyen modellerde kapatın.'),
          row('Demo modu', toggle(a.demoMode, (v) => { set('demoMode', v); render(); }), 'OpenAI çağrılmaz; yanıtlar simüle edilir.'),
        ]),
        group('Anahtar', [row(S.apiKey ? S.apiKey.slice(0, 7) + '•••' + S.apiKey.slice(-4) : 'Anahtar yok',
          h('div', { class: 'hstack' },
            h('button', { class: 'btn', onclick: async () => { if (!S.apiKey) return toast('Anahtar yok'); try { await QPL.testKey(S.apiKey, S.settings); toast('Bağlantı çalışıyor'); } catch (e) { toast(e.message); } } }, 'Test et'),
            h('button', { class: 'btn', onclick: logout }, 'Değiştir')))]),
        h('button', { class: 'btn destructive', onclick: () => { if (!confirm('Tüm ayarlar, şemalar ve geçmiş silinsin mi?')) return; ['qpl.settings', 'qpl.pipelines', 'qpl.history'].forEach((k) => localStorage.removeItem(k)); location.reload(); } }, 'Her şeyi sıfırla'));
    }
    return h('div', null, pageHead('Gelişmiş', 'Modeller, eşikler, kurallar ve bağlantı.', seg(tabs, S.advTab, (v) => { S.advTab = v; render(); })), body);
  }

  // ---------------------------------------------------------------------------
  // GEÇMİŞ
  // ---------------------------------------------------------------------------
  function viewHistory() {
    const hist = S.history;
    const total = hist.reduce((a, r) => a + (r.cost || 0), 0);
    const by = {};
    for (const r of hist) { const x = (by[r.pipelineId] = by[r.pipelineId] || { name: r.pipelineName, n: 0, cost: 0 }); x.n++; x.cost += r.cost || 0; }
    return h('div', null,
      pageHead('Geçmiş', 'Son 60 çalıştırma bu bilgisayarda saklanır.', hist.length ? h('button', { class: 'btn', onclick: () => { S.history = []; saveHistory(); render(); } }, 'Temizle') : null),
      h('div', { class: 'group' }, h('div', { class: 'gb metrics' },
        h('div', { class: 'metric' }, h('b', null, usd(total)), h('span', null, 'Toplam harcama')),
        h('div', { class: 'metric' }, h('b', null, hist.length), h('span', null, 'Çalıştırma')),
        h('div', { class: 'metric' }, h('b', null, hist.length ? usd(total / hist.length, 5) : '—'), h('span', null, 'Yorum başına')),
        h('div', { class: 'metric' }, h('b', null, hist.length ? usd((total / hist.length) * 2000, 2) : '—'), h('span', null, 'Pro kotası tahmini')))),
      Object.keys(by).length ? group('Şema başına ortalama', Object.values(by).map((x) => row(x.name, h('span', { class: 'muted' }, `${usd(x.cost / x.n, 5)} · ${x.n} çalıştırma`)))) : null,
      hist.length
        ? group('Çalıştırmalar', [h('table', { class: 'list' },
            h('tr', null, h('th', null, 'Tarih'), h('th', null, 'Şema'), h('th', null, 'Yorum'), h('th', null, 'Sonuç'), h('th', null, 'Maliyet')),
            hist.map((r) => h('tr', { class: 'click', onclick: () => { if (!S.pipelines.find((p) => p.id === r.pipelineId)) return toast('Şema silinmiş'); S.selPipe = r.pipelineId; S.ctx = Object.assign({ review: r.review, stars: r.stars }, r.ctx); S.review = r.review; S.stars = r.stars; S.selStage = null; S.view = 'test'; render(); } },
              h('td', { class: 'small muted' }, new Date(r.ts).toLocaleString('tr-TR')),
              h('td', null, r.pipelineName),
              h('td', { class: 'small' }, (r.review || '').slice(0, 70)),
              h('td', null, h('div', { class: 'outcome o-' + r.outcome, style: { fontSize: '13px' } }, h('span', { class: 'dot' }), OUT[r.outcome][0])),
              h('td', null, usd(r.cost, 5)))))])
        : group(null, [h('div', { class: 'empty' }, 'Henüz çalıştırma yok.')]));
  }

  // ---------------------------------------------------------------------------
  (async function boot() {
    // Yeni hazır şema ve model listesi sürümü: eski hazır şemalar kaldırılır, özel şemalar korunur
    if (LS.get('qpl.presetVersion', 0) < QPL.PRESET_VERSION) {
      const custom = S.pipelines.filter((p) => String(p.id).startsWith('custom-'));
      S.pipelines = clone(D.pipelines).concat(custom);
      S.settings.models = clone(D.models);
      S.selPipe = D.pipelines[0].id;
      savePipes(); saveSettings();
      LS.set('qpl.presetVersion', QPL.PRESET_VERSION);
      LS.set('qpl.selPipe', S.selPipe);
    }
    S.settings.riskMatrix = mergeDeep(clone(D.riskMatrix), S.settings.riskMatrix || {});
    if (!S.pipelines.find((p) => p.id === S.selPipe)) S.selPipe = S.pipelines[0].id;
    S.apiKey = await loadKey();
    S.loggedIn = !!S.apiKey || S.settings.api.demoMode;
    render();
  })();
})();
