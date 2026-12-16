from django.urls import path

from . import views

urlpatterns = [
    path("", views.index),
    path("planner/", views.index),
    path("outlook/", views.index),
    path("trips/", views.index),
    path("risk-guide/", views.index),
    path("api/health/", views.health),
    path("api/demo/", views.demo),
    path("api/plan/", views.plan),
    path("api/risk/", views.risk_guide),
    path("api/trips/", views.trips),
    path("api/trips/<uuid:trip_id>/", views.trip_detail),
]
