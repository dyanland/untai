{
/* ---------- settings ---------- */
// Recitation: audio/SSS.mp3 holds all verses of a surah back to back; audio/index.js gives each verse's size.
// If that cannot load, single verses (SSSAAA.mp3) come from the remote folder.
const AUDIO = { local: 'audio/', remote: 'https://everyayah.com/data/Husary_64kbps/' };
const PART = 5;            // verses per part in longer surahs
const TRAY = 6;            // most empty words on offer at once
const KEY = 'untai.v1';

/* ---------- data ---------- */
const { basmalah, surahs } = window.JUZ30;
const byN = Object.fromEntries(surahs.map(s => [s.n, s]));
const order = [...surahs].reverse();                      // An-Nas at the surface, An-Naba' on the seabed
const MARK = /^[\u06D6-\u06DC\u06DE\u06E9\s]+$/;          // stand-alone pause and sajdah signs
const TAIL = /\s[\u06D6-\u06DC\u06DE\u06E9\s]+$/;
// Split a verse on its own spaces. Pause signs stay with the word before (or after, at the start).
const split = t => { const o = []; let pre = '';
  for (const w of t.split(' ')) if (MARK.test(w)) { if (o.length) o[o.length - 1] += ' ' + w; else pre += w + ' '; } else { o.push(pre + w); pre = ''; }
  return o; };
const bare = w => w.replace(TAIL, '').replace(/^[\u06D6-\u06DC\u06DE\u06E9]\s/, '');
const parts = s => { const n = s.v.length; if (n <= 8) return [[1, n]];
  const p = []; for (let a = 1; a <= n; a += PART) p.push([a, Math.min(n, a + PART - 1)]);
  if (p.at(-1)[1] - p.at(-1)[0] < 2) { const l = p.pop(); p.at(-1)[1] = l[1]; }
  return p; };
const MODES = [
  { id: 'w1', name: 'Lengkapi ayat', about: 'Isi kata yang hilang. Mulai dari sini.' },
  { id: 'w2', name: 'Susun ayat', about: 'Susun semua kata dari awal sampai akhir.' },
  { id: 'w3', name: 'Uji hafalan', about: 'Semua kata, ditambah kata pengecoh.' },
  { id: 'm', name: 'Pasangkan arti', about: 'Taruh arti yang tepat di bawah tiap ayat.' },
  { id: 'r', name: 'Simak bacaan', about: 'Dengarkan, ulangi, lalu tutup ayatnya.' }];

/* ---------- saved progress (this device only) ---------- */
let db = { kids: [], cur: null, sfx: true, auto: true, lang: 'id', ui: 'id' };
let first = true;
try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && Array.isArray(x.kids)) { db = { ...db, ...x }; first = false; } } catch {}
if (first && !/^(id|ms|jv|su)/i.test(navigator.language || 'id')) db.ui = db.lang = 'en';   // later changes are the player's own
// tr('Ayat {}', 3): menu text in the chosen language
const tr = (k, ...a) => (db.ui === 'en' ? window.EN[k] || k : k).replace(/\{\}/g, () => a.shift());
const about = s => db.ui === 'en' ? window.EN_SURAH[s.n - 78] : s.mean;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
const addKid = name => { const k = { id: 'k' + Date.now().toString(36), name, stars: {} }; db.kids.push(k); db.cur = k.id; save(); };
if (!db.kids.length) addKid(tr('Penyelam 1'));
const kid = () => db.kids.find(k => k.id === db.cur) || db.kids[0];
const stars = (s, p, m) => kid().stars[`${s}.${p}.${m}`] || 0;
const total = k => Object.values(k.stars).reduce((a, b) => a + b, 0);
const pct = s => { const P = parts(s); let t = 0; for (const [a] of P) for (const m of MODES) t += stars(s.n, a, m.id); return Math.round(t / (P.length * 15) * 100); };

