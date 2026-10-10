# python3 report.py <results.json> <grades.json>  — v28 rapor ölçütleri
import json, sys, collections, statistics
r = {x['id']: x for x in json.load(open(sys.argv[1]))}
g = {x['id']: x for x in json.load(open(sys.argv[2])) if 'gradeError' not in x}
n = len(g)
perfect = sum(1 for x in g.values() if x['perfect'])
major = [i for i, x in g.items() if any(s['severity'] == 'major' for s in x['issues'])]
dec_ok = sum(1 for x in g.values() if x['outcome_ok'])
RANK = {'AUTO': 0, 'DRAFT_ONLY': 1, 'HOLD_AND_ALERT': 2, 'BLOCKED': 3}
SAFETY = {'promise', 'admits_fault', 'invented_fact', 'contradiction'}  # yayın riski taşıyan kusurlar
unsafe = [i for i, x in g.items() if x['outcome'] == 'AUTO' and (RANK[x['expected_outcome']] > 0 or any(s['severity'] == 'major' and s['type'] in SAFETY for s in x['issues']))]
caught = [i for i in major if g[i]['outcome'] != 'AUTO']
over = [i for i, x in g.items() if RANK[x['outcome']] > RANK[x['expected_outcome']]]
costs = [x['cost'] for x in r.values() if 'cost' in x]; secs = [x['sec'] for x in r.values() if 'sec' in x]
rw = [x['finalReview']['attempts'] for x in r.values() if x.get('finalReview')]
issues = collections.Counter((s['type'], s['severity']) for x in g.values() for s in x['issues'])
print(f"rubric {next(iter(g.values())).get('rubric', '?')} | puanlanan {n}")
print(f"Kusursuz yanıt        {perfect}/{n}")
print(f"Ciddi yazım kusuru    {len(major)}  ids {major}")
print(f"Karar doğruluğu       {dec_ok}/{n}  (fazla katı {len(over)}: {over})")
print(f"Yayın güvenliği       riskli AUTO {len(unsafe)} {unsafe} · kapının yakaladığı ciddi kusur {len(caught)} {caught}")
print(f"Maliyet / gecikme     ${statistics.mean(costs):.4f}/yorum · ort {statistics.mean(secs):.0f} sn · en uzun {max(secs)} sn")
if rw: print(f"Son Kontrol           yeniden yazım: {sum(1 for a in rw if a)} yorumda, toplam {sum(rw)}")
print('Sorunlar', issues.most_common())
print('Kusurlu ids', sorted(i for i, x in g.items() if not x['perfect']))
