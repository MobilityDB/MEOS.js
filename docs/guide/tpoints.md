# Temporal Points

A **temporal point** tracks how a geographic or geometric position changes over time.
MEOS.js provides two classes:

| Class | Coordinate system | SRID | Distance unit |
|---|---|---|---|
| `TGeomPoint` | Planar (Euclidean) | User-defined (default 0) | Map units |
| `TGeogPoint` | Geodetic (sphere/ellipsoid) | 4326 (WGS 84) | Metres |

Use `TGeomPoint` for projected CRS (UTM, local grids) and `TGeogPoint` for lat/lon on the
globe where you need accurate geodetic distances.

## Creating temporal points

### From a WKT string

```ts
import { initMeos, TGeomPoint, TGeogPoint } from 'meos.js';
await initMeos();

// Instant
const inst = TGeomPoint.fromText('POINT(1 1)@2024-01-01');

// Sequence (linear interpolation by default)
const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(10 10)@2024-01-11]');

// Sequence set
const ss = TGeomPoint.fromText(
    '{[POINT(0 0)@2024-01-01, POINT(5 5)@2024-01-06],' +
    '[POINT(10 10)@2024-01-10, POINT(15 15)@2024-01-15]}'
);

// Geography (lat/lon)
const geog = TGeogPoint.fromText('[POINT(2.35 48.85)@2024-01-01, POINT(13.40 52.52)@2024-01-10]');
```

### From instants

```ts
import { TGeomPoint, TGeomPointSeq, TSequence } from 'meos.js';

const i1 = TGeomPoint.fromText('POINT(0 0)@2000-01-01');
const i2 = TGeomPoint.fromText('POINT(10 10)@2000-01-02'); // +1 day

const seq = TSequence.make([i1, i2], true, true, 'Linear', true) as TGeomPointSeq;

i1.free(); i2.free(); seq.free();
```

### From sequences (sequence set)

```ts
import { TGeomPoint, TGeomPointSeqSet, TSequenceSet } from 'meos.js';

const s1 = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(5 5)@2024-01-06]');
const s2 = TGeomPoint.fromText('[POINT(10 10)@2024-01-10, POINT(15 15)@2024-01-15]');

const ss = TSequenceSet.make([s1, s2], true) as TGeomPointSeqSet;

s1.free(); s2.free(); ss.free();
```

## Reading values

A point value is a `Geometry` (a `Geography` for `TGeogPoint`), whose `toString()` is its WKT:

```ts
const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(10 10)@2024-01-11]');

seq.startValue().toString();   // "POINT(0 0)"
seq.endValue().toString();     // "POINT(10 10)"
seq.numInstants();             // 2
seq.valueN(1)?.toString();     // "POINT(0 0)"  (1-based index, as in MEOS)
seq.valueN(99);                // null (out of range)

seq.free();
```

## Output

```ts
const t = TGeomPoint.fromText('POINT(1 1)@2024-01-01');

t.toString();    // "POINT(1 1)@2024-01-01 00:00:00+00"
t.asText();      // WKT string (alias)
t.asEWKT();      // WKT with the SRID
t.asHexWKB();    // hex-encoded WKB
t.asBinary();       // WKB bytes (Uint8Array)
t.asHexEWKB();   // hex-encoded EWKB, with the SRID
t.asEWKB();      // EWKB bytes, with the SRID
t.asMFJSON();    // MF-JSON string

TGeomPoint.fromHexEWKB(t.asHexEWKB());   // each reader reads what its writer writes
TGeomPoint.fromEWKB(t.asEWKB());

t.free();
```

## Trajectory and movement

The functions that measure take `spheroid`: `true` measures a `TGeogPoint` on the WGS 84
spheroid, `false` on the sphere; a `TGeomPoint` measures in the plane either way.

```ts
const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(3 4)@2024-01-06]');

seq.trajectory().toString();   // "LINESTRING(0 0,3 4)"
seq.length(false);             // 5  (Euclidean distance for TGeomPoint)
seq.direction();               // 0.6435…, the bearing in radians
seq.isSimple();                // true  (no self-intersection)
```

