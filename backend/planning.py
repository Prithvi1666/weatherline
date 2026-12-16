from datetime import timedelta

from .regions import interval_miles
from .risk import read_weather, recommend, summarize

HOUR = 3600


def forecast_hour(timestamp):
    return int(timestamp // HOUR) * HOUR


def sample_routes(routes, interval, region="us"):
    step = interval_miles(interval, region)
    return [[(mile, *route.at(mile)) for mile in route.checkpoints(step)] for route in routes]


def make_plan(origin, destination, departure, load, interval, routes, samples, weather, now, demo=False, region="us"):
    base = forecast_hour(now.timestamp())
    results = []
    corridor = {}
    for index, (route, stops) in enumerate(zip(routes, samples, strict=True)):
        checkpoints = []
        for mile, lat, lon, seconds in stops:
            key = lat, lon
            series = weather.get(key, {})
            eta = departure + timedelta(seconds=seconds)
            conditions = read_weather(series, forecast_hour(eta.timestamp()), load)
            checkpoints.append({"mile": mile, "point": key, "eta": eta.isoformat(), **conditions})
            if key not in corridor:
                hourly = [read_weather(series, base + hour * HOUR, load) for hour in range(49)]
                corridor[key] = {
                    "point": key,
                    "risks": [conditions["risk"] for conditions in hourly],
                    "weather": [[conditions[key] for key in ("wind", "rain", "snow")] for conditions in hourly],
                }
        results.append({
            "id": index + 1,
            "label": route.label,
            "distance": route.distance,
            "duration": route.duration,
            "arrival": (departure + timedelta(seconds=route.duration)).isoformat(),
            "geometry": route.points,
            "checkpoints": checkpoints,
            **summarize(checkpoints, route.distance),
        })
    return {
        "mode": "demo" if demo else "live",
        "region": region,
        "origin": origin,
        "destination": destination,
        "departure": departure.isoformat(),
        "load": load,
        "interval": interval,
        "forecastStart": base * 1000,
        "routes": results,
        "recommended": recommend(results),
        "corridor": list(corridor.values()),
    }
