# Temporal Types

A **temporal type** tracks how a scalar value changes over time. Every temporal value is a
sequence of `(value, timestamp)` pairs with a defined interpolation between them.

MEOS.js provides four scalar temporal types:

| Class | Value type | Interpolation |
|---|---|---|
| `TBool` | `boolean` | Stepwise |
| `TInt` | `number` (integer) | Stepwise |
| `TFloat` | `number` (IEEE 754) | Linear or stepwise |
| `TText` | `string` | Stepwise |

## Subtypes

Every temporal type has three **subtypes** depending on how many instants it holds:

| Subtype | Shape | Example WKT |
|---|---|---|
| **Instant** | Single `(value, timestamp)` pair | `true@2024-01-01` |
| **Sequence** | Ordered list of instants with inclusive/exclusive bounds | `[1@2024-01-01, 5@2024-01-03]` |
| **SequenceSet** | Ordered set of non-overlapping sequences | `{[1@2024-01-01, 5@2024-01-03],[8@2024-02-01]}` |

The base class (`TBool`, `TInt`, …) accepts all three subtypes.  
Concrete subtype classes (`TBoolInst`, `TBoolSeq`, `TBoolSeqSet`, …) offer subtype-specific constructors.

## Creating temporal values

### From a WKT string

```ts
import { initMeos, TBool, TInt, TFloat, TText } from 'meos.js';
await initMeos();

const b = TBool.fromText('true@2024-01-01');
const i = TInt.fromText('[1@2024-01-01, 5@2024-01-03, 5@2024-01-07]');
const f = TFloat.fromText('[0.0@2024-01-01, 1.0@2024-01-31]');
const t = TText.fromText('{[hello@2024-01-01, hello@2024-01-15],[world@2024-02-01]}');
```

### From a constant value (instant)

```ts
import { TBoolInst, TIntInst } from 'meos.js';

// TBoolInst.make(value, timestampMicros)
// Timestamp is microseconds since 2000-01-01 UTC
const b = TBoolInst.make(true, 0n);   // t@2000-01-01 00:00:00+00
const i = TIntInst.make(42, 0n);
```

### From subtype constructors

```ts
import { TBoolInst, TBoolSeq, TBoolSeqSet, TSequence, TSequenceSet } from 'meos.js';

const seq1 = TSequence.make([
    TBoolInst.make(true,  0n),
    TBoolInst.make(false, 86_400_000_000n), // + 1 day in µs
], true, true, 'Step', true) as TBoolSeq;
const seq2 = TSequence.make([
    TBoolInst.make(true, 172_800_000_000n),
], true, true, 'Step', true) as TBoolSeq;

const ss = TSequenceSet.make([seq1, seq2], true) as TBoolSeqSet;
```

### Factory function

`wrapTemporal` returns the most specific class of a raw WASM pointer to a temporal value,
read from the value's header:

```ts
import { wrapTemporal, TBool } from 'meos.js';

const ptr = TBool.fromText('true@2024-01-01').ptr;
const typed = wrapTemporal(ptr); // a TBoolInst
```

## Reading values

```ts
const f = TFloat.fromText('[0.0@2024-01-01, 1.0@2024-01-31]');

f.startValue();    // 0
f.endValue();      // 1
f.numInstants();   // 2
f.valueN(1);       // 0  (1-based index, as in MEOS)
f.valueN(2);       // 1
f.interp();        // 'Linear'

f.free();
```

## Interpolation

Temporal floats can be **linear** (value changes continuously) or **stepwise** (value
stays constant until the next instant). The default for `TFloat` sequences is linear.

```ts
const step = TFloat.fromText('Interp=Step;[0.0@2024-01-01, 1.0@2024-01-15]');
step.interp(); // 'Step'

const lin = TFloat.fromText('[0.0@2024-01-01, 1.0@2024-01-15]');
lin.interp(); // 'Linear'
```

## Logical operations (TBool)

```ts
const a = TBool.fromText('[true@2024-01-01, true@2024-01-15]');
const b = TBool.fromText('[false@2024-01-01, true@2024-01-31]');

const n = a.tNot();          // temporal negation
const c = a.tAnd(b);         // temporal AND
const d = a.tOr(b);          // temporal OR
const e = a.tAnd(true);      // AND with constant

n.free(); c?.free(); d?.free(); e?.free();
```

### When-true / when-false

```ts
import { TsTzSpanSet } from 'meos.js';

const t = TBool.fromText('[true@2024-01-01, true@2024-01-15, false@2024-02-01]');

const whenTrue  = t.whenTrue() as TsTzSpanSet;        // {[2024-01-01, 2024-02-01)}
const whenFalse = t.tNot().whenTrue() as TsTzSpanSet;

whenTrue.free(); whenFalse.free();
```

## Arithmetic operations (TInt / TFloat)

```ts
const a = TFloat.fromText('[1.0@2024-01-01, 5.0@2024-01-05]');
const b = TFloat.fromText('[2.0@2024-01-01, 2.0@2024-01-05]');

const sum  = a.tAdd(b);       // temporal addition
const diff = a.tSub(b);       // temporal subtraction
const prod = a.tMul(2.0);     // multiply by constant
const quot = a.tDiv(2.0);     // divide by constant

sum?.free(); diff?.free(); prod?.free(); quot?.free();
```

### Aggregates

```ts
const f = TFloat.fromText('[0.0@2024-01-01, 10.0@2024-01-11]');

f.integral();          // area under the curve, value × microseconds: 4320000000000
f.twAvg();             // time-weighted average: 5
f.minValue();          // 0
f.maxValue();          // 10
```

## Restrictions

Restrict a temporal value to instants where the value satisfies a condition:

```ts
import { IntSet } from 'meos.js';

const i = TInt.fromText('[1@2024-01-01, 5@2024-01-05, 3@2024-01-10]');

const at3    = i.atValue(3);                         // only instants where value = 3
const not3   = i.minusValue(3);                      // all instants where value ≠ 3
const atVals = i.atValues(IntSet.fromText('{1, 3}')); // instants with value in {1, 3}

at3?.free(); not3?.free(); atVals?.free();
```

## Ever / always comparisons

```ts
const b = TBool.fromText('{true@2024-01-01, false@2024-01-02}');

b.eEqual(true);    // 1 (value is true at some point)
b.aEqual(true);  // 0 (value is not always true)
```

## Temporal comparisons

```ts
const i = TInt.fromText('[1@2024-01-01, 5@2024-01-05]');

// Returns a TBool that is true at each instant where the condition holds
const gt3 = i.tGreaterThan(3) as TBool;
const eq5 = i.tEqual(5) as TBool;

gt3.free(); eq5.free();
```

## Output formats

```ts
const f = TFloat.fromText('[0.0@2024-01-01, 1.0@2024-01-31]');

f.toString();    // WKT: "[0@2024-01-01 00:00:00+00, 1@2024-01-31 00:00:00+00]"
f.asMFJSON();    // MF-JSON string
f.asHexWKB();    // hex-encoded WKB
f.asBinary();    // WKB bytes (Uint8Array)

TFloat.fromMFJSON(f.asMFJSON());   // each reader reads what its writer writes
TFloat.fromHexWKB(f.asHexWKB());
(TFloat.fromBinary(f.asBinary()) as TFloat);
```

## Conversions

```ts
import { TBool, TInt } from 'meos.js';

const b = TBool.fromText('true@2024-01-01');

// TBool → TInt (true = 1, false = 0)
const asInt = b.toTint() as TInt;   // 1@2024-01-01 00:00:00+00
asInt.free();
b.free();
```
