# TravelHub

TravelHub helps you compare a journey in Vietnam across **public buses, intercity coaches and ride-hailing**. You can see how much the whole group would pay, how long the trip would take and where to change vehicles.

## Open the app

Download [index.html](./index.html) and open the saved file in a modern browser. The planner works offline without an account or installation. Use **VIE** for Vietnamese or **A+** for larger text.

For online address search, use Node.js 22 or newer and run the following commands in the project folder.

```sh
npm ci
npm start
```

Open [TravelHub locally](http://127.0.0.1:3000) and enable **Online suggestions and car routes** in the planner. The local server forwards searches to Photon and driving requests to OSRM. The standalone HTML contacts those services directly, which some browsers and networks block. Both versions start in offline mode.

## Plan a journey

1. Select **Plan my journey**. Enter **TP. Hồ Chí Minh** and **Đà Lạt** and select both suggestions.
2. Set the departure to **08:30**. In **More options**, choose **2 passengers**. Keep the 900 m walking limit.
3. Select **Find routes** and then **Cheapest**. Open the first option to see a bus, a coach and a final car ride.
4. Check the bus departure, try two coach seats or enter a ride quote. **Start journey** opens the guide. Confirm each stop to move to the next leg.

For a shorter comparison, try **Ga Biên Hòa** to **VGU Campus** for one person. Switch between **Fastest** and **Cheapest**, then reduce the walking limit to 300 m.

## Change buses in Ho Chi Minh City

Choose **Bus** and enter **Bến xe An Sương** and **Bến xe buýt Bình Khánh**. Set **Depart at** to **08:30**, then select **Find routes**. Compare Bus 04 to Bus 20 at Hàm Nghi with Bus 65 to Bus 20 at Bến xe buýt Sài Gòn. Select a trip and expand **Route and stops** to see each platform in order. The transfer shows where to get off, the next boarding point, walking time, waiting time, direction and first stop on the new line.

Select **Start journey** and **I’m on board**. Advance with **Passed this stop**, correct a step with **Previous stop**, or select **I’m here** from the list. At the transfer, confirm **I’m here · Next step**. If the bus has left, choose **Missed departure**. Progress is manual and can be resumed in the same browser.

### Bus data

Lines 04, 20, 65 and 152 cover both directions. The [bus dataset](./data/hcmc-bus.json) adapts [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via the [BBBike Saigon extract](https://download.bbbike.org/osm/bbbike/Saigon/) accessed on 1 January 2027. The adapted map database is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It preserves relation and stop IDs. Shapes are simplified, stops ordered along the line and nearby platforms grouped into searchable stations. Compass qualifiers distinguish similar names by relative position. They are not official bay codes.

The planner uses direct services or one change between these mapped lines. Changes require a shared platform or nearby platforms at Hàm Nghi or Bến xe buýt Sài Gòn. For different platforms the walking estimate uses 1.45 times the straight-line distance, rounded up to 10 m with a 20 m minimum. It allows 75 m per minute plus six minutes to change buses. Open a stop or **Walking directions** to send the selected platform coordinates to Google Maps for a separate check.

Service windows are reference snapshots. The planner generates example departures, interpolates stop times by distance and estimates fares for the travel date. It does not check real-time arrivals, pedestrian access, detours or service interruptions. Consult the sources under each line and [MultiGo](https://multigo.golabs.vn/) before travel. Other bus corridors use the sample network.

## What to expect

- **Where can I go?** lists destinations reachable from the chosen starting point under your current settings. Some searchable places have no connection in the sample network.
- **Saved** keeps plans, trip history and demo confirmations in the current browser when local storage is available.
- **Missed departure** lets you plan again from the transfer stop. Delays and changes of location are entered manually.

Times, fares, seat maps and service choices are illustrative. Confirm actual services with the operator before travelling. TravelHub does not track movement, reserve seats, dispatch drivers or process payments.

## Data and privacy

Tap an empty From or To field and allow browser location, or select **Use my location** to refresh. The app suggests up to three listed stops within 10 km by straight-line distance. Select a stop to plan from or to it. Nearby stops and distances stay in memory for five minutes. Device coordinates are not saved or sent to the search provider. Denying access keeps manual search available.

### Places

The offline directory includes 946 searchable places. Pasted coordinates suggest a directory stop within 1 km. Known offshore and ferry-dependent destinations are excluded, but the directory cannot establish road access for every point.

**Search online** sends one query to [Photon](https://github.com/komoot/photon). With online suggestions enabled, typing at least three characters also sends the current search text after a pause. Choose an address to keep its original coordinates. Try *Thảo Cầm Viên Sài Gòn* and select the result on *Nguyễn Bỉnh Khiêm*. Choose *Ga Sài Gòn* as the destination. The available results depend on the provider.

Online addresses support direct car trips. To compare buses and coaches, select **Use nearby stop** when offered or choose directory stops yourself. Changing to a nearby stop changes the endpoint. The gap to that stop is a straight-line estimate and is excluded from the itinerary.

### Driving distances

With online routing enabled for rides, **Find routes** sends the two chosen coordinates to [OSRM](https://project-osrm.org/). Driving results must use roads only and connect within 250 m of both endpoints. Check these offsets before departure. Missing roads and ferry legs produce a warning. If a service is unavailable the planner keeps the selected points. Directory pairs can still use local estimates. A new online pair needs a successful road check.

The app includes five directional OSRM results from 1 January 2027. They cover Ga Sài Gòn to Chợ Bến Thành in both directions, central HCMC to Bãi Sau and Bến Ninh Kiều, and Ga Biên Hòa to VGU Campus. OSRM estimates exclude live traffic. Other legs use the local network or approximate distances. Online routing does not verify public transport, driver availability, fares or schedules. [FUTA](https://futabus.vn/) supplies reference fares for the HCMC corridors to Đà Lạt and Cần Thơ. Departures are simulated.

Online place search and road routing use [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The offline records for Chợ Bến Thành, Ga Sài Gòn and Bãi Sau include their OpenStreetMap way IDs. Public services may limit requests. For larger deployments, arrange appropriate hosting for search and routing.

When you open **Check directions in Google Maps**, the two car-leg coordinates are passed to Google Maps, which computes its own route. Provider buttons open external sites. Recent searches and saved journeys may include selected addresses and coordinates in browser storage.

The offline directory adapts Vietnamese localities from [GeoNames](https://www.geonames.org/) via [all-the-cities](https://github.com/zeke/all-the-cities) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with normalized names and added landmarks. Airport data comes from [airportsdata](https://pypi.org/project/airportsdata/20261207/). The HTML includes the airport data and Manrope font license notices.

### Bus directions across Vietnam

Choose **Bus**, enter **Ngã tư Cầu Hóa An** and **Công viên Biên Hùng**, then select **Find routes**. Open Bus 02 and select **Start guide** to follow the stops manually. The guide also appears when filtering results by Bus. It uses the selected coordinates to find nearby boarding points and searches forward for direct trips or a single change at a shared stop ID. The planner estimates walking as 1.35 times straight-line distance rounded up to 10 metres, subject to the selected total limit and a 1.2 km cap at each end. It excludes the Phú Quốc network, gaps over 3 km and excessive detours.

These are map suggestions. No departure, fare or transfer is guaranteed. The four detailed HCMC lines retain their separate timetable simulation. Maps links send stop or walking endpoint coordinates to Google when opened.

The [directory](data/vietnam-buses.json) adapts [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) from the [Geofabrik Vietnam extract](https://download.geofabrik.de/asia/vietnam.html) dated 1 January 2027. It contains all 933 relations tagged route=bus in this snapshot, including directions and variants. This is a community inventory, with no guarantee of national completeness or active service. The 903 entries with at least two mapped stop nodes may still contain gaps or ordering errors.

Each route stores its relation ID, network label, reference, name, operator and ordered stop node IDs. Stop records hold the name, latitude and longitude. Network labels are simplified for search. The index uses tagged platform and stop nodes, excluding unlabelled roles and non-node features.
