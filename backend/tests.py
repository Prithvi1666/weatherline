from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from django.test import Client, SimpleTestCase, TestCase

from .demo import DENVER, JUNCTION
from .geometry import Route
from .risk import classify, recommend, summarize


class RiskTests(SimpleTestCase):
    def test_weather_thresholds_and_strict_weight_limits(self):
        cases = (
            ((24.99, 0, 0, 0), "Low"),
            ((25, 0, 0, 0), "Moderate"),
            ((35, 0, 0, 40_000), "High"),
            ((35, 0, 0, 40_001), "Severe"),
            ((45, 0, 0, 30_000), "Severe"),
            ((45, 0, 0, 30_001), "No Travel"),
            ((55, 0, 0, 0), "No Travel"),
            ((0, .25, 0, 0), "High"),
            ((0, 1, 0, 0), "Severe"),
            ((0, 1.01, 0, 0), "No Travel"),
            ((0, 0, 1, 0), "High"),
            ((0, 0, 3, 0), "Severe"),
            ((0, 0, 3.01, 0), "No Travel"),
            ((25, None, 0, 0), "Unknown"),
            ((55, None, 0, 0), "No Travel"),
        )
        for inputs, expected in cases:
            with self.subTest(inputs=inputs):
                self.assertEqual(classify(*inputs), expected)

    def test_segment_risk_and_ranking_order(self):
        def candidate(index, levels, duration):
            checkpoints = [{"mile": mile * 10, "risk": level} for mile, level in enumerate(levels)]
            return {"id": index, "duration": duration, **summarize(checkpoints, 30)}

        severe = candidate(1, ["Severe", "Low", "Low", "Low"], 10)
        high = candidate(2, ["High", "High", "Low", "Low"], 20)
        moderate = candidate(3, ["Moderate", "Low", "Low", "Low"], 40)
        blocked = candidate(4, ["Low", "Low", "Low", "No Travel"], 5)
        unknown = candidate(5, ["Low", "Low", "Low", "Unknown"], 5)
        self.assertEqual(high["mileage"]["High"], 20)
        self.assertEqual(moderate["average"], 1 / 3)
        self.assertEqual(recommend([severe, high, moderate, blocked, unknown]), 3)
        self.assertEqual(recommend([severe, high]), 2)
        self.assertIsNone(recommend([blocked, unknown]))


