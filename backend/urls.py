from django.urls import path

from . import views

urlpatterns = [
    path("", views.index),
    path("api/health/", views.health),
    path("api/demo/", views.demo),
    path("api/plan/", views.plan),
]
