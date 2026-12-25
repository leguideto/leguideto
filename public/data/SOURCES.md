# Sources of the map data

| File | Content | Source |
|---|---|---|
| `transport.json`, `arrets.json` | TTC routes, stations and stops (schedules of Dec 20, 2026 to Jan 2, 2027); GO Transit and UP Express lines | TTC Routes and Schedules (City of Toronto Open Data, file downloaded on December 25, 2026; every line, stop and station checked against it); GO Transit GTFS (Metrolinx) |
| `stationnement.json` | Price, hours and maximum stay of paid street parking | Toronto Municipal Code, Chapter 910, Schedule 1 (By-law 253-2026), placed on the map by ParkFreeTO |
| `gratuit/` | By-law rules for each side of each street (free, paid, permit, no parking), read December 24, 2026; addresses and intersections for the search | City of Toronto Open Data: Traffic and Parking By-law Schedules (Chapter 950), On-Street Permit Parking Areas, Neighbourhoods (158), Address Points, Intersection File; By-law 253-2026. Placed on the map by ParkFreeTO |
| `greenp.json` | Green P and TTC commuter lots, posted prices read on December 24, 2026 | parking.greenp.com, collected by ParkFreeTO |
| `fond.json` | Land, lake and main streets | City of Toronto Open Data (Toronto Centreline) |
| `parcs.json`, `parcs-formes.json` | 1,519 City parks, their amenities and outlines | City of Toronto Open Data: Parks and Recreation Facilities; Registered Programs and Drop In Courses Offering (facilities by location, December 3, 2026); Green Spaces (November 24, 2026) |
| `services.json` | Organizations, French-language schools, colleges and universities, libraries | Organizations' websites; Ontario Ministry of Education 2024-2025; Toronto Public Library |
| `carte-toronto.json` | Neighbourhoods, former municipalities, postal areas | City of Toronto Open Data; Statistics Canada 2021 |

Contains information licensed under the Open Government Licence – Toronto and the Open Government Licence – Ontario.
Prices and schedules change: refresh these files regularly.

## ParkFreeTO (https://github.com/jincao1/parkfree-to)

MIT License

Copyright (c) 2026 ParkFreeTO contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Data: contains information licensed under the Open Government Licence – Toronto.
Basemap: © OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors (ODbL).

## Leaflet 1.9.4 (https://leafletjs.com), BSD 2-Clause licence
