# Temporal Bounding Box (TBox)

A `TBox` is a two-dimensional bounding box with an optional **numeric (X)** axis and an
optional **temporal (T)** axis. It is used internally by MobilityDB to index and query
temporal number sequences, and is useful as a lightweight summary type.

## Dimensions

A `TBox` can have:
- **X only**: a numeric range (integer or float span).
- **T only**: a timestamp range (`TsTzSpan`).
- **XT**: both a numeric and a temporal range.

MEOS outputs different WKT prefixes depending on the X type:
- Integer X: `TBOX X(...)` or `TBOX XT(...)`
- Float X: `TBOXFLOAT X(...)` or `TBOXFLOAT XT(...)`
- T only: `TBOX T(...)`

## Creating a TBox

### From a WKT string

```ts
import { initMeos, TBox } from 'meos.js';
await initMeos();

const floatXT = TBox.fromText('TBOXFLOAT XT([1.5, 10.5],[2020-01-01, 2020-12-31])');
const intX    = TBox.fromText('TBOXINT X([1, 10])');   // TBOX X([1, 10]) reads as a float box
const tOnly   = TBox.fromText('TBOX T([2020-01-01, 2020-12-31])');
```

### From scalar values

```ts
const fromInt   = TBox.fromInt(5);            // TBOXINT X([5, 6)), the integer 5
const fromFloat = TBox.fromFloat(3.14);       // TBOXFLOAT X([3.14, 3.14])
```

### From a span or span set

```ts
import { IntSpan, FloatSpan } from 'meos.js';

const span = IntSpan.make(1, 10);
const box  = span.toTbox();                   // TBOXINT X([1, 10)), no T dimension
```

### XT boxes from a numeric span and a temporal span

```ts
import { FloatSpan, TsTzSpan } from 'meos.js';

const numSpan  = FloatSpan.make(1.5, 10.5);
const timeSpan = TsTzSpan.fromText('[2020-01-01, 2020-12-31]');

const box = TBox.fromNumspanTstzspan(numSpan, timeSpan);   // TBOXFLOAT XT([1.5, 10.5),[2020-01-01, 2020-12-31])
```

### Using `TBox.make`

The most flexible constructor: pass `0` for either dimension to omit it.

```ts
import { IntSpan, TsTzSpan } from 'meos.js';

const numSpan  = IntSpan.make(1, 10);
const timeSpan = TsTzSpan.fromText('[2020-01-01, 2020-12-31]');

const xOnly = TBox.make(numSpan, null);   // no T dimension
const tOnly = TBox.make(null, timeSpan);  // no X dimension
```

## Reading dimensions

```ts
const b = TBox.fromText('TBOXFLOAT XT([1.5, 10.5],[2020-01-01, 2020-12-31])');

b.hasx();     // true
b.hast();     // true

b.xmin();     // 1.5
b.xmax();     // 10.5
b.xminInc();  // true
b.xmaxInc();  // true
```

### Temporal bounds

`tmin()` and `tmax()` return a `TimestampTz`, a `number` of microseconds since 2000-01-01 UTC:

```ts
const b = TBox.fromText('TBOX T([2000-01-01, 2000-01-02])');
b.tmin() === 0n  // a TimestampTz: 0n is 2000-01-01 00:00:00 UTC
```

## Topological predicates

```ts
const a = TBox.fromText('TBOX X([1, 5])');
const b = TBox.fromText('TBOX X([3, 10])');

a.overlaps(b);         // true
a.contained(b);        // false
a.contains(b);         // false
a.same(b);             // false
a.adjacent(TBox.fromText('TBOX X([5, 10])')); // true, the boxes touch at 5
a.adjacent(TBox.fromText('TBOX X([6, 10])')); // false
```

## Position predicates

Position is split across the two axes:

```ts
const a = TBox.fromText('TBOX XT([1, 5],[2020-01-01, 2020-02-01])');
const b = TBox.fromText('TBOX XT([3, 10],[2020-03-01, 2020-04-01])');

// On the X axis
a.left(b);             // true if max(a.x) < min(b.x)
a.overleft(b);         // true if max(a.x) <= max(b.x)
a.right(b);            // true if min(a.x) > max(b.x)
a.overright(b);        // true if min(a.x) >= min(b.x)

// On the T axis
a.before(b);           // true if max(a.t) < min(b.t)
a.overbefore(b);
a.after(b);
a.overafter(b);
```

## Set operations

```ts
const a = TBox.fromText('TBOXFLOAT X([1.0, 5.0])');
const b = TBox.fromText('TBOXFLOAT X([3.0, 10.0])');

const i = a.intersection(b);   // TBOXFLOAT X([3, 5])  (null if disjoint)
const u = a.union(b, false);   // TBOXFLOAT X([1, 10]) (strict=false allows non-touching)
```

## Math operations

### Expanding

```ts
import { IntSpan } from 'meos.js';

// Float box: expand by 0.5 on each side
const fb = TBox.fromText('TBOXFLOAT X([2.0, 8.0])');
const expanded = fb.expandFloat(0.5);  // TBOXFLOAT X([1.5, 8.5])

// Integer box: expand by 2 on each side
const ib = TBox.make(IntSpan.make(2, 8), null);
const expanded2 = ib.expandInt(2);  // TBOXINT X([0, 10))
```

> `expandInt` and `shiftScaleInt` require an **integer-typed** TBox.
> Using them on a float TBox (prefixed `TBOXFLOAT`) will throw a MEOS error.

### Shifting and scaling

```ts
import { IntSpan } from 'meos.js';

const ib = TBox.make(IntSpan.make(1, 5), null);
const shifted = ib.shiftValueInt(2);    // TBOXINT X([3, 7)), the width kept
const scaled  = ib.scaleValueInt(10);   // TBOXINT X([1, 12)), rescaled to width 10

const fb = TBox.fromText('TBOXFLOAT X([1.0, 5.0])');
const fs  = fb.shiftValueFloat(0.5);    // TBOXFLOAT X([1.5, 5.5])
```

### Rounding

```ts
const b = TBox.fromText('TBOXFLOAT X([1.567, 9.123])');
b.round(2); // TBOXFLOAT X([1.57, 9.12])
```

## Conversions

```ts
import { IntSpan, FloatSpan, TsTzSpan } from 'meos.js';

const b = TBox.fromText('TBOXFLOAT XT([1.5, 10.5],[2020-01-01, 2020-12-31])');

const xInt   = b.toIntspan() as IntSpan;      // X as IntSpan, [1, 11)
const xFloat = b.toFloatspan() as FloatSpan;  // X as FloatSpan, [1.5, 10.5]
const t      = b.toTstzspan() as TsTzSpan;    // T as TsTzSpan
```
