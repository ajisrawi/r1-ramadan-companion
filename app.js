'use strict';
const $ = (id) => document.getElementById(id);
const VERSION = new URL(document.currentScript.src).searchParams.get('v') || '';
const app = $('app'), HOUR = 36e5, MIN = 6e4, GAP = 0.7;

/* ---------- Saved data ---------- */
// fasts: year -> { day: 1 fasted, 2 missed, 3 made up }; done: year-day -> 1
let data = { at: 0, city: null, shift: 0, len: {}, adjust: { suhoor: 0, iftar: 0 }, fasts: {}, done: {}, pos: null, lang: 'ar', method: 'auto', voice: 'muaiqly', clock: null, volume: 100, sound: true };
const store = () => window.creationStorage?.plain;
const pack = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const unpack = (s) => JSON.parse(decodeURIComponent(escape(atob(s))));
async function load() {
  const found = [];
  try { found.push(localStorage.getItem('ramadan')); } catch {}
  try { found.push(await Promise.race([store()?.getItem('ramadan'), new Promise((r) => setTimeout(r, 1500))])); } catch {}
  for (const raw of found) try { const d = unpack(raw); if (d.at > data.at) data = { ...data, ...d }; } catch {}
}
let storeTimer;
function flush() {
  clearTimeout(storeTimer);
  try { Promise.resolve(store()?.setItem('ramadan', pack(data))).catch(() => {}); } catch {}
}
function save() {
  data.at = Date.now();
  try { localStorage.setItem('ramadan', pack(data)); } catch {}
  clearTimeout(storeTimer);
  storeTimer = setTimeout(flush, 500);
}
addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', flush);

/* ---------- Place ---------- */
const names = new Intl.DisplayNames(['en'], { type: 'region' });
const countryName = (cc) => (cc === 'PS' ? 'Palestine' : names.of(cc));
const placeOf = (cc, c) => ({ cc, name: c[0], lat: c[1], lon: c[2], zone: ZONES[c[3]] });
const allPlaces = () => Object.entries(CITIES).flatMap(([cc, list]) => list.map((c) => placeOf(cc, c)));
function guessPlace() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return allPlaces().find((p) => p.zone === zone) || placeOf('SA', CITIES.SA.find((c) => c[0] === 'Makkah'));
}
const place = () => ({ ...data.city, zone: data.clock ?? data.city.zone, method: data.method });

/* ---------- Now ---------- */
const now = () => Date.now() + (window.testOffset || 0);
function state() {
  const t = now(), p = place(), today = dateIn(p.zone, t);
  const a = fastTimes(today, p, data.adjust);
  // After sunset the next fast is the one that counts.
  const evening = t >= a.maghrib, date = evening ? today + DAY : today;
  const b = evening ? fastTimes(date, p, data.adjust) : a;
  const s = season(date, data.shift, data.len);
  const before = evening ? a.maghrib : fastTimes(today - DAY, p, data.adjust).maghrib;
  return { t, date, ...b, sunset: before, fasting: t >= b.fajr, s, inside: !!s && s.day >= 1 && s.day <= s.len, eid: !!s && s.day === s.len + 1 };
}
// Outside Ramadan the 30 sessions simply take turns.
const sessionDay = (st) => (st.inside ? st.s.day : (Math.floor(st.date / DAY) % 30) + 1);

const two = (n) => String(n).padStart(2, '0');
const hms = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
const longDate = (d) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = (d) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });

/* ---------- Home ---------- */
const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const arcX = (f) => 18 + 204 * f, arcY = (f) => 78 - 56 * Math.sin(Math.PI * f);
{
  const d = Array.from({ length: 41 }, (_, i) => `${i ? 'L' : 'M'}${arcX(i / 40).toFixed(1)},${arcY(i / 40).toFixed(1)}`).join('');
  $('arc').setAttribute('d', d); $('gone').setAttribute('d', d);
}
// Lit part of the moon on a given Hijri day.
function moon(day, south) {
  const a = (day / 29.53) * 2 * Math.PI, r = 13, rx = Math.abs(Math.cos(a)) * r;
  const waxing = a < Math.PI, crescent = Math.cos(a) > 0;
  const path = `M0,${-r}A${r},${r} 0 0 1 0,${r}A${rx.toFixed(2)},${r} 0 0 ${crescent ? 0 : 1} 0,${-r}`;
  $('lit').setAttribute('d', path);
  $('lit').setAttribute('transform', waxing !== south ? '' : 'scale(-1,1)');
}
// Hijri day for the moon; outside Ramadan count from the coming new month.
const moonDay = (s) => (s ? ((((s.day - 1) % 29.53) + 29.53) % 29.53) + 1 : 1);

