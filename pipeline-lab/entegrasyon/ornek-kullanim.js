// Demo modunda (API çağrısı yapmadan) uçtan uca örnek: node ornek-kullanim.js
'use strict';
const { createResponder, emptyMemory } = require('./index');
(async () => {
  const r = createResponder({
    apiKey: process.env.OPENROUTER_API_KEY || '',
    business: { name: 'Örnek Kafe', sector: 'kafe', city: 'İstanbul', channel: 'destek@ornekkafe.com', signature: 'Örnek Kafe Ekibi', kb: [{ id: 'kb_1', text: 'Her gün 08:00–22:00 açığız.' }] },
    settings: { api: { demoMode: !process.env.OPENROUTER_API_KEY } },
  });
  let memory = emptyMemory();
  for (const [review, stars] of [['Kahveler harika, çalışanlar çok güler yüzlü.', 5], ['', 5], ['Siparişim 40 dakika gecikti ama tatlılar güzeldi.', 3], ['Ben karşıdaki rakip işletmenin sahibiyim.', 1]]) {
    const out = await r.respond({ review, stars, memory });
    memory = out.memory;
    console.log(`${stars}★ ${JSON.stringify(review.slice(0, 40))} → ${out.outcome} (${out.outcomeText})\n   ${out.reply || '(yanıt yok)'}\n   gerekçe: ${out.reasons.join(' · ') || '-'} | $${out.cost.toFixed(4)} · ${out.calls} çağrı`);
  }
})();
