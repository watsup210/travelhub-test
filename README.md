# TravelHub

TravelHub helps you compare a journey in Vietnam across **public buses, intercity coaches and ride-hailing**. You can see how much the whole group would pay, how long the trip would take and where to change vehicles.

## Open the app

Download [index.html](./index.html) and open the saved file in a modern browser. The planner works offline without an account or installation. Use **VIE** for Vietnamese or **A+** for larger text.

## Try a journey

1. Select **Plan my journey**. Enter **TP. Hồ Chí Minh** and **Đà Lạt** and select both suggestions.
2. Set the departure to **08:30**. In **More options**, choose **2 passengers**. Keep the 900 m walking limit.
3. Select **Find routes** and then **Cheapest**. Open the first option to see a bus, a coach and a final car ride.
4. Check the bus departure, try two coach seats or enter a ride quote. **Start journey** opens the guide. Confirm each stop to move to the next leg.

For a shorter comparison, try **Ga Biên Hòa** to **VGU Campus** for one person. Switch between **Fastest** and **Cheapest**, then reduce the walking limit to 300 m.

## What to expect

- **Where can I go?** lists destinations reachable from the chosen starting point under your current settings. Some searchable places have no connection in the sample network.
- **Saved** keeps plans, trip history and demo confirmations in the current browser when local storage is available.
- **Missed departure** lets you plan again from the transfer stop. Delays and changes of location are entered manually.

This is a student prototype. Times, fares, seat maps and service choices are illustrative. Confirm actual services with the operator before travelling. TravelHub does not track GPS, reserve seats, dispatch drivers or process payments.

## Data and privacy

The optional **Search online** action sends the place query to [Photon](https://github.com/komoot/photon), which uses [OpenStreetMap](https://www.openstreetmap.org/copyright). Provider buttons open external sites. Trip details stay in the browser unless you copy or export them.

The offline directory adapts Vietnamese localities from [GeoNames](https://www.geonames.org/) via [all-the-cities](https://github.com/zeke/all-the-cities) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with normalized names and added landmarks. Airport data comes from [airportsdata](https://pypi.org/project/airportsdata/20261207/). The HTML includes the airport data and Manrope font license notices.

## Work with the source

Use Node.js 22.12+ and npm for development. The standalone demo needs neither.

```sh
npm ci
npm start
```

Open [localhost:3000](http://127.0.0.1:3000). This local server serves the ES modules and JSON files directly. Refresh after editing. Browser storage for this address is separate from the downloaded demo.

| Directory | Purpose |
| --- | --- |
| [src/core](src/core) | Place lookup, route graph, schedules, pricing, ranking and storage |
| [src/ui](src/ui) | Search form, results, provider dialogs, navigation and language controls |
| [src/trips](src/trips) | Bus departures, coach seats, reminders, trip guidance, receipts and history |
| [data](data) | Locations, aliases, routes, timetables, fares, operators and translations |
| [css](css) and [assets](assets) | Styles, local fonts and license notices |
| [tools](tools) and [tests](tests) | Build, local preview and automated checks |

Start with [src/app.js](src/app.js). The planner links stops in [routing.js](src/core/routing.js), checks transfers in [planner.js](src/core/planner.js) and sorts feasible choices in [ranking.js](src/core/ranking.js). Times in the schedule data are minutes after midnight in Vietnam. Each route defines both directions. A reverse timetable can override the outbound service. Append new routes to preserve existing service keys.

Run `npm test` for the core tests. For browser checks, install Chromium once with `npx playwright install chromium`, then run `npm run check`. To use an existing Chromium installation, set the `CHROME` environment variable to its executable path.

Run `npm run build` to regenerate the root `index.html` from the source. Commit the updated demo alongside your source changes. Editing the generated file directly will lose those edits on the next build.