let homeSel = 0, wasFasting = null, iftarNow = false;
const NAV = ['goDua', 'goFasts', 'goSettings'];
function drawHome() {
  const st = state(), { s } = st;
  const sinceSunset = st.t - st.sunset;
  iftarNow = st.inside && !st.fasting && s.day > 1 && sinceSunset < 20 * MIN || st.eid && sinceSunset < 20 * MIN;
  if (wasFasting !== null && wasFasting !== st.fasting && (st.inside || st.eid)) chime();
  wasFasting = st.fasting;

  const f = st.fasting ? (st.t - st.fajr) / (st.maghrib - st.fajr) : (st.t - st.sunset) / (st.fajr - st.sunset);
  app.dataset.sky = st.fasting ? (st.maghrib - st.t < HOUR ? 'dusk' : 'day') : st.fajr - st.t < HOUR ? 'dawn' : 'night';
  $('orb').setAttribute('transform', `translate(${arcX(f).toFixed(1)},${arcY(f).toFixed(1)})`);
  $('gone').style.strokeDasharray = `${f.toFixed(4)} 2`;
  $('lit').style.display = st.fasting ? 'none' : '';
  if (!st.fasting) moon(moonDay(s), place().lat < 0);

  put($('city'), place().name);
  put($('fajr'), clockIn(place().zone, st.fajr));
  put($('maghrib'), clockIn(place().zone, st.maghrib));
  let words = false;
  if (st.inside) {
    put($('day'), `Ramadan ${s.day}`);
    if (iftarNow) { put($('label'), 'The fast is over'); put($('clock'), 'Iftar time'); words = true; }
    else { put($('label'), st.fasting ? 'Iftar in' : 'Suhoor ends in'); put($('clock'), hms((st.fasting ? st.maghrib : st.fajr) - st.t)); }
  } else if (st.eid) {
    words = true;
    put($('day'), 'Eid al-Fitr'); put($('label'), 'Ramadan is complete'); put($('clock'), 'Eid Mubarak');
  } else if (s) {
    words = true;
    const n = 1 - s.day;
    put($('day'), longDate(st.date).replace(/^(...)\w+/, '$1'));
    put($('label'), `Ramadan starts ${longDate(s.start)}`);
    put($('clock'), n === 1 ? 'Tomorrow' : `In ${n} days`);
  } else { words = true; put($('day'), ''); put($('label'), 'Update the app for new dates'); put($('clock'), 'Ramadan'); }
  $('clock').classList.toggle('words', words);
  put($('goDua').lastElementChild, iftarNow ? 'Iftar dua' : 'Dua, 15 min');
  NAV.forEach((id, i) => $(id).classList.toggle('sel', i === homeSel));
}

let ac;
function chime() {
  if (!data.sound) return;
  try {
    ac = ac || new AudioContext();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    [523, 659, 784].forEach((hz, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.3;
      o.frequency.value = hz;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.3, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      o.connect(g).connect(ac.destination);
      o.start(t); o.stop(t + 1.5);
    });
  } catch {}
}

/* ---------- Dua player ---------- */
const urlsOf = (id) => (id[0] === 'h'
  ? [`https://www.hisnmuslim.com/audio/ar/${id.slice(1)}.mp3`]
  : [`https://everyayah.com/data/${voice()[1]}/${id}.mp3`, `https://verses.quran.com/Alafasy/mp3/${id}.mp3`]);
