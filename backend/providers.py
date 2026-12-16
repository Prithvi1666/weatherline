import json
import logging
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from functools import lru_cache
from math import cos, hypot, radians
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from .geometry import distance_between, from_valhalla

logger = logging.getLogger(__name__)

ROUTER = os.getenv("VALHALLA_URL", "https://api.simplerouting.io/valhalla/route")
INDIA_ROUTER = os.getenv("VALHALLA_INDIA_URL", "https://valhalla1.openstreetmap.de/route")
GEOCODER = os.getenv("GEOCODING_URL", "https://geocoding-api.open-meteo.com/v1/search")
FORECAST = os.getenv("FORECAST_URL", "https://api.open-meteo.com/v1/forecast")
ROUTER_CLIENT = os.getenv("VALHALLA_CLIENT_ID", "weatherline-assessment")
ROUTER_KEY = os.getenv("VALHALLA_API_KEY")
INDIA_ROUTER_KEY = os.getenv("VALHALLA_INDIA_API_KEY")
TIMEOUT = 12


class ProviderError(Exception):
    pass


def request_json(url, params=None, body=None, extra_headers=None):
    data = json.dumps(body).encode() if body is not None else None
    if params:
        url = f"{url}?{urlencode(params)}"
    headers = {"Accept": "application/json", "User-Agent": "Weatherline/1.0"}
    if data:
        headers["Content-Type"] = "application/json"
    if extra_headers:
        headers.update(extra_headers)
    try:
        with urlopen(Request(url, data=data, headers=headers), timeout=TIMEOUT) as response:
            return json.load(response)
    except (URLError, TimeoutError, ValueError) as exc:
        raise ProviderError("The provider could not complete the request.") from exc


@lru_cache(maxsize=512)
def geocode(query, country_code=None):
    parts = query.split(",")
    if len(parts) == 2:
        try:
            lat, lon = (float(part) for part in parts)
        except ValueError:
            pass
        else:
            if -90 <= lat <= 90 and -180 <= lon <= 180:
                if country_code == "IN" and not (6.4 <= lat <= 37.2 and 68.1 <= lon <= 97.5):
                    raise ValueError("Enter coordinates within the India map area, or switch regions.")
                return {"name": query, "lat": lat, "lon": lon}
            raise ValueError("Coordinates must be valid latitude and longitude.")
    try:
        params = {"name": query, "count": 5, "language": "en", "format": "json"}
        if country_code:
            params["countryCode"] = country_code
        data = request_json(GEOCODER, params)
    except ProviderError as exc:
        raise ProviderError("Location search is temporarily unavailable. You can also enter latitude, longitude.") from exc
    results = data.get("results") or []
    if not results:
        raise ValueError(f'Could not find "{query}". Try a city and state or country, a postal code, or coordinates.')
    place = results[0]
    name = ", ".join(dict.fromkeys(place[key] for key in ("name", "admin1", "country") if place.get(key)))
    return {"name": name, "lat": place["latitude"], "lon": place["longitude"]}


def routing_options(locations, primary):
    # Search either side of the main road corridor when native alternates run short.
    a, b = ((point["lat"], point["lon"]) for point in locations)
    direct = distance_between(a, b)
    if direct < 35:
        yield {"alternates": 0, "costing_options": {"truck": {"use_highways": .25}}}
        return
    lat, lon, _ = primary.at(primary.distance / 2)
    scale = max(.15, cos(radians(lat)))
    east = ((b[1] - a[1] + 180) % 360 - 180) * scale
    north = b[0] - a[0]
    span = hypot(east, north)
    offset = min(40, direct * .15) / 69
    for side in (1, -1):
        waypoint = {
            "lat": round(max(-89.9, min(89.9, lat + side * offset * east / span)), 5),
            "lon": round((lon - side * offset * north / span / scale + 180) % 360 - 180, 5),
            "type": "via",
        }
        yield {"alternates": 0, "locations": [locations[0], waypoint, locations[1]]}