/* ---------- helpers ---------- */
const app = document.getElementById('app'), sayEl = document.getElementById('say');
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const mean = q => q[db.lang === 'en' ? 2 : 1];             // meaning of a verse in the chosen language
const langs = () => `<div class="parts lang" role="group" aria-label="${tr('Bahasa arti')}">${[['id', 'Arti Indonesia'], ['en', 'English meaning']].map(([k, w]) => `<button id="l-${k}" data-a="lang" data-l="${k}" aria-pressed="${db.lang === k}">${w}</button>`).join('')}</div>`;
// Source footnotes stay: the marker as a raised number, the note itself under the verse.
const txt = t => esc(t).replace(/\s?\[(\d+)\]/g, '<sup>$1</sup>');
const foot = q => db.lang === 'id' && q[3] ? `<small class="foot">${txt(q[3])}</small>` : '';
const num = n => `<span class="num">${n}</span>`;
const say = t => { sayEl.textContent = t; };
const I = { back: '<path d="M15 5l-7 7 7 7"/>', ear: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>', stop: '<path d="M7 7h10v10H7z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>' };
const ic = (n, a, l, x = '') => `<button class="ic" id="b-${a}" data-a="${a}" aria-label="${l}" ${x}><svg viewBox="0 0 24 24">${I[n]}</svg></button>`;
const dots = n => `<span class="stars" role="img" aria-label="${tr('{} dari 3 mutiara', n)}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

/* ---------- sound ---------- */
let ac;
const blip = (f, d = .09) => { if (!db.sfx || playing()) return; try {
  ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + d);
  g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(ac.destination); o.start(); o.stop(t + d); } catch {} };
const au = new Audio(); au.preload = 'auto';
let clip = null;                                            // {n, a, end, tries}
const playing = () => !!clip;
const pad = x => String(x).padStart(3, '0');
const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
const packs = {};                                           // surah -> {urls} once ready
const pack = n => window.AUDIO_INDEX?.[n] && (packs[n] ||= (() => { const k = { urls: null };
  k.wait = fetch(`${AUDIO.local}${pad(n)}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => { let o = 0; const z = window.AUDIO_INDEX[n];
    if (b.byteLength !== z.reduce((x, y) => x + y)) throw 0;
    k.urls = z.map(x => URL.createObjectURL(new Blob([b.slice(o, o += x)], { type: 'audio/mpeg' }))); }).catch(() => { delete packs[n]; }); return k; })());
const play = (n, a, end, rate = 1) => { clip = { n, a, end, rate, remote: false }; load(); };
const begin = src => { const c = clip; au.src = src; au.defaultPlaybackRate = au.playbackRate = c.rate;
  au.play().catch(e => { if (clip === c && e.name === 'NotAllowedError') fail(tr('Ketuk tombol putar untuk memulai suara.')); }); };
const load = () => { const c = clip; if (!window.AUDIO_INDEX?.[c.n]) c.remote = true; if (c.remote) return begin(`${AUDIO.remote}${pad(c.n)}${pad(c.a)}.mp3`);
  const k = pack(c.n); if (k.urls) return begin(k.urls[c.a - 1]);
  au.src = HUSH; c.wait = true; au.play().catch(() => {});   // unlocks sound on iPhone while the surah loads
  k.wait.then(() => { if (clip !== c) return; c.wait = false; if (k.urls) begin(k.urls[c.a - 1]); else { c.remote = true; load(); } }); };
const stop = () => { clip = null; au.pause(); };
const fail = msg => { stop(); if (view.go === 'listen') view.on = false; view.msg = msg; render(); say(msg); };
au.onerror = () => { if (!clip || clip.wait) return; if (!clip.remote) { clip.remote = true; load(); } else fail(tr('Suara belum bisa diputar. Periksa sambungan internet.')); };
au.onended = () => { if (clip?.wait) return; const c = clip; clip = null; c?.end?.(); };

/* ---------- views ---------- */
let view = { go: 'home' }, homeY = 0;
const go = (v, setup) => { stop(); if (view.go === 'home') homeY = scrollY; view = v; setup?.(); render(); scrollTo(0, v.go === 'home' ? homeY : 0);
  const h = v.go === 'home' ? '' : v.n ? '#surah-' + v.n : null;
  if (h !== null && location.hash !== h) try { history.replaceState(null, '', h || location.pathname + location.search); } catch {} };

const bar = (t, sub, extra = '') => `<header class="bar">${ic('back', 'back', tr('Kembali'))}<h2>${esc(t)}<small>${esc(sub)}</small></h2>${extra}</header>`;

const next = () => { for (const s of order) for (const [a] of parts(s)) for (const m of ['r', 'w1', 'm', 'w2', 'w3']) if (!stars(s.n, a, m)) return { s, a, m }; return null; };

