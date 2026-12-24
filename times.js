'use strict';
// Suhoor (Fajr) and iftar (Maghrib) from the sun's position, calculated on the device.

// Fajr angle by country, and minutes some authorities add after sunset. Everyone else uses 18 degrees.
const FAJR = { SA: 18.5, EG: 19.5, SD: 19.5, LY: 19.5, SY: 19.5, AE: 18.2, MA: 19, US: 15, CA: 15, FR: 12, RU: 16, ID: 20, SG: 20, BN: 20, IR: 17.7 };
const AFTER_SUNSET = { TR: 7, MA: 5, JO: 5, AE: 3, DZ: 3, PT: 3 };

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
const partsIn = (zone, ms) => {
  const f = formats[zone] = formats[zone] || new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const o = {};
  for (const p of f.formatToParts(ms)) o[p.type] = +p.value;
  return o;
};
// A calendar date is kept as UTC midnight of that date.
const dateIn = (zone, ms) => { const p = partsIn(zone, ms); return Date.UTC(p.year, p.month - 1, p.day); };
const clockIn = (zone, ms) => { const p = partsIn(zone, ms); return `${p.hour}:${String(p.minute).padStart(2, '0')}`; };

// place: { cc, lat, lon, zone }. Returns epoch milliseconds, rounded to the careful side.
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
  const angle = FAJR[place.cc] || 18;
  const sunrise = at(0.833, -1), sunset = place.cc === 'IR' ? at(4.5, 1) : at(0.833, 1);
  const earliest = sunrise - (angle / 60) * (DAY - (at(0.833, 1) - sunrise)); // short summer nights far north
  let fajr = at(angle, -1);
  if (!(fajr > earliest)) fajr = earliest;
  const maghrib = sunset + (AFTER_SUNSET[place.cc] || 0) * 6e4;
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
