"""
FORGE — Health URL Configuration
"""
from django.urls import path

from . import views

app_name = "health"

urlpatterns = [
    path("", views.HealthCheckView.as_view(), name="health-check"),
]
