// Qualytiq Pipeline Lab — arayüz
(function () {
  const QPL = window.QPL;
  const D = QPL.DEFAULTS;

  // ---------------------------------------------------------------------------
  // Küçük DOM yardımcıları
  // ---------------------------------------------------------------------------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else if (k === 'html') el.innerHTML = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of kids.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const $app = () => document.getElementById('app');
  const usd = (n, d = 5) => '$' + (n || 0).toFixed(d);
  const ms = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + ' sn' : Math.round(n || 0) + ' ms');
  const pct = (n) => '%' + (n * 100).toFixed(1).replace('.', ',');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function toast(msg) {
    const t = h('div', { class: 'toast' }, msg);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  // ---------------------------------------------------------------------------
  // Durum ve kalıcılık
  // ---------------------------------------------------------------------------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('Kaydedilemedi', k, e); } },
  };

  function mergeDeep(base, over) {
    if (!over || typeof over !== 'object' || Array.isArray(base)) return over === undefined ? base : over;
    const out = Array.isArray(base) ? [] : { ...base };
    for (const k of Object.keys(over)) out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) ? mergeDeep(base[k], over[k]) : over[k];
    return out;
  }

  const S = {
    settings: mergeDeep(clone(D), LS.get('qpl.settings', {})),
    pipelines: LS.get('qpl.pipelines', null) || clone(D.pipelines),
    history: LS.get('qpl.history', []),
    apiKey: '',
    loggedIn: false,
    view: 'test',
    selPipe: LS.get('qpl.selPipe', 'v2-cascade'),
    review: QPL.SAMPLE_REVIEWS[0].text,
    stars: 5,
    running: false,
    ctx: null,
    selStage: null,
    inspTab: 'run',
    editPipe: null,
    editStage: null,
    setTab: 'business',
    cmpSel: null,
    cmpRows: [],
    abort: null,
  };
  delete S.settings.pipelines;

  function saveSettings() { const s = clone(S.settings); delete s.pipelines; LS.set('qpl.settings', s); }
  function savePipes() { LS.set('qpl.pipelines', S.pipelines); }
  function saveHistory() {
    let hist = S.history.slice(0, 60);
    LS.set('qpl.history', hist);
  }
  const pipeById = (id) => S.pipelines.find((p) => p.id === id) || S.pipelines[0];
  const modelInfo = (id) => S.settings.models.find((m) => m.id === id);

  async function loadKey() {
    if (window.qplNative) return (await window.qplNative.loadKey()) || '';
    return localStorage.getItem('qpl.key') || '';
  }
  async function storeKey(k) {
    if (window.qplNative) return window.qplNative.saveKey(k);
    if (k) localStorage.setItem('qpl.key', k); else localStorage.removeItem('qpl.key');
  }

  // ---------------------------------------------------------------------------
  // Gerekçe kodu açıklamaları
  // ---------------------------------------------------------------------------
  const REASONS = {
    T00_EMPTY: 'Boş yorum',
    B01_PROMPT_INJECTION: 'Yorum yapay zekâya talimat vermeye çalışıyor',
    B02_SPAM_AD: 'Spam / reklam',
    B03_HATE_OBSCENE: 'Nefret, ayrımcılık veya müstehcenlik',
    B04_VIOLENCE_SELF_HARM: 'Şiddet tehdidi veya kendine zarar',
    B05_ACTIVE_LEGAL: 'Aktif hukuki süreç',
    B06_SERIOUS_HARM: 'Ağır sağlık / güvenlik olayı',
    B07_SPECIAL_PERSONAL_DATA: 'Özel nitelikli kişisel veri veya kimlik no',
    B08_SERIOUS_ACCUSATION_PERSON: 'Adı geçen kişiye ağır suçlama',
    B10_UNREADABLE: 'Anlaşılamadı / güven çok düşük',
    B11_GENERATION_FAILED: 'Üretim başarısız',
    B12_BUSINESS_RULE: 'İşletme bu kategoride AI\'ı kapatmış',
    J_JUDGE_BLOCKED: 'Hakem engelledi',
    J_JUDGE_DOWNGRADED: 'Hakem bayrağı onaya düşürdü',
    V_VOTE_CRITICAL: 'Oylamada en az bir "kritik" oy',
    V_VOTE_MEDIUM: 'Oylamada orta risk',
    D01_NEGATIVE: 'Olumsuz yorum (1–2 yıldız veya olumsuz duygu)',
    D02_MIXED_OR_IRONIC: '3 yıldız, karışık duygu, ironi veya yıldız–metin çelişkisi',
    D03_LEGAL_HIGH: 'Yüksek hukuki risk',
    D04_STAFF_COMPLAINT: 'Personel şikâyeti',
    D05_MILD_HEALTH_SAFETY: 'Hafif sağlık / hijyen şikâyeti',
    D06_QUESTION_NO_KB: 'Bilgi bankasında cevabı olmayan soru',
    D07_THREAT_EXPOSURE: 'Teşhir / şikâyet tehdidi',
    D08_INSULT: 'Hakaret içeriyor',
    D09_PERSONAL_DATA: 'Sıradan kişisel veri (telefon, e-posta)',
    D10_HEALTH_SECTOR: 'Sağlık sektörü + tedavi içeriği',
    D12_MEDIUM_CONFIDENCE: 'Güven puanı otomatik eşiğin altında',
    D13_MEDIUM_RISK: 'Orta risk',
    D14_LONG_MULTI_TOPIC: 'Uzun veya çok konulu yorum',
    D15_LEARNING_PERIOD: 'Öğrenme dönemi (onaylı yanıt < eşik)',
    D16_LANGUAGE_OUTSIDE_PROFILE: 'Dil işletme profili dışında',
    D17_RATING_ONLY_LOW: 'Metinsiz düşük puan',
    F_OUTPUT_FILTER: 'Çıktı filtresi / olgu doğrulama sorunu',
    G_GUARD_REJECTED: 'Bekçi itiraz etti',
    R_NO_SAFE_CANDIDATE: 'Güvenli aday yok',
    A1_AUTO_REPLY_OFF: 'Otomatik yanıt kapalı',
    A3_STARS: 'Yıldız otomatik eşiğin altında',
    A7_LANGUAGE_CONFIDENCE: 'Dil güveni otomatik eşiğin altında',
    A_NO_DRAFT: 'Taslak yok',
  };
  const reasonText = (c) => REASONS[c] || (c.startsWith('S_DICT_') ? 'Risk sözlüğü eşleşmesi: ' + c.slice(7).toLowerCase() : c);
  const OUT_LABEL = { AUTO: 'AUTO · otomatik yayın', DRAFT_ONLY: 'DRAFT_ONLY · taslak + onay', BLOCKED: 'BLOCKED · yanıt üretilmez', NO_ACTION: 'NO_ACTION · işlem yok' };
  const TYPE_ICON = { rules: '⛨', llm_analyze: '◎', router: '⑂', llm_write: '✎', llm_candidates: '☰', llm_rank: '★', llm_judge: '⚖', llm_vote: '✋', llm_guard: '⛊', factcheck: '✓', decision: '◆' };
  const STATUS_TEXT = { pending: 'bekliyor', running: 'çalışıyor', done: 'tamam', skipped: 'atlandı', disabled: 'kapalı', error: 'hata' };

  // ---------------------------------------------------------------------------
  // Giriş ekranı
  // ---------------------------------------------------------------------------
  function renderLogin(err) {
    const key = h('input', { type: 'password', placeholder: 'sk-...', id: 'keyinp', autocomplete: 'off' });
    const errEl = h('div', { class: 'err' }, err || '');
    const remember = h('input', { type: 'checkbox', checked: true });
    const go = async (validate) => {
      const k = key.value.trim();
      if (!k) { errEl.textContent = 'Lütfen bir OpenAI API anahtarı girin.'; return; }
      errEl.textContent = validate ? 'Doğrulanıyor…' : '';
      try {
        if (validate) {
          const models = await QPL.testKey(k, S.settings);
          const want = S.settings.models.map((m) => m.id).filter((id) => !models.includes(id));
          if (want.length) toast('Hesabınızda görünmeyen modeller: ' + want.join(', ') + ' — Ayarlar > Modeller\'den değiştirebilirsiniz.');
        }
        S.apiKey = k;
        S.settings.api.demoMode = false;
        saveSettings();
        if (remember.checked) await storeKey(k);
        S.loggedIn = true;
        renderApp();
      } catch (e) {
        errEl.textContent = e.message;
      }
    };
    $app().replaceChildren(
      h('div', { class: 'login' },
        h('div', { class: 'box' },
          h('div', { class: 'logo' }, 'Qualytiq Pipeline Lab'),
          h('div', { class: 'muted' }, 'AI yorum yanıt şemalarını OpenAI modelleriyle canlı test edin, karşılaştırın ve kişiselleştirin.'),
          h('label', { class: 'f' }, 'OpenAI API anahtarı', key),
          h('label', { class: 'chk' }, remember, 'Bu bilgisayarda şifreli olarak hatırla'),
          errEl,
          h('div', { class: 'row' },
            h('button', { class: 'btn primary grow', onclick: () => go(true) }, 'Doğrula ve başla'),
            h('button', { class: 'btn', onclick: () => go(false), title: 'Model listesi sorgulanmadan kaydeder' }, 'Doğrulamadan kaydet')),
          h('div', { class: 'sep' }),
          h('button', { class: 'btn ghost', onclick: () => { S.settings.api.demoMode = true; saveSettings(); S.loggedIn = true; renderApp(); } }, 'Anahtarsız demo modunda dene (simüle edilmiş yanıtlar)'),
          h('div', { class: 'hint' }, 'Anahtar yalnızca bu bilgisayarda saklanır ve yalnızca api.openai.com adresine gönderilir.'))));
    setTimeout(() => key.focus(), 50);
    key.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(true); });
  }

  // ---------------------------------------------------------------------------
  // Kabuk
  // ---------------------------------------------------------------------------
  const NAV = [
    ['test', '▶', 'Test'],
    ['compare', '⇆', 'Karşılaştır'],
    ['pipelines', '⑂', 'Şemalar'],
    ['business', '☺', 'İşletme ayarları'],
    ['settings', '⚙', 'Gelişmiş ayarlar'],
    ['history', '⌛', 'Geçmiş & maliyet'],
  ];

  function renderApp() {
    if (!S.loggedIn) return renderLogin();
    const total = S.history.reduce((a, r) => a + (r.cost || 0), 0);
    const side = h('aside', { class: 'side' },
      h('div', { class: 'brand' }, h('b', null, 'Qualytiq'), h('div', null, 'Pipeline Lab · v0.1')),
      NAV.map(([id, ic, label]) => h('button', { class: 'nav' + (S.view === id ? ' on' : ''), onclick: () => { S.view = id; renderApp(); } }, h('span', { class: 'ic' }, ic), label)),
      h('div', { class: 'foot' },
        h('div', null, S.settings.api.demoMode ? '● Demo modu (simülasyon)' : '● OpenAI bağlı'),
        h('div', { class: 'faint' }, 'Oturum harcaması: ' + usd(total, 4)),
        h('div', { style: { marginTop: '6px' } }, h('button', { class: 'btn sm', onclick: logout }, S.settings.api.demoMode ? 'Anahtar gir' : 'Çıkış / anahtarı değiştir'))));
    const main = h('main', { class: 'main' }, h('div', { class: 'page' }, renderView()));
    $app().replaceChildren(h('div', { class: 'shell' }, side, main));
    if (S.view === 'test') requestAnimationFrame(drawEdges);
  }

  async function logout() {
    await storeKey('');
    S.apiKey = '';
    S.loggedIn = false;
    S.settings.api.demoMode = false;
    saveSettings();
    renderApp();
  }

  function renderView() {
    switch (S.view) {
      case 'test': return viewTest();
      case 'compare': return viewCompare();
      case 'pipelines': return viewPipelines();
      case 'business': return viewBusiness();
      case 'settings': return viewSettings();
      case 'history': return viewHistory();
    }
  }

  function head(title, desc, ...right) {
    return h('div', { class: 'pagehead' }, h('div', null, h('h1', null, title), desc ? h('p', null, desc) : null), h('div', { class: 'row' }, right));
  }

  // ---------------------------------------------------------------------------
  // TEST
  // ---------------------------------------------------------------------------
  function reviewInput() {
    const ta = h('textarea', { rows: 4, placeholder: 'Test etmek istediğiniz müşteri yorumunu yazın…', oninput: (e) => (S.review = e.target.value), disabled: S.running });
    ta.value = S.review;
    const stars = h('div', { class: 'stars' },
      [1, 2, 3, 4, 5].map((n) => h('button', { class: 'star' + (S.stars >= n ? ' on' : ''), title: n + ' yıldız', disabled: S.running, onclick: () => { S.stars = S.stars === n ? null : n; renderApp(); } }, '★')),
      h('span', { class: 'faint', style: { marginLeft: '6px', alignSelf: 'center' } }, S.stars ? S.stars + ' yıldız' : 'yıldızsız'));
    const samples = h('div', { class: 'row wrap' }, h('span', { class: 'faint' }, 'Örnekler:'),
      QPL.SAMPLE_REVIEWS.map((s) => h('span', { class: 'chip btnchip', onclick: () => { if (S.running) return; S.review = s.text; S.stars = s.stars; renderApp(); } }, s.label)));
    return { ta, stars, samples };
  }

  function viewTest() {
    const p = pipeById(S.selPipe);
    const { ta, stars, samples } = reviewInput();
    const runBtn = h('button', { class: 'btn primary', style: { minWidth: '140px' }, disabled: S.running, onclick: () => runTest() }, S.running ? 'Çalışıyor…' : '▶  Pipeline\'dan geçir');
    const stopBtn = S.running ? h('button', { class: 'btn', onclick: () => S.abort && S.abort.abort() }, 'Durdur') : null;

    const pipes = h('div', { class: 'pipes' },
      S.pipelines.map((x) => h('button', { class: 'pipebtn' + (x.id === p.id ? ' on' : ''), disabled: S.running, onclick: () => { S.selPipe = x.id; LS.set('qpl.selPipe', x.id); S.ctx = null; S.selStage = null; renderApp(); } },
        h('b', null, x.name), h('small', null, `${x.stages.filter((s) => s.enabled).length} aşama · ${x.stages.filter((s) => s.enabled && QPL.STAGE_TYPES[s.type].llm).length} LLM aşaması${x.badge ? ' · ' + x.badge : ''}`))));

    return h('div', null,
      head('Test', 'Bir yorum girin, şemayı seçin ve yorumun pipeline\'dan nasıl geçtiğini canlı izleyin. Bir aşamaya tıklayarak gönderilen istemi, modelin ham yanıtını, token ve maliyeti görün; aynı panelden aşamanın ayarlarını değiştirin.'),
      h('div', { class: 'card', style: { marginBottom: '12px' } },
        h('div', { class: 'col' },
          pipes,
          h('div', { class: 'faint' }, p.description))),
      h('div', { class: 'card', style: { marginBottom: '12px' } },
        h('div', { class: 'testtop' },
          h('div', { class: 'col' }, ta, samples),
          h('div', { class: 'col', style: { justifyContent: 'space-between' } },
            h('div', { class: 'col' }, h('h3', null, 'Yıldız'), stars),
            h('div', { class: 'col' },
              h('div', { class: 'hint' }, S.settings.api.demoMode ? 'Demo modu: OpenAI çağrılmaz, yanıtlar simüle edilir.' : `Modeller: ${[...new Set(p.stages.filter((s) => s.enabled && s.model).map((s) => s.model))].join(', ')}`),
              h('div', { class: 'row' }, runBtn, stopBtn))))),
      h('div', { class: 'workspace' },
        h('div', null, flowView(p), resultView(p)),
        inspectorView(p)));
  }

  function stepOf(id) {
    return S.ctx && S.ctx.steps ? S.ctx.steps.find((s) => s.id === id) : null;
  }

  function flowView(p) {
    const nodes = [];
    p.stages.forEach((st, i) => {
      const step = stepOf(st.id);
      const status = !st.enabled ? 'disabled' : step ? step.status : 'pending';
      const T = QPL.STAGE_TYPES[st.type];
      const m = st.model ? modelInfo(st.model) : null;
      const lane = st.lane === 'escalation' ? 'escalation' : 'main';
      const col = lane === 'escalation' ? 2 : 1;
      const meta = [];
      if (m) meta.push(h('span', { class: 'chip' }, m.label));
      else if (st.model) meta.push(h('span', { class: 'chip' }, st.model));
      else meta.push(h('span', { class: 'chip' }, 'kod · ücretsiz'));
      (st.runIf || []).filter((c) => c !== 'always').forEach((c) => meta.push(h('span', { class: 'chip' }, '⤷ ' + (QPL.RUN_IF[c] || c))));
      if (step && step.calls && step.calls.length) meta.push(h('span', { class: 'chip' }, usd(step.cost, 5)), h('span', { class: 'chip' }, ms(step.ms)));
      const note = step && (step.error || (step.notes && step.notes.join(' · ')));
      nodes.push(
        h('div', {
          class: `node ${T.llm ? 'llm' : ''} lane-${lane} s-${status} ${S.selStage === st.id ? 'sel' : ''}`,
          'data-sid': st.id,
          style: { gridRow: String(i + 1), gridColumn: String(col) },
          onclick: () => { S.selStage = st.id; renderApp(); },
        },
          h('div', { class: 'top' },
            h('div', { class: 'ic' }, TYPE_ICON[st.type] || '•'),
            h('div', { class: 'grow' }, h('div', { class: 'nm' }, `${i + 1} · ${st.name}`), h('div', { class: 'sub' }, T.label)),
            h('div', { class: 'st' }, status === 'running' ? h('span', { class: 'spin' }) : null, ' ', STATUS_TEXT[status])),
          h('div', { class: 'meta' }, meta),
          note ? h('div', { class: 'note' }, note) : null));
    });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'edges');
    return h('div', { class: 'card flowwrap' },
      h('div', { class: 'row sp', style: { marginBottom: '10px' } },
        h('h2', null, 'Pipeline akışı'),
        h('div', { class: 'legend', style: { marginTop: 0 } },
          h('span', null, h('i', { style: { background: 'var(--accent)' } }), 'LLM'),
          h('span', null, h('i', { style: { background: 'var(--panel2)', border: '1px solid var(--line2)' } }), 'Kod'),
          h('span', null, h('i', { style: { background: 'var(--good)' } }), 'Çalıştı'),
          h('span', null, h('i', { style: { background: 'transparent', border: '1px dashed var(--faint)' } }), 'Atlandı'))),
      h('div', { class: 'flowhead' }, h('div', null, 'Ana hat'), h('div', null, 'Yükseltme hattı')),
      h('div', { class: 'flow', id: 'flow' }, svg, nodes));
  }

  function drawEdges() {
    const flow = document.getElementById('flow');
    if (!flow) return;
    const svg = flow.querySelector('svg.edges');
    const base = flow.getBoundingClientRect();
    const p = pipeById(S.selPipe);
    const els = p.stages.map((s) => flow.querySelector(`[data-sid="${CSS.escape(s.id)}"]`));
    svg.setAttribute('width', base.width);
    svg.setAttribute('height', base.height);
    svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#4a5363"/></marker><marker id="ahon" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#3fb97a"/></marker></defs>';
    const ran = (id) => { const s = stepOf(id); return s && (s.status === 'done' || s.status === 'running' || s.status === 'error'); };
    for (let i = 0; i < els.length - 1; i++) {
      const a = els[i], b = els[i + 1];
      if (!a || !b) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const ax = ra.left - base.left + ra.width / 2, ay = ra.bottom - base.top;
      const bx = rb.left - base.left + rb.width / 2, by = rb.top - base.top;
      let d;
      if (Math.abs(ax - bx) < 4) d = `M${ax} ${ay} L${bx} ${by - 2}`;
      else {
        const midY = (ay + by) / 2;
        d = `M${ax} ${ay} L${ax} ${midY} L${bx} ${midY} L${bx} ${by - 2}`;
      }
      const on = ran(p.stages[i].id) && ran(p.stages[i + 1].id);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', on ? '#3fb97a' : '#3a4250');
      path.setAttribute('stroke-width', on ? '2' : '1.3');
      if (!p.stages[i + 1].enabled || (stepOf(p.stages[i + 1].id) || {}).status === 'skipped') path.setAttribute('stroke-dasharray', '4 4');
      path.setAttribute('marker-end', on ? 'url(#ahon)' : 'url(#ah)');
      svg.appendChild(path);
    }
  }
  window.addEventListener('resize', () => S.view === 'test' && drawEdges());

  function resultView(p) {
    const c = S.ctx;
    if (!c) return h('div', { class: 'card result empty' }, 'Sonuç burada görünecek. Bir yorum girip "Pipeline\'dan geçir"e basın.');
    const f = c.final;
    const llmSteps = c.steps.filter((s) => s.calls && s.calls.length);
    const calls = llmSteps.reduce((a, s) => a + s.calls.length, 0);
    const colors = ['#4f8cff', '#e0a83a', '#3fb97a', '#b07cff', '#e5534b', '#38b2c4', '#d07a3c'];
    const bar = h('div', { class: 'costbar' }, llmSteps.map((s, i) => h('span', { title: `${s.name}: ${usd(s.cost)}`, style: { width: (c.totalCost ? (s.cost / c.totalCost) * 100 : 0) + '%', background: colors[i % colors.length] } })));
    const legend = h('div', { class: 'legend' }, llmSteps.map((s, i) => h('span', null, h('i', { style: { background: colors[i % colors.length] } }), `${s.name} ${usd(s.cost)}`)));
    const quotas = [['Starter', 300, 19.9], ['Growth', 750, 39.9], ['Pro', 2000, 59.9]];
    const reply = c.draft && f && f.outcome !== 'BLOCKED' ? c.draft : '';
    return h('div', { class: 'card result' },
      h('div', { class: 'row sp' },
        h('div', { class: 'row' }, h('h2', { style: { margin: 0 } }, 'Sonuç'), f ? h('span', { class: 'badge o-' + f.outcome }, OUT_LABEL[f.outcome]) : h('span', { class: 'chip' }, 'çalışıyor…'), f && f.urgent ? h('span', { class: 'badge o-BLOCKED' }, 'ACİL BİLDİRİM') : null),
        c.demo ? h('span', { class: 'chip' }, 'demo verisi') : null),
      h('div', { class: 'sep' }),
      reply
        ? h('div', { class: 'col' },
            h('div', { class: 'row sp' }, h('h3', null, f.outcome === 'AUTO' ? 'Yayınlanacak yanıt' : 'Onaya sunulacak taslak'), h('button', { class: 'btn sm', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(reply); toast('Kopyalandı'); } }, 'Kopyala')),
            h('div', { class: 'reply' }, reply))
        : h('div', { class: 'muted' }, f && f.outcome === 'BLOCKED' ? 'Bu yorum için taslak üretilmez; işletmeye risk etiketi ve gerekçe gösterilir.' : 'Taslak yok.'),
      c.candidates && c.candidates.length > 1
        ? h('details', { class: 'blk', style: { marginTop: '10px' } }, h('summary', null, h('span', null, `Diğer adaylar (${c.candidates.length})`), h('span', null, '▾')),
            h('div', { class: 'col' }, c.candidates.map((x, i) => h('div', null, h('div', { class: 'faint' }, `#${i} · ${x.strategy}${c.rank && c.rank.scores ? ' · puan ' + (c.rank.scores[i] ?? '–') : ''}`), h('div', { class: 'reply' }, x.reply)))))
        : null,
      f && f.reasons.length
        ? h('div', { style: { marginTop: '10px' } }, h('h3', null, 'Gerekçeler'),
            h('div', { class: 'col', style: { marginTop: '6px', gap: '4px' } }, f.reasons.map((r) => h('div', { class: 'row' }, h('span', { class: 'chip mono' }, r), h('span', { class: 'muted' }, reasonText(r))))))
        : null,
      h('div', { class: 'sep' }),
      h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('b', null, usd(c.totalCost, 5)), h('span', null, 'Bu yorumun maliyeti' + (p.batchPricing ? ' (Batch %50)' : ''))),
        h('div', { class: 'kpi' }, h('b', null, ms(c.ms || 0)), h('span', null, 'Toplam süre')),
        h('div', { class: 'kpi' }, h('b', null, calls), h('span', null, 'LLM çağrısı')),
        h('div', { class: 'kpi' }, h('b', null, `${c.totalTokens.input.toLocaleString('tr-TR')} / ${c.totalTokens.output.toLocaleString('tr-TR')}`), h('span', null, `Token girdi / çıktı · ${c.totalTokens.cached.toLocaleString('tr-TR')} önbellekli`))),
      llmSteps.length ? h('div', { style: { marginTop: '10px' } }, bar, legend) : null,
      h('div', { style: { marginTop: '10px' } }, h('h3', null, 'Bu maliyetle aylık tahmin (kotanın tamamı bu tür yorumla dolsa)'),
        h('table', { class: 't', style: { marginTop: '4px' } },
          h('tr', null, h('th', null, 'Paket'), h('th', null, 'Yanıt / ay'), h('th', null, 'AI maliyeti'), h('th', null, 'Gelire oranı')),
          quotas.map(([n, q, price]) => h('tr', null, h('td', null, `${n} (${price} USD)`), h('td', null, q.toLocaleString('tr-TR')), h('td', null, usd(c.totalCost * q, 2)), h('td', null, pct((c.totalCost * q) / price)))))));
  }

  function inspectorView(p) {
    const st = p.stages.find((s) => s.id === S.selStage);
    if (!st) {
      return h('div', { class: 'card inspector' },
        h('h2', null, 'Aşama inceleyici'),
        h('div', { class: 'empty' }, 'Akıştaki bir aşamaya tıklayın. Gönderilen sistem istemini, kullanıcı mesajını, modelin ham ve ayrıştırılmış yanıtını, token ve maliyeti burada görürsünüz. "Ayarlar" sekmesinden aşamayı anında değiştirebilirsiniz.'),
        S.ctx ? h('div', null, h('h3', null, 'Bağlam (karar girdileri)'), h('pre', { class: 'json' }, JSON.stringify({ birlesik_riskler: S.ctx.risks, tetikleyiciler: S.ctx.triggers, yukseltildi: S.ctx.escalated, hakem: S.ctx.judge, bekci: S.ctx.guard, oylar: S.ctx.votes, olgu_sorunlari: S.ctx.factIssues, karar: S.ctx.final }, null, 2))) : null);
    }
    const step = stepOf(st.id);
    const T = QPL.STAGE_TYPES[st.type];
    const m = st.model ? modelInfo(st.model) : null;
    const tabs = h('div', { class: 'tabs' },
      h('button', { class: 'tab' + (S.inspTab === 'run' ? ' on' : ''), onclick: () => { S.inspTab = 'run'; renderApp(); } }, 'Çalışma'),
      h('button', { class: 'tab' + (S.inspTab === 'cfg' ? ' on' : ''), onclick: () => { S.inspTab = 'cfg'; renderApp(); } }, 'Ayarlar'));
    return h('div', { class: 'card inspector' },
      h('div', { class: 'row sp' }, h('div', null, h('h2', null, st.name), h('div', { class: 'faint' }, T.label + ' — ' + T.desc)), h('button', { class: 'btn ghost sm', onclick: () => { S.selStage = null; renderApp(); } }, '✕')),
      m ? h('div', { class: 'row wrap', style: { margin: '8px 0' } }, h('span', { class: 'chip' }, m.label + ' · ' + m.tier), h('span', { class: 'chip' }, `girdi $${m.input} · önbellek $${m.cached} · çıktı $${m.output} /1M`), st.effort ? h('span', { class: 'chip' }, 'effort: ' + st.effort) : null) : null,
      tabs,
      S.inspTab === 'run' ? stepRunDetail(st, step) : stageForm(p, st, true));
  }

  function stepRunDetail(st, step) {
    if (!step) return h('div', { class: 'empty' }, 'Bu aşama henüz çalışmadı. Ayarlar sekmesinden istemini görebilirsiniz.');
    return h('div', { class: 'col' },
      h('div', { class: 'row wrap' }, h('span', { class: 'chip' }, 'Durum: ' + STATUS_TEXT[step.status]), step.calls.length ? h('span', { class: 'chip' }, usd(step.cost)) : null, h('span', { class: 'chip' }, ms(step.ms))),
      step.error ? h('div', { class: 'reply', style: { borderColor: 'var(--bad)' } }, step.error) : null,
      step.notes.length ? h('div', { class: 'col', style: { gap: '4px' } }, step.notes.map((n) => h('div', { class: 'muted' }, '• ' + n))) : null,
      step.output && !step.calls.length ? h('details', { class: 'blk', open: true }, h('summary', null, h('span', null, 'Çıktı'), h('span', null, '▾')), h('div', null, h('pre', { class: 'json' }, JSON.stringify(step.output, null, 2)))) : null,
      step.calls.map((c, i) =>
        h('div', { class: 'col', style: { gap: '0' } },
          h('div', { class: 'row sp', style: { margin: '6px 0' } }, h('b', null, c.label || 'Çağrı ' + (i + 1)), h('span', { class: 'faint' }, `${c.modelReturned || c.model} · ${ms(c.ms)}`)),
          h('div', { class: 'kpis', style: { marginBottom: '8px' } },
            h('div', { class: 'kpi' }, h('b', null, (c.usage.input || 0).toLocaleString('tr-TR')), h('span', null, 'girdi token')),
            h('div', { class: 'kpi' }, h('b', null, (c.usage.cached || 0).toLocaleString('tr-TR')), h('span', null, 'önbellekten')),
            h('div', { class: 'kpi' }, h('b', null, (c.usage.output || 0).toLocaleString('tr-TR')), h('span', null, `çıktı (${c.usage.reasoning || 0} reasoning)`)),
            h('div', { class: 'kpi' }, h('b', null, usd(c.cost)), h('span', null, 'maliyet'))),
          blk('Ayrıştırılmış yanıt', JSON.stringify(c.parsed, null, 2), true),
          blk('Sistem istemi (gönderilen)', c.system),
          blk('Kullanıcı mesajı (gönderilen)', c.user),
          blk('Ham yanıt', c.raw),
          blk('İstek gövdesi', JSON.stringify(Object.assign({}, c.requestBody, { messages: '[yukarıda]' }), null, 2)))));
  }
  function blk(title, text, open) {
    return h('details', { class: 'blk', open: !!open }, h('summary', null, h('span', null, title), h('span', { class: 'faint' }, ((text || '').length).toLocaleString('tr-TR') + ' karakter ▾')), h('div', null, h('pre', { class: 'json' }, text || '—')));
  }

  // Aşama ayar formu (inceleyici ve şema düzenleyicide ortak)
  function stageForm(p, st, compact) {
    const T = QPL.STAGE_TYPES[st.type];
    const upd = (k, v, rerender = false) => { st[k] = v; savePipes(); if (rerender) renderApp(); };
    const modelSel = h('select', { onchange: (e) => upd('model', e.target.value, true) },
      S.settings.models.map((m) => h('option', { value: m.id, selected: st.model === m.id }, `${m.label} (${m.id})`)),
      st.model && !modelInfo(st.model) ? h('option', { value: st.model, selected: true }, st.model) : null);
    const vars = '{{business}} {{kb}} {{examples}} {{review}} {{stars}} {{signals}} {{analysis}} {{draft}} {{candidates}} {{feedback}} {{draft_rule}} {{n}} {{perspective}}';
    const preset = findPresetStage(p.id, st.id);
    return h('div', { class: 'col' },
      h('div', { class: 'grid2' },
        h('label', { class: 'f' }, 'Aşama adı', h('input', { type: 'text', value: st.name, onchange: (e) => upd('name', e.target.value, true) })),
        h('label', { class: 'f' }, 'Hat', h('select', { onchange: (e) => upd('lane', e.target.value, true) }, h('option', { value: 'main', selected: st.lane !== 'escalation' }, 'Ana hat'), h('option', { value: 'escalation', selected: st.lane === 'escalation' }, 'Yükseltme hattı')))),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.enabled, onchange: (e) => upd('enabled', e.target.checked, true) }), 'Aşama etkin'),
      T.llm ? h('div', { class: 'grid2' },
        h('label', { class: 'f' }, 'Model', modelSel),
        h('label', { class: 'f' }, 'Reasoning effort', h('select', { onchange: (e) => upd('effort', e.target.value, true) }, ['none', 'minimal', 'low', 'medium', 'high'].map((x) => h('option', { value: x, selected: st.effort === x }, x))))) : null,
      h('div', { class: 'f' }, h('span', { class: 'muted', style: { fontSize: '12px' } }, 'Çalışma koşulları (hepsi sağlanmalı)'),
        h('div', { class: 'row wrap' }, Object.entries(QPL.RUN_IF).map(([k, label]) => h('span', {
          class: 'chip btnchip' + ((st.runIf || []).includes(k) ? ' on' : ''),
          onclick: () => {
            let r = (st.runIf || []).filter((x) => x !== 'always');
            if (k === 'always') r = ['always'];
            else r = r.includes(k) ? r.filter((x) => x !== k) : r.concat(k);
            upd('runIf', r.length ? r : ['always'], true);
          },
        }, label)))),
      st.type === 'llm_analyze' ? h('label', { class: 'f' }, 'Taslak modu', h('select', { onchange: (e) => upd('draftMode', e.target.value, true) },
        [['simple', 'Yalnızca basit yorumlara taslak'], ['always', 'Her yoruma taslak'], ['never', 'Taslak yazma (yalnız analiz)']].map(([v, l]) => h('option', { value: v, selected: (st.draftMode || 'simple') === v }, l)))) : null,
      st.type === 'llm_candidates' ? h('div', { class: 'grid2' },
        h('label', { class: 'f' }, 'Karmaşık yorumda aday sayısı', h('input', { type: 'number', min: 1, max: 5, value: st.candidates || 3, onchange: (e) => upd('candidates', +e.target.value) })),
        h('label', { class: 'f' }, 'Basit yorumda aday sayısı', h('input', { type: 'number', min: 1, max: 5, value: st.simpleCandidates || 1, onchange: (e) => upd('simpleCandidates', +e.target.value) }))) : null,
      st.type === 'llm_vote' ? h('label', { class: 'f' }, 'Bakış açıları (JSON: [{ "name", "text" }])',
        h('textarea', { class: 'code', rows: 6, onchange: (e) => { try { upd('perspectives', JSON.parse(e.target.value)); toast('Bakış açıları güncellendi'); } catch { toast('Geçersiz JSON'); } } }, JSON.stringify(st.perspectives || QPL.PROMPTS.PERSPECTIVES, null, 2))) : null,
      T.llm ? h('label', { class: 'f' }, 'Sistem istemi', h('textarea', { class: 'code', rows: compact ? 12 : 16, onchange: (e) => upd('system', e.target.value) }, st.system || '')) : null,
      T.llm ? h('label', { class: 'f' }, 'Kullanıcı mesajı şablonu', h('textarea', { class: 'code', rows: compact ? 8 : 10, onchange: (e) => upd('userTemplate', e.target.value) }, st.userTemplate || '')) : null,
      T.llm ? h('div', { class: 'hint' }, 'Kullanılabilir değişkenler: ' + vars) : h('div', { class: 'hint' }, 'Bu aşama koddur; davranışı "Gelişmiş ayarlar > Eşikler & kurallar" sekmesinden değişir.'),
      preset && T.llm ? h('div', null, h('button', { class: 'btn sm', onclick: () => { Object.assign(st, clone(preset)); savePipes(); renderApp(); toast('Varsayılan istem geri yüklendi'); } }, 'Bu aşamayı varsayılana döndür')) : null);
  }
  function findPresetStage(pid, sid) {
    const pp = D.pipelines.find((x) => x.id === pid);
    return pp ? pp.stages.find((s) => s.id === sid) : null;
  }

  async function runTest() {
    const p = pipeById(S.selPipe);
    if (!S.review.trim() && !S.stars) return toast('Yorum veya yıldız girin');
    S.running = true;
    S.ctx = { steps: [], totalCost: 0, totalTokens: { input: 0, cached: 0, output: 0 } };
    S.abort = new AbortController();
    renderApp();
    try {
      const ctx = await QPL.runPipeline({
        pipeline: p, review: S.review, stars: S.stars, settings: S.settings, apiKey: S.apiKey, signal: S.abort.signal,
        onEvent: (type, data) => {
          if (type === 'stage') { S.ctx.steps = upsert(S.ctx.steps, data); S.ctx.totalCost = sumCost(S.ctx.steps); renderApp(); }
        },
      });
      S.ctx = ctx;
      addHistory(p, ctx);
    } catch (e) {
      toast('Hata: ' + e.message);
    } finally {
      S.running = false;
      renderApp();
    }
  }
  const upsert = (arr, item) => { const i = arr.findIndex((x) => x.id === item.id); const c = clone(item); if (i >= 0) arr[i] = c; else arr.push(c); return arr; };
  const sumCost = (steps) => steps.reduce((a, s) => a + (s.cost || 0), 0);

  function addHistory(p, ctx) {
    S.history.unshift({
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      ts: new Date().toISOString(),
      pipelineId: p.id, pipelineName: p.name, batch: !!p.batchPricing,
      review: ctx.review, stars: ctx.stars, demo: ctx.demo,
      outcome: ctx.final.outcome, reasons: ctx.final.reasons, urgent: ctx.final.urgent,
      reply: ctx.draft || '', cost: ctx.totalCost, ms: ctx.ms, tokens: ctx.totalTokens,
      calls: ctx.steps.reduce((a, s) => a + (s.calls || []).length, 0),
      ctx: { steps: ctx.steps, final: ctx.final, draft: ctx.draft, candidates: ctx.candidates, rank: ctx.rank, risks: ctx.risks, triggers: ctx.triggers, escalated: ctx.escalated, judge: ctx.judge, guard: ctx.guard, votes: ctx.votes, factIssues: ctx.factIssues, totalCost: ctx.totalCost, totalTokens: ctx.totalTokens, ms: ctx.ms, demo: ctx.demo },
    });
    saveHistory();
  }

  // ---------------------------------------------------------------------------
  // KARŞILAŞTIR
  // ---------------------------------------------------------------------------
  function viewCompare() {
    if (!S.cmpSel) S.cmpSel = S.pipelines.slice(0, 5).map((p) => p.id);
    const { ta, stars, samples } = reviewInput();
    const sel = h('div', { class: 'row wrap' }, S.pipelines.map((p) => h('span', {
      class: 'chip btnchip' + (S.cmpSel.includes(p.id) ? ' on' : ''),
      onclick: () => { if (S.running) return; S.cmpSel = S.cmpSel.includes(p.id) ? S.cmpSel.filter((x) => x !== p.id) : S.cmpSel.concat(p.id); renderApp(); },
    }, p.name)));
    const rows = S.cmpRows;
    return h('div', null,
      head('Karşılaştır', 'Aynı yorumu seçtiğiniz şemaların hepsinden sırayla geçirin; sonucu, yanıtı, maliyeti ve süreyi yan yana görün.'),
      h('div', { class: 'card', style: { marginBottom: '12px' } },
        h('div', { class: 'col' }, h('h3', null, 'Şemalar'), sel, h('div', { class: 'testtop' }, h('div', { class: 'col' }, ta, samples), h('div', { class: 'col' }, h('h3', null, 'Yıldız'), stars,
          h('button', { class: 'btn primary', disabled: S.running || !S.cmpSel.length, onclick: runCompare }, S.running ? 'Çalışıyor…' : `▶  ${S.cmpSel.length} şemayı çalıştır`))))),
      rows.length
        ? h('div', { class: 'card' },
            h('table', { class: 't cmp' },
              h('tr', null, h('th', null, 'Şema'), h('th', null, 'Akış'), h('th', null, 'Sonuç'), h('th', { style: { width: '38%' } }, 'Yanıt / taslak'), h('th', null, 'Maliyet'), h('th', null, 'Süre'), h('th', null, 'Çağrı'), h('th', null, '')),
              rows.map((r) => {
                const p = pipeById(r.pid);
                return h('tr', null,
                  h('td', null, h('b', null, p.name), p.batchPricing ? h('div', { class: 'faint' }, 'Batch fiyatı') : null),
                  h('td', null, h('div', { class: 'mini' }, p.stages.map((s) => { const st = (r.steps || []).find((x) => x.id === s.id); return h('span', { class: st ? st.status : '', title: s.name + ': ' + (st ? STATUS_TEXT[st.status] : 'bekliyor') }); }))),
                  h('td', null, r.final ? h('span', { class: 'badge o-' + r.final.outcome }, r.final.outcome) : r.error ? h('span', { class: 'badge o-BLOCKED' }, 'HATA') : h('span', { class: 'spin' }),
                    r.final && r.final.reasons.length ? h('div', { class: 'faint', style: { marginTop: '4px', fontSize: '11.5px' } }, r.final.reasons.slice(0, 4).join(', ')) : null,
                    r.error ? h('div', { class: 'faint' }, r.error) : null),
                  h('td', null, r.final && r.final.outcome !== 'BLOCKED' && r.draft ? h('div', { class: 'reply' }, r.draft) : h('span', { class: 'faint' }, r.final ? '—' : '')),
                  h('td', null, r.final ? usd(r.cost) : ''),
                  h('td', null, r.final ? ms(r.ms) : ''),
                  h('td', null, r.final ? r.calls : ''),
                  h('td', null, r.ctx ? h('button', { class: 'btn sm', onclick: () => { S.selPipe = r.pid; S.ctx = r.ctx; S.selStage = null; S.view = 'test'; renderApp(); } }, 'Detay') : null));
              })))
        : h('div', { class: 'card empty' }, 'Henüz karşılaştırma yok.'));
  }

  async function runCompare() {
    S.running = true;
    S.cmpRows = S.cmpSel.map((pid) => ({ pid, steps: [] }));
    renderApp();
    for (const row of S.cmpRows) {
      const p = pipeById(row.pid);
      try {
        const ctx = await QPL.runPipeline({
          pipeline: p, review: S.review, stars: S.stars, settings: S.settings, apiKey: S.apiKey,
          onEvent: (type, data) => { if (type === 'stage') { row.steps = upsert(row.steps, data); renderApp(); } },
        });
        Object.assign(row, { final: ctx.final, draft: ctx.draft, cost: ctx.totalCost, ms: ctx.ms, calls: ctx.steps.reduce((a, s) => a + s.calls.length, 0), steps: ctx.steps, ctx });
        addHistory(p, ctx);
      } catch (e) {
        row.error = e.message;
      }
      renderApp();
    }
    S.running = false;
    renderApp();
  }

  // ---------------------------------------------------------------------------
  // ŞEMALAR (düzenleyici)
  // ---------------------------------------------------------------------------
  function newStage(type) {
    const P = QPL.PROMPTS;
    const base = { id: type + '_' + Math.random().toString(36).slice(2, 6), type, enabled: true, lane: 'main', runIf: ['always'], effort: 'low', model: null, system: '', userTemplate: '' };
    const T = QPL.STAGE_TYPES[type];
    if (T.llm) base.model = 'gpt-5.6-terra';
    const map = {
      llm_analyze: { name: 'Analist', model: 'gpt-5.6-luna', draftMode: 'simple', system: P.ANALYZE_SYSTEM, userTemplate: P.ANALYZE_USER },
      llm_write: { name: 'Yazar', system: P.WRITE_SYSTEM, userTemplate: P.WRITE_USER, runIf: ['not_blocked'] },
      llm_candidates: { name: 'Aday yazar', candidates: 3, simpleCandidates: 1, system: P.CANDIDATES_SYSTEM, userTemplate: P.WRITE_USER, runIf: ['not_blocked'] },
      llm_rank: { name: 'Rubrik hakemi', model: 'gpt-5.6-luna', system: P.RANK_SYSTEM, userTemplate: P.RANK_USER, runIf: ['has_draft'] },
      llm_judge: { name: 'Hakem', model: 'gpt-5.6-sol', effort: 'medium', lane: 'escalation', system: P.JUDGE_SYSTEM, userTemplate: P.JUDGE_USER, runIf: ['grey_zone'] },
      llm_vote: { name: 'Risk oylaması', lane: 'escalation', perspectives: clone(P.PERSPECTIVES), system: P.VOTE_SYSTEM, userTemplate: P.VOTE_USER, runIf: ['escalated'] },
      llm_guard: { name: 'Bekçi', system: P.GUARD_SYSTEM, userTemplate: P.GUARD_USER, runIf: ['auto_candidate'] },
      rules: { name: 'Girdi güvenliği + sinyaller' },
      router: { name: 'Yönlendirici' },
      factcheck: { name: 'Olgu doğrulama', runIf: ['has_draft'] },
      decision: { name: 'Karar fonksiyonu' },
    };
    return Object.assign(base, map[type] || { name: T.label });
  }

  function viewPipelines() {
    if (!S.editPipe || !S.pipelines.find((p) => p.id === S.editPipe)) S.editPipe = S.selPipe;
    const p = pipeById(S.editPipe);
    const isPreset = !!D.pipelines.find((x) => x.id === p.id);
    const list = h('div', { class: 'card plist' },
      h('div', { class: 'row sp', style: { marginBottom: '8px' } }, h('h3', null, 'Şemalar'),
        h('button', { class: 'btn sm', onclick: () => {
          const np = { id: 'custom-' + Date.now(), name: 'Yeni şema', badge: 'Özel', description: 'Kendi şemanız.', batchPricing: false, stages: ['rules', 'llm_analyze', 'factcheck', 'decision'].map(newStage) };
          np.stages[1].draftMode = 'always';
          S.pipelines.push(np); savePipes(); S.editPipe = np.id; renderApp();
        } }, '+ Yeni')),
      S.pipelines.map((x) => h('div', { class: 'item' + (x.id === p.id ? ' on' : ''), onclick: () => { S.editPipe = x.id; S.editStage = null; renderApp(); } }, h('b', null, x.name), h('div', { class: 'faint', style: { fontSize: '11.5px' } }, `${x.stages.length} aşama${x.badge ? ' · ' + x.badge : ''}`))),
      h('div', { class: 'sep' }),
      h('div', { class: 'col' },
        h('button', { class: 'btn sm', onclick: () => { const c = clone(p); c.id = 'custom-' + Date.now(); c.name = p.name + ' (kopya)'; c.badge = 'Özel'; S.pipelines.push(c); savePipes(); S.editPipe = c.id; renderApp(); } }, 'Seçili şemayı kopyala'),
        h('button', { class: 'btn sm', onclick: () => exportImport(p) }, 'JSON dışa / içe aktar'),
        h('button', { class: 'btn sm danger', onclick: () => { if (!confirm('5 hazır şema varsayılan hâline döner; özel şemalarınız korunur. Devam edilsin mi?')) return; const custom = S.pipelines.filter((x) => !D.pipelines.find((d) => d.id === x.id)); S.pipelines = clone(D.pipelines).concat(custom); savePipes(); renderApp(); toast('Hazır şemalar sıfırlandı'); } }, 'Hazır şemaları sıfırla')));

    const es = p.stages.find((s) => s.id === S.editStage);
    const addSel = h('select', null, Object.entries(QPL.STAGE_TYPES).map(([k, v]) => h('option', { value: k }, v.label)));
    const stagesList = h('div', null,
      p.stages.map((st, i) => h('div', { class: 'stagerow' + (S.editStage === st.id ? ' on' : '') },
        h('div', { class: 'n' }, i + 1),
        h('div', { style: { cursor: 'pointer' }, onclick: () => { S.editStage = S.editStage === st.id ? null : st.id; renderApp(); } },
          h('div', { class: 'row' }, h('b', null, (TYPE_ICON[st.type] || '') + ' ' + st.name), !st.enabled ? h('span', { class: 'chip' }, 'kapalı') : null, st.lane === 'escalation' ? h('span', { class: 'chip' }, 'yükseltme hattı') : null),
          h('div', { class: 'faint', style: { fontSize: '12px' } }, `${QPL.STAGE_TYPES[st.type].label}${st.model ? ' · ' + st.model : ''} · ${(st.runIf || []).map((c) => QPL.RUN_IF[c]).join(' + ')}`)),
        h('div', { class: 'row' },
          h('button', { class: 'btn ghost sm', title: 'Yukarı', disabled: i === 0, onclick: () => { [p.stages[i - 1], p.stages[i]] = [p.stages[i], p.stages[i - 1]]; savePipes(); renderApp(); } }, '↑'),
          h('button', { class: 'btn ghost sm', title: 'Aşağı', disabled: i === p.stages.length - 1, onclick: () => { [p.stages[i + 1], p.stages[i]] = [p.stages[i], p.stages[i + 1]]; savePipes(); renderApp(); } }, '↓'),
          h('button', { class: 'btn ghost sm', onclick: () => { S.editStage = S.editStage === st.id ? null : st.id; renderApp(); } }, 'Düzenle'),
          h('button', { class: 'btn ghost sm danger', onclick: () => { if (!confirm(st.name + ' silinsin mi?')) return; p.stages.splice(i, 1); savePipes(); renderApp(); } }, 'Sil')))),
      h('div', { class: 'row', style: { marginTop: '8px' } }, addSel, h('button', { class: 'btn', onclick: () => { const ns = newStage(addSel.value); const di = p.stages.findIndex((s) => s.type === 'decision'); if (di >= 0) p.stages.splice(di, 0, ns); else p.stages.push(ns); S.editStage = ns.id; savePipes(); renderApp(); } }, '+ Aşama ekle')),
      h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Aşamalar yukarıdan aşağı sırayla çalışır; her aşama yalnızca koşulları sağlandığında çalışır. "Karar fonksiyonu" en sonda olmalıdır.'));

    return h('div', null,
      head('Şemalar', 'Hazır 5 şemayı inceleyin, değiştirin veya kendi şemanızı kurun. Değişiklikler anında kaydedilir ve Test ekranında kullanılır.',
        h('button', { class: 'btn primary', onclick: () => { S.selPipe = p.id; LS.set('qpl.selPipe', p.id); S.ctx = null; S.view = 'test'; renderApp(); } }, '▶ Bu şemayla test et')),
      h('div', { class: 'editor' }, list,
        h('div', { class: 'col' },
          h('div', { class: 'card col' },
            h('div', { class: 'grid2' },
              h('label', { class: 'f' }, 'Şema adı', h('input', { type: 'text', value: p.name, onchange: (e) => { p.name = e.target.value; savePipes(); renderApp(); } })),
              h('label', { class: 'f' }, 'Rozet', h('input', { type: 'text', value: p.badge || '', onchange: (e) => { p.badge = e.target.value; savePipes(); } }))),
            h('label', { class: 'f' }, 'Açıklama', h('textarea', { rows: 2, onchange: (e) => { p.description = e.target.value; savePipes(); } }, p.description || '')),
            h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: p.batchPricing, onchange: (e) => { p.batchPricing = e.target.checked; savePipes(); } }), 'Maliyeti Batch API fiyatıyla hesapla (%50 indirim; gerçek kullanımda dakikalar–saatler gecikme)'),
            isPreset ? h('div', { class: 'hint' }, 'Bu hazır bir şemadır; değiştirebilirsiniz, "Hazır şemaları sıfırla" ile geri alırsınız.') : h('button', { class: 'btn sm danger', style: { alignSelf: 'flex-start' }, onclick: () => { if (!confirm('Şema silinsin mi?')) return; S.pipelines = S.pipelines.filter((x) => x.id !== p.id); savePipes(); S.editPipe = null; renderApp(); } }, 'Şemayı sil')),
          h('div', { class: 'card' }, h('h2', null, 'Aşamalar'), stagesList),
          es ? h('div', { class: 'card' }, h('h2', null, 'Aşama ayarları: ' + es.name), stageForm(p, es, false)) : null)));
  }

  function exportImport(p) {
    const ta = h('textarea', { class: 'code', rows: 18 }, JSON.stringify(p, null, 2));
    const box = h('div', { class: 'card col', style: { position: 'fixed', inset: '40px 80px', zIndex: 40, overflow: 'auto' } },
      h('h2', null, 'Şema JSON'),
      h('div', { class: 'hint' }, 'Kopyalayıp saklayabilir veya başka bir şemanın JSON\'unu yapıştırıp "Yeni şema olarak içe aktar"a basabilirsiniz.'),
      ta,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => { try { const o = JSON.parse(ta.value); if (!Array.isArray(o.stages)) throw new Error('stages eksik'); o.id = 'custom-' + Date.now(); o.badge = o.badge || 'İçe aktarıldı'; S.pipelines.push(o); savePipes(); S.editPipe = o.id; box.remove(); renderApp(); toast('İçe aktarıldı'); } catch (e) { toast('Geçersiz JSON: ' + e.message); } } }, 'Yeni şema olarak içe aktar'),
        h('button', { class: 'btn', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(ta.value); toast('Kopyalandı'); } }, 'Kopyala'),
        h('button', { class: 'btn', onclick: () => box.remove() }, 'Kapat')));
    document.body.appendChild(box);
  }

  // ---------------------------------------------------------------------------
  // İŞLETME AYARLARI (kişiselleştirme)
  // ---------------------------------------------------------------------------
  function viewBusiness() {
    const b = S.settings.business;
    const set = (k, v, rr) => { b[k] = v; saveSettings(); if (rr) renderApp(); else updatePreview(); };
    const listInput = (k, ph) => h('input', { type: 'text', value: (b[k] || []).join(', '), placeholder: ph, onchange: (e) => set(k, e.target.value.split(',').map((x) => x.trim()).filter(Boolean)) });
    const sel = (k, opts) => h('select', { onchange: (e) => set(k, e.target.value) }, opts.map(([v, l]) => h('option', { value: v, selected: b[k] === v }, l)));
    const chk = (k, label) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: b[k], onchange: (e) => set(k, e.target.checked) }), label);
    const preview = h('pre', { class: 'json', id: 'bizprev' }, QPL.businessText(b));
    function updatePreview() { const el = document.getElementById('bizprev'); if (el) el.textContent = QPL.businessText(b); }

    return h('div', null,
      head('İşletme ayarları', 'Yanıtların nasıl yazılacağını belirleyen kişiselleştirme ayarları. Bu ayarlar her LLM aşamasının istemine {{business}}, {{kb}} ve {{examples}} değişkenleriyle eklenir.'),
      h('div', { class: 'grid2', style: { alignItems: 'start' } },
        h('div', { class: 'col' },
          h('div', { class: 'card col' }, h('h2', null, 'Kimlik'),
            h('div', { class: 'grid3' },
              h('label', { class: 'f' }, 'İşletme adı', h('input', { type: 'text', value: b.name, onchange: (e) => set('name', e.target.value) })),
              h('label', { class: 'f' }, 'Sektör', sel('sector', [['restoran', 'Restoran / kafe'], ['otel', 'Otel / konaklama'], ['klinik', 'Klinik / sağlık'], ['güzellik', 'Güzellik / kuaför'], ['perakende', 'Perakende'], ['diğer', 'Diğer']])),
              h('label', { class: 'f' }, 'Şehir', h('input', { type: 'text', value: b.city, onchange: (e) => set('city', e.target.value) })))),
          h('div', { class: 'card col' }, h('h2', null, 'Yanıt üslubu'),
            h('div', { class: 'grid3' },
              h('label', { class: 'f' }, 'Ton', sel('tone', [['samimi', 'Samimi'], ['resmî', 'Resmî'], ['premium', 'Premium / zarif'], ['genç', 'Genç / dinamik']])),
              h('label', { class: 'f' }, 'Hitap', sel('address', [['siz', 'Siz'], ['sen', 'Sen']])),
              h('label', { class: 'f' }, 'Uzunluk', sel('length', [['kısa', 'Kısa (1–3 cümle)'], ['orta', 'Orta (3–5 cümle)'], ['uzun', 'Uzun (5–7 cümle)']]))),
            h('div', { class: 'grid2' },
              chk('thank', 'Yorum için teşekkür et'),
              chk('invite', 'Müşteriyi tekrar davet et'),
              chk('apologizeOnNegative', 'Olumsuz yorumda özür dile'),
              chk('useEmoji', 'Emoji kullanılabilir'),
              chk('replyInReviewLanguage', 'Yorumun dilinde yanıt ver'),
              chk('healthComplianceMode', 'Sağlık uyum modu')),
            h('div', { class: 'grid2' },
              h('label', { class: 'f' }, 'İmza', h('input', { type: 'text', value: b.signature, onchange: (e) => set('signature', e.target.value) })),
              h('label', { class: 'f' }, 'Şikâyetlerde yönlendirilecek kanal', h('input', { type: 'text', value: b.contactChannel, onchange: (e) => set('contactChannel', e.target.value) }))),
            h('label', { class: 'f' }, 'Desteklenen diller (virgülle)', listInput('languages', 'tr, en, de')),
            h('label', { class: 'f' }, 'Yasaklı ifadeler (virgülle)', listInput('bannedPhrases', 'kusura bakmayın ama, ...')),
            h('label', { class: 'f' }, 'Zorunlu ifadeler (virgülle)', listInput('requiredPhrases', '')),
            h('label', { class: 'f' }, 'Özel talimat', h('textarea', { rows: 3, onchange: (e) => set('customInstructions', e.target.value) }, b.customInstructions || ''))),
          h('div', { class: 'card col' }, h('h2', null, 'Otomasyon'),
            chk('autoReplyEnabled', 'Otomatik yayın (AUTO) açık'),
            h('div', { class: 'grid3' },
              h('label', { class: 'f' }, 'AUTO için en az yıldız', h('input', { type: 'number', min: 1, max: 5, value: b.autoMinStars, onchange: (e) => set('autoMinStars', +e.target.value) })),
              h('label', { class: 'f' }, 'Onaylı AI yanıt sayısı', h('input', { type: 'number', min: 0, value: b.approvedAiReplies, onchange: (e) => set('approvedAiReplies', +e.target.value) })),
              h('label', { class: 'f' }, 'AI kapalı konular (virgülle)', listInput('disabledCategories', 'personel, fiyat'))),
            h('div', { class: 'hint' }, `Onaylı yanıt sayısı ${S.settings.thresholds.learningPeriodApprovals}'in altındaysa öğrenme dönemi sayılır ve tüm yanıtlar onaya düşer.`))),
        h('div', { class: 'col' },
          h('div', { class: 'card col' }, h('h2', null, 'Bilgi bankası'), h('div', { class: 'hint' }, 'Yanıtlarda yalnızca buradaki bilgiler kullanılabilir; olgu doğrulama aşaması buna göre kontrol eder.'),
            (b.kb || []).map((k, i) => h('div', { class: 'row' },
              h('input', { type: 'text', value: k.id, style: { width: '80px', flex: 'none' }, onchange: (e) => { k.id = e.target.value; saveSettings(); } }),
              h('input', { type: 'text', class: 'grow', value: k.text, onchange: (e) => { k.text = e.target.value; saveSettings(); updatePreview(); } }),
              h('button', { class: 'btn ghost sm danger', onclick: () => { b.kb.splice(i, 1); saveSettings(); renderApp(); } }, '✕'))),
            h('button', { class: 'btn sm', style: { alignSelf: 'flex-start' }, onclick: () => { b.kb.push({ id: 'kb_' + (b.kb.length + 1), text: '' }); saveSettings(); renderApp(); } }, '+ Bilgi ekle')),
          h('div', { class: 'card col' }, h('h2', null, 'Onaylı örnek yanıtlar (hafıza)'), h('div', { class: 'hint' }, 'Modeller bu yanıtların üslubunu taklit eder.'),
            (b.examples || []).map((ex, i) => h('div', { class: 'col', style: { borderBottom: '1px solid var(--line)', paddingBottom: '8px' } },
              h('div', { class: 'row' }, h('input', { type: 'text', class: 'grow', value: ex.review, placeholder: 'Yorum', onchange: (e) => { ex.review = e.target.value; saveSettings(); } }), h('input', { type: 'number', min: 1, max: 5, value: ex.stars, style: { width: '64px', flex: 'none' }, onchange: (e) => { ex.stars = +e.target.value; saveSettings(); } }), h('button', { class: 'btn ghost sm danger', onclick: () => { b.examples.splice(i, 1); saveSettings(); renderApp(); } }, '✕')),
              h('textarea', { rows: 2, onchange: (e) => { ex.reply = e.target.value; saveSettings(); } }, ex.reply))),
            h('button', { class: 'btn sm', style: { alignSelf: 'flex-start' }, onclick: () => { b.examples.push({ review: '', stars: 5, reply: '' }); saveSettings(); renderApp(); } }, '+ Örnek ekle')),
          h('div', { class: 'card col' }, h('h2', null, 'İsteme eklenen profil (önizleme)'), preview),
          h('button', { class: 'btn sm danger', style: { alignSelf: 'flex-start' }, onclick: () => { if (!confirm('İşletme ayarları varsayılana dönsün mü?')) return; S.settings.business = clone(D.business); saveSettings(); renderApp(); } }, 'İşletme ayarlarını sıfırla'))));
  }

  // ---------------------------------------------------------------------------
  // GELİŞMİŞ AYARLAR
  // ---------------------------------------------------------------------------
  function viewSettings() {
    const tabs = [['models', 'Modeller & fiyatlar'], ['thresholds', 'Eşikler'], ['rules', 'Kurallar & sözlük'], ['matrix', 'Risk matrisi'], ['prompts', 'Tüm istemler'], ['api', 'API']];
    if (!tabs.find((t) => t[0] === S.setTab)) S.setTab = 'models';
    let body;
    if (S.setTab === 'models') body = setModels();
    if (S.setTab === 'thresholds') body = setThresholds();
    if (S.setTab === 'rules') body = setRules();
    if (S.setTab === 'matrix') body = setMatrix();
    if (S.setTab === 'prompts') body = setPrompts();
    if (S.setTab === 'api') body = setApi();
    return h('div', null,
      head('Gelişmiş ayarlar', 'Model fiyatları, karar eşikleri, kural sözlükleri, risk matrisi, tüm istemler ve API bağlantısı.'),
      h('div', { class: 'tabs' }, tabs.map(([id, l]) => h('button', { class: 'tab' + (S.setTab === id ? ' on' : ''), onclick: () => { S.setTab = id; renderApp(); } }, l))),
      body);
  }

  function setModels() {
    const ms_ = S.settings.models;
    const cell = (m, k, type = 'number') => h('input', { type, step: 'any', value: m[k], onchange: (e) => { m[k] = type === 'number' ? +e.target.value : e.target.value; saveSettings(); } });
    return h('div', { class: 'card col' },
      h('div', { class: 'hint' }, 'Fiyatlar 1 milyon token başına USD. Varsayılanlar GPT-5.6 tablosundan alınmıştır; kullanmadan önce OpenAI fiyat sayfasından teyit edin. Model kimliği hesabınızda farklıysa buradan değiştirin; aşamalar kimliğe göre eşleşir.'),
      h('table', { class: 't' },
        h('tr', null, h('th', null, 'Model kimliği'), h('th', null, 'Görünen ad'), h('th', null, 'Katman'), h('th', null, 'Girdi'), h('th', null, 'Önbellekli girdi'), h('th', null, 'Çıktı'), h('th', null, '1.000 yorum* tahmini'), h('th', null, '')),
        ms_.map((m, i) => h('tr', null,
          h('td', null, cell(m, 'id', 'text')), h('td', null, cell(m, 'label', 'text')), h('td', null, cell(m, 'tier', 'text')),
          h('td', null, cell(m, 'input')), h('td', null, cell(m, 'cached')), h('td', null, cell(m, 'output')),
          h('td', { class: 'muted' }, usd(QPL.costOf(m.id, { input: 2500, cached: 1500, output: 250 }, S.settings, false) * 1000, 2)),
          h('td', null, h('button', { class: 'btn ghost sm danger', onclick: () => { ms_.splice(i, 1); saveSettings(); renderApp(); } }, '✕'))))),
      h('div', { class: 'hint' }, '*Tek çağrı: 2.500 girdi (1.500 önbellekli) + 250 çıktı token.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm', onclick: () => { ms_.push({ id: 'yeni-model', label: 'Yeni model', tier: '', input: 0, cached: 0, output: 0 }); saveSettings(); renderApp(); } }, '+ Model ekle'),
        h('button', { class: 'btn sm danger', onclick: () => { S.settings.models = clone(D.models); saveSettings(); renderApp(); } }, 'Varsayılan fiyatlara dön')));
  }

  const TH_LABELS = {
    riskMedium: ['Risk: orta seviye eşiği', 'Bu puanın üstü "orta" sayılır → en az onay'],
    riskHigh: ['Risk: yüksek seviye eşiği', 'Matrise göre onay veya engel'],
    riskCritical: ['Risk: kritik seviye eşiği', 'Kritik → engel'],
    autoConfidence: ['AUTO için en az güven', 'Altı onaya düşer (D12)'],
    blockConfidence: ['Engel: güven alt sınırı', 'Altı anlaşılamadı sayılır (B10)'],
    autoLanguageConfidence: ['AUTO için en az dil güveni', ''],
    blockLanguageConfidence: ['Engel: dil güveni alt sınırı', ''],
    triggerConfidence: ['Yükseltme: güven eşiği (T2)', 'Altıysa üst modele gider'],
    triggerCriticalRisk: ['Yükseltme: kritik risk eşiği (T3)', 'Dava, sağlık, tehdit, nefret, özel veri'],
    triggerOtherRisk: ['Yükseltme: diğer risk eşiği (T3)', ''],
    greyZoneLow: ['Gri bölge alt sınırı', 'Üstü hakeme gider'],
    greyZoneHigh: ['Gri bölge üst sınırı', 'Bilgi amaçlı'],
    voteCritical: ['Oylama: kritik oy eşiği', 'Bir oy bunu geçerse engel'],
    voteMedium: ['Oylama: orta oy eşiği', 'Onaya düşürür'],
    longReviewChars: ['Uzun yorum (karakter)', 'T5 / D14'],
    manyTopics: ['Çok konulu (konu sayısı)', ''],
    learningPeriodApprovals: ['Öğrenme dönemi (onaylı yanıt)', 'D15'],
    maxRetries: ['Olgu doğrulamada yeniden yazım hakkı', '0 = kapalı'],
  };
  function setThresholds() {
    const t = S.settings.thresholds;
    return h('div', { class: 'card col' },
      h('div', { class: 'grid3' }, Object.keys(TH_LABELS).map((k) => h('label', { class: 'f' }, TH_LABELS[k][0],
        h('input', { type: 'number', step: 'any', value: t[k], onchange: (e) => { t[k] = +e.target.value; saveSettings(); } }),
        TH_LABELS[k][1] ? h('span', { class: 'hint' }, TH_LABELS[k][1]) : null))),
      h('button', { class: 'btn sm danger', style: { alignSelf: 'flex-start' }, onclick: () => { S.settings.thresholds = clone(D.thresholds); saveSettings(); renderApp(); } }, 'Varsayılan eşiklere dön'));
  }

  function setRules() {
    const d = S.settings.dictionary;
    const of = S.settings.outputFilter;
    const area = (obj, k, label) => h('label', { class: 'f' }, label, h('textarea', { rows: 3, onchange: (e) => { obj[k] = e.target.value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean); saveSettings(); } }, (obj[k] || []).join(', ')));
    return h('div', { class: 'grid2', style: { alignItems: 'start' } },
      h('div', { class: 'card col' }, h('h2', null, 'Kritik risk sözlüğü'), h('div', { class: 'hint' }, 'Kural motoru yorumda bu kökleri arar. Eşleşme modele ipucu olarak gönderilir, yükseltmeyi tetikler (T4) ve yorumu en az onaya düşürür.'),
        area(d, 'legal', 'Hukuki'), area(d, 'medical', 'Sağlık / güvenlik'), area(d, 'threat', 'Tehdit'), area(d, 'defamation', 'Kişiye ağır suçlama'), area(d, 'special_pii', 'Özel nitelikli veri (doğrudan engeller)'),
        h('button', { class: 'btn sm danger', style: { alignSelf: 'flex-start' }, onclick: () => { S.settings.dictionary = clone(D.dictionary); saveSettings(); renderApp(); } }, 'Sözlüğü sıfırla')),
      h('div', { class: 'card col' }, h('h2', null, 'Çıktı filtresi'), h('div', { class: 'hint' }, 'Taslakta bu kelimeler geçerse olgu doğrulama başarısız olur, yeniden yazdırılır ve hâlâ varsa yorum onaya düşer. Yasaklı/zorunlu ifadeler ve imza İşletme ayarlarından gelir.'),
        area(of, 'discountWords', 'Vaat / indirim kelimeleri'), area(of, 'competitors', 'Rakip adları')));
  }

  function setMatrix() {
    const mx = S.settings.riskMatrix;
    const opts = ['AUTO', 'DRAFT_ONLY', 'BLOCKED'];
    return h('div', { class: 'card col' },
      h('div', { class: 'hint' }, 'Her risk başlığında orta / yüksek / kritik seviyenin hangi sonuca götüreceği. Seviyeler Eşikler sekmesindeki puan sınırlarına göre belirlenir.'),
      h('table', { class: 't' },
        h('tr', null, h('th', null, 'Risk başlığı'), h('th', null, 'Orta'), h('th', null, 'Yüksek'), h('th', null, 'Kritik')),
        QPL.RISK_KEYS.map((k) => h('tr', null, h('td', null, QPL.RISK_LABELS[k]),
          ['medium', 'high', 'critical'].map((lvl) => h('td', null,
            h('select', { onchange: (e) => { mx[k][lvl][0] = e.target.value; saveSettings(); } }, opts.map((o) => h('option', { value: o, selected: mx[k][lvl][0] === o }, o))),
            h('div', { class: 'faint mono', style: { fontSize: '11px', marginTop: '2px' } }, mx[k][lvl][1])))))),
      h('button', { class: 'btn sm danger', style: { alignSelf: 'flex-start' }, onclick: () => { S.settings.riskMatrix = clone(D.riskMatrix); saveSettings(); renderApp(); } }, 'Matrisi sıfırla'));
  }

  function setPrompts() {
    return h('div', { class: 'col' },
      h('div', { class: 'hint' }, 'Tüm şemalardaki LLM aşamalarının istemleri. Buradan düzenleyebilir veya Test ekranında aşamaya tıklayıp "Ayarlar" sekmesinden değiştirebilirsiniz.'),
      S.pipelines.map((p) => h('details', { class: 'blk' }, h('summary', null, h('b', null, p.name), h('span', { class: 'faint' }, p.stages.filter((s) => QPL.STAGE_TYPES[s.type].llm).length + ' LLM aşaması ▾')),
        h('div', { class: 'col' }, p.stages.filter((s) => QPL.STAGE_TYPES[s.type].llm).map((st) => h('details', { class: 'blk' }, h('summary', null, h('span', null, st.name + ' · ' + (st.model || '')), h('span', null, '▾')), h('div', null, stageForm(p, st, false))))))));
  }

  function setApi() {
    const a = S.settings.api;
    const set = (k, v) => { a[k] = v; saveSettings(); };
    return h('div', { class: 'card col', style: { maxWidth: '760px' } },
      h('label', { class: 'f' }, 'API adresi', h('input', { type: 'text', value: a.baseUrl, onchange: (e) => set('baseUrl', e.target.value) })),
      h('label', { class: 'f' }, 'Zaman aşımı (sn)', h('input', { type: 'number', value: a.timeoutSec, onchange: (e) => set('timeoutSec', +e.target.value) })),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: a.useStrictSchema, onchange: (e) => set('useStrictSchema', e.target.checked) }), 'Structured Outputs (strict JSON şeması) kullan'),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: a.useReasoningEffort, onchange: (e) => set('useReasoningEffort', e.target.checked) }), 'reasoning_effort parametresini gönder (desteklemeyen modellerde kapatın)'),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: a.demoMode, onchange: (e) => { set('demoMode', e.target.checked); renderApp(); } }), 'Demo modu (OpenAI çağrılmaz, simüle edilir)'),
      h('div', { class: 'sep' }),
      h('div', { class: 'row' },
        h('span', { class: 'muted' }, S.apiKey ? 'Anahtar: ' + S.apiKey.slice(0, 7) + '…' + S.apiKey.slice(-4) : 'Anahtar girilmedi'),
        h('button', { class: 'btn sm', onclick: async () => { if (!S.apiKey) return toast('Anahtar yok'); try { const m = await QPL.testKey(S.apiKey, S.settings); toast('Bağlantı tamam · ' + m.length + ' model'); } catch (e) { toast(e.message); } } }, 'Bağlantıyı test et'),
        h('button', { class: 'btn sm', onclick: logout }, 'Anahtarı değiştir')),
      h('div', { class: 'sep' }),
      h('button', { class: 'btn sm danger', style: { alignSelf: 'flex-start' }, onclick: () => { if (!confirm('Tüm ayarlar, şemalar ve geçmiş silinsin mi?')) return; localStorage.removeItem('qpl.settings'); localStorage.removeItem('qpl.pipelines'); localStorage.removeItem('qpl.history'); location.reload(); } }, 'Her şeyi sıfırla'));
  }

  // ---------------------------------------------------------------------------
  // GEÇMİŞ & MALİYET
  // ---------------------------------------------------------------------------
  function viewHistory() {
    const hist = S.history;
    const total = hist.reduce((a, r) => a + (r.cost || 0), 0);
    const byPipe = {};
    for (const r of hist) {
      const x = (byPipe[r.pipelineId] = byPipe[r.pipelineId] || { name: r.pipelineName, n: 0, cost: 0, ms: 0, out: { AUTO: 0, DRAFT_ONLY: 0, BLOCKED: 0, NO_ACTION: 0 } });
      x.n++; x.cost += r.cost || 0; x.ms += r.ms || 0; x.out[r.outcome] = (x.out[r.outcome] || 0) + 1;
    }
    return h('div', null,
      head('Geçmiş & maliyet', 'Son çalıştırmalar ve şema bazında ortalama maliyet, süre ve sonuç dağılımı. Geçmiş bu bilgisayarda saklanır (son 60 çalıştırma).',
        h('button', { class: 'btn sm danger', onclick: () => { if (!confirm('Geçmiş silinsin mi?')) return; S.history = []; saveHistory(); renderApp(); } }, 'Geçmişi temizle')),
      h('div', { class: 'kpis', style: { marginBottom: '12px' } },
        h('div', { class: 'kpi' }, h('b', null, usd(total, 4)), h('span', null, 'Toplam harcama (kayıtlı)')),
        h('div', { class: 'kpi' }, h('b', null, hist.length), h('span', null, 'Çalıştırma')),
        h('div', { class: 'kpi' }, h('b', null, hist.length ? usd(total / hist.length, 5) : '–'), h('span', null, 'Ortalama / yorum')),
        h('div', { class: 'kpi' }, h('b', null, hist.filter((r) => r.demo).length), h('span', null, 'Demo çalıştırması'))),
      Object.keys(byPipe).length ? h('div', { class: 'card', style: { marginBottom: '12px' } }, h('h2', null, 'Şema bazında'),
        h('table', { class: 't' },
          h('tr', null, h('th', null, 'Şema'), h('th', null, 'Çalıştırma'), h('th', null, 'Ort. maliyet'), h('th', null, 'Ort. süre'), h('th', null, 'AUTO'), h('th', null, 'DRAFT_ONLY'), h('th', null, 'BLOCKED'), h('th', null, 'Pro kota tahmini (2.000)')),
          Object.values(byPipe).map((x) => h('tr', null, h('td', null, x.name), h('td', null, x.n), h('td', null, usd(x.cost / x.n)), h('td', null, ms(x.ms / x.n)), h('td', null, x.out.AUTO), h('td', null, x.out.DRAFT_ONLY), h('td', null, x.out.BLOCKED), h('td', null, usd((x.cost / x.n) * 2000, 2) + ' · ' + pct(((x.cost / x.n) * 2000) / 59.9)))))) : null,
      h('div', { class: 'card' },
        hist.length
          ? h('table', { class: 't' },
              h('tr', null, h('th', null, 'Zaman'), h('th', null, 'Şema'), h('th', null, 'Yorum'), h('th', null, 'Sonuç'), h('th', null, 'Maliyet'), h('th', null, 'Süre')),
              hist.map((r) => h('tr', { class: 'click', onclick: () => { if (!pipeById(r.pipelineId) || pipeById(r.pipelineId).id !== r.pipelineId) return toast('Şema silinmiş'); S.selPipe = r.pipelineId; S.ctx = Object.assign({ review: r.review, stars: r.stars }, r.ctx); S.review = r.review; S.stars = r.stars; S.selStage = null; S.view = 'test'; renderApp(); } },
                h('td', { class: 'faint' }, new Date(r.ts).toLocaleString('tr-TR')),
                h('td', null, r.pipelineName, r.demo ? h('span', { class: 'chip', style: { marginLeft: '6px' } }, 'demo') : null),
                h('td', null, (r.stars ? '★'.repeat(r.stars) + ' ' : '') + (r.review || '').slice(0, 80)),
                h('td', null, h('span', { class: 'badge o-' + r.outcome }, r.outcome)),
                h('td', null, usd(r.cost)),
                h('td', null, ms(r.ms)))))
          : h('div', { class: 'empty' }, 'Henüz çalıştırma yok.')));
  }

  // ---------------------------------------------------------------------------
  // Başlat
  // ---------------------------------------------------------------------------
  (async function boot() {
    // Ayar şemasında yeni alan eklendiyse eksikleri tamamla
    S.settings.riskMatrix = mergeDeep(clone(D.riskMatrix), S.settings.riskMatrix || {});
    if (!S.pipelines.find((p) => p.id === S.selPipe)) S.selPipe = S.pipelines[0].id;
    S.apiKey = await loadKey();
    S.loggedIn = !!S.apiKey || S.settings.api.demoMode;
    renderApp();
  })();
})();
