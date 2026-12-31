# DeckGL Integration

MEOS.js ships an optional adapter for rendering temporal points with
[deck.gl](https://deck.gl/)'s [`TripsLayer`](https://deck.gl/docs/api-reference/geo-layers/trips-layer).
It turns a `TGeomPoint` / `TGeogPoint` into the `{ path, timestamps }` structure
the layer expects, and lets you run MobilityDB temporal logic **in the browser**
rather than on a server.

The integration is split into two sub-exports so the core library never depends
on deck.gl or React:

| Import | Depends on | Contents |
|---|---|---|
| `meos.js/deckgl` | nothing (only MEOS.js) | the adapter, the temporal helpers and the shapes |
| `meos.js/deckgl/layer` | `@deck.gl/*` (peer) | the ready-to-use layer factories |

`@deck.gl/core`, `@deck.gl/geo-layers` and `@deck.gl/layers` are **optional peer dependencies**:
installing `meos.js` does not pull them in. Install them yourself when you use
`meos.js/deckgl/layer`:

```bash
npm install @deck.gl/core @deck.gl/geo-layers @deck.gl/layers
```

## The adapter

### `tgeompointsToTrips`

Converts a list of temporal points into trips on a single shared animation
clock, the right entry point for an animated layer:

```ts
import { initMeos, TGeomPoint } from 'meos.js';
import { tgeompointsToTrips } from 'meos.js/deckgl';

await initMeos();

const trajectories = [
    TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]'),
    // …
];

const { trips, timeOrigin, timeRange } = tgeompointsToTrips(trajectories);
```

| Field | Type | Meaning |
|---|---|---|
| `trips` | `{ path: [number, number][]; timestamps: number[] }[]` | one entry per trip segment |
| `timeOrigin` | `number` | epoch ms corresponding to `t = 0` |
| `timeRange` | `[number, number]` | `[0, max]` extent of the timestamps |

The shared `timeOrigin` is the earliest instant across **all** inputs, so the
trips stay synchronized. Use `timeRange` to drive a time slider / animation loop.

### `tgeompointToTrips`

Converts a single temporal point and returns an **array** of trips: a sequence
set (a trajectory with temporal gaps) maps to one trip per sub-sequence:

```ts
import { TGeomPoint } from 'meos.js';
import { tgeompointToTrips } from 'meos.js/deckgl';

const t = TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]');
const trips = tgeompointToTrips(t); // Trip[]: [{ path: [[4.35, 50.85], [4.37, 50.86]], timestamps: [0, 600] }]
```

### Options

Both functions accept the same options:

```ts
import { TGeomPoint } from 'meos.js';
import { tgeompointsToTrips } from 'meos.js/deckgl';

const trajectories = [TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]')];
tgeompointsToTrips(trajectories, {
    timeOrigin: Date.parse('2024-01-15T09:00:00Z'), // pin t = 0 (default: earliest instant)
    timeUnit: 'seconds',                            // 'seconds' (default) | 'milliseconds'
    precision: 6,                                   // coordinate decimals (default: 6)
});
```

Pinning `timeOrigin` to a fixed value keeps the clock stable when you re-run the
conversion on a filtered subset.

## Browser-side temporal logic

These helpers run MobilityDB operations on the wasm module and return trips
ready to render. They manage the lifecycle of every intermediate value they
create; you only free the temporal points you allocate yourself.

### Restrict to a zone: `atGeometry`

Wraps `tpoint_at_geom`. The WKT is interpreted in the trajectory's own SRID, so
plain lon/lat polygons work against 4326 data. An empty intersection yields `[]`.

```ts
import { TGeomPoint } from 'meos.js';
import { atGeometry } from 'meos.js/deckgl';

const t = TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]');
const trips = atGeometry(t, 'POLYGON((4.34 50.84, 4.37 50.84, 4.37 50.87, 4.34 50.87, 4.34 50.84))');
```

### Restrict to a period: `atTime`

Wraps `temporal_at_tstzspan`. `period` may be a `TsTzSpan` or its textual form; a
string is created and freed internally.

```ts
import { TGeomPoint } from 'meos.js';
import { atTime } from 'meos.js/deckgl';

const t = TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]');
const trips = atTime(t, '[2024-01-15 09:01:00+00, 2024-01-15 09:06:00+00]');   // one trip, timestamps [0, 300]
```

### Speed: `speedSeries` and `tripsWithSpeed`

`speedSeries` wraps `tpoint_speed` and returns a per-segment scalar series
aligned with the trips' vertices (the raw `TFloat` pointer is freed for you):

```ts
import { TGeomPoint } from 'meos.js';
import { speedSeries } from 'meos.js/deckgl';

const t = TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]');
const series = speedSeries(t); // { values: number[]; timestamps: number[] }[]
```

`tripsWithSpeed` zips that speed channel onto each trip, ready for colour
mapping:

```ts
import { TGeomPoint } from 'meos.js';
import { tripsWithSpeed } from 'meos.js/deckgl';

const t = TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]');
const trips = tripsWithSpeed(t); // (Trip & { speeds: number[] })[]
```

### Values over time: `valueSeries`

Answers the values and timestamps of a `TFloat` or a `TInt`, one segment per
sequence, for a chart whose cursor follows the clock. It takes the options of
the adapter, so a pinned `timeOrigin` puts the chart on the clock of the trips:

```ts
import { TFloat } from 'meos.js';
import { valueSeries } from 'meos.js/deckgl';

const t = TFloat.fromText('[10@2024-01-15 09:00:00+00, 20@2024-01-15 09:10:00+00]');
const series = valueSeries(t); // [{ values: [10, 20], timestamps: [0, 600] }]
```

## Shapes at a time: `shapesAt`

A value other than a point is drawn as its shape at the time of the clock.
`shapesAt` asks MEOS for each value at that time and answers its shape in
longitude and latitude:

| Value | Shape |
|---|---|
| `TCBuffer` | `{ type: 'circle', center, radius }`, the radius in meters on the ground |
| `TGeometry`, `TGeography`, `TRGeometry` | `{ type: 'polygon', polygon }`, one per polygon |
| `TH3Index` | `{ type: 'hexagon', hexagon }`, the cell in hexadecimal |

Each shape carries the `index` of its value in the list. A value that is not
defined at the time has no shape, and a geometry that is not a polygon at the
time throws a `TypeError`.

```ts
import { TCBuffer } from 'meos.js';
import { shapesAt } from 'meos.js/deckgl';

const t = TCBuffer.fromText('SRID=3857;[Cbuffer(Point(484000 6590000),100)@2024-01-15 09:00:00+00, Cbuffer(Point(485000 6590000),200)@2024-01-15 09:10:00+00]');
const shapes = shapesAt([t], t.startTimestamptz());
```

## The ready-to-use layer

`meos.js/deckgl/layer` builds a configured `TripsLayer` for you. It is a
*factory*, not a subclass, robust across deck.gl versions.

### `tripsLayer`

Builds a layer from already-converted trips (or a `TripCollection`). `getPath`
and `getTimestamps` default to the `Trip` shape but can be overridden; `data`
always comes from the source.

```ts
import { TGeomPoint } from 'meos.js';
import { tgeompointsToTrips } from 'meos.js/deckgl';
import { tripsLayer } from 'meos.js/deckgl/layer';

const trajectories = [TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]')];
const collection = tgeompointsToTrips(trajectories);
const currentTime = 0;   // seconds since timeOrigin, advanced by the animation

const layer = tripsLayer(collection, {
    currentTime,
    trailLength: 180,
    widthMinPixels: 4,
    fadeTrail: true,
    getColor: [253, 128, 93],
});
```

### `tripsLayerFromTGeompoints`

One-call convenience that converts and builds at once:

```ts
import { TGeomPoint } from 'meos.js';
import { tripsLayerFromTGeompoints } from 'meos.js/deckgl/layer';

const trajectories = [TGeomPoint.fromText('SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.37 50.86)@2024-01-15 09:10:00+00]')];
const currentTime = 0;
const layer = tripsLayerFromTGeompoints(trajectories, { currentTime, widthMinPixels: 4 });
```

If you need the shared `timeRange` / `timeOrigin` to drive the animation clock,
call `tgeompointsToTrips` then `tripsLayer` directly; this convenience discards
that metadata.

### `shapesLayer`

Builds the layers that draw the shapes of a frame: a `ScatterplotLayer`, a
`PolygonLayer` and an `H3HexagonLayer`, which share the props given:

```ts
import { TCBuffer } from 'meos.js';
import { shapesAt } from 'meos.js/deckgl';
import { shapesLayer } from 'meos.js/deckgl/layer';

const t = TCBuffer.fromText('SRID=3857;[Cbuffer(Point(484000 6590000),100)@2024-01-15 09:00:00+00, Cbuffer(Point(485000 6590000),200)@2024-01-15 09:10:00+00]');
const layers = shapesLayer(shapesAt([t], t.startTimestamptz()), {
    getFillColor: [253, 128, 93, 120],
});
```

## Interleaving over a MapLibre basemap

deck.gl can render *interleaved* over a MapLibre map, so the trips draw on top of
an existing basemap:

```ts
import maplibregl from 'maplibre-gl';
import { MapboxOverlay } from '@deck.gl/mapbox';

const map = new maplibregl.Map({ container: 'map', style /* … */ });
const overlay = new MapboxOverlay({ interleaved: true, layers: [] });
map.addControl(overlay);

// On every animation frame:
overlay.setProps({ layers: [tripsLayer(collection, { currentTime })] });
```

::: tip Updating colours
deck.gl caches accessor outputs. When you change an accessor such as `getColor`
(for example, toggling speed-based colouring), pass `updateTriggers` so the layer
recomputes: `tripsLayer(collection, { getColor, updateTriggers: { getColor: mode } })`.
:::

## Browser requirement

Like all of MEOS.js, the wasm module requires **WebAssembly Memory64** support to
run in a browser (recent Chromium-based browsers or Firefox). See
[Getting Started](./getting-started).

## Full example

A complete animated demo (MEOS.js → adapter → `TripsLayer` interleaved over
MapLibre, with in-browser zone / time / speed controls) lives in the
[MEOS.js-Examples](https://github.com/MobilityDB/MEOS.js-Examples) repository.