const H = 120, px = i => 50 + Math.sin(i * .95) * 26;
const SKY = `<svg viewBox="0 0 800 390" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#18a3a6"/><stop offset="1" stop-color="#0b7482"/></linearGradient>
<linearGradient id="g2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fffaf1"/><stop offset="1" stop-color="#ffd3b0"/></linearGradient></defs>
<circle cx="560" cy="205" r="74" fill="#fff3cf"/><circle cx="560" cy="205" r="54" fill="#ffc46b"/>
<path d="M0 262q90-44 190-20t170-8 190 14 250-22v80H0z" fill="#f3b98f" opacity=".6"/>
<path d="M0 278q120-24 260-4t280-4 260-6v70H0z" fill="#7cc6bd"/>
<path d="M0 296q50-14 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0v94H0z" fill="#3fb3b0"/>
<g transform="translate(-32 0)"><path d="M486 128v178" stroke="#5f3520" stroke-width="7" stroke-linecap="round"/><path d="M494 134q92 62 74 152h-74z" fill="url(#g2)"/><path d="M494 214q50 0 80 14 0 32-6 58h-74z" fill="#ff7a62"/><path d="M480 160q-52 58-54 126h54z" fill="#fff0d8"/>
<path d="M390 298h208q-14 44-50 46H444q-38-2-54-46z" fill="#8a4a2b"/><path d="M390 298h208l-4 11H394z" fill="#c9743f"/><path d="M548 344q36-2 50-46h-22q-8 34-60 46z" fill="#6d3720"/></g>
<path d="M0 330q50-15 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0v60H0z" fill="url(#g1)"/>
<path d="M0 345q50-10 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0" fill="none" stroke="#8fe0d6" stroke-width="4" opacity=".7"/></svg>`;
const weed = (x, y, k, c) => `<g transform="translate(${x} ${y}) scale(${k} 1)" fill="${c}"><path d="M0 0c22-40-18-70 4-120 8 46 26 78 10 120z"/><path d="M16 0c4-34 34-46 30-92 16 40 2 70-14 92z"/></g>`;
const bub = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#ffffff18" stroke="#c9f3ee" stroke-width="2"/><circle cx="${x + 18}" cy="${y - 26}" r="5" fill="none" stroke="#c9f3ee" stroke-width="2"/>`;

const drawThread = () => { const g = document.getElementById('thread'); if (!g) return;
  const w = g.clientWidth, h = order.length * H; let d = `M${w * .58} 4`;
  let py = 4, pxx = w * .58;
  order.forEach((s, i) => { const x = w * px(i) / 100, y = i * H + 60, m = (py + y) / 2; d += `C${pxx} ${m} ${x} ${m} ${x} ${y}`; pxx = x; py = y; });
  const deco = order.map((s, i) => i % 3 ? '' : px(i) > 50 ? bub(26, i * H + 80) + weed(-6, i * H + 250, 1, '#06455a') : bub(w - 50, i * H + 80) + weed(w + 6, i * H + 250, -1, '#06455a')).join('');
  g.setAttribute('viewBox', `0 0 ${w} ${h}`);
  g.innerHTML = `${deco}<path d="${d}" fill="none" stroke="#f0cf9d" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 9"/>`; };

const vHome = () => { const nx = next();
  return `<main class="home"><section class="sky">${SKY}<div class="in"><div class="who"><button class="chip" id="b-kids" data-a="kids" aria-label="${tr('Ganti pemain')}"><span>${esc(kid().name)}</span></button><button class="chip" id="b-tot" data-a="kids"><i class="mini"></i>${total(kid())}</button></div>
<h1>Untai</h1><p>${tr('Rangkai Juz 30, satu mutiara setiap ayat.')}</p><div class="ui" role="group" aria-label="${tr('Bahasa menu')}">${[['id', 'Indonesia'], ['en', 'English']].map(([k, w]) => `<button id="ui-${k}" data-a="ui" data-l="${k}" lang="${k}" aria-pressed="${db.ui === k}">${w}</button>`).join('')}</div></div></section>
${nx ? `<button class="big go" id="b-next" data-a="next">${total(kid()) ? tr('Lanjut') : tr('Mulai')}: ${esc(nx.s.name)}</button>` : ''}
<nav class="dive" aria-label="${tr('Daftar surah')}" style="height:${order.length * H}px"><svg id="thread" aria-hidden="true"></svg>
${order.map((s, i) => { const x = px(i), p = pct(s), l = x > 50;
    return `<button class="stop" id="s-${s.n}" data-a="surah" data-n="${s.n}"><span class="pearl ${p === 100 ? 'full' : p ? 'some' : ''}" style="left:${x}%;--p:${p}"><b>${s.n}</b></span><span class="lab" style="${l ? `right:${100 - x}%;margin-right:52px;text-align:right` : `left:${x}%;margin-left:52px`}"><strong>${esc(s.name)}</strong><small>${tr('{} ayat', s.v.length)}${p ? `, ${p}%` : ''}</small></span></button>`; }).join('')}</nav>
<footer class="bed"><svg viewBox="0 0 800 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 120q200-70 400-20t400-30v100H0z" fill="#d9ae76"/>${weed(210, 130, 1, '#0d6f6c')}${weed(560, 120, -1, '#0d6f6c')}<path d="M0 146q220-40 420-6t380-16v46H0z" fill="#f0cf9d"/>
<g><path d="M330 140q70 34 140 0-10 24-70 24t-70-24z" fill="#c9705f"/><path d="M330 138q-4-74 70-78 74 4 70 78-70-22-140 0z" fill="#ff9a84"/><path d="M400 60v68M366 70l18 60M434 70l-18 60M344 96l26 38M456 96l-26 38" stroke="#d9705c" stroke-width="4" fill="none"/><circle cx="400" cy="138" r="17" fill="#fffaf1"/><circle cx="395" cy="133" r="6" fill="#fff"/></g></svg>
<div><button data-a="about" id="b-about">${tr('Sumber dan lisensi')}</button></div></footer></main>`; };

