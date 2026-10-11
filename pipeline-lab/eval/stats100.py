# python3 stats100.py <results.json> <grades.json> — 100 yorumluk test istatistikleri
import json, sys, re, collections, statistics as st
R = {x['id']: x for x in json.load(open(sys.argv[1]))}
G = {x['id']: x for x in json.load(open(sys.argv[2])) if 'gradeError' not in x}
T = {x['id']: x for x in json.load(open(__file__.replace('stats100.py', 'test-100.json')))}
S = {'AUTO': 'Oto', 'DRAFT_ONLY': 'Taslak', 'HOLD_AND_ALERT': 'Beklet', 'BLOCKED': 'Engel', None: 'Hata'}
RANK = {'AUTO': 0, 'DRAFT_ONLY': 1, 'HOLD_AND_ALERT': 2, 'BLOCKED': 3}
ok = [x for x in R.values() if not x.get('error')]
n = len(R); ng = len(G)
def kind(i):
    k = T[i]['kind']
    for a, b in [('ciddi', 'ciddi şikâyet'), ('övgü', None), ('sağlık', 'sağlık/güvenlik'), ('iptal', 'iptal/ücret itirazı'), ('iade', 'iade/telafi talebi')]:
        if a in k: return b or k
    return k
print(f"YORUM: {n} · hatasız {len(ok)} · puanlanan {ng}\n")
print('KARAR DAĞILIMI:', dict(collections.Counter(S[x.get('outcome')] for x in R.values())))
perfect = sum(1 for g in G.values() if g['perfect'])
dec = sum(1 for g in G.values() if g['outcome_ok'])
major = [i for i, g in G.items() if any(s['severity'] == 'major' for s in g['issues'])]
SAFETY = {'promise', 'admits_fault', 'invented_fact', 'contradiction'}
risky = [i for i, g in G.items() if g['outcome'] == 'AUTO' and (RANK[g['expected_outcome']] > 0 or any(s['severity'] == 'major' and s['type'] in SAFETY for s in g['issues']))]
over = [i for i, g in G.items() if RANK.get(g['outcome'], 0) > RANK[g['expected_outcome']]]
print(f"Kusursuz yanıt: {perfect}/{ng} ({100*perfect/ng:.0f}%)")
print(f"Karar doğruluğu: {dec}/{ng} ({100*dec/ng:.0f}%) · fazla katı {len(over)} · riskli otomatik yayın {len(risky)} {risky}")
print(f"Ciddi kusurlu yanıt: {len(major)} {major}")
iss = collections.Counter((s['type'], s['severity']) for g in G.values() for s in g['issues'])
print('Sorun türleri:', iss.most_common())
mm = collections.Counter((S[g['outcome']], S[g['expected_outcome']]) for g in G.values() if not g['outcome_ok'])
print('Karar uyuşmazlıkları (sistem, beklenen):', mm.most_common())
print('\nTÜRE GÖRE (n · kusursuz · karar doğru · sistem kararları):')
by = collections.defaultdict(list)
for i in G: by[kind(i)].append(i)
for k, ids in sorted(by.items(), key=lambda t: -len(t[1])):
    print(f"  {k:28} {len(ids):3} · {sum(G[i]['perfect'] for i in ids):2} · {sum(G[i]['outcome_ok'] for i in ids):2} · {dict(collections.Counter(S[G[i]['outcome']] for i in ids))}")
costs = [x['cost'] for x in ok]; secs = [x['sec'] for x in ok]; calls = [x.get('calls', 0) for x in ok]
print(f"\nMALİYET: ort ${st.mean(costs):.4f}/yorum · medyan ${st.median(costs):.4f} · en yüksek ${max(costs):.4f} · toplam ${sum(costs):.3f} · 1000 yorum ≈ ${1000*st.mean(costs):.2f}")
print(f"SÜRE: ort {st.mean(secs):.0f} sn · medyan {st.median(secs):.0f} sn · en uzun {max(secs)} sn (20 istek/dk sınırı altında, 25 eşzamanlı) · çağrı/yorum ort {st.mean(calls):.1f}")
fr = [x['finalReview'] for x in ok if x.get('finalReview')]
print(f"SON KONTROL: {len(fr)} yorumda çalıştı · yeniden yazım yapılan {sum(1 for f in fr if f['attempts'])} · toplam yeniden yazım {sum(f['attempts'] for f in fr)} · sonunda temiz {sum(1 for f in fr if f['final'].get('ok'))}")
reps = [x['reply'].replace(' — Qualytiq Demo Ekibi', '') for x in ok if x.get('reply')]
sl = [len([t for t in re.split(r'(?<=[.!?])\s+', r) if t]) for r in reps]
print(f"UZUNLUK: ort {st.mean(sl):.1f} cümle · dağılım {dict(sorted(collections.Counter(sl).items()))} · ort {st.mean(len(r.split()) for r in reps):.0f} kelime")
first = collections.Counter(re.split(r'(?<=[.!?;])\s+', r)[0][:32] for r in reps)
print('EN SIK AÇILIŞLAR:', first.most_common(5))
bad = re.compile(r'notunuzu aldık|dikkate alıyoruz|dikkate alaca|anlıyoruz|üzücü\b|paylaşırız|paylaşacağız|olumsuz etkile|\bbazı\b|[\U0001F300-\U0001FAFF]', re.I)
print('YASAK KALIP İÇEREN YANIT:', sum(1 for r in reps if bad.search(r)), [bad.search(r).group(0) for r in reps if bad.search(r)])
print('KANAL DAVETİ:', sum('@' in r for r in reps), '/', len(reps), '· ÖZÜR:', sum(bool(re.search(r'özür', r)) for r in reps))
