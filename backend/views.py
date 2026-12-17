import json
from datetime import datetime, timedelta, timezone
from functools import wraps
from math import isfinite
from uuid import uuid4

from vercel.blob import BlobError

from django.conf import settings
from django.core import signing
from django.core.paginator import Paginator
from django.db.models import Q
from django.http import FileResponse, HttpResponse, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from .demo import example
from . import blob_archive
from .models import Trip
from .planning import make_plan, sample_routes
from .providers import ProviderError, forecast, geocode, truck_routes
from .regions import INTERVALS, interval_miles, validate_region
from .risk import LEVELS, LOAD_LIMITS, RAIN_LIMITS, SNOW_LIMITS, WIND_LIMITS, classify

DEMO_SALT = "weatherline.demo"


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
        region = validate_region(request.GET.get("region", "us"))
        interval = int(request.GET.get("interval", INTERVALS[region][1]))
        load = float(request.GET.get("load", 35273.96 if region == "in" else 36000))
        validate_options(interval, load, region)
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)
    now = datetime.now(timezone.utc)
    if request.GET.get("weather") == "live":
        snapshot = example(now, interval, load, region, live_forecast=forecast)
        if all(all(risk == "Unknown" for risk in point["risks"]) for point in snapshot["corridor"]):
            return JsonResponse({"error": "Live weather is unavailable for this example corridor right now."}, status=502)
        return JsonResponse({**snapshot, "weatherSource": "live"})
    snapshot = example(now, interval, load, region)
    snapshot["demoToken"] = signing.dumps((now.isoformat(), interval, load, region), salt=DEMO_SALT)
    return JsonResponse(snapshot)


def validate_options(interval, load, region):
    if type(interval) is not int or interval not in INTERVALS[region]:
        raise ValueError("Choose 15, 40, or 80 km checkpoint spacing." if region == "in"
                         else "Choose a checkpoint interval of 10, 25, or 50 miles.")
    if type(load) not in (int, float) or not 0 <= load <= 200_000 or not isfinite(load):
        raise ValueError("Enter a load weight between 0 and 200,000 lb.")


def read_json(request):
    if request.content_type != "application/json":
        raise ValueError("Send the request as JSON.")
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeError) as exc:
        raise ValueError("Send valid JSON.") from exc
    if not isinstance(data, dict):
        raise ValueError("Send a JSON object.")
    return data


@ensure_csrf_cookie
@require_http_methods(["GET", "POST"])
def risk_guide(request):
    if request.method == "GET":
        return JsonResponse({
            "levels": LEVELS,
            "limits": {"wind": WIND_LIMITS, "rain": RAIN_LIMITS, "snow": SNOW_LIMITS},
            "loadRules": [
                {"start": WIND_LIMITS[level - 1], "end": WIND_LIMITS[level],
                 "pounds": pounds, "risk": LEVELS[raised]}
                for level, pounds, raised in LOAD_LIMITS
            ],
        })
    try:
        data = read_json(request)
        values = [data.get(key) for key in ("wind", "rain", "snow", "load")]
        if any(type(value) not in (int, float) or not 0 <= value <= limit
               for value, limit in zip(values, (400, 100, 100, 200_000), strict=True)):
            raise ValueError("Enter valid, nonnegative weather readings and cargo weight.")
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)
    wind, rain, snow, load = values
    return JsonResponse({
        "risk": classify(wind, rain, snow, load),
        "windOnly": classify(wind, 0, 0, load),
        "unloadedWind": classify(wind, 0, 0, 0),
        "rainOnly": classify(0, rain, 0, 0),
        "snowOnly": classify(0, 0, snow, 0),
    })


def parse_trip(data, now, region):
    places = [data.get("origin"), data.get("destination")]
    if any(not isinstance(place, str) or not 2 <= len(place.strip()) <= 120 for place in places):
        raise ValueError("Enter both an origin and a destination.")
    origin, destination = (place.strip() for place in places)
    if origin.casefold() == destination.casefold():
        raise ValueError("Origin and destination must differ.")
    load, interval = data.get("load"), data.get("interval")
    validate_options(interval, load, region)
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


def save_trip(request, snapshot):
    owner = request.session.get("trip_owner")
    if owner is None:
        owner = request.session["trip_owner"] = str(uuid4())
    trip = Trip(
        owner=owner, origin=snapshot["origin"]["name"], destination=snapshot["destination"]["name"],
        mode=snapshot["mode"], snapshot=snapshot,
    )
    if settings.USE_BLOB_ARCHIVE:
        trip.created_at = datetime.now(timezone.utc)
        blob_archive.save(trip)
    else:
        trip.save()
    return trip


