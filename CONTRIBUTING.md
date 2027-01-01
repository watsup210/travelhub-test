# Working with TravelHub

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

## Reviewing changes

Create a branch for each change. Edit the source files, run `npm run build`, then run `npm run verify` before opening a pull request. Verification checks the generated demo without overwriting it, runs the data and routing tests and exercises both the offline and development versions in Chromium. If two branches change the generated HTML, merge the source changes first and regenerate the file.

When extending the network, add missing endpoints to `data/locations.json` first. Use a unique ID and name. Distances use kilometres, walking allowances use metres, fares use VND and durations use minutes. Set `service` on each bus or coach route to a key in `data/schedules.json`. Supply `reverse` when the return service uses a different schedule. The build validates both directions. Review affected test expectations when adding routes or places.
