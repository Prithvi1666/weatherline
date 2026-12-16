# Design

## Direction
Weatherline uses a predominantly white canvas, light green for forecast context and grouped information, and stronger green for navigation state and primary actions. The target balance is approximately 70% white, 20% light green, and 10% stronger accents. A cropped photograph of a freight corridor sets the scene without darkening the workspace. BoardUI informs the navigation, table hierarchy, and grouped controls.

## Surfaces
- Overview opens the live or example planning flow and shows the latest saved plan when available.
- Planner puts the forecast map next to trip inputs, followed by comparable risk exposure and checkpoint details.
- Weather outlook shows how the risk mix changes by hour on a selected route, with wind, rain, snow, and forecast coverage at the selected time.
- Trip archive favors a searchable table, scoped history, and direct links to the original forecast snapshot.
- Risk guide explains the thresholds and lets the user test weather and cargo against the same rules used by the planner.

## System
Use Figtree for data and Manrope for headings. Reserve green for actions and recommendations, amber for forecast attention, and semantic risk colors for actual measurements. Use full neutral borders and a small shared radius. Favor space and typography over nested cards, shadows, labels, or decorative badges. Keep interaction states visible at narrow widths and by keyboard.

## Overview photograph
The built-in ImageGen tool produced the [hero asset](frontend/public/images/field-route.webp) from this prompt.

> Photorealistic editorial logistics photography, ultra-wide landscape hero image, 21:9 composition for a premium weather-aware trucking application. A single unbranded cream-white American semi truck with box trailer drives along a clean sweeping two-lane paved road through Colorado Rocky Mountain foothills. Elevated roadside camera, road coming from the bottom right and bending toward the middle distance, truck sits clearly in the right third, with dark forest and deep muted evergreen mountain layers on the left as negative space for white HTML overlay typography. A weather front in the distance, atmospheric cloud but a stripe of late-afternoon sunlight on the truck, restrained pine-green and amber palette, soft natural film grain, credible scale and perspective, tasteful cinematic mood. Render image only, no text, no logos, no watermark, no UI and no graphics.

The built-in ImageGen tool produced the [India corridor photograph](frontend/public/images/india-corridor.webp) from this prompt.

> Editorial photorealistic photograph for an India weather and trucking route planner. Wide landscape scene in Maharashtra's Western Ghats: an unbranded Indian rigid freight truck in muted orange with a covered cargo body, traveling on the left side of a sweeping modern two-lane highway. Genuine sub-tropical monsoon landscape, green slopes falling into mist and low clouds after rain. Natural road details, dark asphalt reflecting soft daylight, truck and curve visible toward right half. Warm light breaking through grey sky, documentary travel photography, no people in foreground, no text, no visible brand or watermarks, no graphics.
