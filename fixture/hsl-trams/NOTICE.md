# Timetable data notice

Timetable data: © HSL 2026. Source: Helsinki Region Transport (HSL) open data, GTFS package generated 2026-12-15 (https://www.hsl.fi/en/hsl/open-data), licensed under Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/). Modified for this demonstration: reduced to tram lines 4 and 9 and one weekday of service, repeated for every day; other files removed; real-time values are simulated.

Kept: package `feed_version` "2026-12-15 05:21:59"; routes 1004 and 1009 with the Wednesday services `1004_20261214_20261220_Ke` and `1009_20261214_20261220_Ke` (420 trips, 10,400 stop times, 98 stops), `agency.txt` and `feed_info.txt`, standard columns only; `calendar.txt` rewritten so both services run every day from 2026-12-14 with no end date (20991231 stands in for none). Rebuilt by hand with `scripts/extract-fixture/run.sh`.

This project is not affiliated with or endorsed by HSL or Digitransit.
