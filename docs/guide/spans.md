# Spans

A **span** is a contiguous, ordered range between a lower bound and an upper bound.
Each bound is either *inclusive* (`[` / `]`) or *exclusive* (`(` / `)`).

MEOS.js provides four span types:

| Class | Element type | Unit |
|---|---|---|
| `IntSpan` | Integer | - |
| `FloatSpan` | Float (IEEE 754 double) | - |
| `DateSpan` | Calendar date | Days since 2000-01-01 (`DateADT`) |
| `TsTzSpan` | Timestamp with time zone | Microseconds since 2000-01-01 UTC (`TimestampTz`) |

## Creating a span

### From a WKT string

```ts
import { initMeos, IntSpan, FloatSpan, DateSpan, TsTzSpan } from 'meos.js';
await initMeos();

const a = IntSpan.fromText('[1, 10)');          // [1, 10)
const b = FloatSpan.fromText('[1.5, 10.5)');    // [1.5, 10.5)
const c = DateSpan.fromText('[2020-01-01, 2020-12-31]');
const d = TsTzSpan.fromText('[2020-01-01, 2020-12-31]');
```

### From explicit bounds

```ts
const s = IntSpan.make(1, 10);              // [1, 10)  (lowerInc=true, upperInc=false)
const t = IntSpan.make(1, 10, true, true);  // stored internally as [1, 11)
```

> **Note for integer spans:** MEOS normalises all integer spans to half-open form.
> `fromBounds(1, 10, true, true)` is stored as `[1, 11)`. `lower()` returns `1`, `upper()` returns `11`.

### From WKB

```ts
const s = IntSpan.make(1, 10);

const hexwkb = s.asHexWKB();
const copy = IntSpan.fromHexWKB(hexwkb);
const bytes = s.asBinary();      // Uint8Array
const again = IntSpan.fromBinary(bytes);
```

## Reading bounds

```ts
const s = IntSpan.make(1, 10); // [1, 10)
s.lower();    // 1
s.upper();    // 10
s.lowerInc(); // true
s.upperInc(); // false
s.width();    // 9  (upper - lower)
s.free();
```

## Topological predicates

```ts
const a = IntSpan.fromText('[1, 5)');
const b = IntSpan.fromText('[5, 10)');
const c = IntSpan.fromText('[3, 8)');

a.adjacent(b);         // true  ([1,5) touches [5,10) at 5)
a.overlaps(c);         // true  (share [3,5))
a.contained(c);        // false ([1,5) not in [3,8))
c.contains(a);         // false
```

## Position predicates

```ts
const a = IntSpan.fromText('[1, 5)');
const b = IntSpan.fromText('[7, 12)');

a.left(b);        // true  (max(a) < min(b))
a.overleft(b);    // true
b.right(a);       // true
```

## Distance

```ts
const a = IntSpan.fromText('[1, 5)');
const b = IntSpan.fromText('[8, 12)');

a.distance(b); // 4  (from 4, the last integer of a, to 8)
```

## Set operations

```ts
const a = IntSpan.fromText('[1, 8)');
const b = IntSpan.fromText('[5, 12)');

const u = a.union(b);           // {[1, 12)}, a span set
const i = a.intersection(b);   // [5, 8)    (null if disjoint)
const m = a.minus(b);          // {[1, 5)}, a span set (null if empty)

u?.free(); i?.free(); m?.free();
```

## Float-specific operations

`FloatSpan` supports additional mathematical operations:

```ts
const f = FloatSpan.make(1.5, 10.5);

f.expand(0.5);     // [1, 11)
f.ceil();          // [2, 11)  (bounds rounded up)
f.floor();         // [1, 10)  (bounds rounded down)
f.round(1);        // [1.5, 10.5)  (1 decimal place)
f.degrees();       // bounds converted from radians to degrees
f.radians();       // bounds converted from degrees to radians
```

## Conversions

```ts
const i = IntSpan.make(1, 10);
const f = i.toFloatspan();  // a FloatSpan, [1, 9]: the integers 1 to 9
i.free(); f.free();
```
