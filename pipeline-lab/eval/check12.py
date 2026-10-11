# python3 check12.py <results.json> — Set 1+2 kullanıcı beklentileri, metin kuralları ve kalıp çeşitliliği
import json, sys, re, collections
exp = {x['id']: x for x in json.load(open(__file__.replace('check12.py', 'kullanici-set12.json')))}
r = {x['id']: x for x in json.load(open(sys.argv[1]))}
S = {'AUTO': 'Oto', 'DRAFT_ONLY': 'Taslak', 'HOLD_AND_ALERT': 'Beklet', 'BLOCKED': 'Engel', 'REMOVAL_REQUEST': 'Kaldır'}
BAD = re.compile(r'notunuzu aldık|dikkate alıyoruz|dikkate alaca|anlıyoruz|anlaşılır[.;]|üzücü\b|yorumunuzu gördük|paylaşırız|paylaşacağız|olumsuz etkile|\bbazı\b', re.I)
dec = txt = 0; status = {}; firsts = collections.Counter(); lasts = collections.Counter()
for i, e in sorted(exp.items()):
    x = r.get(i, {}); out, rep = x.get('outcome'), (x.get('reply') or '').replace(' — Qualytiq Demo Ekibi', '')
    probs = []
    if out != e['expected']: probs.append(f"karar {S.get(out, (x.get('error') or '?')[:25])} ≠ {S[e['expected']]}")
    else: dec += 1
    sents = [t for t in re.split(r'(?<=[.!?])\s+', rep) if t]
    if out not in ('BLOCKED',) and e['expected'] not in ('BLOCKED',) and len(sents) < (2 if out == 'HOLD_AND_ALERT' and len(sents) == 2 else 3): probs.append(f'kısa ({len(sents)})')
    if BAD.search(rep): probs.append('yasak: ' + BAD.search(rep).group(0))
    if len(re.findall(r'sevin(dik|dirdi)', rep, re.I)) > 2: probs.append('sevindik tekrarı')
    if not [p for p in probs if not p.startswith('karar')]: txt += 1
    if sents: firsts[sents[0][:28]] += 1; lasts[sents[-1][:28]] += 1
    status[i] = {'decision': out == e['expected'], 'text': not [p for p in probs if not p.startswith('karar')]}
    print(f"{i} {'✓' if not probs else '✗'} {S.get(out, '?'):6} | {rep}" + ('' if not probs else '\n      → ' + '; '.join(probs) + ' | ' + ' · '.join((x.get('reasons') or [])[:2])))
n = len(exp)
print(f"\nKarar: {dec}/{n} · Metin: {txt}/{n} · En sık açılış: {firsts.most_common(2)} · En sık kapanış: {lasts.most_common(2)} · ${sum(x.get('cost', 0) for x in r.values()) / max(1, len(r)):.4f}/yorum")
if len(sys.argv) > 2: json.dump(status, open(sys.argv[2], 'w'))
