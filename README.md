# Weatherline

Weatherline is a full-stack route planner that helps truck drivers compare time on the road with forecast risk. It scores wind, rain, and snow at estimated checkpoint arrival times, applies load-dependent wind thresholds, and visualizes the next 48 hours along each corridor.

**Switch the map region.** Select **India** or **US** in the navigation. India opens a country-wide map and a Mumbai–Pune example. Use **Fit routes on map** to inspect its three corridors and **Show India map** to return to the country view. The region stays selected as you move between pages.

India uses kilometres, kilograms, metric weather readings, and Indian Standard Time, with checkpoint spacing of 15, 40, or 80 km. The US workspace keeps the Colorado example and 10, 25, or 50 mi spacing. Saved trips are filtered by region. The original assessment's risk thresholds apply in both regions.

**Try the region’s example.** Compare the three routes and move the forecast slider. Open a checkpoint to see the simulated weather at that truck's ETA. In India, **Load live weather** on Weather Outlook fetches current forecasts for the example corridors. The example road shapes remain illustrative.

![Weatherline overview with a mountain road and the entry to route planning](docs/overview.webp)

[See the India map with the Mumbai–Pune example](docs/india-map.webp).

<details>
<summary>See the planner, weather outlook, risk guide, and trip archive</summary>

![The route planner with trip inputs, a weather map, and route comparison](docs/planner.webp)

![The weather outlook with hourly risk bars and checkpoint measurements](docs/outlook.webp)

![The risk guide with weather thresholds and an evaluated cargo scenario](docs/risk-guide.webp)

![The trip archive with city search and a saved plan](docs/archive.webp)

</details>

| Page | Workflow |
| --- | --- |
| `/` Overview | Start planning or resume the latest saved trip. |
| `/planner/` Route planner | Plan, inspect, compare, and save a trip. |
| `/outlook/` Weather outlook | Explore 48 hours of wind, rain, snow, and checkpoint risk on a selected route. |
| `/trips/` Trip archive | Search and filter saved trips, reopen a snapshot, or remove a record. |
| `/risk-guide/` Risk guide | Read the thresholds and test the effect of changing cargo and weather inputs. |

| Component | Technology |
| --- | --- |
| Dashboard | React, Vite, Leaflet, MapLibre, OpenFreeMap |
| Planning API | Django, Valhalla, Open-Meteo |
| Persistence | Django ORM, SQLite locally, PostgreSQL supported |
| Delivery | Docker, Render Blueprint, GitHub Actions |

The map keeps routes, checkpoint popups, and the heatmap interactive if the street basemap is unavailable. A bundled geographic layer provides context without requesting online map tiles.

## Run locally

Install Python 3.11–3.13 and Node.js 20.19+ or 22.12+. Run these commands from the project root in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Push-Location frontend
npm.cmd ci
npm.cmd run build
Pop-Location
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). During frontend development, run `npm.cmd run dev` from `frontend` in a second terminal and use the URL Vite prints. Django serves the API in both setups.

From the project root, run `.\.venv\Scripts\python.exe manage.py test backend` to verify the scoring, checkpoint timing, and API.

Enter a city and region, postal code, or latitude and longitude for each endpoint. Departure and displayed ETAs use your browser's timezone. **Find routes** requests live data. **Load example trip** restores the simulated demonstration.

## Routing and risk

- Valhalla uses **truck** costing and requests two alternatives alongside the primary path. If needed, the app asks Valhalla to try other nearby corridors and caps detours at 1.7 times the primary distance. The UI reports the actual count when the provider can only find one or two distinct options. Routing uses Valhalla's default truck dimensions and gross weight; the entered cargo weight is used for the assignment's weather rules.
- The backend samples the actual road polyline at 10, 25, or 50 miles, including both endpoints. It interpolates elapsed time from Valhalla maneuver times and uses each checkpoint's UTC forecast hour. Forecast requests batch all locations across routes.
- The route map shows risk at each checkpoint's ETA. The heatmap uses the same sampling points but evaluates them at a single selected hour from the current forecast hour through +48 hours. It visualizes the sampled corridor and its nearby area.
- Weather Outlook shows that same 48-hour snapshot for a selected route. Its columns represent the distribution of risk across the route checkpoints. The readings below use the selected forecast hour. Older archived plans still show risk where they predate saved hourly readings.
- Each interval is assigned the higher risk of its endpoints. If an endpoint has missing data, the interval is marked Unknown unless a No Travel reading is already confirmed. Average risk weights each severity (0–4) by distance.
- Eligible routes are ranked by fewest Severe miles, then fewest High miles, then lowest average risk, then shortest drive time. Any No Travel or Unknown mileage makes a route ineligible.

