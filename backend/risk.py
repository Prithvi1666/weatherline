from math import isfinite

LEVELS = ("Low", "Moderate", "High", "Severe", "No Travel")
UNKNOWN = "Unknown"
WIND_LIMITS = (25, 35, 45, 55)
RAIN_LIMITS = (.10, .25, .50, 1)
SNOW_LIMITS = (.5, 1, 2, 3)
LOAD_LIMITS = ((3, 30_000, 4), (2, 40_000, 3))


def classify(wind, rain, snow, load):
    if wind is not None:
        wind_risk = sum(wind >= limit for limit in WIND_LIMITS)
        wind_risk = next((raised for level, pounds, raised in LOAD_LIMITS if wind_risk == level and load > pounds), wind_risk)
    else:
        wind_risk = 0
    rain_risk = sum(rain >= limit for limit in RAIN_LIMITS[:-1]) + (rain > RAIN_LIMITS[-1]) if rain is not None else 0
    snow_risk = sum(snow >= limit for limit in SNOW_LIMITS[:-1]) + (snow > SNOW_LIMITS[-1]) if snow is not None else 0
    highest = max(wind_risk, rain_risk, snow_risk)
    if highest == 4 or all(value is not None for value in (wind, rain, snow)):
        return LEVELS[highest]
    return UNKNOWN


def read_weather(series, hour, load):
    values = series.get(hour, (None, None, None))
    clean = tuple(value if isinstance(value, (float, int)) and isfinite(value) else None for value in values)
    return dict(zip(("wind", "rain", "snow"), clean)) | {"risk": classify(*clean, load)}


def summarize(checkpoints, distance):
    mileage = dict.fromkeys((*LEVELS, UNKNOWN), 0.0)
    for start, end in zip(checkpoints, checkpoints[1:]):
        segment = end["mile"] - start["mile"]
        risks = start["risk"], end["risk"]
        if "No Travel" in risks:
            level = "No Travel"
        elif UNKNOWN in risks:
            level = UNKNOWN
        else:
            level = max(risks, key=LEVELS.index)
        mileage[level] += segment
    observed = distance - mileage[UNKNOWN]
    weighted = sum(i * mileage[level] for i, level in enumerate(LEVELS))
    return {
        "mileage": mileage,
        "average": weighted / observed if observed > 1e-9 else None,
        "peak": next((level for level in reversed(LEVELS) if mileage[level] > 0), UNKNOWN),
    }


def recommend(routes):
    eligible = [
        route for route in routes
        if route["mileage"]["No Travel"] == 0 and route["mileage"][UNKNOWN] == 0
    ]
    best = min(eligible, key=lambda route: (
        route["mileage"]["Severe"], route["mileage"]["High"], route["average"], route["duration"],
    ), default=None)
    return best["id"] if best else None
