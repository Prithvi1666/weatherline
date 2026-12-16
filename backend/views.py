import json
from datetime import datetime, timedelta, timezone
from math import isfinite

from django.conf import settings
from django.http import FileResponse, HttpResponse, JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .demo import example
from .planning import make_plan, sample_routes
from .providers import ProviderError, forecast, geocode, truck_routes

INTERVALS = (10, 25, 50)


@require_GET
@ensure_csrf_cookie
def index(request):
    document = settings.FRONTEND_DIST / "index.html"
    if not document.is_file():
        return HttpResponse("Start the Vite dev server or build the frontend. See README.md.", status=503)
    return FileResponse(document.open("rb"), content_type="text/html; charset=utf-8")


@require_GET
@ensure_csrf_cookie
def health(request):
    return JsonResponse({"status": "ok"})


@require_GET
@ensure_csrf_cookie
def demo(request):
    try:
        interval = int(request.GET.get("interval", 25))
        load = float(request.GET.get("load", 36000))
        validate_options(interval, load)
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)
    return JsonResponse(example(datetime.now(timezone.utc), interval, load))


def validate_options(interval, load):
    if type(interval) is not int or interval not in INTERVALS:
        raise ValueError("Choose a checkpoint interval of 10, 25, or 50 miles.")
    if type(load) not in (int, float) or not 0 <= load <= 200_000 or not isfinite(load):
        raise ValueError("Enter a load weight between 0 and 200,000 lb.")


def parse_trip(request, now):
    if request.content_type != "application/json":
        raise ValueError("Send the trip as JSON.")
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeError) as exc:
        raise ValueError("Send a valid JSON trip.") from exc
    if not isinstance(data, dict):
        raise ValueError("Send a JSON object with trip details.")
    places = [data.get("origin"), data.get("destination")]
    if any(not isinstance(place, str) or not 2 <= len(place.strip()) <= 120 for place in places):
        raise ValueError("Enter both an origin and a destination.")
    origin, destination = (place.strip() for place in places)
    if origin.casefold() == destination.casefold():
        raise ValueError("Origin and destination must differ.")
    load, interval = data.get("load"), data.get("interval")
    validate_options(interval, load)
    try:
        departure = datetime.fromisoformat(data["departure"])
        if departure.tzinfo is None:
            raise ValueError()
        departure = departure.astimezone(timezone.utc)
    except (ValueError, TypeError, KeyError, OverflowError) as exc:
        raise ValueError("Send a departure date and time with a timezone.") from exc
    if not now - timedelta(minutes=2) <= departure <= now + timedelta(days=7):
        raise ValueError("Choose a departure between now and seven days from now.")
    return origin, destination, departure, load, interval


@require_POST
def plan(request):
    now = datetime.now(timezone.utc)
    try:
        origin, destination, departure, load, interval = parse_trip(request, now)
        origin, destination = geocode(origin), geocode(destination)
        if (origin["lat"], origin["lon"]) == (destination["lat"], destination["lon"]):
            raise ValueError("Both locations resolve to the same point.")
        routes = truck_routes(origin, destination)
        latest = departure + timedelta(seconds=max(route.duration for route in routes))
        days = max(3, (latest.date() - now.date()).days + 1)
        if days > 16:
            raise ValueError("The trip extends beyond the available forecast window.")
        if sum(route.distance / interval + 2 for route in routes) > 460:
            raise ValueError("This trip has too many checkpoints. Choose a wider interval or plan a shorter leg.")
        samples = sample_routes(routes, interval)
        points = list(dict.fromkeys((lat, lon) for stops in samples for _, lat, lon, _ in stops))
        weather = forecast(points, days)
        return JsonResponse(make_plan(origin, destination, departure, load, interval, routes, samples, weather, now))
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)
    except ProviderError as exc:
        return JsonResponse({"error": str(exc)}, status=502)