// The recitation chosen in settings; Hisn al-Muslim has one reader only.
const voice = () => VOICES[data.voice] || VOICES.muaiqly;
const secs = (id) => (id[0] === 'h' ? CLIPS[id][0] : voice()[2][VERSES.indexOf(id)]);

// Reciters differ in pace, so swap a few of the later duas to bring the session back to 15 minutes.
const MIDDLE = (ids) => ids.slice(9, -2).filter((id) => id[0] === 'h');
const SPARE = [...new Set(SESSIONS.flatMap(MIDDLE))];
function sessionFor(day) {
  const ids = [...SESSIONS[day - 1]], cost = (id) => secs(id) + GAP;
  let over = secondsOf(ids) - 900;
  while (over > 8) {
    const fits = MIDDLE(ids).filter((id) => cost(id) <= over + 8).sort((a, b) => cost(b) - cost(a));
    if (!fits.length) break;
    ids.splice(ids.lastIndexOf(fits[0]), 1);
    over -= cost(fits[0]);
  }
  while (over < -8) {
    const turn = SPARE.map((_, i) => SPARE[(i + day * 7) % SPARE.length]);
    const id = turn.find((x) => !ids.includes(x) && cost(x) <= 8 - over);
    if (!id) break;
    const last = MIDDLE(ids).pop();
    ids.splice(last ? ids.lastIndexOf(last) + 1 : ids.length - 2, 0, id);
    over += cost(id);
  }
  return ids;
}

const level = (id) => (data.volume / 100) * (id[0] === 'h' ? 1 : voice()[3]);

const audio = new Audio(), ahead = new Audio();
audio.preload = ahead.preload = 'auto';
const ICON = { play: 'M8 5l11 7-11 7z', pause: 'M7 5h3v14H7zM14 5h3v14h-3z' };
let run = null, playing = false, status = '', source = 0, gapTimer, touchedAt = 0, lock;