def route_directions(options, region):
    url, key = (INDIA_ROUTER, INDIA_ROUTER_KEY) if region == "in" else (ROUTER, ROUTER_KEY)
    headers = {"X-Client-Id": ROUTER_CLIENT}
    if key:
        headers["Authorization"] = f"Bearer {key}"
    data = request_json(url, body=options, extra_headers=headers)
    return [from_valhalla(direction["trip"]) for direction in [data, *data.get("alternates", [])]]


def identify_corridors(routes):
    primary = routes[0]
    used = {primary.label}
    identified = [primary]
    for route in routes[1:]:
        if route.label in used:
            differences = {
                name: mileage - primary.roads.get(name, 0)
                for name, mileage in route.roads.items()
                if name not in used and mileage - primary.roads.get(name, 0) >= 10
            }
            if differences:
                route = replace(route, label=max(differences, key=differences.get))
        used.add(route.label)
        identified.append(route)
    return identified


def truck_routes(origin, destination, region="us"):
    locations = [{key: place[key] for key in ("lat", "lon")} for place in (origin, destination)]
    base = {"locations": locations, "costing": "truck", "units": "miles", "alternates": 2}
    try:
        directions = route_directions(base, region)
    except (ProviderError, KeyError, TypeError, ValueError, IndexError) as exc:
        error = exc.__cause__ if isinstance(exc, ProviderError) else exc
        if isinstance(error, HTTPError) and error.code == 400:
            raise ValueError("No truck route was returned for those locations. Try endpoints near accessible roads.") from exc
        if region == "in":
            raise ProviderError("Live truck routing in India is unavailable right now. You can still load the Mumbai–Pune example.") from exc
        raise ProviderError("Truck routing is temporarily unavailable. Please try again.") from exc

    primary = directions[0]
    fingerprints = set()
    routes = []

    def add_candidates(candidates):
        for route in candidates:
            fingerprint = tuple((round(lat, 2), round(lon, 2)) for lat, lon, _ in
                                (route.at(route.distance * i / 20) for i in range(21)))
            if fingerprint not in fingerprints and route.distance <= primary.distance * 1.7:
                fingerprints.add(fingerprint)
                routes.append(route)

    add_candidates(directions)
    for options in routing_options(locations, primary):
        if len(routes) >= 3:
            break
        try:
            add_candidates(route_directions(base | options, region))
        except (ProviderError, KeyError, TypeError, ValueError, IndexError) as exc:
            logger.info("Additional Valhalla route unavailable: %s", exc)
            if isinstance(exc.__cause__, HTTPError) and exc.__cause__.code == 429:
                break
    return identify_corridors(routes[:3])


def weather_batch(points, days):
    try:
        values = request_json(FORECAST, {
            "latitude": ",".join(str(lat) for lat, _ in points),
            "longitude": ",".join(str(lon) for _, lon in points),
            "hourly": "wind_speed_10m,rain,showers,snowfall",
            "wind_speed_unit": "mph",
            "timezone": "GMT",
            "timeformat": "unixtime",
            "forecast_days": days,
        })
        values = values if isinstance(values, list) else [values]
        series = {}
        for point, entry in zip(points, values, strict=True):
            hours = entry["hourly"]
            series[point] = {
                time: (wind, (rain + showers) / 25.4 if None not in (rain, showers) else None,
                       snow / 2.54 if snow is not None else None)
                for time, wind, rain, showers, snow in zip(
                    hours["time"], hours["wind_speed_10m"], hours["rain"], hours["showers"], hours["snowfall"]
                )
            }
        return series
    except (ProviderError, KeyError, TypeError, ValueError) as exc:
        logger.warning("Weather batch unavailable: %s", exc)
        return {}


def forecast(points, days):
    batches = [points[start:start + 35] for start in range(0, len(points), 35)]
    with ThreadPoolExecutor(max_workers=3) as executor:
        results = executor.map(lambda batch: weather_batch(batch, days), batches)
        return {point: series for batch in results for point, series in batch.items()}
