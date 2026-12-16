from bisect import bisect_right
from dataclasses import dataclass, field
from math import asin, ceil, cos, radians, sin, sqrt


@dataclass(frozen=True)
class Route:
    label: str
    points: list
    miles: list
    seconds: list
    roads: dict = field(default_factory=dict)

    @property
    def distance(self):
        return self.miles[-1]

    @property
    def duration(self):
        return self.seconds[-1]

    def at(self, mile):
        index = min(bisect_right(self.miles, mile) - 1, len(self.points) - 2)
        a, b = self.points[index:index + 2]
        span = self.miles[index + 1] - self.miles[index]
        portion = (mile - self.miles[index]) / span if span else 0
        longitude_span = (b[1] - a[1] + 180) % 360 - 180
        longitude = (a[1] + longitude_span * portion + 180) % 360 - 180
        second = self.seconds[index] + portion * (self.seconds[index + 1] - self.seconds[index])
        return round(a[0] + (b[0] - a[0]) * portion, 5), round(longitude, 5), second

    def checkpoints(self, interval):
        return [*(i * interval for i in range(ceil(self.distance / interval)) if i * interval < self.distance),
                self.distance]


def distance_between(a, b):
    lat1, lon1, lat2, lon2 = map(radians, (*a, *b))
    arc = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 3958.76 * 2 * asin(sqrt(min(1, arc)))


def cumulative_geometry(points):
    miles = [0.0]
    for a, b in zip(points, points[1:]):
        miles.append(miles[-1] + distance_between(a, b))
    return miles


def decode_polyline(encoded):
    point = [0, 0]
    points = []
    index = 0
    while index < len(encoded):
        for axis in range(2):
            value = 0
            shift = 0
            while True:
                byte = ord(encoded[index]) - 63
                index += 1
                value |= (byte & 31) << shift
                if byte < 32:
                    break
                shift += 5
            point[axis] += ~(value >> 1) if value & 1 else value >> 1
        points.append(tuple(coordinate / 1_000_000 for coordinate in point))
    return points


def from_valhalla(trip):
    points, miles, seconds = [], [], []
    roads = {}
    leg_miles = leg_seconds = 0.0
    for leg in trip["legs"]:
        shape = decode_polyline(leg["shape"])
        geometric = cumulative_geometry(shape)
        last = len(shape) - 1
        if last < 1 or not geometric[-1]:
            continue
        summary = leg["summary"]
        offset = len(points)
        points.extend(shape)
        miles.extend(leg_miles + length / geometric[-1] * summary["length"] for length in geometric)
        seconds.extend(leg_seconds + length / geometric[-1] * summary["time"] for length in geometric)
        elapsed = 0.0
        for step in leg.get("maneuvers", []):
            start, end = step["begin_shape_index"], step["end_shape_index"]
            span = geometric[end] - geometric[start]
            duration = step["time"]
            if span > 0:
                for i in range(start, end + 1):
                    seconds[offset + i] = leg_seconds + elapsed + duration * (geometric[i] - geometric[start]) / span
            elapsed += duration
            for name in step.get("street_names", []):
                roads[name] = roads.get(name, 0) + step["length"]
        leg_miles += summary["length"]
        leg_seconds += summary["time"]
        miles[-1], seconds[-1] = leg_miles, leg_seconds
    if len(points) < 2 or not leg_miles:
        raise ValueError("No usable route geometry")
    seconds[0] = 0.0
    return Route(max(roads, key=roads.get, default="Truck route"), points, miles, seconds, roads)
