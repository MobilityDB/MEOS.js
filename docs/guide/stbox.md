# Spatiotemporal Bounding Box (STBox)

An `STBox` is a bounding box with up to four dimensions: **X**, **Y**, **Z** (spatial) and
**T** (temporal). It is the bounding type for temporal point sequences and is used internally
by MobilityDB for spatial indexing.

## Dimensions

An `STBox` can carry any combination of the spatial and temporal axes:

| Combination | Example WKT |
|---|---|
| XY only | `STBOX X((0,0),(10,10))` |
| XY + T | `STBOX XT(((0,0),(10,10)),[2024-01-01,2024-12-31])` |
| XYZ | `STBOX Z((0,0,0),(10,10,10))` |
| XYZ + T | `STBOX ZT(((0,0,0),(10,10,10)),[2024-01-01,2024-12-31])` |
| T only | `STBOX T([2024-01-01,2024-12-31])` |
| Geodetic XY + T | `SRID=4326;STBOX XT(((2,48),(14,53)),[2024-01-01,2024-12-31])` |

## Creating an STBox

### From a WKT string

```ts
import { initMeos, STBox } from 'meos.js';
await initMeos();

const xy  = STBox.fromText('STBOX X((0,0),(10,10))');
const xyt = STBox.fromText('STBOX XT(((0,0),(10,10)),[2024-01-01,2024-12-31])');
const t   = STBox.fromText('STBOX T([2024-01-01,2024-12-31])');
```

### From a WKT geometry

```ts
import { Geometry } from 'meos.js';

const box = Geometry.fromEWKT('POINT(5 5)').toStbox();                    // STBOX X((5,5),(5,5))
const boxWithSrid = Geometry.fromEWKT('SRID=4326;POINT(2.35 48.85)').toStbox();
boxWithSrid?.SRID();   // 4326
```

### From a temporal point

```ts
import { TGeomPoint } from 'meos.js';

const seq = TGeomPoint.fromText('[POINT(0 0)@2024-01-01, POINT(10 10)@2024-01-11]');
const box = seq.toStbox();   // an STBox

seq.free(); box.free();
```

### Manual construction

```ts
// STBox.make(hasx, hasz, geodetic, srid, xmin, xmax, ymin, ymax, zmin, zmax, tstzspan)
const box = STBox.make(true, false, false, 0, 0, 10, 0, 10, 0, 0, null);   // STBOX X((0,0),(10,10))
box.free();
```

## Reading dimensions

```ts
const b = STBox.fromText('STBOX XT(((0,0),(10,10)),[2024-01-01,2024-12-31])');

b.hasx();     // true
b.hasz();     // false
b.hast();     // true
b.isgeodetic(); // false

b.xmin(); b.xmax(); // 0, 10
b.ymin(); b.ymax(); // 0, 10
```

### Temporal bounds

`tmin()` and `tmax()` return a `TimestampTz`, a `number` of microseconds since 2000-01-01 UTC:

```ts
const b = STBox.fromText('STBOX XT(((0,0),(10,10)),[2024-01-01,2024-12-31])');

const tmin = b.tmin();   // 757382400000000n, a TimestampTz
const tmax = b.tmax();

b.tminInc(); // true
b.tmaxInc(); // true

b.free();
```

## Topological predicates

```ts
const a = STBox.fromText('STBOX X((0,0),(5,5))');
const b = STBox.fromText('STBOX X((3,3),(10,10))');

a.overlaps(b);          // true
a.contains(b);          // false
a.contained(b);         // false
a.same(b);              // false
a.adjacent(STBox.fromText('STBOX X((5,5),(10,10))')); // true, the boxes touch at (5,5)
a.adjacent(STBox.fromText('STBOX X((6,6),(10,10))')); // false
```

## Position predicates

```ts
const a = STBox.fromText('STBOX X((0,0),(4,4))');
const b = STBox.fromText('STBOX X((6,6),(10,10))');

// Spatial axis
a.left(b);              // true   (a is entirely left of b)
a.overleft(b);          // true
b.right(a);             // true
b.overright(a);         // true
a.below(b);             // true   (a is below b)
a.overbelow(b);         // true
b.above(a);             // true

// Temporal axis, on boxes with a T dimension
const p = STBox.fromText('STBOX T([2024-01-01,2024-02-01])');
const q = STBox.fromText('STBOX T([2024-03-01,2024-04-01])');
p.before(q);            // true
p.overbefore(q);        // true
q.after(p);             // true
```

## Set operations

```ts
const a = STBox.fromText('STBOX X((0,0),(6,6))');
const b = STBox.fromText('STBOX X((4,4),(10,10))');

const i = a.intersection(b);  // STBOX X((4,4),(6,6))  (null if disjoint)
const u = a.union(b, false);  // STBOX X((0,0),(10,10))

i?.free(); u?.free();
```

## Expanding

```ts
const b = STBox.fromText('STBOX XT(((2,2),(8,8)),[2024-01-01,2024-01-02])');

const expanded  = b.expandSpace(1.0);   // add 1.0 to each spatial side → ((1,1),(9,9))
const expandedT = b.expandTime({ time: 3_600_000_000n, day: 0, month: 0 });   // T expanded by 1 hour on each side

expanded?.free(); expandedT?.free(); b.free();
```

## Conversions

```ts
import { TsTzSpan } from 'meos.js';

const b = STBox.fromText('STBOX XT(((0,0),(10,10)),[2024-01-01,2024-12-31])');

const tSpan = b.toTstzspan() as TsTzSpan;   // [2024-01-01, 2024-12-31]

tSpan.free(); b.free();
```
