from datetime import timedelta
from math import exp, sin

from .geometry import Route, cumulative_geometry
from .planning import HOUR, forecast_hour, make_plan, sample_routes

DENVER = (39.7392, -104.9903)
JUNCTION = (39.0639, -108.5506)

# Schematic road corridors paired with generated weather for the offline example.
ROADS = (
    ("I-70 W", 243, 15000, [
        (39.774,-105.094),(39.762,-105.225),(39.704,-105.342),(39.741,-105.517),
        (39.760,-105.576),(39.705,-105.701),(39.693,-105.855),(39.663,-105.921),
        (39.623,-106.044),(39.585,-106.108),(39.500,-106.153),(39.560,-106.240),
        (39.643,-106.380),(39.636,-106.525),(39.644,-106.696),(39.655,-106.824),
        (39.640,-106.937),(39.611,-107.064),(39.568,-107.234),(39.550,-107.318),
        (39.580,-107.525),(39.529,-107.771),(39.542,-107.914),(39.451,-108.038),
        (39.356,-108.255),(39.217,-108.274),(39.116,-108.377),(39.101,-108.476),
    ]),
    ("US-285 S", 321, 20340, [
        (39.654,-105.092),(39.590,-105.240),(39.498,-105.329),(39.405,-105.478),
        (39.409,-105.678),(39.459,-105.793),(39.411,-105.865),(39.325,-105.956),
        (39.225,-105.984),(39.099,-106.005),(38.995,-105.979),(38.911,-105.963),
        (38.814,-106.108),(38.700,-106.081),(38.537,-106.123),(38.541,-106.312),
        (38.498,-106.470),(38.487,-106.601),(38.454,-106.743),(38.547,-106.919),
        (38.476,-107.018),(38.467,-107.178),(38.438,-107.407),(38.460,-107.601),
        (38.486,-107.876),(38.584,-107.947),(38.742,-108.065),(38.836,-108.249),
        (38.964,-108.421),(39.028,-108.505),
    ]),
    ("US-40 W", 330, 21300, [
        (39.774,-105.094),(39.762,-105.225),(39.704,-105.342),(39.741,-105.517),
        (39.769,-105.639),(39.814,-105.798),(39.799,-105.903),(39.893,-105.765),
        (39.952,-105.818),(40.002,-105.880),(40.064,-106.106),(40.058,-106.193),
        (40.105,-106.285),(40.085,-106.393),(40.052,-106.537),(40.068,-106.689),
        (40.155,-106.904),(40.196,-107.061),(40.133,-107.224),(40.040,-107.416),
        (40.006,-107.599),(39.864,-107.736),(39.742,-107.970),(39.604,-108.086),
        (39.451,-108.230),(39.336,-108.226),(39.217,-108.274),(39.116,-108.377),
    ]),
)


def example(now, interval=25, load=36000):
    routes = []
    for name, distance, duration, bends in ROADS:
        points = [DENVER, *bends, JUNCTION]
        progress = cumulative_geometry(points)
        routes.append(Route(name, points, [distance * m / progress[-1] for m in progress],
                            [duration * m / progress[-1] for m in progress]))
    samples = sample_routes(routes, interval)
    base = forecast_hour(now.timestamp())
    weather = {}
    for stops in samples:
        for _, lat, lon, _ in stops:
            weather[lat, lon] = {}
            for hour in range(49):
                center = -106.7 + .7 * sin(hour / 8)
                storm = exp(-((lon - center) / .85) ** 2 - ((lat - 39.9) / .36) ** 2)
                wind = 17 + 33 * storm + 2 * sin(hour / 3 + lon)
                rain = .015 + .52 * storm
                snow = .08 + 2.4 * storm
                weather[lat, lon][base + hour * HOUR] = (wind, rain, snow)
    departure = now.replace(second=0, microsecond=0) + timedelta(minutes=30)
    return make_plan({"name": "Denver, CO", "lat": DENVER[0], "lon": DENVER[1]},
                     {"name": "Grand Junction, CO", "lat": JUNCTION[0], "lon": JUNCTION[1]},
                     departure, load, interval, routes, samples, weather, now, demo=True)
