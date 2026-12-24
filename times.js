'use strict';
// Suhoor (Fajr) and iftar (Maghrib) from the sun's position, calculated on the device.

// fajr: degrees below the horizon. iftar: minutes after sunset, or dusk: degrees below the horizon.
// Jordan is matched to the official Amman timetable for 2026.
const METHODS = {
  mwl: { name: 'Muslim World League', fajr: 18 },
  makkah: { name: 'Umm al-Qura, Makkah', fajr: 18.5 },
  jordan: { name: 'Jordan, Ministry of Awqaf', fajr: 18, iftar: 7 },
  egypt: { name: 'Egyptian Survey Authority', fajr: 19.5 },
  karachi: { name: 'Karachi University', fajr: 18 },
  isna: { name: 'ISNA, North America', fajr: 15 },
  gulf: { name: 'Gulf region', fajr: 19.5 },
  kuwait: { name: 'Kuwait', fajr: 18 },
  qatar: { name: 'Qatar', fajr: 18 },
  dubai: { name: 'Dubai', fajr: 18.2, iftar: 3 },
  turkey: { name: 'Turkey, Diyanet', fajr: 18, iftar: 7 },
  morocco: { name: 'Morocco', fajr: 19, iftar: 5 },
  algeria: { name: 'Algeria', fajr: 18, iftar: 3 },
  tunisia: { name: 'Tunisia', fajr: 18 },
  france: { name: 'France, UOIF', fajr: 12 },
  portugal: { name: 'Portugal, Lisbon', fajr: 18, iftar: 3 },
  russia: { name: 'Russia', fajr: 16 },
  singapore: { name: 'Singapore, MUIS', fajr: 20 },
  indonesia: { name: 'Indonesia, Kemenag', fajr: 20 },
  malaysia: { name: 'Malaysia, JAKIM', fajr: 18 },
  tehran: { name: 'Tehran University', fajr: 17.7, dusk: 4.5 },
  jafari: { name: 'Jafari, Qum', fajr: 16, dusk: 4 },
};
// Used when the method is set to automatic. Countries that are not listed use the Muslim World League.
const USUAL = { SA: 'makkah', JO: 'jordan', EG: 'egypt', SD: 'egypt', LY: 'egypt', SY: 'egypt', PK: 'karachi', IN: 'karachi', BD: 'karachi', AF: 'karachi', US: 'isna', CA: 'isna', KW: 'kuwait', QA: 'qatar', AE: 'dubai', TR: 'turkey', MA: 'morocco', DZ: 'algeria', TN: 'tunisia', FR: 'france', PT: 'portugal', RU: 'russia', SG: 'singapore', BN: 'singapore', ID: 'indonesia', MY: 'malaysia', IR: 'tehran' };
const usualMethod = (cc) => USUAL[cc] || 'mwl';

// Places that changed their clocks for good since 2022, in minutes from GMT.
// A device with older time zone data would show them an hour out.
const FIXED = { 'Asia/Amman': 180, 'Asia/Damascus': 180, 'Asia/Tehran': 210, 'Asia/Almaty': 300, 'Asia/Qostanay': 300, 'America/Mexico_City': -360, 'America/Monterrey': -360, 'America/Merida': -360, 'America/Chihuahua': -360, 'America/Mazatlan': -420, 'America/Asuncion': -180 };

const DAY = 864e5, RAD = Math.PI / 180;
const sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD);

function sun(ms) {
  const D = ms / DAY + 2440587.5 - 2451545;
  const g = 357.529 + 0.98560028 * D, q = 280.459 + 0.98564736 * D;
  const L = q + 1.915 * sin(g) + 0.02 * sin(2 * g), e = 23.439 - 0.00000036 * D;
  const ra = Math.atan2(cos(e) * sin(L), cos(L)) / RAD / 15;
  let eqt = (q / 15 - ra) % 24;
  if (eqt > 12) eqt -= 24; else if (eqt < -12) eqt += 24;
  return { dec: Math.asin(sin(e) * sin(L)) / RAD, eqt };
}

const formats = {};
// zone is a time zone name, or a number of minutes from GMT.
const partsIn = (zone, ms) => {
  zone = FIXED[zone] ?? zone;
  if (typeof zone === 'number') {
    const d = new Date(ms + zone * 6e4);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
  }
  const f = formats[zone] = formats[zone] || new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const o = {};
  for (const p of f.formatToParts(ms)) o[p.type] = +p.value;
  return o;
};
// A calendar date is kept as UTC midnight of that date.
const dateIn = (zone, ms) => { const p = partsIn(zone, ms); return Date.UTC(p.year, p.month - 1, p.day); };
const clockIn = (zone, ms) => { const p = partsIn(zone, ms); return `${p.hour}:${String(p.minute).padStart(2, '0')}`; };

const offsetIn = (zone, ms) => { ms -= ms % 6e4; const p = partsIn(zone, ms); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms) / 6e4); };

// place: { cc, lat, lon, zone, method }. Returns epoch milliseconds, rounded to the careful side.
function fastTimes(date, place, adjust = {}) {
  const lat = Math.max(-64, Math.min(64, place.lat)); // nearer the poles the sun may not set at all
  let noonGuess = date + (12 - place.lon / 15) * 36e5;
  // Next to the date line, solar noon can fall on the neighbouring UTC day.
  noonGuess += date - dateIn(place.zone, noonGuess);
  // Hour angle at which the sun is `angle` degrees below the horizon, refined at that moment.
  const at = (angle, side) => {
    let t = noonGuess;
    for (let i = 0; i < 3; i++) {
      const { dec, eqt } = sun(t);
      const c = (-sin(angle) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
      if (Math.abs(c) > 1) return NaN;
      t = noonGuess - eqt * 36e5 + side * Math.acos(c) / RAD / 15 * 36e5;
    }
    return t;
  };
  const { fajr: angle, dusk = 0.833, iftar = 0 } = METHODS[place.method] || METHODS[usualMethod(place.cc)];
  const sunrise = at(0.833, -1), sunset = at(dusk, 1);
  const earliest = sunrise - (angle / 60) * (DAY - (at(0.833, 1) - sunrise)); // short summer nights far north
  let fajr = at(angle, -1);
  if (!(fajr > earliest)) fajr = earliest;
  const maghrib = sunset + iftar * 6e4;
  return {
    fajr: Math.floor(fajr / 6e4) * 6e4 + (adjust.suhoor || 0) * 6e4,
    maghrib: Math.ceil(maghrib / 6e4) * 6e4 + (adjust.iftar || 0) * 6e4,
  };
}

// The Ramadan that is under way, or the next one.
function season(date, shift = 0, days = {}) {
  for (const [year, [iso, length]] of Object.entries(RAMADAN)) {
    const start = Date.parse(iso) + shift * DAY, len = days[year] || length;
    if (date <= start + len * DAY) return { year: +year, start, len, day: Math.round((date - start) / DAY) + 1 };
  }
  return null;
}