function openDua(day) {
  const key = `${state().s?.year}-${day}`;
  const ids = sessionFor(day);
  // Resume by clip, since another reciter can change the list.
  const at = data.pos?.key === key ? Math.max(0, ids.indexOf(data.pos.id)) : 0;
  startRun({ title: `Day ${day} dua`, ids, day, key }, at);
}
function openIftar() { startRun({ title: 'Iftar dua', ids: ['h176'] }, 0); }
function startRun(r, i) {
  run = r;
  show('player', r.title);
  cue(Math.min(i, r.ids.length - 1));
  play();
}
function cue(i) {
  clearTimeout(gapTimer);
  run.i = i; run.over = false;
  source = 0; status = ''; touchedAt = 0;
  audio.src = urlsOf(run.ids[i])[0];
  audio.volume = level(run.ids[i]);
  const next = run.ids[i + 1];
  if (next) ahead.src = urlsOf(next)[0]; // have the next one ready
  if (run.key) { data.pos = { key: run.key, id: run.ids[i] }; save(); }
  drawWords(); drawPlayer();
}
function play() {
  if (run.over) cue(0);
  playing = true;
  if (audio.error) { const at = run.i; cue(at); }
  if (audio.readyState < 3) status = 'Loading';
  audio.play().catch((e) => {
    if (e.name === 'NotAllowedError') { playing = false; status = 'Tap play'; drawPlayer(); }
  });
  navigator.wakeLock?.request('screen').then((l) => { lock?.release(); lock = l; if (!playing) l.release(); }).catch(() => {});
  drawPlayer();
}
function pause() {
  playing = false; status = '';
  clearTimeout(gapTimer);
  audio.pause();
  lock?.release().catch(() => {}); lock = null;
  drawPlayer();
}
const toggle = () => (playing ? pause() : play());
function step(d) {
  if (run.over) { if (d < 0) { cue(run.ids.length - 1); if (playing) play(); } return; }
  const i = run.i + d;
  if (i >= run.ids.length) return finish();
  cue(Math.max(0, i));
  if (playing) play();
}
function finish() {
  run.over = true;
  pause();
  if (run.key) { data.done[run.key] = 1; data.pos = null; save(); }
  drawWords(); drawPlayer();
}
audio.onended = () => {
  if (!playing) return;
  gapTimer = setTimeout(() => { if (playing) step(1); }, GAP * 1000);
};
audio.onplaying = () => { status = ''; drawPlayer(); };
audio.onwaiting = () => { if (playing) { status = 'Loading'; drawPlayer(); } };
audio.onerror = () => {
  if (!run) return;
  const urls = urlsOf(run.ids[run.i]);
  if (++source < urls.length) { audio.src = urls[source]; if (playing) audio.play().catch(() => {}); return; }
  playing = false; status = 'No connection'; drawPlayer();
};
audio.ontimeupdate = () => {
  if (panel !== 'player' || run.over) return;
  drawPlayer();
  // The text moves along with the voice, unless the wheel was used a moment ago.
  const box = $('text'), room = box.scrollHeight - box.clientHeight;
  if (room > 4 && playing && Date.now() - touchedAt > 6000) {
    const f = audio.currentTime / (audio.duration || secs(run.ids[run.i]));
    const visible = box.clientHeight / box.scrollHeight;
    // Keep the line being recited near the middle of the box.
    box.scrollTo({ top: room * Math.max(0, Math.min(1, (f - visible / 2) / (1 - visible))), behavior: 'smooth' });
  }
};
function drawWords() {
  const el = $('words'), clip = CLIPS[run.ids[run.i]];
  const ar = data.lang === 'ar' && !run.over;
  el.lang = ar ? 'ar' : 'en'; el.dir = ar ? 'rtl' : 'ltr';
  el.textContent = run.over ? (run.key ? `${run.title} complete. May Allah accept it from you.` : 'May Allah accept your fast.') : clip[ar ? 1 : 2];
  $('source').textContent = run.over ? '' : run.ids.length > 1 ? `${clip[3]}, ${run.i + 1} of ${run.ids.length}` : clip[3];
  $('text').scrollTop = 0;
  $('lang').textContent = data.lang === 'ar' ? 'EN' : 'عربي';
}
const secondsOf = (ids) => ids.reduce((a, id) => a + secs(id) + GAP, 0);
function drawPlayer() {
  if (!run) return;
  const total = secondsOf(run.ids);
  const gone = run.over ? total : secondsOf(run.ids.slice(0, run.i)) + Math.min(audio.currentTime, secs(run.ids[run.i]));
  const left = Math.max(0, Math.round(total - gone));
  $('bar').firstElementChild.style.transform = `scaleX(${gone / total})`;
  put($('left'), status || (run.over ? 'Complete' : `${Math.floor(left / 60)}:${two(left % 60)} left`));
  $('playIcon').setAttribute('d', playing ? ICON.pause : ICON.play);
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
function switchLang() { data.lang = data.lang === 'ar' ? 'en' : 'ar'; save(); drawWords(); }

/* ---------- Fasts ---------- */
const MARK = ['Not marked', 'Fasted', 'Missed', 'Made up'];
let fastSel = 1, fastYear, fastOpen;
function openFasts() {
  const { s } = state();
  if (!s) return;
  let { year, len, day } = s;
  // Between Ramadans keep showing the last one that was used, so missed days can be made up.
  if (day < 1 && data.fasts[year - 1]) { year--; len = data.len[year] || RAMADAN[year][1]; day = len; }
  fastYear = year; fastOpen = Math.max(0, Math.min(len, day));
  const g = $('grid');
  g.textContent = '';
  for (let d = 1; d <= len; d++) {
    const b = document.createElement('button');
    b.textContent = d; b.tabIndex = -1; b.disabled = d > fastOpen;
    b.onclick = () => { fastSel = d; mark(); };
    g.append(b);
  }
  fastSel = Math.max(1, fastOpen);
  show('fasts', `Fasts ${year}`);
  drawFasts();
}
function mark() {
  if (fastSel > fastOpen) return;
  const y = (data.fasts[fastYear] = data.fasts[fastYear] || {});
  y[fastSel] = ((y[fastSel] || 0) + 1) % 4;
  save(); drawFasts();
}
function drawFasts() {
  const y = data.fasts[fastYear] || {}, n = (v) => Object.values(y).filter((x) => x === v).length;
  [...$('grid').children].forEach((b, i) => {
    b.className = `s${y[i + 1] || 0}${fastOpen && i + 1 === fastSel ? ' sel' : ''}`;
    b.setAttribute('aria-label', `Day ${i + 1}, ${MARK[y[i + 1] || 0]}`);
  });
  $('fastInfo').textContent = fastOpen ? `Day ${fastSel}: ${MARK[y[fastSel] || 0]}` : 'Days open when Ramadan starts';
  $('fastSum').textContent = fastOpen ? `${n(1) + n(3)} fasted, ${n(2)} to make up` : '';
}

/* ---------- Panels ---------- */
let panel = null, trail = [], rows = [], sel = 0, pick = null;
function show(name, title) {
  panel = name;
  $('home').hidden = true; $('panel').hidden = false;
  $('panel').dataset.show = name;
  $('title').textContent = title;
}
function home() {
  if (playing) pause();
  panel = null; trail = []; run = null;
  $('panel').hidden = true; $('home').hidden = false;
  drawHome();
}
function back() {
  if (!panel) return;
  sample.pause();
  if (playing) pause();
  trail.pop();
  const to = trail[trail.length - 1];
  if (to) to(); else home();
}
const go = (f) => { trail.push(f); f(); };

function list(title, items, start = 0) {
  show('list', title);
  const box = $('list');
  box.textContent = '';
  rows = items;
  items.forEach((r, i) => {
    const b = document.createElement('button');
    b.className = 'row'; b.tabIndex = -1;
    b.onclick = () => { select(i); r.go(); };
    const t = document.createElement('span');
    t.textContent = r.label;
    if (r.sub) { const s = document.createElement('small'); s.textContent = r.sub; t.append(s); }
    b.append(t);
    if (r.value !== undefined) { const v = document.createElement('b'); v.textContent = r.value; b.append(v); }
    box.append(b);
  });
  sel = 0;
  select(Math.max(0, start));
}
function select(i) {
  const box = $('list');
  box.children[sel]?.classList.remove('sel');
  sel = Math.max(0, Math.min(rows.length - 1, i));
  const el = box.children[sel];
  el.classList.add('sel');
  box.scrollTop = el.offsetTop - (box.clientHeight - el.offsetHeight) / 2;
}
const signed = (n) => (n ? `${n > 0 ? '+' : '−'}${Math.abs(n)} min` : 'None');

let settingsAt = 0;
function settings() {
  const st = state(), s = st.s;
  const keep = (f) => () => { settingsAt = sel; f(); };
  const items = [
    { label: 'City', value: place().name, go: keep(() => go(countries)) },
    { label: 'Calculation method', sub: methodName(), go: keep(() => go(methods)) },
    { label: 'Adjust suhoor', value: signed(data.adjust.suhoor), go: keep(() => go(() => adjust('suhoor'))) },
    { label: 'Adjust iftar', value: signed(data.adjust.iftar), go: keep(() => go(() => adjust('iftar'))) },
    { label: 'Quran reciter', sub: voice()[0], go: keep(() => go(voices)) },
    { label: "Another day's dua", go: keep(() => go(days)) },
  ];
  if (s) {
    items.push({ label: 'First day', sub: 'If your country differs', value: shortDate(s.start), go: keep(() => go(firstDay)) });
    items.push({ label: 'Length', value: `${s.len} days`, go: keep(() => { data.len[s.year] = s.len === 29 ? 30 : 29; save(); settings(); }) });
  }
  items.push({ label: 'Time zone', sub: data.clock === null ? 'Automatic' : 'Set by you', value: gmt(offsetIn(place().zone, now())), go: keep(() => go(zones)) });
  items.push({ label: 'Dua volume', value: `${data.volume}%`, go: keep(() => go(volume)) });
  items.push({ label: 'Chime', sub: 'At iftar and end of suhoor', value: data.sound ? 'On' : 'Off', go: keep(() => { data.sound = !data.sound; save(); settings(); if (data.sound) chime(); }) });
  items.push({ label: 'Version', sub: 'Press to get the latest', value: VERSION, go: update });
  list('Settings', items, settingsAt);
}
// Drop the saved copy of the app and load it again. Saved fasts and settings are kept.
async function update() {
  const say = (t) => { const s = $('list').children[sel]?.querySelector('small'); if (s) s.textContent = t; };
  say('Checking');
  try { await fetch(`sw.js?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); }
  catch { say('No connection'); return; }
  flush();
  try {
    for (const k of await caches.keys()) if (k.startsWith('ramadan-')) await caches.delete(k);
    await (await navigator.serviceWorker?.getRegistration())?.unregister();
  } catch {}
  location.replace(`./?u=${Date.now()}`);
}
const methodName = () => (data.method === 'auto' ? `Automatic: ${METHODS[usualMethod(place().cc)].name}` : METHODS[data.method].name);
const about = (m) => `Fajr ${m.fajr}°, ${m.dusk ? `iftar ${m.dusk}°` : m.iftar ? `iftar sunset +${m.iftar} min` : 'iftar at sunset'}`;
function methods() {
  const ids = ['auto', ...Object.keys(METHODS)];
  list('Method', ids.map((id) => {
    const m = METHODS[id] || METHODS[usualMethod(place().cc)];
    return { label: id === 'auto' ? 'Automatic' : m.name, sub: id === 'auto' ? `${m.name} for ${countryName(place().cc)}` : about(m), value: id === data.method ? '✓' : '', go() { data.method = id; wasFasting = null; save(); back(); } };
  }), ids.indexOf(data.method));
}
const gmt = (m) => { const a = Math.abs(m); return `GMT${m < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${two(a % 60)}` : ''}`; };
function zones() {
  const all = Array.from({ length: 27 }, (_, i) => (i - 12) * 60).concat(-210, 210, 270, 330, 345, 390, 570).sort((a, b) => a - b);
  const pickZone = (m) => () => { data.clock = m; wasFasting = null; save(); back(); };
  list('Time zone', [
    { label: 'Automatic', sub: `${data.city.name}, ${gmt(offsetIn(data.city.zone, now()))}`, value: data.clock === null ? '✓' : '', go: pickZone(null) },
    ...all.map((m) => ({ label: gmt(m), value: data.clock === m ? '✓' : '', go: pickZone(m) })),
  ], data.clock === null ? 0 : all.indexOf(data.clock) + 1);
}
// Choosing a reciter plays a verse, so voices can be compared before going back.
const sample = new Audio();
function voices() {
  const ids = Object.keys(VOICES);
  list('Quran reciter', ids.map((id, i) => ({
    label: VOICES[id][0], value: id === data.voice ? '✓' : '',
    go() {
      data.voice = id; save();
      [...$('list').children].forEach((el, n) => { el.querySelector('b').textContent = n === i ? '✓' : ''; });
      sample.src = urlsOf('002201')[0]; sample.volume = level('002201');
      sample.play().catch(() => {});
    },
  })), Math.max(0, ids.indexOf(data.voice)));
}
function days() {
  const st = state(), today = sessionDay(st);
  list('Daily dua', SESSIONS.map((_, i) => ({
    label: `Day ${i + 1}`, sub: i + 1 === today ? 'Today' : '', value: data.done[`${st.s?.year}-${i + 1}`] ? '✓' : '',
    go: () => go(() => openDua(i + 1)),
  })), today - 1);
}
function countries() {
  const all = Object.keys(CITIES).map((cc) => ({ cc, name: countryName(cc) })).sort((a, b) => a.name.localeCompare(b.name));
  list('Country', [
    { label: 'Nearest to me', sub: 'Uses your location once', go: locate },
    ...all.map(({ cc, name }) => ({ label: name, go: () => go(() => cities(cc)) })),
  ], 1 + all.findIndex((c) => c.cc === place().cc));
}
function setPlace(p) { data.city = p; data.clock = null; wasFasting = null; settingsAt = 0; save(); home(); }
function cities(cc) {
  list(countryName(cc), CITIES[cc].map((c) => ({ label: c[0], go: () => setPlace(placeOf(cc, c)) })), CITIES[cc].findIndex((c) => c[0] === place().name));
}
function locate() {
  const say = (t) => { const s = $('list').children[0]?.querySelector('small'); if (panel === 'list' && s) s.textContent = t; };
  if (!navigator.geolocation) return say('Not available. Pick a country.');
  say('Looking');
  navigator.geolocation.getCurrentPosition(({ coords: c }) => {
    if (panel !== 'list') return;
    const gap = (p) => { const dx = ((p.lon - c.longitude + 540) % 360 - 180) * cos(c.latitude); return dx * dx + (p.lat - c.latitude) ** 2; };
    // Keep the exact position for the times and borrow the name and time zone of the closest city.
    const near = allPlaces().reduce((a, b) => (gap(b) < gap(a) ? b : a));
    setPlace(gap(near) < 1 ? { ...near, lat: +c.latitude.toFixed(2), lon: +c.longitude.toFixed(2) } : near);
  }, () => say('No location. Pick a country.'), { timeout: 10000, maximumAge: HOUR });
}
function openPick(title, hint, text, turn) {
  pick = { turn(d) { turn(d); save(); $('value').textContent = text(); } };
  show('picker', title);
  $('hint').textContent = hint;
  $('value').textContent = text();
}
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const adjust = (k) => openPick(k === 'iftar' ? 'Adjust iftar' : 'Adjust suhoor', 'Match your local mosque if its times differ',
  () => signed(data.adjust[k]), (d) => { data.adjust[k] = clamp(data.adjust[k] + d, -30, 30); });
const firstDay = () => openPick('First day', 'Moon sighting can move it by a day or two',
  () => shortDate(state().s.start), (d) => { data.shift = clamp(data.shift + d, -2, 2); });
const volume = () => openPick('Dua volume', 'Turn the wheel', () => `${data.volume}%`, (d) => { data.volume = clamp(data.volume + d * 10, 10, 100); });

/* ---------- Input ---------- */
const dua = () => (iftarNow ? go(openIftar) : go(() => openDua(sessionDay(state()))));
const OPEN = [dua, () => go(openFasts), () => { settingsAt = 0; go(settings); }];
function wheel(d) {
  if (!panel) { homeSel = clamp(homeSel + d, 0, 2); drawHome(); }
  else if (panel === 'list') select(sel + d);
  else if (panel === 'picker') pick.turn(-d);
  else if (panel === 'player') { touchedAt = Date.now(); $('text').scrollTop += d * 40; }
  else if (panel === 'fasts' && fastOpen) { fastSel = clamp(fastSel + d, 1, fastOpen); drawFasts(); }
}
function press() {
  if (!panel) OPEN[homeSel]();
  else if (panel === 'list') rows[sel].go();
  else if (panel === 'picker') back();
  else if (panel === 'player') toggle();
  else if (panel === 'fasts') mark();
}
addEventListener('scrollUp', () => wheel(-1));
addEventListener('scrollDown', () => wheel(1));
addEventListener('sideClick', press);
addEventListener('longPressStart', back);
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') wheel(-1);
  else if (e.key === 'ArrowDown') wheel(1);
  else if (e.key === 'ArrowLeft' && panel === 'player') step(-1);
  else if (e.key === 'ArrowRight' && panel === 'player') step(1);
  else if (e.key === 'Escape') back();
  else if ((e.key === 'Enter' || e.key === ' ') && e.target === document.body) press();
  else return;
  e.preventDefault();
});
NAV.forEach((id, i) => { $(id).onclick = () => { homeSel = i; OPEN[i](); }; });
$('back').onclick = back;
$('lang').onclick = switchLang;
$('play').onclick = toggle;
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('less').onclick = () => pick.turn(-1);
$('more').onclick = () => pick.turn(1);
$('ok').onclick = back;
$('text').addEventListener('pointerdown', () => { touchedAt = Date.now(); });
// Tapped buttons should not keep the keyboard focus.
addEventListener('click', () => document.activeElement?.blur());

load().finally(() => {
  if (!data.city) data.city = guessPlace();
  drawHome();
  setInterval(() => { if (!panel) drawHome(); }, 1000);
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
