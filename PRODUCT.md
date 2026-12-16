# Product

<!-- impeccable:product-schema 1 -->

## Platform
web

## Users
Truck drivers and dispatchers comparing road corridors before departure. Assessment reviewers should be able to try the complete workflow with the built-in Colorado example.

## Product Purpose
Compare travel time with weather at the truck's estimated arrival at each checkpoint. Keep the trip and its original forecast snapshot available for later review.

## Capabilities and Constraints
The React dashboard uses Django for planning and persistence. Routes use truck costing. Forecast sampling supports 10, 25, and 50 miles. The recommendation follows the assessment's Severe miles, High miles, average risk, and travel time ordering. No Travel and missing forecast coverage exclude an option. Example data is labeled. The trip archive is scoped to the browser session.
