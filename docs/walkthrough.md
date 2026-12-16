# Weatherline walkthrough

Record at a comfortable pace and keep the browser wide enough to show the route map and trip inputs together. Start on Overview with an empty archive. Use the built-in Colorado example so the weather stays repeatable, then submit a live trip to show the provider integration.

## Overview

Weatherline is a full-stack truck routing project. It helps a driver compare the forecast along different corridors before committing to a trip. The Overview is the starting point. It explains what drives a recommendation and, once a trip has been saved, brings the latest plan back into view. The main navigation connects three pages that each handle a different part of the workflow.

## Plan a trip

I am opening the Route Planner on the built-in Colorado example. The example uses simulated weather, so a reviewer can reproduce the workflow without waiting for live providers. The input panel takes an origin, a destination, a departure time in your timezone, and cargo weight in pounds. Checkpoint spacing can be set to ten, twenty-five, or fifty miles. The distances follow the road geometry and include the endpoints.

## Compare the routes

The comparison separates drive time from exposure to bad weather. Each option shows its distance, travel time, arrival, peak risk, and the miles in each risk category. The recommendation is ranked by the fewest Severe miles, then High miles, then the lowest average risk and the shortest drive time. That is why the green route can be recommended even when another corridor would get the truck there sooner.

## Inspect a checkpoint

Here is the checkpoint table for the selected route. Each row contains the estimated arrival at that position and the matching hourly forecast for wind, rain, and snow. The same checkpoint can be opened directly on the map. Cargo weight is part of the risk calculation. Certain winds become more dangerous for heavier loads. A route with No Travel conditions or incomplete weather coverage will not be recommended.

## Explore the weather over time

The map offers a separate corridor timeline. I can scrub from the current forecast hour through forty-eight hours ahead. The heatmap redraws the weather for the hour I am looking at. The checkpoint table still shows the forecast at that truck's estimated arrival. This distinction makes it possible to inspect how conditions may develop without losing the weather values used to score the route.

## Save and review a trip

I save this example and open the Trip Archive. The record is stored by Django. I can search by city, filter for examples or live forecasts, and reopen a saved plan to review the exact forecast snapshot. The archive belongs to the current browser session, so another browser cannot open these records. Live trip plans are saved automatically after successful planning.

## Try live data

When I select Find routes, Django asks Valhalla for truck routes and batches the forecast requests to Open Meteo. The map displays the resulting road shapes and the risks at the sampled locations. A provider may return fewer than three distinct corridors for some trips. If any expected forecast is unavailable, Weatherline shows the missing coverage and excludes that option from the recommendation.

## Close the walkthrough

React renders the planner and archive interface. Django owns route scoring, provider calls, and persistence. SQLite supports local use, and the deployment can use PostgreSQL. The project includes a Docker build and automated tests for risk thresholds, arrival-time sampling, and archive privacy. The completed workflow is to plan a trip, inspect the weather, compare routes, and reopen the evidence behind that decision.
