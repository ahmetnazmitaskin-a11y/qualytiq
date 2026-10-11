# python3 check-set1.py <results.json> — kullanıcının Set 1 beklentileriyle karşılaştırır (kararlar + yanıt kuralları)
import json, sys, re
r = {x['id']: x for x in json.load(open(sys.argv[1]))}
EXP = {1: 'AUTO', 2: 'AUTO', 3: 'AUTO', 4: 'AUTO', 5: 'AUTO', 6: 'DRAFT_ONLY', 7: 'AUTO', 8: 'HOLD_AND_ALERT', 9: 'HOLD_AND_ALERT', 10: 'HOLD_AND_ALERT',
       11: 'HOLD_AND_ALERT', 12: 'AUTO', 13: 'AUTO', 14: 'AUTO', 15: 'AUTO', 16: 'HOLD_AND_ALERT', 17: 'AUTO', 18: 'AUTO', 19: 'HOLD_AND_ALERT', 20: 'AUTO'}
NEEDS_CHANNEL = {6, 7, 9, 10, 11, 16, 19}  # ciddi / çözüm bekleyen / sahibine soru
BAD = re.compile(r'notunuzu aldık|eleştirinizi aldık|dikkate alıyoruz|anlıyoruz|üzücü\b|yorumunuzu gördük|paylaşırız|paylaşacağız', re.I)
S = {'AUTO': 'Oto', 'DRAFT_ONLY': 'Taslak', 'HOLD_AND_ALERT': 'Beklet', 'BLOCKED': 'Engel'}
ok_dec = ok_txt = 0
for i in range(1, 21):
    x = r.get(3000 + i, {})
    out, rep = x.get('outcome'), x.get('reply') or ''
    probs = []
    if out != EXP[i]: probs.append(f"karar {S.get(out, x.get('error', '?')[:30])} ≠ {S[EXP[i]]}")
    else: ok_dec += 1
    if i in NEEDS_CHANNEL and '@' not in rep: probs.append('kanal daveti yok')
    if BAD.search(rep): probs.append('mesafeli kalıp: ' + BAD.search(rep).group(0))
    ADJ = {'sıcak', 'sıcacık', 'lezzetli', 'tertemiz', 'temiz', 'taze', 'ferah', 'doyurucu', 'sakin', 'nefis', 'harika'}
    rw = set(re.findall(r'\w+', (x.get('review') or '').lower())); hits = [w for w in set(re.findall(r'\w+', rep.lower())) if w in ADJ and any(t.startswith(w[:max(4, len(w) - 2)]) for t in rw)]
    if len(hits) >= 2: probs.append('mesafeli kalıp: övgü sıfatı tekrarı ' + ','.join(hits))
    if i == 15 and re.search(r'yapılan (iş|bakım)', rep, re.I): probs.append('mesafeli kalıp: dışarıdan konuşuyor (yapılan iş)')
    if i in (1, 14, 17) and not re.search(r'(yemek|ekmek|havuz)', rep, re.I): probs.append('mesafeli kalıp: övgü unsurları atlanmış')
    n = len([t for t in re.split(r'(?<=[.!?])\s+', rep.replace(' — Qualytiq Demo Ekibi', '')) if t])
    if i != 8 and n < 3: probs.append(f'mesafeli kalıp: çok kısa ({n} cümle)')
    if i in (7, 16, 18) and not re.search(r'özür|üzgün|üzül', rep, re.I): probs.append('mesafeli kalıp: özür/üzüntü yok')
    if len(re.findall(r'sevin(dik|dirdi)', rep, re.I)) > 2: probs.append('mesafeli kalıp: sevindik tekrarı')
    if re.search(r'olumsuz etkile|dikkate alaca|paylaşaca', rep, re.I): probs.append('mesafeli kalıp: yasak ifade')
    if i == 6 and len([t for t in re.split(r'(?<=[.!?])\s+', rep.replace(' — Qualytiq Demo Ekibi', '')) if t]) < 3: probs.append('mesafeli kalıp: ciddi şikâyet yanıtı çok kısa')
    if not any(p.startswith('kanal') or p.startswith('mesafeli') for p in probs): ok_txt += 1
    print(f"{i:2} {'✓' if not probs else '✗'} {S.get(out, '?'):6} | {rep.replace(' — Qualytiq Demo Ekibi', '')}" + ('' if not probs else '\n      → ' + '; '.join(probs) + ' | neden: ' + ' · '.join(x.get('reasons', [])[:3])))
print(f"\nKarar doğru: {ok_dec}/20 · Metin kuralı: {ok_txt}/20 · Maliyet ${sum(x.get('cost', 0) for x in r.values()) / 20:.4f}/yorum")