def owned_trips(request):
    owner = request.session.get("trip_owner")
    return Trip.objects.filter(owner=owner) if owner else Trip.objects.none()


def handle_archive_error(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        try:
            return view(*args, **kwargs)
        except BlobError:
            return JsonResponse({"error": "Trip storage is temporarily unavailable. Try again shortly."}, status=503)
    return wrapped


@never_cache
@ensure_csrf_cookie
@require_http_methods(["GET", "POST"])
@handle_archive_error
def trips(request):
    if request.method == "POST":
        try:
            data = read_json(request)
            token = data.get("demoToken")
            if not isinstance(token, str):
                raise ValueError("Load the example again before saving it.")
            token_data = signing.loads(token, salt=DEMO_SALT, max_age=86400)
            built, interval, load, region = token_data if len(token_data) == 4 else (*token_data, "us")
        except signing.BadSignature:
            return JsonResponse({"error": "Load the example again before saving it."}, status=400)
        except ValueError as exc:
            return JsonResponse({"error": str(exc)}, status=400)
        snapshot = example(datetime.fromisoformat(built), interval, load, region)
        return JsonResponse(save_trip(request, snapshot).detail(), status=201)

    region = request.GET.get("region")
    if region is not None:
        try:
            validate_region(region)
        except ValueError as exc:
            return JsonResponse({"error": str(exc)}, status=400)
    terms = request.GET.get("q", "").strip()[:120].split()
    mode = request.GET.get("mode")
    if settings.USE_BLOB_ARCHIVE:
        total, records = blob_archive.search(request.session.get("trip_owner"), region, terms, mode)
    else:
        total, records = search_database_trips(request, region, terms, mode)
    page = Paginator(records, 10).get_page(request.GET.get("page", 1))
    return JsonResponse({
        "trips": [trip.summary() for trip in page.object_list],
        "total": total, "matches": page.paginator.count,
        "page": page.number, "pages": page.paginator.num_pages,
    })


def search_database_trips(request, region, terms, mode):
    records = owned_trips(request)
    if region is not None:
        matching = Q(snapshot__region=region)
        if region == "us":
            matching |= Q(snapshot__region__isnull=True)
        records = records.filter(matching)
    total = records.count()
    for term in terms:
        records = records.filter(Q(origin__icontains=term) | Q(destination__icontains=term))
    if mode in ("demo", "live"):
        records = records.filter(mode=mode)
    return total, records


@never_cache
@require_http_methods(["GET", "DELETE"])
@handle_archive_error
def trip_detail(request, trip_id):
    remove = request.method == "DELETE"
    if settings.USE_BLOB_ARCHIVE:
        trip = blob_archive.detail(request.session.get("trip_owner"), trip_id, remove=remove)
    else:
        trip = owned_trips(request).filter(id=trip_id).first()
        if trip is not None and remove:
            trip.delete()
    if trip is None:
        return JsonResponse({"error": "This trip isn't in this browser's archive."}, status=404)
    if remove:
        return HttpResponse(status=204)
    return JsonResponse(trip.detail())


@require_POST
@never_cache
@handle_archive_error
def plan(request):
    now = datetime.now(timezone.utc)
    try:
        data = read_json(request)
        region = validate_region(data.get("region", "us"))
        origin, destination, departure, load, interval = parse_trip(data, now, region)
        country_code = data["region"].upper() if "region" in data else None
        origin, destination = geocode(origin, country_code), geocode(destination, country_code)
        if (origin["lat"], origin["lon"]) == (destination["lat"], destination["lon"]):
            raise ValueError("Both locations resolve to the same point.")
        routes = truck_routes(origin, destination, region)
        latest = departure + timedelta(seconds=max(route.duration for route in routes))
        days = max(3, (latest.date() - now.date()).days + 1)
        if days > 16:
            raise ValueError("The trip extends beyond the available forecast window.")
        if sum(route.distance / interval_miles(interval, region) + 2 for route in routes) > 460:
            raise ValueError("This trip has too many checkpoints. Choose a wider interval or plan a shorter leg.")
        samples = sample_routes(routes, interval, region)
        points = list(dict.fromkeys((lat, lon) for stops in samples for _, lat, lon, _ in stops))
        weather = forecast(points, days)
        snapshot = make_plan(origin, destination, departure, load, interval, routes, samples, weather, now, region=region)
        return JsonResponse(save_trip(request, snapshot).detail())
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)
    except ProviderError as exc:
        return JsonResponse({"error": str(exc)}, status=502)