class PlannerTests(TestCase):
    def test_india_demo_uses_metric_spacing_and_separate_archive(self):
        response = self.client.get("/api/demo/", {"region": "in", "interval": 40})
        self.assertEqual(response.status_code, 200)
        demo = response.json()
        self.assertEqual(demo["region"], "in")
        self.assertEqual(demo["origin"]["name"], "Mumbai, Maharashtra")
        self.assertEqual(demo["destination"]["name"], "Pune, Maharashtra")
        self.assertEqual(len(demo["routes"]), 3)
        self.assertAlmostEqual(demo["routes"][0]["checkpoints"][1]["mile"] * 1.609344, 40)
        self.assertEqual(demo["routes"][0]["checkpoints"][0]["snow"], 0)
        with patch("backend.views.forecast") as forecast:
            forecast.side_effect = lambda points, days: {point: {} for point in points}
            offline = self.client.get("/api/demo/", {"region": "in", "weather": "live"})
            self.assertEqual(offline.status_code, 502)
            current_hour = int(datetime.now(timezone.utc).timestamp() // 3600) * 3600
            forecast.side_effect = lambda points, days: {point: {current_hour: (18, .25, 0)} for point in points}
            live = self.client.get("/api/demo/", {"region": "in", "weather": "live"})
            self.assertEqual(live.status_code, 200)
            self.assertEqual(live.json()["mode"], "demo")
            self.assertEqual(live.json()["weatherSource"], "live")
            self.assertNotIn("demoToken", live.json())
        saved = self.client.post("/api/trips/", {"demoToken": demo["demoToken"]}, content_type="application/json")
        self.assertEqual(saved.status_code, 201)
        self.assertEqual(saved.json()["region"], "in")
        self.assertEqual(self.client.get("/api/trips/", {"region": "us"}).json()["total"], 0)
        self.assertEqual(self.client.get("/api/trips/", {"region": "in"}).json()["total"], 1)
        self.assertEqual(self.client.get("/api/demo/", {"region": "in", "interval": 25}).status_code, 400)

    def test_demo_all_spacing_options_and_hourly_data(self):
        for spacing in (10, 25, 50):
            response = self.client.get("/api/demo/", {"interval": spacing})
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertEqual(data["mode"], "demo")
            self.assertEqual(len(data["routes"]), 3)
            self.assertTrue(all(len(point["risks"]) == 49 for point in data["corridor"]))
            self.assertTrue(all(len(point["weather"]) == 49 for point in data["corridor"]))
            for route in data["routes"]:
                stops = route["checkpoints"]
                self.assertEqual(stops[0]["mile"], 0)
                self.assertEqual(stops[-1]["mile"], route["distance"])
                self.assertLessEqual(stops[-1]["mile"] - stops[-2]["mile"], spacing)
                self.assertAlmostEqual(sum(route["mileage"].values()), route["distance"])

    def test_post_uses_checkpoint_eta_and_blocks_incomplete_coverage(self):
        client = Client(enforce_csrf_checks=True)
        csrf = client.get("/api/demo/").cookies["csrftoken"].value
        departure = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
        route = Route("Test road", [DENVER, JUNCTION], [0, 25.2], [0, 7200])
        weather = {DENVER: {int(departure.timestamp()): (12, 0, 0)}}
        with patch("backend.views.truck_routes", return_value=[route]), patch("backend.views.forecast", return_value=weather):
            response = client.post("/api/plan/", {
                "origin": "39.7392,-104.9903", "destination": "39.0639,-108.5506",
                "departure": departure.isoformat(), "load": 32000, "interval": 25,
            }, content_type="application/json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        checkpoints = data["routes"][0]["checkpoints"]
        self.assertEqual([stop["mile"] for stop in checkpoints], [0, 25, 25.2])
        self.assertEqual(checkpoints[0]["risk"], "Low")
        self.assertEqual(checkpoints[-1]["eta"], (departure + timedelta(hours=2)).isoformat())
        self.assertIsNone(data["recommended"])
        self.assertEqual(data["routes"][0]["mileage"]["Unknown"], 25.2)
        self.assertEqual(client.get("/api/trips/").json()["trips"][0]["id"], data["id"])

    def test_archive_is_private_to_session_and_supports_search_and_delete(self):
        client = Client(enforce_csrf_checks=True)
        demo = client.get("/api/demo/", {"interval": 50, "load": 40001})
        token = demo.cookies["csrftoken"].value
        headers = {"HTTP_X_CSRFTOKEN": token}
        saved = client.post("/api/trips/", {"demoToken": demo.json()["demoToken"]}, content_type="application/json", **headers)
        self.assertEqual(saved.status_code, 201)
        data = saved.json()
        self.assertEqual(data["forecastStart"], demo.json()["forecastStart"])
        self.assertEqual(data["routes"], demo.json()["routes"])
        address = f'/api/trips/{data["id"]}/'
        self.assertEqual(client.get(address).json(), data)
        self.assertEqual(client.get("/api/trips/", {"q": "Denver Junction", "mode": "demo"}).json()["matches"], 1)
        self.assertEqual(client.get("/api/trips/", {"mode": "live"}).json()["matches"], 0)
        self.assertEqual(self.client.get(address).status_code, 404)
        self.assertEqual(self.client.get("/api/trips/").json()["total"], 0)
        self.assertEqual(client.delete(address).status_code, 403)
        self.assertEqual(client.delete(address, **headers).status_code, 204)
        self.assertEqual(client.get(address).status_code, 404)

    def test_risk_guide_uses_cargo_thresholds_and_validates_readings(self):
        client = Client(enforce_csrf_checks=True)
        rules = client.get("/api/risk/")
        token = rules.cookies["csrftoken"].value
        self.assertEqual(rules.json()["limits"]["wind"], [25, 35, 45, 55])
        self.assertEqual(rules.json()["loadRules"][0], {"start": 45, "end": 55, "pounds": 30000, "risk": "No Travel"})
        payload = {"wind": 46, "rain": 0, "snow": 0, "load": 36000}
        result = client.post("/api/risk/", payload, content_type="application/json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(result.json()["risk"], "No Travel")
        self.assertEqual(result.json()["unloadedWind"], "Severe")
        invalid = client.post("/api/risk/", payload | {"wind": -1}, content_type="application/json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(invalid.status_code, 400)
