# TravelHub

TravelHub helps you compare a journey in Vietnam across **public buses, intercity coaches and ride-hailing**. You can see how much the whole group would pay, how long the trip would take and where to change vehicles.

## Open the app

Download [index.html](./index.html) and open the saved file in a modern browser. The planner works offline without an account or installation. Use **VIE** for Vietnamese or **A+** for larger text.

## Plan a journey

1. Select **Plan my journey**. Enter **TP. Hồ Chí Minh** and **Đà Lạt** and select both suggestions.
2. Set the departure to **08:30**. In **More options**, choose **2 passengers**. Keep the 900 m walking limit.
3. Select **Find routes** and then **Cheapest**. Open the first option to see a bus, a coach and a final car ride.
4. Check the bus departure, try two coach seats or enter a ride quote. **Start journey** opens the guide. Confirm each stop to move to the next leg.

For a shorter comparison, try **Ga Biên Hòa** to **VGU Campus** for one person. Switch between **Fastest** and **Cheapest**, then reduce the walking limit to 300 m.

## What to expect

- **Where can I go?** lists destinations reachable from the chosen starting point under your current settings. Some searchable places have no connection in the sample network.
- **Saved** keeps plans, trip history and demo confirmations in the current browser when local storage is available.
- **Missed departure** lets you plan again from the transfer stop. Delays and changes of location are entered manually.

Times, fares, seat maps and service choices are illustrative. Confirm actual services with the operator before travelling. TravelHub does not track movement, reserve seats, dispatch drivers or process payments.

## Data and privacy

Tap an empty From or To field and allow browser location, or select **Use my location** to refresh. The app suggests up to three listed stops within 10 km by straight-line distance. Select a stop to plan from or to it. Nearby stops and distances stay in memory for five minutes. Device coordinates are not saved or sent to the search provider. Denying access keeps manual search available.

Search uses a road-trip directory. Known offshore and ferry-dependent destinations are excluded. Coordinates and online results suggest named stops within 1 km in a straight line. Select the stop explicitly. The demo does not verify roads or bridges in real time.

The optional **Search online** action sends the place query to [Photon](https://github.com/komoot/photon), which uses [OpenStreetMap](https://www.openstreetmap.org/copyright). Provider buttons open external sites. Trip details stay in the browser unless you copy or export them.

The offline directory adapts Vietnamese localities from [GeoNames](https://www.geonames.org/) via [all-the-cities](https://github.com/zeke/all-the-cities) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with normalized names and added landmarks. Airport data comes from [airportsdata](https://pypi.org/project/airportsdata/20261207/). The HTML includes the airport data and Manrope font license notices.