const ART = {
  w1: '<path d="M8 32h48" stroke="#f0cf9d" stroke-width="4"/><circle cx="14" cy="32" r="10" fill="#0b7482"/><circle cx="32" cy="32" r="9" fill="none" stroke="#ff7a62" stroke-width="3" stroke-dasharray="5 4"/><circle cx="50" cy="32" r="10" fill="#0b7482"/>',
  w2: '<path d="M6 40q26 20 52-12" stroke="#f0cf9d" stroke-width="4" fill="none"/><circle cx="13" cy="44" r="9" fill="#0b7482"/><circle cx="33" cy="45" r="9" fill="#18a3a6"/><circle cx="51" cy="33" r="9" fill="#ff7a62"/>',
  w3: '<path d="M8 40Q8 12 32 10q24 2 24 30-24-10-48 0z" fill="#ff9a84"/><path d="M32 11v24M18 17l7 19M46 17l-7 19" stroke="#d9705c" stroke-width="3"/><path d="M8 42q24 18 48 0-6 13-24 13T8 42z" fill="#c9705f"/><circle cx="32" cy="42" r="7" fill="#fffaf1" stroke="#d9cdb8"/>',
  m: '<rect x="8" y="8" width="48" height="21" rx="7" fill="#0b7482"/><rect x="8" y="35" width="48" height="21" rx="7" fill="#ffc46b"/><path d="M32 26v12" stroke="#fffaf1" stroke-width="4"/>',
  r: '<path d="M44 12c12 8 12 32 0 40C22 58 8 44 10 30 12 14 28 6 44 12z" fill="#ffc46b"/><path d="M44 12c5 12 5 28 0 40" stroke="#8a4a2b" stroke-width="4" fill="none"/><path d="M36 20c-14-2-20 6-18 14M36 28c-7-1-10 3-9 8" stroke="#c9743f" stroke-width="3" fill="none"/>' };
const vSurah = () => { pack(view.n); const s = byN[view.n], P = parts(s), [a, b] = P.find(p => p[0] === view.p) || P[0];
  return `<main class="page">${bar(s.name, about(s))}<div class="wrap"><div class="head"><p class="ar" lang="ar">${basmalah}</p></div>
${P.length > 1 ? `<div class="parts" role="group" aria-label="${tr('Pilih ayat')}">${P.map(([x, y]) => `<button id="p-${x}" data-a="part" data-p="${x}" aria-pressed="${x === a}">${tr('Ayat {}–{}', x, y)}</button>`).join('')}</div>` : ''}
${MODES.map(m => `<button class="mode" id="m-${m.id}" data-a="start" data-m="${m.id}"><svg viewBox="0 0 64 64" aria-hidden="true">${ART[m.id]}</svg><span><strong>${tr(m.name)}</strong><small>${tr(m.about)}</small></span>${dots(stars(s.n, a, m.id))}</button>`).join('')}${langs()}</div></main>`; };

/* ---------- word game ---------- */
const startWords = (n, p, m) => { const [a, b] = parts(byN[n]).find(x => x[0] === p); go({ go: 'words', n, p, b, m, a, miss: 0, count: 0 }, setVerse); };
const setVerse = () => { const v = view, w = split(byN[v.n].v[v.a - 1][0]);
  v.w = w; v.full = false; v.slip = 0; v.tip = -1; v.no = -1; v.msg = '';
  v.gaps = w.map((_, i) => i);
  if (v.m === 'w1' && w.length > 1) { const k = Math.ceil(w.length / 2); v.gaps = mix(v.gaps).slice(0, k).sort((x, y) => x - y); }
  v.at = 0; deal(); };
const deal = () => { const v = view, g = v.gaps.slice(v.at, v.at + TRAY); v.end = v.at + g.length;
  const t = g.map(i => bare(v.w[i])), extra = v.m === 'w3' ? 3 : t.length < 3 ? 3 - t.length : 0;
  if (extra) { const here = new Set(v.w.map(bare));
    const pool = [...new Set(byN[v.n].v.flatMap(x => split(x[0]).map(bare)))].filter(x => !here.has(x)); t.push(...mix(pool).slice(0, extra)); }
  v.tray = mix(t).map(x => ({ x, used: false })); };
