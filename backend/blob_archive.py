import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from uuid import UUID

from vercel.blob import BlobNotFoundError
from vercel.blob.sync import delete_blob, get_blob, head_blob, put_blob, query_blobs

from .models import Trip


def prefix(owner):
    return f"weatherline/trips/{owner}/"


def save(trip):
    path = f"{prefix(trip.owner)}{trip.id}.json"
    put_blob(path, json.dumps(trip.detail()).encode(), access="private", content_type="application/json")


def read(path):
    try:
        snapshot = json.loads(get_blob(path, access="private").body)
    except BlobNotFoundError:
        return None
    return Trip(
        id=UUID(snapshot.pop("id")), created_at=datetime.fromisoformat(snapshot.pop("createdAt")),
        origin=snapshot["origin"]["name"], destination=snapshot["destination"]["name"],
        mode=snapshot["mode"], snapshot=snapshot,
    )


def detail(owner, trip_id, remove=False):
    if not owner:
        return None
    path = f"{prefix(owner)}{trip_id}.json"
    # The catalog reflects deletes before cached object downloads expire.
    try:
        head_blob(path)
    except BlobNotFoundError:
        return None
    trip = read(path)
    if trip is not None and remove:
        delete_blob(path)
    return trip


def search(owner, region, terms, mode):
    if not owner:
        return 0, []
    paths = [blob.pathname for blob in query_blobs(prefix=prefix(owner))]
    with ThreadPoolExecutor(max_workers=8) as executor:
        trips = [trip for trip in executor.map(read, paths) if trip is not None]
    regional_trips = [trip for trip in trips if not region or trip.snapshot.get("region", "us") == region]
    matching = [
        trip for trip in regional_trips
        if (mode not in ("demo", "live") or trip.mode == mode)
        and all(term.casefold() in trip.origin.casefold() or term.casefold() in trip.destination.casefold()
                for term in terms)
    ]
    return len(regional_trips), sorted(matching, key=lambda trip: (trip.created_at, trip.id), reverse=True)
