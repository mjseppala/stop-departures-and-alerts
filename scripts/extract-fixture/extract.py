"""Cut the demo fixture (fixture/hsl-trams/) out of HSL's full GTFS package.

Run by hand through run.sh, never in CI: the package is about 86 MB. Standard library only.
Usage: python -I extract.py <hsl.zip> <output folder>

Keeps routes 1004 and 1009 (tram 4 and 9, not the 4H/9H/9N variants), one Wednesday service each
(the "_Ke" service of the first week in the package), their trips and stop times, the stops those
rows name, agency.txt and feed_info.txt. The service is rewritten to run every day with no end date.
"""

import csv
import io
import re
import sys
import zipfile

ROUTES = ("1004", "1009")
FAR_FUTURE = "20991231"  # GTFS calendar needs an end date; this stands for "no end date"

# Columns kept per file: standard GTFS fields only (no shape ids, colours, phone numbers or e-mail addresses).
COLUMNS = {
    "agency.txt": ["agency_id", "agency_name", "agency_url", "agency_timezone", "agency_lang"],
    "routes.txt": ["route_id", "agency_id", "route_short_name", "route_long_name", "route_type"],
    "trips.txt": ["route_id", "service_id", "trip_id", "trip_headsign", "direction_id", "wheelchair_accessible"],
    "stop_times.txt": ["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence", "pickup_type", "drop_off_type", "timepoint"],
    "stops.txt": ["stop_id", "stop_code", "stop_name", "stop_desc", "stop_lat", "stop_lon", "zone_id", "location_type", "wheelchair_boarding", "platform_code"],
    "feed_info.txt": ["feed_publisher_name", "feed_publisher_url", "feed_lang", "feed_start_date", "feed_end_date", "feed_version"],
}


def rows(z, name):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", newline=""))


def write(out, name, kept):
    cols = COLUMNS.get(name)
    with open(f"{out}/{name}", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore", lineterminator="\n")
        w.writeheader()
        w.writerows(kept)
    print(f"{name}: {len(kept)} rows")


def main(zip_path, out):
    with zipfile.ZipFile(zip_path) as z:
        feed = list(rows(z, "feed_info.txt"))
        assert len(feed) == 1, "expected one feed_info row"
        print("feed_version:", feed[0]["feed_version"])

        all_trips = [t for t in rows(z, "trips.txt") if t["route_id"] in ROUTES]
        services = {}
        for route in ROUTES:
            pattern = re.compile(rf"^{route}_(\d{{8}})_(\d{{8}})_Ke$")
            weeks = sorted({t["service_id"] for t in all_trips if t["route_id"] == route and pattern.match(t["service_id"])})
            assert weeks, f"no Wednesday service for route {route}"
            services[route] = weeks[0]  # ids sort by their start date, so the first is the first week
            print(f"route {route}: service {weeks[0]}")
        keep_services = set(services.values())

        trips = [t for t in all_trips if t["service_id"] in keep_services]
        trip_ids = {t["trip_id"] for t in trips}
        stop_times = [s for s in rows(z, "stop_times.txt") if s["trip_id"] in trip_ids]
        stop_ids = {s["stop_id"] for s in stop_times}
        stops = [s for s in rows(z, "stops.txt") if s["stop_id"] in stop_ids]
        assert len(stops) == len(stop_ids), "a stop time names a stop that stops.txt lacks"
        routes = [r for r in rows(z, "routes.txt") if r["route_id"] in ROUTES]
        agency_ids = {r["agency_id"] for r in routes}
        agencies = [a for a in rows(z, "agency.txt") if a["agency_id"] in agency_ids]

    trips.sort(key=lambda t: t["trip_id"])
    stop_times.sort(key=lambda s: (s["trip_id"], int(s["stop_sequence"])))
    stops.sort(key=lambda s: s["stop_id"])
    feed[0]["feed_end_date"] = ""
    calendar = [
        {"service_id": sid, **{d: "1" for d in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")},
         "start_date": feed[0]["feed_start_date"], "end_date": FAR_FUTURE}
        for sid in sorted(keep_services)
    ]
    COLUMNS["calendar.txt"] = list(calendar[0].keys())

    write(out, "agency.txt", agencies)
    write(out, "routes.txt", routes)
    write(out, "trips.txt", trips)
    write(out, "stop_times.txt", stop_times)
    write(out, "stops.txt", stops)
    write(out, "calendar.txt", calendar)
    write(out, "feed_info.txt", feed)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python -I extract.py <hsl.zip> <output folder>")
    main(sys.argv[1], sys.argv[2])