const pick = i => { const v = view; if (v.full) return; const want = bare(v.w[v.gaps[v.at]]), t = v.tray[i]; if (!t || t.used) return;
  v.msg = ''; v.no = -1;
  if (t.x !== want) { v.miss++; v.slip++; v.no = i; blip(170, .16); say(tr('Belum tepat, coba lagi')); if (v.slip >= 2) v.tip = v.tray.findIndex(k => !k.used && k.x === want); render(); v.no = -1; return; }
  t.used = true; v.slip = 0; v.tip = -1; v.last = v.gaps[v.at]; v.at++; blip(430 + 45 * (v.at % 8));
  if (v.at === v.gaps.length) { v.full = true; v.count++; say(tr('Ayat lengkap')); if (db.auto) hear(); } else if (v.at === v.end) deal();
  render(); };
const hear = () => { if (playing()) { stop(); render(); return; } view.msg = ''; play(view.n, view.a, render); };
const vWords = () => { const v = view, s = byN[v.n], gap = new Set(v.gaps.slice(v.at)), now = v.gaps[v.at], tot = v.b - v.p + 1;
  const words = v.w.map((w, i) => gap.has(i) ? `<span class="gap ${i === now ? 'now' : ''}" role="img" aria-label="${tr('kata kosong')}"></span>` : `<span class="${i === v.last ? 'fresh' : ''}">${w}</span>`).join(' ');
  v.last = -1;
  return `<main class="page">${bar(s.name, tr('Ayat {}', v.a), v.m === 'w3' && !v.full ? '' : ic(playing() ? 'stop' : 'ear', 'hear', playing() ? tr('Hentikan suara') : tr('Dengarkan ayat')))}
<div class="prog"><i style="width:${v.count / tot * 100}%"></i></div><div class="wrap"><section class="sheet">${v.a > 1 && v.m !== 'w3' ? `<p class="ar prev" lang="ar">${s.v[v.a - 2][0]} ${num(v.a - 1)}</p>` : ''}
<div class="verse ar" lang="ar">${words} ${num(v.a)}</div>${v.full ? `<p class="mean">${txt(mean(s.v[v.a - 1]))}${foot(s.v[v.a - 1])}</p>` : ''}</section>
${v.full ? `<p class="note">${esc(v.msg)}</p><div class="acts"><button class="big" id="b-cont" data-a="cont">${v.a < v.b ? tr('Ayat berikutnya') : tr('Selesai')}</button></div>`
    : `<p class="note">${esc(v.msg)}</p><div class="tray" lang="ar">${v.tray.map((t, i) => t.used ? '' : `<button class="tile ar ${i === v.no ? 'no' : ''} ${i === v.tip ? 'hint' : ''}" id="t-${i}" data-a="pick" data-i="${i}">${t.x}</button>`).join('')}</div><div class="acts"><button class="ghost" id="b-hint" data-a="hint">${tr('Bantu saya')}</button></div>`}</div></main>`; };
const finish = (miss, n) => { const v = view, st = miss <= Math.max(1, Math.floor(n * .15)) ? 3 : miss <= Math.ceil(n * .5) ? 2 : 1, k = `${v.n}.${v.p}.${v.m}`;
  kid().stars[k] = Math.max(kid().stars[k] || 0, st); save(); [520, 660, 780].slice(0, st).forEach((f, i) => setTimeout(() => blip(f, .16), i * 170));
  go({ go: 'done', n: v.n, p: v.p, m: v.m, st }); say(tr('Selesai, {} mutiara', st)); };

/* ---------- meaning game ---------- */
const startMean = (n, p) => { const [, b] = parts(byN[n]).find(x => x[0] === p); go({ go: 'mean', n, p, b, m: 'm', from: p, miss: 0 }, setPairs); };
const setPairs = () => { const v = view, left = v.b - v.from + 1, k = left <= 4 ? left : left === 5 ? 3 : left === 6 ? 3 : 4;
  v.to = v.from + k - 1; v.ok = {}; v.cur = v.from; v.no = -1; v.tip = -1; v.slip = 0;
  const all = byN[v.n].v, t = []; for (let a = v.from; a <= v.to; a++) t.push(mean(all[a - 1]));
  if (k < 3) t.push(...mix(all.map(mean).filter(x => !t.includes(x))).slice(0, 3 - k));
  v.tray = mix(t).map(x => ({ x, used: false })); };
// Verses with the same Arabic or the same meaning accept either card.
const fits = (a, x) => { const all = byN[view.n].v; return all.some(q => mean(q) === x && (q[0] === all[a - 1][0] || mean(q) === mean(all[a - 1]))); };
const match = i => { const v = view, t = v.tray[i]; if (!t || t.used || !v.cur) return; v.no = -1;
  if (!fits(v.cur, t.x)) { v.miss++; v.slip++; v.no = i; blip(170, .16); say(tr('Belum tepat, coba lagi')); if (v.slip >= 2) v.tip = v.tray.findIndex(k => !k.used && fits(v.cur, k.x)); render(); v.no = -1; return; }
  t.used = true; v.ok[v.cur] = t.x; v.slip = 0; v.tip = -1; blip(560); v.cur = 0;
  for (let a = v.from; a <= v.to; a++) if (!v.ok[a]) { v.cur = a; break; }
  if (!v.cur) say(tr('Semua arti cocok')); render(); };
