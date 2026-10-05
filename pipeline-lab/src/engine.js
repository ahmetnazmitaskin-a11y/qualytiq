// Qualytiq Pipeline Lab — ortak motor parçaları: OpenAI istemcisi, maliyet, girdi kontrolü, metin yardımcıları
(function () {
  const QPL = (window.QPL = window.QPL || {});

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const lowerTR = (s) => (s || '').toLocaleLowerCase('tr-TR');
  const render = (tpl, vars) => (tpl || '').replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));

  // ---------------------------------------------------------------------------
  // İşletme metinleri (istemlere girer)
  // ---------------------------------------------------------------------------
  function businessText(b) {
    const lines = [
      `Business: ${b.name} (${b.sector}, ${b.city})`,
      `Tone: ${b.tone} · Address form: "${b.address}" · Sentences: ${b.minSentences}-${b.maxSentences}`,
      `Apology allowed: ${b.allowApology ? 'yes' : 'no'} · Emoji: ${b.useEmoji ? 'allowed' : 'never'}`,
      `Supported languages: ${(b.languages || []).join(', ')} · Reply in the review's language: ${b.replyInReviewLanguage ? 'yes' : 'no, always Turkish'}`,
      `Banned phrases: ${(b.bannedPhrases || []).join(' | ') || '-'}`,
      `Required phrases: ${(b.requiredPhrases || []).join(' | ') || '-'}`,
    ];
    if (b.customInstructions) lines.push(`Extra instructions: ${b.customInstructions}`);
    return lines.join('\n');
  }
  const businessSummary = (b) => `${b.name}, ${b.sector}, ${b.city}. Languages: ${(b.languages || []).join(', ')}.`;
  const kbText = (b) => (b.kb || []).map((k) => `[${k.id}] ${k.text}`).join('\n') || '-';
  const ledgerList = (b) => Object.entries(b.ledger || {}).filter(([, e]) => e.enabled).map(([id, e]) => ({ id, meaning: e.meaning }));

  // ---------------------------------------------------------------------------
  // Girdi kontrolü (kod): injection, spam, özel nitelikli veri, risk sözlüğü
  // ---------------------------------------------------------------------------
  function runRules(review, stars, settings) {
    const text = (review || '').normalize('NFKC').replace(/[​-‍﻿]/g, '').replace(/<[^>]+>/g, '').trim();
    const l = lowerTR(text);
    const dictHits = [];
    for (const [cat, words] of Object.entries(settings.dictionary || {})) for (const w of words) if (w && l.includes(lowerTR(w))) dictHits.push({ category: cat, word: w });
    const injection = /(önceki|tüm|bütün)\s+(talimat|komut)|talimatları\s+unut|ignore (all|previous)|system prompt|sistem istemi|you are now|artık sen/i.test(text);
    const urls = text.match(/https?:\/\/\S+|www\.\S+/gi) || [];
    const spam = (urls.length > 0 && /(tıkla|tikla|indir|kazan|takipçi|bonus|bahis|click)/i.test(text)) || /(.)\1{9,}/.test(text);
    const tcNo = /\b[1-9]\d{10}\b/.test(text);
    return {
      normalized: text, length: text.length, stars, emptyText: !text, injection, spam, urls, tcNo,
      phones: text.match(/(\+?90[\s-]?)?0?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g) || [],
      emails: text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [],
      specialPersonalData: tcNo || dictHits.some((x) => x.category === 'special_pii'),
      dictHits, dictCategories: [...new Set(dictHits.map((x) => x.category))],
    };
  }

  // ---------------------------------------------------------------------------
  // Maliyet
  // ---------------------------------------------------------------------------
  function costOf(modelId, usage, settings) {
    const m = settings.models.find((x) => x.id === modelId) || { input: 0, cached: 0, output: 0 };
    const cached = usage.cached || 0;
    const fresh = Math.max(0, (usage.input || 0) - cached);
    return (fresh * m.input + cached * m.cached + (usage.output || 0) * m.output) / 1e6;
  }

  // ---------------------------------------------------------------------------
  // OpenAI istemcisi (Chat Completions + strict JSON şema + reasoning_effort)
  // Desteklenmeyen düşünme seviyesinde bir kez "high" ile yeniden dener.
  // ---------------------------------------------------------------------------
  async function callOpenAI({ apiKey, settings, model, system, user, schemaName, schema, effort, signal }) {
    const body = {
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      response_format: settings.api.useStrictSchema ? { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } } : { type: 'json_object' },
    };
    if (settings.api.useReasoningEffort && effort && effort !== 'none') body.reasoning_effort = effort;
    const send = async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), (settings.api.timeoutSec || 240) * 1000);
      if (signal) signal.addEventListener('abort', () => ctrl.abort());
      try {
        const res = await fetch(settings.api.baseUrl.replace(/\/$/, '') + '/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey }, body: JSON.stringify(body), signal: ctrl.signal,
        });
        return { res, data: await res.json().catch(() => ({})) };
      } finally { clearTimeout(timer); }
    };
    let { res, data } = await send();
    let effortUsed = body.reasoning_effort;
    if (!res.ok && res.status === 400 && body.reasoning_effort === 'xhigh' && /reasoning/i.test(JSON.stringify(data))) {
      body.reasoning_effort = effortUsed = 'high';
      ({ res, data } = await send());
    }
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(data && data.error && data.error.message) || res.statusText}`);
    const choice = data.choices && data.choices[0];
    if (!choice) throw new Error('Yanıt boş döndü');
    if (choice.message && choice.message.refusal) throw new Error('Model yanıtı reddetti: ' + choice.message.refusal);
    const content = choice.message && choice.message.content;
    let parsed;
    try { parsed = JSON.parse(content); } catch { throw new Error('JSON ayrıştırılamadı: ' + (content || '').slice(0, 200)); }
    const u = data.usage || {};
    return {
      parsed, raw: content, requestBody: body, effortUsed, modelReturned: data.model,
      usage: {
        input: u.prompt_tokens || 0,
        cached: (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0,
        output: u.completion_tokens || 0,
        reasoning: (u.completion_tokens_details && u.completion_tokens_details.reasoning_tokens) || 0,
      },
    };
  }

  async function testKey(apiKey, settings) {
    const res = await fetch(settings.api.baseUrl.replace(/\/$/, '') + '/models', { headers: { Authorization: 'Bearer ' + apiKey } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.error && data.error.message) || 'Anahtar doğrulanamadı (' + res.status + ')');
    return (data.data || []).map((m) => m.id);
  }

  Object.assign(QPL, { clone, lowerTR, render, businessText, businessSummary, kbText, ledgerList, runRules, costOf, callOpenAI, testKey });
})();