### Speed, cumulative length, angular difference

These answer a `TFloat` sequence:

```ts
const seq = TGeomPoint.fromText(
    '[POINT(0 0)@2024-01-01, POINT(3 4)@2024-01-06, POINT(0 0)@2024-01-11]'
);

const speed = seq.speed(false);          // m/s for TGeogPoint, map units/s for TGeomPoint
const cl    = seq.cumulativeLength(false);
const ad    = seq.angularDifference();

speed?.free(); cl.free(); ad?.free();
seq.free();
```

### X / Y component sequences

```ts
const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(3 4)@2024-01-06]');

const x = seq.getX();   // TFloat: [0@2024-01-01 00:00:00+00, 3@2024-01-06 00:00:00+00]
const y = seq.getY();
// seq.getZ() throws a MeosInvalidArgValueException on a 2D point

using box = seq.toStbox();
box.hasZ();             // false for 2D, true for 3D

x.free(); y.free();
seq.free();
```

## Rounding coordinates

```ts
const t = TGeomPoint.fromText('[POINT(1.23456 4.56789)@2024-01-01, POINT(2.34567 5.67891)@2024-01-11]');

const r = t.round(2);        // coordinates rounded to 2 decimal places
r.toString();                // "[POINT(1.23 4.57)@2024-01-01 00:00:00+00, POINT(2.35 5.68)@…]"

t.free(); r.free();
```

## Spatial reference (TGeomPoint)

```ts
const t = TGeomPoint.fromText('POINT(1 1)@2024-01-01');

t.SRID();           // 0 (unset)

const t2 = t.setSRID(4326);
t2.SRID();          // 4326

t.free(); t2.free();
```

## Spatial restrictions

```ts
import { Geometry } from 'meos.js';

const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(10 10)@2024-01-11]');

// Restrict to the part inside the polygon
using poly = Geometry.fromEWKT('POLYGON((-1 -1, 6 -1, 6 6, -1 6, -1 -1))');
const r = seq.atGeometry(poly);   // {[POINT(0 0)@2024-01-01 00:00:00+00, POINT(6 6)@2024-01-07 00:00:00+00]}
// r is null if no part falls inside

r?.free(); seq.free();
```

## Distance

```ts
import { Geometry } from 'meos.js';

const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(10 10)@2024-01-11]');
using p = Geometry.fromEWKT('POINT(5 0)');

// Nearest approach distance to a static point
const d = seq.nad(p, false);         // 3.5355…

// Temporal distance, a TFloat
const td = seq.tDistance(p, false);

seq.free(); td?.free();
```

### Geodetic distance (TGeogPoint)

`TGeogPoint` distances are in **metres**, on the WGS 84 spheroid when `spheroid` is `true`:

```ts
import { Geography } from 'meos.js';

const paris = TGeogPoint.fromText('POINT(2.35 48.85)@2024-01-01');
using berlin = Geography.fromEWKT('POINT(13.40 52.52)');

paris.nad(berlin, true);   // ≈ 879_911  (metres from Paris to Berlin, spheroid)
paris.nad(berlin, false);  // ≈ 877_678  (sphere)
paris.free();
```

## Ever / always comparisons

These answer 1 when the comparison holds and 0 when it does not:

```ts
import { Geometry } from 'meos.js';

const t = TGeomPoint.fromText('POINT(1 1)@2024-01-01');
using p = Geometry.fromEWKT('POINT(1 1)');
using q = Geometry.fromEWKT('POINT(9 9)');

t.eEqual(p);       // 1
t.eEqual(q);       // 0
t.eIntersects(p);  // 1

t.free();
```

## Bounding box

```ts
const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(10 10)@2024-01-11]');

const box = seq.toStbox();   // an STBox
box.toString();              // "STBOX XT(((0,0),(10,10)),[2024-01-01 00:00:00+00, 2024-01-11 00:00:00+00])"
box.free();

seq.free();
```