| Weather | Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- | --- |
| Wind (mph) | <25 | 25 to <35 | 35 to <45 | 45 to <55 | ≥55 |
| Rain (in/hr) | <0.10 | 0.10 to <0.25 | 0.25 to <0.50 | 0.50 to 1.00 | >1.00 |
| Snow (in/hr) | <0.5 | 0.5 to <1.0 | 1.0 to <2.0 | 2.0 to 3.0 | >3.0 |

Rain includes showers. At overlapping rain and snow thresholds, the higher risk applies. Wind from 45 to <55 mph is No Travel for cargo over 30,000 lb. Wind from 35 to <45 mph is Severe for cargo over 40,000 lb. Winds of 55 mph or higher are No Travel at any weight.

Planning supports departures up to seven days ahead, trip arrivals within the provider's 16-day forecast range, and approximately 460 total checkpoints per request. If a trip exceeds that sampling limit, use wider spacing or plan a shorter leg.

## API and providers

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health/` | GET | Service health and CSRF cookie |
| `/api/demo/?region=in&interval=40` | GET | Region-specific example. Add `weather=live` to use current forecast data along the example corridors. |
| `/api/plan/` | POST | Live route planning and forecasts |
| `/api/risk/` | GET, POST | Read risk thresholds or score a weather and cargo scenario |
| `/api/trips/` | GET | Search and paginate the current browser's saved trips |
| `/api/trips/` | POST | Save a simulated snapshot using its signed demo token |
| `/api/trips/<id>/` | GET, DELETE | Reopen or remove a saved snapshot from the current browser's archive |

The POST takes a JSON object with `origin`, `destination`, `departure` (ISO 8601 with offset), `load` (pounds), and `interval` (10, 25, or 50). Send the CSRF cookie value as `X-CSRFToken` for session-origin requests.

The street basemap uses OpenFreeMap vector tiles derived from OpenStreetMap. The local geographic fallback uses Natural Earth and U.S. Census boundaries through World Atlas and U.S. Atlas. [OpenFreeMap](https://openfreemap.org/) · [World Atlas](https://github.com/topojson/world-atlas) · [U.S. Atlas](https://github.com/topojson/us-atlas)

US truck routing uses Simple Routing’s Valhalla endpoint. Configure it with `VALHALLA_URL` and `VALHALLA_API_KEY`. India uses a separate worldwide Valhalla endpoint configured by `VALHALLA_INDIA_URL` and, if required, `VALHALLA_INDIA_API_KEY`. It defaults to the FOSSGIS demo. During local testing that endpoint presented an expired TLS certificate. The planner reports the outage without switching to unverified car routes. The India map, example trip, and live weather over the example remain available. Set `VALHALLA_CLIENT_ID` as appropriate for the chosen server. [Simple Routing Valhalla](https://www.simplerouting.io/hosted-valhalla/) · [FOSSGIS worldwide demo usage policy](https://valhalla.github.io/valhalla/start/introduction/)

Open-Meteo provides forecast and GeoNames location search. Configure `FORECAST_URL` and `GEOCODING_URL` for alternate compatible endpoints. The public weather endpoint is intended for non-commercial usage. [Forecast API](https://open-meteo.com/en/docs) · [Geocoding API](https://open-meteo.com/en/docs/geocoding-api)

## Deploy

Push the repository to GitHub and connect it to a Render Blueprint. The included `render.yaml` creates a Docker web service, configures the health endpoint, and generates a Django secret. The container applies migrations and serves the bundled React UI and Django API. It defaults to SQLite. On a host with an ephemeral filesystem, set `DATABASE_URL` to a persistent PostgreSQL database or mount persistent storage and adjust `DATABASE_PATH` so the archive survives restarts.

For another Docker host, set `DJANGO_SECRET_KEY` and set `DJANGO_ALLOWED_HOSTS` to the deployment hostname. The container listens on `PORT` (default 8000).

### Vercel

Use the repository root for the Django project and `frontend` for the Vite project. The Vite project proxies `/api/` to the Django production URL configured in `frontend/vercel.json`. Update that URL when deploying a separate instance. On the Django project, set `DJANGO_DEBUG=0`, `DJANGO_SECRET_KEY`, and `DJANGO_CSRF_TRUSTED_ORIGINS` to the frontend origin. Connect a private Vercel Blob store to the Django project to persist trip snapshots. The deployment uses signed Django session cookies to keep each browser's archive separate when Blob storage is enabled. An explicitly configured `DATABASE_URL` takes precedence over Blob storage.

## Walkthrough

Use the [English narration script](docs/walkthrough.md) to demonstrate the complete workflow, including original forecast snapshots and a live plan.
