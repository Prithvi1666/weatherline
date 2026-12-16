KM_PER_MILE = 1.609344
REGIONS = {"us": "United States", "in": "India"}
INTERVALS = {"us": (10, 25, 50), "in": (15, 40, 80)}


def validate_region(region):
    if not isinstance(region, str) or region not in REGIONS:
        raise ValueError("Choose India or the United States.")
    return region


def interval_miles(interval, region):
    return interval / KM_PER_MILE if region == "in" else interval
