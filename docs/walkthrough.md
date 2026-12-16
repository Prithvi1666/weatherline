# Weatherline walkthrough

Use the Colorado example for a repeatable walkthrough. Leave live routing until the end so a provider outage does not interrupt the main demonstration. The example weather is simulated.

## Overview

Weatherline tracks road weather for truck trips. The project has five pages. Overview introduces the workflow, Planner compares alternative routes, Weather Outlook shows how conditions change by hour, Trip Archive preserves finished plans, and the Risk Guide explains the scoring. I can open the planner from the home page or jump straight to the sample corridor forecast.

## Plan a trip

In the route planner, I can enter the origin, destination, departure in my local time, and cargo weight. The app supports ten, twenty-five, or fifty mile checkpoint spacing. The Colorado example gives me three routes for the same trip. I can see the paths on the map, move the forecast slider, or select a checkpoint to inspect its weather and estimated arrival.

## Explain the recommendation

This comparison shows travel time and distance, along with peak risk and the miles in each risk category. Weatherline ranks by Severe miles, then High miles, then average risk and drive time. A longer option can be recommended when it avoids higher risk. The checkpoint table shows exactly which estimated arrival and weather readings fed the comparison.

## Track weather over time

Weather Outlook answers a different question. I choose one route and move through the next forty-eight forecast hours. Each column shows the share of checkpoints in each risk category. Below the chart I can see the highest wind, rain, and snowfall at that hour, then inspect individual checkpoint readings. The planner’s recommendation still uses each checkpoint’s truck arrival time.

## Test the risk rules

The Risk Guide shows the weather bands and the cargo exceptions. I can load the heavy cargo scenario to test forty-six mile-an-hour wind. The same weather is Severe without cargo. Above thirty thousand pounds, Django classifies it as No Travel. The calculator runs the same backend rules as the route planner, so I can demonstrate where the recommendation comes from.

## Save a forecast snapshot

I can save the simulated plan or submit a live one, which saves automatically. In Trip Archive I can search by city, filter by forecast type, and reopen the original snapshot. The archive is scoped to this browser session. If I open a saved trip’s Weather Outlook, it uses that trip’s data and forecast timestamp.

## Request a live route

Find routes calls Django. It geocodes the locations, requests truck routes from Valhalla, and batches checkpoint forecasts from Open-Meteo. Once the live results arrive, I can compare them or open their Weather Outlook. Some trips have fewer than three distinct corridors. If forecast coverage is incomplete, the affected options are excluded from the recommendation.

## Close the walkthrough

React drives the interface. Django scores the routes, exposes the weather and risk APIs, and saves snapshots through its ORM. SQLite supports local setup and PostgreSQL is supported for deployment. Automated tests cover weather thresholds, sampling, and archive privacy. The complete workflow goes from planning a trip, through explaining its recommendation, to tracking and reviewing the weather behind it.

### Optional India demo

On the Planner, select **India** in the Map region control. The map frames the country and loads the Mumbai–Pune example. Select **Fit routes on map** to zoom in on the corridors. Open Weather Outlook and select **Load live weather** to see real wind and rainfall forecasts over those example routes. Use **US** to return to the Colorado workspace.
