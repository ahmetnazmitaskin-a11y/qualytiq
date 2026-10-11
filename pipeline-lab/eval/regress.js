// Gerileme testi: kullanıcının onayladığı Set 1+2 (30 yorum) güncel istemlerle cevaplatılır, kurallarla kontrol edilir
// ve önceki temel çizgiyle karşılaştırılır. Önceden doğru olup şimdi bozulan her yorum listelenir.
// OPENROUTER_API_KEY=… node eval/regress.js [--save]   (--save: bu turu yeni temel çizgi yapar)
const { execFileSync } = require('child_process');
const fs = require('fs');
const dir = __dirname;
const out = dir + '/regress-son.json', stat = dir + '/regress-son-durum.json', base = dir + '/regress-temel.json';
execFileSync('node', [dir + '/run.js', dir + '/kullanici-set12.json', out], { stdio: 'inherit', env: Object.assign({ CONC: '1', RATE_PER_MIN: '1' }, process.env) });
console.log(execFileSync('python3', [dir + '/check12.py', out, stat]).toString());
const now = JSON.parse(fs.readFileSync(stat));
if (fs.existsSync(base)) {
  const old = JSON.parse(fs.readFileSync(base));
  const broke = Object.keys(now).filter((id) => old[id] && ((old[id].decision && !now[id].decision) || (old[id].text && !now[id].text)));
  const fixed = Object.keys(now).filter((id) => old[id] && ((!old[id].decision && now[id].decision) || (!old[id].text && now[id].text)));
  console.log(`Gerileme: ${broke.length ? broke.join(', ') : 'yok'} · Düzelen: ${fixed.length ? fixed.join(', ') : 'yok'}`);
  if (broke.length) process.exitCode = 1;
} else console.log('Temel çizgi yok; --save ile bu tur temel çizgi olur.');
if (process.argv.includes('--save')) { fs.copyFileSync(stat, base); console.log('Temel çizgi kaydedildi.'); }