const vMean = () => { const v = view, s = byN[v.n], L = []; for (let a = v.from; a <= v.to; a++) L.push(a);
  const n = v.from - v.p + Object.keys(v.ok).length;
  return `<main class="page">${bar(s.name, tr('Arti ayat {}–{}', v.from, v.to))}<div class="prog"><i style="width:${n / (v.b - v.p + 1) * 100}%"></i></div><div class="wrap">
${L.map(a => `<button class="pair ${a === v.cur ? 'now' : ''}" id="v-${a}" data-a="aim" data-v="${a}"><span class="ar" lang="ar">${s.v[a - 1][0]} ${num(a)}</span>${v.ok[a] ? `<em>${txt(v.ok[a])}</em>` : `<em class="e">${a === v.cur ? tr('Pilih artinya di bawah') : tr('Belum diisi')}</em>`}</button>`).join('')}
${v.cur ? `<div class="cards">${v.tray.map((t, i) => t.used ? '' : `<button class="card ${i === v.no ? 'no' : ''} ${i === v.tip ? 'hint' : ''}" id="t-${i}" data-a="match" data-i="${i}">${txt(t.x)}</button>`).join('')}</div>`
    : `<div class="acts"><button class="big" id="b-more" data-a="more">${v.to < v.b ? tr('Lanjut') : tr('Selesai')}</button></div>`}</div></main>`; };

