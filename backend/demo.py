from datetime import timedelta
from math import exp, sin

from .geometry import Route, cumulative_geometry
from .planning import HOUR, forecast_hour, make_plan, sample_routes
from .regions import KM_PER_MILE

DENVER = (39.7392, -104.9903)
JUNCTION = (39.0639, -108.5506)
MUMBAI = (19.07598, 72.87766)
PUNE = (18.52043, 73.85674)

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

INDIA_ROADS = (
    ("Mumbai–Pune Expressway", 153 / KM_PER_MILE, 10320, [
        (19.062, 72.910), (19.037, 72.930), (19.067, 72.993), (19.046, 73.035),
        (19.018, 73.109), (18.978, 73.131), (18.935, 73.179), (18.864, 73.230),
        (18.815, 73.308), (18.788, 73.332), (18.765, 73.399), (18.737, 73.434),
        (18.723, 73.511), (18.712, 73.598), (18.689, 73.698), (18.626, 73.738), (18.566, 73.782),
    ]),
    ("Old Mumbai–Pune Highway", 165 / KM_PER_MILE, 12540, [
        (19.089, 72.918), (19.153, 72.946), (19.186, 72.976), (19.208, 73.015),
        (19.185, 73.053), (19.076, 73.104), (19.010, 73.120), (18.970, 73.138),
        (18.931, 73.191), (18.866, 73.245), (18.815, 73.306), (18.770, 73.393),
        (18.736, 73.472), (18.724, 73.567), (18.719, 73.675), (18.688, 73.729), (18.570, 73.829),
    ]),
    ("Via Malshej Ghat", 278 / KM_PER_MILE, 20100, [
        (19.132, 72.944), (19.195, 73.000), (19.223, 73.078), (19.244, 73.131),
        (19.258, 73.200), (19.267, 73.288), (19.285, 73.369), (19.291, 73.477),
        (19.329, 73.567), (19.344, 73.676), (19.330, 73.754), (19.279, 73.825),
        (19.247, 73.930), (19.151, 73.972), (19.019, 73.968), (18.859, 73.900),
        (18.751, 73.868), (18.668, 73.843), (18.577, 73.865),
    ]),
)


def example(now, interval=25, load=36000, region="us", live_forecast=None):
    india = region == "in"
    start, finish = (MUMBAI, PUNE) if india else (DENVER, JUNCTION)
    origin, destination = ("Mumbai, Maharashtra", "Pune, Maharashtra") if india else ("Denver, CO", "Grand Junction, CO")
    routes = []
    for name, distance, duration, bends in INDIA_ROADS if india else ROADS:
        points = [start, *bends, finish]
        progress = cumulative_geometry(points)
        routes.append(Route(name, points, [distance * m / progress[-1] for m in progress],
                            [duration * m / progress[-1] for m in progress]))
    samples = sample_routes(routes, interval, region)
    departure = now.replace(second=0, microsecond=0) + timedelta(minutes=30)
    if live_forecast:
        points = list(dict.fromkeys((lat, lon) for stops in samples for _, lat, lon, _ in stops))
        weather = live_forecast(points, 3)
    else:
        weather = simulated_weather(samples, now, india)
    return make_plan({"name": origin, "lat": start[0], "lon": start[1]},
                     {"name": destination, "lat": finish[0], "lon": finish[1]},
                     departure, load, interval, routes, samples, weather, now, demo=True, region=region)


def simulated_weather(samples, now, india):
    base = forecast_hour(now.timestamp())
    weather = {}
    for stops in samples:
        for _, lat, lon, _ in stops:
            weather[lat, lon] = {}
            for hour in range(49):
                if india:
                    center = 73.31 + .11 * sin(hour / 8)
                    storm = exp(-((lon - center) / .19) ** 2 - ((lat - 18.84) / .16) ** 2)
                    wind = 12 + 32 * storm + 2 * sin(hour / 3 + lon)
                    rain, snow = .02 + .96 * storm, 0
                else:
                    center = -106.7 + .7 * sin(hour / 8)
                    storm = exp(-((lon - center) / .85) ** 2 - ((lat - 39.9) / .36) ** 2)
                    wind = 17 + 33 * storm + 2 * sin(hour / 3 + lon)
                    rain, snow = .015 + .52 * storm, .08 + 2.4 * storm
                weather[lat, lon][base + hour * HOUR] = (wind, rain, snow)
    return weather
