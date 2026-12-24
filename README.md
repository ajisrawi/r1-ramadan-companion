# Ramadan Companion for Rabbit r1

Suhoor and iftar countdowns, a fasting tracker, and a dua session of about 15 minutes read aloud for each day of Ramadan.
Plain HTML, CSS and JavaScript: no account and no tracking.

## Install on the r1

1. Open https://ajisrawi.github.io/r1-ramadan-companion/install.html on a computer.
2. Scan the QR code with the r1 camera and confirm.

## Daily dua

There are 30 playlists, one per day, each about 15 minutes long. Every session opens with Al-Fatiha, praise and blessings
on the Prophet, moves through duas from the Quran and then from the Sunnah, and closes with the Qunut dua and blessings.
No two days are the same, but individual duas come back during the month.

Choose the Quran reciter in Settings; tapping a name plays a verse. The sessions adjust to stay about 15 minutes at each reciter's pace.
The Hisn al-Muslim duas have one reader only.

The text scrolls along with the voice, in Arabic or English. If you stop, the session resumes at the same dua.
The audio is streamed, so it needs a connection. The timings and tracker work offline after the first load.

## Controls

| Input | Home | Dua | Fasts | Menus |
| --- | --- | --- | --- | --- |
| Scroll wheel | Move between buttons | Scroll the text | Choose a day | Move selection |
| Side button | Open | Play or pause | Change the mark | Choose |
| Hold side button | | Back | Back | Back |

## Timings

Calculated on the device from the sun's position. Settings has 22 calculation methods; Automatic uses the usual one for the country.
Jordan is matched to the official 2026 Amman timetable, to within a minute.
The time zone follows the city (Jordan is GMT+3 all year) and can also be set by hand.
Suhoor is rounded down to the minute and iftar up. **Check them against your local mosque**, and use
Settings to shift either one by up to 30 minutes.

Ramadan dates follow the Umm al-Qura calendar up to 2040. Moon sighting can differ, so the first day and the length can be changed in Settings.

## Updates

The app replaces its saved copy when a new version is published. Settings shows the version, and pressing it fetches the latest.
For each release, raise the number in `sw.js`, `index.html` and `install.html`.

## Sources

- Dua text, translation and recordings: [hisnmuslim.com](https://www.hisnmuslim.com) (Hisn al-Muslim). Explanatory notes in the translation are left out.
- Quran recitation: 17 reciters from [everyayah.com](https://everyayah.com). If a verse will not load, Mishary Alafasy from verses.quran.com stands in
- Quran text: [Tanzil](https://tanzil.net), and the Saheeh International translation, through [alquran.cloud](https://alquran.cloud)
- Cities: [GeoNames](https://www.geonames.org) (CC BY 4.0)

No recordings are stored in this repository.

## Try it on a computer

Run `python -m http.server 8126` in this folder and open http://localhost:8126.
Arrow keys are the wheel, Enter is the side button, Escape is the long press.
