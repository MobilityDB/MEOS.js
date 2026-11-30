# Sets

A **set** is an ordered collection of distinct values of a single type.
Unlike a span set (which holds ranges), a set holds individual discrete values.

MEOS.js provides four set types:

| Class | Value type | Unit |
|---|---|---|
| `IntSet` | Integer | - |
| `FloatSet` | Float (IEEE 754 double) | - |
| `DateSet` | Calendar date | Days since 2000-01-01 |
| `TsTzSet` | Timestamp with time zone | Microseconds since 2000-01-01 UTC |

## Creating a set

### From a WKT string

```ts
import { initMeos, IntSet, FloatSet, DateSet, TsTzSet } from 'meos.js';
await initMeos();

const a = IntSet.fromText('{1, 3, 7, 15}');
const b = FloatSet.fromText('{1.5, 3.0, 7.25}');
const c = DateSet.fromText('{2020-01-01, 2020-06-15, 2020-12-31}');
const d = TsTzSet.fromText('{2020-01-01, 2020-06-15, 2020-12-31}');
```

### From WKB

```ts
import { IntSet } from 'meos.js';

const a = IntSet.fromText('{1, 3, 7, 15}');

const hexwkb = a.asHexWKB();
const copy   = IntSet.fromHexWKB(hexwkb);
const bytes  = a.asBinary();      // Uint8Array
const again  = IntSet.fromBinary(bytes);
```

## Navigating values

```ts
const s = IntSet.fromText('{1, 3, 7, 15}');

s.numValues();    // 4
s.startValue();   // 1   (smallest)
s.endValue();     // 15  (largest)
s.valueN(1);      // 1   (1-based index, as in MEOS)
s.valueN(3);      // 7
```

## Topological predicates

```ts
const a = IntSet.fromText('{1, 3, 7}');
const b = IntSet.fromText('{3, 7, 20}');

a.overlaps(b);        // true  (share {3, 7})
a.contained(b);       // false (1 not in b)
b.contains(a);        // false
a.eq(b);              // false
```

## Position predicates

```ts
const a = IntSet.fromText('{1, 3}');
const b = IntSet.fromText('{7, 15}');

a.left(b);        // true  (max(a)=3 < min(b)=7)
a.overleft(b);    // true
b.right(a);       // true
b.overright(a);   // true
```

## Distance

```ts
const a = IntSet.fromText('{1, 3}');
const b = IntSet.fromText('{7, 15}');

a.distance(b); // 4  (gap between 3 and 7)
```

## Set operations

```ts
const a = IntSet.fromText('{1, 3, 7}');
const b = IntSet.fromText('{3, 7, 20}');

const u = a.union(b);          // {1, 3, 7, 20}
const i = a.intersection(b);  // {3, 7}  (null if disjoint)
const m = a.minus(b);         // {1}     (null if empty)

u?.free(); i?.free(); m?.free();
```

## Shifting and scaling

```ts
const s = IntSet.fromText('{1, 3, 7}');

const shifted = s.shift(10);   // {11, 13, 17}
shifted.free(); s.free();
```

## Conversions

```ts
import { IntSet, DateSet } from 'meos.js';

const i = IntSet.fromText('{1, 3, 7}');
const f = i.toFloatset();   // a FloatSet, {1, 3, 7}
i.free(); f.free();

const d = DateSet.fromText('{2020-01-01, 2020-06-15}');
const t = d.toTstzset();    // a TsTzSet, the timestamps at midnight UTC
d.free(); t.free();
```

## Bounding span and span set

Every set can be projected to its bounding span or a span set of unit spans; an integer
span is canonical, its upper bound exclusive:

```ts
const s = IntSet.fromText('{1, 3, 7}');

const span    = s.toSpan();     // an IntSpan, [1, 8)
const spanset = s.toSpanset();  // an IntSpanSet, {[1, 2), [3, 4), [7, 8)}
```
