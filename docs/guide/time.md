# Time Types

MEOS.js has three families of time-related types.
Each family mirrors the structure of the number types: a span, a span set, and a set.

| Family | Span | Span Set | Set |
|---|---|---|---|
| Calendar dates | `DateSpan` | `DateSpanSet` | `DateSet` |
| Timestamps with tz | `TsTzSpan` | `TsTzSpanSet` | `TsTzSet` |

## Internal representation

### DateADT

Calendar dates are stored as **days since 2000-01-01** (a `number` alias called `DateADT`).
Day 0 = 2000-01-01, day 1 = 2000-01-02, day -1 = 1999-12-31.

### TimestampTz

Timestamps are stored as **microseconds since 2000-01-01 00:00:00 UTC**
(a `bigint` alias called `TimestampTz`).

### Interval

A duration is an `Interval`, `{ time, day, month }`: `time` in microseconds (a `bigint`),
`day` and `month` counted apart, as in PostgreSQL.

## Date spans

A date span is canonical: an inclusive upper bound becomes the exclusive bound of the next day.

```ts
import { initMeos, DateSpan } from 'meos.js';
await initMeos();

const s = DateSpan.fromText('[2020-01-01, 2020-12-31]');

s.toString();     // "[2020-01-01, 2021-01-01)"
s.lower();        // 7305, the DateADT of 2020-01-01
s.upper();        // 7671, the DateADT of 2021-01-01
s.lowerInc();     // true
s.upperInc();     // false
s.duration();     // { time: 0n, day: 366, month: 0 }
s.distance(DateSpan.fromText('[2021-06-01, 2021-12-31]')); // 152, the gap in days
```

### Creating from raw DateADT values

Convert a JS `Date` to `DateADT` manually:

```ts
import { DateSpan } from 'meos.js';

function toDateADT(date: Date): number {
  const epoch2000 = Date.UTC(2000, 0, 1);
  return Math.floor((date.getTime() - epoch2000) / 86_400_000);
}

const lower = toDateADT(new Date('2020-01-01'));
const upper = toDateADT(new Date('2020-12-31'));
const s = DateSpan.make(lower, upper, true, true);   // [2020-01-01, 2021-01-01)
```

### Converting to TsTzSpan

```ts
import { DateSpan, TsTzSpan } from 'meos.js';

const ds = DateSpan.fromText('[2020-01-01, 2020-12-31]');
const ts = ds.toTstzspan() as TsTzSpan; // [2020-01-01 00:00:00+00, 2021-01-01 00:00:00+00)
```

## Date span sets

The functions that answer the n-th element count from 1, as in MEOS.

```ts
import { DateSpanSet } from 'meos.js';

const ss = DateSpanSet.fromText('{[2020-01-01, 2020-06-01), [2020-09-01, 2020-12-31]}');

ss.numSpans();  // 2
ss.lower();     // DateADT of 2020-01-01
ss.upper();     // DateADT of 2021-01-01
ss.numDates();  // 4, the bounds of the spans
ss.startDate(); // DateADT of 2020-01-01
ss.endDate();   // DateADT of 2021-01-01
ss.dateN(1);    // DateADT of 2020-01-01

const shifted = ss.shift(30);   // {[2020-01-31, 2020-07-01), [2020-10-01, 2021-01-31)}
```

`shift` moves the bounds, `scale` sets the width, and `shiftScale(shift, width)` does both.

## Timestamp spans

```ts
import { TsTzSpan } from 'meos.js';

const s = TsTzSpan.fromText('[2020-01-01, 2020-12-31]');

s.lower();      // 631152000000000n, the TimestampTz of 2020-01-01
s.upper();      // 662688000000000n, the TimestampTz of 2020-12-31
s.duration();   // { time: 0n, day: 365, month: 0 }
```

`adjacent` on `TsTzSpan` delegates to the MEOS C implementation, which correctly
handles exclusive-bound adjacency at the microsecond level.

## Timestamp span sets

```ts
import { TsTzSpanSet } from 'meos.js';

const ss = TsTzSpanSet.fromText(
  '{[2020-01-01, 2020-06-01), [2020-09-01, 2020-12-31]}'
);

ss.numTimestamps();     // 4, the bounds of the spans
ss.startTimestamptz();  // TimestampTz of 2020-01-01
ss.endTimestamptz();    // TimestampTz of 2020-12-31
ss.timestamptzN(1);     // TimestampTz of 2020-01-01

ss.duration();          // { time: 0n, day: 273, month: 0 }, the sum of the spans
ss.duration(true);      // { time: 0n, day: 365, month: 0 }, the bounding span
```

## Timestamp sets

```ts
import { TsTzSet } from 'meos.js';

const s = TsTzSet.fromText('{2020-01-01, 2020-06-15, 2020-12-31}');

s.numValues();    // 3
s.startValue();   // TimestampTz of 2020-01-01
s.valueN(2);      // TimestampTz of 2020-06-15

const dates = s.toDateset();   // {2020-01-01, 2020-06-15, 2020-12-31}, a DateSet
```
