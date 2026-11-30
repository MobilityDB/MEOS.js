# Span Sets

A **span set** is an ordered collection of disjoint (non-overlapping, non-adjacent) spans of the same type.
It is the natural result of subtracting or taking the union of multiple ranges that do not merge into one.

MEOS.js provides four span-set types, each paired with its companion span type:

| Class | Companion span | 
|---|---|
| `IntSpanSet` | `IntSpan` |
| `FloatSpanSet` | `FloatSpan` |
| `DateSpanSet` | `DateSpan` |
| `TsTzSpanSet` | `TsTzSpan` |

## Creating a span set

### From a WKT string

```ts
import { initMeos, IntSpanSet } from 'meos.js';
await initMeos();

const ss = IntSpanSet.fromText('{[1, 5), [8, 12)}');
```

### From a single span

```ts
import { IntSpan, IntSpanSet } from 'meos.js';

const span = IntSpan.make(1, 10);
const ss   = span.toSpanset();  // {[1, 10)}, the span in a one-element set
```

### From WKB

```ts
const ss = IntSpanSet.fromText('{[1, 5), [8, 12)}');

const hexwkb = ss.asHexWKB();
const copy   = IntSpanSet.fromHexWKB(hexwkb);
const bytes  = ss.asBinary();      // Uint8Array
const again  = IntSpanSet.fromBinary(bytes);
```

## Navigating the spans

```ts
const ss = IntSpanSet.fromText('{[1, 5), [8, 12)}');

ss.numSpans();    // 2
ss.lower();       // 1   (lower bound of first span)
ss.upper();       // 12  (upper bound of last span)
ss.lowerInc();    // true
ss.upperInc();    // false

const first = ss.startSpan();    // IntSpan [1, 5)
const last  = ss.endSpan();      // IntSpan [8, 12)
const n     = ss.spanN(1);       // IntSpan [1, 5)  (1-based index, as in MEOS)
const bbox  = ss.span();         // IntSpan [1, 12) (bounding span)

first.free(); last.free(); n?.free(); bbox.free();
ss.free();
```

## Width

```ts
const ss = IntSpanSet.fromText('{[1, 5), [8, 12)}');

ss.width();          // 8   (sum of span widths: (5-1) + (12-8))
ss.width(true);      // 11  (bounding span width: 12 - 1)
```

## Topological predicates

All predicates accept either a companion span or another span set:

```ts
const a = IntSpanSet.fromText('{[1, 5), [8, 12)}');
const b = IntSpanSet.fromText('{[5, 8)}');
const s = IntSpan.fromText('[3, 6)');

a.adjacent(b);           // false (b lies between the spans of a, touching both)
a.overlaps(s);           // true  ([3,6) overlaps [1,5))
a.contained(s);          // false
a.contains(s);           // false ([3,6) not fully inside a)
```

## Set operations

```ts
const a = IntSpanSet.fromText('{[1, 5), [8, 12)}');
const b = IntSpan.fromText('[3, 9)');

const u = a.union(b);          // {[1, 12)}  (merged)
const i = a.intersection(b);  // {[3, 5), [8, 9)}
const m = a.minus(b);         // {[1, 3), [9, 12)}

u?.free(); i?.free(); m?.free();
a.free(); b.free();
```

## Distance

```ts
const a = IntSpanSet.fromText('{[1, 5)}');
const b = IntSpan.fromText('[8, 12)');

a.distance(b); // 4  (from 4, the last integer of a, to 8)
```

## Shifting and scaling

```ts
const ss = IntSpanSet.fromText('{[1, 5), [8, 12)}');

const shifted = ss.shift(10);   // {[11, 15), [18, 22)}
const scaled  = ss.scale(20);   // {[1, 8), [15, 22)}, rescaled to width 20
shifted.free(); scaled.free(); ss.free();
```

## Float-specific operations

`FloatSpanSet` supports the same math operations as `FloatSpan`:

```ts
import { FloatSpanSet } from 'meos.js';

const fs = FloatSpanSet.fromText('{[1.5, 5.5), [8.0, 12.0)}');

fs.ceil();         // {[2, 6), [8, 12)}, all bounds rounded up
fs.floor();        // {[1, 5), [8, 12)}, all bounds rounded down
fs.round(2);       // rounds all bounds to 2 decimal places
fs.degrees();      // converts all bounds from radians to degrees
fs.radians();      // converts all bounds from degrees to radians
```
