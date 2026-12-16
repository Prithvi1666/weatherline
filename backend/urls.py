from django.urls import path

from . import views

urlpatterns = [
    path("", views.index),
    path("planner/", views.index),
    path("trips/", views.index),
    path("api/health/", views.health),
    path("api/demo/", views.demo),
    path("api/plan/", views.plan),
    path("api/trips/", views.trips),
    path("api/trips/<uuid:trip_id>/", views.trip_detail),
]