/* ---------- listen ---------- */
const startListen = (n, p) => { const [, b] = parts(byN[n]).find(x => x[0] === p); go({ go: 'listen', n, p, b, m: 'r', a: p, rep: 1, left: 1, slow: false, hide: false, mean: true, on: false, peek: {}, heard: {} }); };
const run = () => { const v = view; v.on = true; v.msg = ''; play(v.n, v.a, ended, v.slow ? .8 : 1); render(); document.getElementById('r-' + v.a)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
const ended = () => { const v = view; if (v.go !== 'listen') return; if (--v.left > 0) return run(); v.heard[v.a] = 1; v.left = v.rep;
  if (v.a < v.b) { v.a++; return run(); }
  v.on = false; v.a = v.p; let all = true; for (let a = v.p; a <= v.b; a++) all &&= v.heard[a];
  if (all) { const k = `${v.n}.${v.p}.r`; kid().stars[k] = 3; save(); v.fin = true; say(tr('Bagian ini sudah disimak')); } render(); };
const vListen = () => { const v = view, s = byN[v.n]; let r = '';
  for (let a = v.p; a <= v.b; a++) r += `<button class="row ${a === v.a && (v.on || !v.fin) ? 'on' : ''} ${v.hide && !v.peek[a] ? 'hide' : ''}" id="r-${a}" data-a="row" data-v="${a}" ${v.hide && !v.peek[a] ? `aria-label="${tr('Ayat {}, tertutup', a)}"` : ''}><span class="ar" lang="ar">${s.v[a - 1][0]} ${num(a)}</span>${v.mean ? `<em>${txt(mean(s.v[a - 1]))}${foot(s.v[a - 1])}</em>` : ''}</button>`;
  return `<main class="page">${bar(s.name, tr('Simak bacaan Syekh Al-Husary'))}<div class="wrap"><p class="note">${esc(v.msg || (v.fin ? tr('Selesai. Tiga mutiara untukmu!') : v.hide ? tr('Ketuk ayat untuk mengintip.') : tr('Ketuk ayat untuk mulai dari situ.')))}</p>${r}</div>
<div class="play"><div><button class="big" id="b-run" data-a="run">${v.on ? tr('Jeda') : tr('Putar')}</button><button id="b-rep" data-a="rep">${tr('Ulang {}×', v.rep)}</button><button id="b-slow" data-a="slow" aria-pressed="${v.slow}">${tr('Pelan')}</button><button id="b-hide" data-a="hide" aria-pressed="${v.hide}">${tr('Tutup ayat')}</button><button id="b-mean" data-a="mean" aria-pressed="${v.mean}">${tr('Arti')}</button></div></div></main>`; };

/* ---------- result, players, about ---------- */
const vDone = () => { const v = view, s = byN[v.n]; return `<main class="page">${bar(s.name, tr(MODES.find(m => m.id === v.m).name))}<div class="wrap done"><svg viewBox="320 40 160 130" aria-hidden="true"><path d="M330 138q-4-84 70-90 74 6 70 90-70-22-140 0z" fill="#ff9a84"/><path d="M400 50v78M364 62l20 68M436 62l-20 68M342 94l28 40M458 94l-28 40" stroke="#d9705c" stroke-width="4" fill="none"/><path d="M330 140q70 40 140 0-10 28-70 28t-70-28z" fill="#c9705f"/><circle cx="400" cy="136" r="21" fill="#fffaf1"/><circle cx="393" cy="129" r="7" fill="#fff"/></svg>
<h2>${['', tr('Alhamdulillah, selesai'), tr('Bagus sekali'), tr('Masyaallah, hebat')][v.st]}</h2><p>${v.st < 3 ? tr('Ulangi sekali lagi untuk mutiara berikutnya.') : tr('Semua mutiara terkumpul.')}</p>${dots(v.st)}
<div class="acts"><button class="big" id="b-onward" data-a="onward">${tr('Lanjut')}</button><button class="ghost" id="b-again" data-a="again">${tr('Ulangi')}</button></div></div></main>`; };
const vKids = () => `<main class="page">${bar(tr('Pemain'), tr('Mutiara tersimpan di perangkat ini'))}<div class="wrap"><section class="sheet">${db.kids.map(k => `<div class="kid"><button data-a="use" data-k="${k.id}" id="u-${k.id}">${esc(k.name)}${k.id === kid().id ? ` <small>${tr('(sedang bermain)')}</small>` : ''}</button><i class="mini"></i>${total(k)}<button class="lnk" data-a="${view.del === k.id ? 'del2' : 'del'}" data-k="${k.id}" id="d-${k.id}" aria-label="${esc(tr('Hapus {}', k.name))}">${view.del === k.id ? tr('Yakin hapus?') : tr('Hapus')}</button></div>`).join('')}
<form id="f-kid"><input id="kid-name" maxlength="24" autocomplete="off" aria-label="${tr('Nama pemain baru')}" placeholder="${tr('Nama pemain baru')}"><button class="big">${tr('Tambah')}</button></form>
<h3>${tr('Suara')}</h3><div class="kid"><button data-a="auto" id="b-auto" aria-pressed="${db.auto}">${tr('Bacakan ayat setelah lengkap: {}', db.auto ? tr('ya') : tr('tidak'))}</button></div><div class="kid"><button data-a="sfx" id="b-sfx" aria-pressed="${db.sfx}">${tr('Bunyi ketukan: {}', db.sfx ? tr('ya') : tr('tidak'))}</button></div></section></div></main>`;
const vAbout = () => `<main class="page">${bar(tr('Sumber dan lisensi'), tr('Untai, versi uji coba gratis'))}<div class="wrap"><section class="sheet">
<h3>${tr('Teks Arab')}</h3><p>Tanzil Quran Text, Uthmani, ${tr('versi 1.1. Hak cipta © 2007–2026 Tanzil Project, lisensi Creative Commons Attribution 3.0. Teks tidak diubah. Pembaruan:')} <a href="https://tanzil.net/updates/">tanzil.net</a></p>
<h3>${tr('Arti bahasa Indonesia')}</h3><p>${tr('Kementerian Agama Republik Indonesia, melalui')} <a href="https://quranenc.com/en/browse/indonesian_affairs">QuranEnc.com</a>, ${tr('versi 1.0.1, beserta catatan kakinya.')}</p>
<h3>${tr('Arti bahasa Inggris')}</h3><p>Mohammed Marmaduke Pickthall, The Meaning of the Glorious Koran, 1930.</p>
<h3>${tr('Bacaan')}</h3><p>${tr('Syekh Mahmoud Khalil Al-Husary, murattal Hafs ‘an ‘Asim, dari')} <a href="https://everyayah.com">EveryAyah.com</a>. ${tr('Hak bacaan tetap milik pemiliknya.')}</p>
<h3>${tr('Huruf')}</h3><p>Amiri Quran ${tr('dan')} Baloo 2, SIL Open Font License 1.1.</p>
<p>${tr('Untai membantu mengulang hafalan. Tetap setorkan hafalan kepada guru, karena permainan ini tidak menilai tajwid.')}</p></section></div></main>`;

/* ---------- render and events ---------- */
const V = { home: vHome, surah: vSurah, words: vWords, mean: vMean, listen: vListen, done: vDone, kids: vKids, about: vAbout };
const render = () => { document.documentElement.lang = db.ui; const f = document.activeElement?.id, sc = document.querySelector('.parts')?.scrollLeft; app.innerHTML = V[view.go]();
  if (view.go === 'home') drawThread(); const P = document.querySelector('.parts'); if (P && sc) P.scrollLeft = sc;
  if (f && f !== 'app') document.getElementById(f)?.focus({ preventScroll: true }); };
const start = (n, p, m) => m === 'm' ? startMean(n, p) : m === 'r' ? startListen(n, p) : startWords(n, p, m);
const A = {
  back: () => go(['surah', 'kids', 'about'].includes(view.go) ? { go: 'home' } : { go: 'surah', n: view.n, p: view.p }),
  kids: () => go({ go: 'kids' }), about: () => go({ go: 'about' }),
  next: () => { const x = next(); start(x.s.n, x.a, x.m); },
  surah: d => { const s = byN[d.n], P = parts(s); const p = P.find(([a]) => MODES.some(m => !stars(s.n, a, m.id))) || P[0]; go({ go: 'surah', n: s.n, p: p[0] }); },
  ui: d => { db.ui = db.lang = d.l; save(); render(); },
  lang: d => { db.lang = d.l; save(); render(); },
  part: d => { view.p = +d.p; render(); }, start: d => start(view.n, view.p, d.m),
  pick: d => pick(+d.i), hear: () => { hear(); render(); },
  hint: () => { const v = view, w = bare(v.w[v.gaps[v.at]]); if (v.tip < 0) v.miss++; v.tip = v.tray.findIndex(t => !t.used && t.x === w); render(); },
  cont: () => { const v = view; stop(); if (v.a < v.b) { v.a++; setVerse(); render(); scrollTo(0, 0); } else { finish(v.miss, words(v)); } },
  aim: d => { if (!view.ok[d.v]) { view.cur = +d.v; view.tip = -1; view.slip = 0; render(); } }, match: d => match(+d.i),
  more: () => { const v = view; if (v.to < v.b) { v.from = v.to + 1; setPairs(); render(); scrollTo(0, 0); } else finish(v.miss, v.b - v.p + 1); },
  run: () => { const v = view; if (v.on) { v.on = false; stop(); render(); } else { v.fin = false; run(); } },
  rep: () => { const v = view, r = [1, 3, 5]; v.rep = r[(r.indexOf(v.rep) + 1) % 3]; v.left = v.rep; render(); },
  slow: () => { const v = view; v.slow = !v.slow; if (v.on) { clip.rate = au.playbackRate = v.slow ? .8 : 1; } render(); },
  hide: () => { view.hide = !view.hide; view.peek = {}; render(); }, mean: () => { view.mean = !view.mean; render(); },
  row: d => { const v = view, a = +d.v; if (v.hide) { v.peek[a] = !v.peek[a]; render(); return; } stop(); v.a = a; v.left = v.rep; v.fin = false; run(); },
  onward: () => { const s = byN[view.n], i = MODES.findIndex(m => m.id === view.m), P = parts(s), j = P.findIndex(p => p[0] === view.p);
    if (MODES.some(m => !stars(s.n, view.p, m.id))) return go({ go: 'surah', n: view.n, p: view.p });
    go(P[j + 1] ? { go: 'surah', n: view.n, p: P[j + 1][0] } : { go: 'home' }); },
  again: () => start(view.n, view.p, view.m),
  use: d => { db.cur = d.k; save(); go({ go: 'home' }); },
  del: d => { view.del = d.k; render(); }, del2: d => { db.kids = db.kids.filter(k => k.id !== d.k); if (!db.kids.length) addKid(tr('Penyelam 1')); if (!db.kids.some(k => k.id === db.cur)) db.cur = db.kids[0].id; save(); view.del = null; render(); },
  auto: () => { db.auto = !db.auto; save(); render(); }, sfx: () => { db.sfx = !db.sfx; save(); render(); } };
const words = v => { let n = 0; for (let a = v.p; a <= v.b; a++) n += split(byN[v.n].v[a - 1][0]).length; return v.m === 'w1' ? Math.ceil(n / 2) : n; };
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset); });
app.addEventListener('submit', e => { e.preventDefault(); const n = document.getElementById('kid-name').value.trim(); if (n) { addKid(n); go({ go: 'home' }); } });
new ResizeObserver(drawThread).observe(document.body);

const fromHash = () => { const m = location.hash.match(/^#surah-(\d+)$/); if (m && byN[m[1]]) { if (view.n !== +m[1]) A.surah({ n: +m[1] }); return true; } };
addEventListener('hashchange', () => { if (!fromHash() && !location.hash) go({ go: 'home' }); });
const hot = window.claude?.hot;
const boot = d => { if (d?.view && V[d.view.go]) { view = d.view; if (view.on) view.on = false; render(); } else if (!fromHash()) render(); };
hot?.snapshot?.(() => ({ view }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
if ('serviceWorker' in navigator && location.protocol === 'https:') try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
window.UNTAI = { split, bare, parts, surahs };              // used by tools/test.mjs
}
