# Viewers

`meos.js/viewer` holds what every viewer needs whatever library draws its map: it reads moving
objects as temporal points and asks MEOS where each one is at the time of a clock. It depends on no
map library. The viewers of the MobilityDB ecosystem for Leaflet, OpenLayers, GeoServer and deck.gl
are built on it.

| Function | Answers |
|---|---|
| `tgeompointsFromHexWKB(text)` | the temporal points of a text holding one hex WKB per line |
| `tgeompointsFromCollection(origin, cid)` | the temporal points of a collection of an OGC API – Moving Features server |
| `positionAt(t, ts)` | the `[x, y]` of a temporal point at a timestamp, or `null` when it is not defined at it |

For deck.gl, `meos.js/deckgl` turns the same temporal points into the paths its `TripsLayer`
animates, see [DeckGL](./deckgl).

## Reading the trips

### From a file: `tgeompointsFromHexWKB`

The text holds one temporal point per line, as `asHexWKB` or `asHexEWKB` writes it. Blank lines are
skipped.

```ts
import { initMeos } from 'meos.js';
import { tgeompointsFromHexWKB } from 'meos.js/viewer';

await initMeos();

const res = await fetch('data/trips.hexwkb');
const trips = tgeompointsFromHexWKB(await res.text());
```

In MobilityDB, `\copy (SELECT asHexEWKB(trip) FROM trips) TO 'trips.hexwkb'` writes such a file.

### From a server: `tgeompointsFromCollection`

Reads the moving features of a collection of an [OGC API – Moving Features](https://docs.ogc.org/is/22-003r3/22-003r3.html)
server such as [MobilityAPI](https://github.com/MobilityDB/MobilityAPI), which serves the trips of
MobilityDB and of the other engines it has a backend for. The viewer is the same whatever engine
holds the trips.

```ts
import { tgeompointsFromCollection } from 'meos.js/viewer';

const trips = await tgeompointsFromCollection('http://localhost:8080', 'trips');
```

An empty origin names the server of the page itself. Every page of the features is read, and every
sequence of a feature is one temporal point. The points come in the binary format of MEOS when the
server answers in it, as MobilityAPI does, and in MF-JSON otherwise.

The third argument is the function that gets a document, `fetch` by default. Give your own to send a
header:

```ts
import { tgeompointsFromCollection, type JsonGetter } from 'meos.js/viewer';

const token = 'a token of the server';
const get: JsonGetter = async url => {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.json();
};
const trips = await tgeompointsFromCollection('https://example.org', 'trips', get);
```

## The position at the clock: `positionAt`

The clock is a timestamp of MEOS, a `bigint` of microseconds since 2000-01-01 UTC. MEOS computes the
position, so a viewer interpolates nothing itself, and a vehicle is absent before its trip, after it
and in its gaps:

```ts
import { TGeomPoint } from 'meos.js';
import { positionAt } from 'meos.js/viewer';

const t = TGeomPoint.fromText('SRID=4326;[POINT(4.25 50.5)@2024-01-15 09:00:00+00, POINT(4.75 50.75)@2024-01-15 09:10:00+00]');
const middle = (t.startTimestamptz() + t.endTimestamptz()) / 2n;

positionAt(t, middle);                     // [4.5, 50.625]
positionAt(t, t.endTimestamptz() + 1n);    // null
```

The coordinates are those of the point, in its own reference system. A map in longitude and latitude
takes points of SRID 4326, which `transform(4326)` gives once, when the trips are read.

## An animation

A viewer advances its clock at each frame and moves each vehicle where MEOS says it is. `animation`
answers the function that draws a frame, and `draw` is all that depends on the map library:

```ts
import { TGeomPoint } from 'meos.js';
import { positionAt } from 'meos.js/viewer';

function animation(trips: TGeomPoint[], speed: number,
    draw: (trip: number, position: [number, number] | null) => void): (time: number) => void {
    const start = trips.map(t => t.startTimestamptz()).reduce((a, b) => (a < b ? a : b));
    const end = trips.map(t => t.endTimestamptz()).reduce((a, b) => (a > b ? a : b));
    let clock = start;
    let last: number | undefined;
    return time => {
        // speed seconds of the trips each second, in microseconds
        clock += BigInt(Math.round((time - (last ?? time)) * 1000 * speed));
        if (clock > end) clock = start;
        last = time;
        trips.forEach((trip, i) => draw(i, positionAt(trip, clock)));
    };
}
```

The browser calls it at each frame:

```text
const frame = animation(trips, 60, draw);
const loop = time => { frame(time); requestAnimationFrame(loop); };
requestAnimationFrame(loop);
```

With Leaflet, which orders a position as latitude and then longitude, `draw` is
`(i, p) => p ? markers[i].setLatLng([p[1], p[0]]).addTo(map) : markers[i].remove()`.

## The viewers built on it

| Viewer | Map library |
|---|---|
| [MobilityLeaflet](https://github.com/MobilityDB/MobilityLeaflet) | [Leaflet](https://leafletjs.com/) |
| [MobilityOpenLayers](https://github.com/MobilityDB/MobilityOpenLayers) | [OpenLayers](https://openlayers.org/) |
| [MobilityWMS](https://github.com/MobilityDB/MobilityWMS) | [Leaflet](https://leafletjs.com/), over the paths a [GeoServer](https://geoserver.org/) or a [MapServer](https://mapserver.org/) publishes |
| [MobilityDeck](https://github.com/MobilityDB/MobilityDeck) | [deck.gl](https://deck.gl/), with `meos.js/deckgl` |

## Browser requirement

Like all of MEOS.js, the wasm module requires **WebAssembly Memory64** support to
run in a browser (recent Chromium-based browsers or Firefox). See
[Getting Started](./getting-started).
