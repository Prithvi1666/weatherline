from uuid import uuid4

from django.db import models


class Trip(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    owner = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True)
    origin = models.CharField(max_length=250)
    destination = models.CharField(max_length=250)
    mode = models.CharField(max_length=4, choices=[("live", "Live"), ("demo", "Example")])
    snapshot = models.JSONField()

    class Meta:
        ordering = ("-created_at", "-id")
        indexes = [models.Index(fields=("owner", "-created_at"))]

    def summary(self):
        recommended = self.snapshot["recommended"]
        best = next((route for route in self.snapshot["routes"] if route["id"] == recommended), None)
        return {
            "id": str(self.id),
            "origin": self.origin,
            "destination": self.destination,
            "mode": self.mode,
            "region": self.snapshot.get("region", "us"),
            "departure": self.snapshot["departure"],
            "createdAt": self.created_at.isoformat(),
            "routeCount": len(self.snapshot["routes"]),
            "recommendation": {
                key: best[key] for key in ("id", "label", "distance", "duration", "peak")
            } if best else None,
        }

    def detail(self):
        return {**self.snapshot, "id": str(self.id), "createdAt": self.created_at.isoformat()}
