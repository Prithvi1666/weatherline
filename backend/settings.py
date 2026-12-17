import os
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

BASE_DIR = Path(__file__).resolve().parent.parent
DEBUG = os.getenv("DJANGO_DEBUG", "1") == "1"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY") or ("local-development-key" if DEBUG else "")
ALLOWED_HOSTS = [
    host.strip() for host in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if host.strip()
]
if render_host := os.getenv("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(render_host)
vercel_deployment = os.getenv("VERCEL_URL")
vercel_production = os.getenv("VERCEL_PROJECT_PRODUCTION_URL")
ALLOWED_HOSTS.extend(host for host in (vercel_deployment, vercel_production) if host)

ROOT_URLCONF = "backend.urls"
WSGI_APPLICATION = "backend.wsgi.application"
INSTALLED_APPS = ["django.contrib.sessions", "backend"]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
]
if render_host or os.getenv("VERCEL") == "1":
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_CONTENT_TYPE_NOSNIFF = True
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "").split(",")
    if origin.strip()
]
CSRF_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_AGE = 60 * 60 * 24 * 90
USE_BLOB_ARCHIVE = bool(os.getenv("BLOB_READ_WRITE_TOKEN")) and not os.getenv("DATABASE_URL")
if USE_BLOB_ARCHIVE:
    SESSION_ENGINE = "django.contrib.sessions.backends.signed_cookies"
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"
WHITENOISE_ROOT = FRONTEND_DIST
DATA_UPLOAD_MAX_MEMORY_SIZE = 8192
USE_TZ = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

DATABASES = {"default": {
    "ENGINE": "django.db.backends.sqlite3",
    "NAME": os.getenv("DATABASE_PATH", BASE_DIR / "weatherline.sqlite3"),
}}
if database_url := os.getenv("DATABASE_URL"):
    connection = urlsplit(database_url)
    if connection.scheme not in ("postgres", "postgresql"):
        raise ValueError("DATABASE_URL must use PostgreSQL.")
    DATABASES["default"] = {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": unquote(connection.path.removeprefix("/")),
        "USER": unquote(connection.username or ""),
        "PASSWORD": unquote(connection.password or ""),
        "HOST": connection.hostname,
        "PORT": connection.port or 5432,
        "OPTIONS": {key: items[-1] for key, items in parse_qs(connection.query).items()},
    }
