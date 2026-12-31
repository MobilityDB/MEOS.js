# MEOS.js

[![npm version](https://img.shields.io/npm/v/meos.js)](https://www.npmjs.com/package/meos.js)
[![docs](https://img.shields.io/badge/docs-mobilitydb.github.io-1f6feb)](https://mobilitydb.github.io/MEOS.js/)
[![WebAssembly Memory64](https://img.shields.io/badge/WebAssembly-Memory64-654ff0)](#requirements)

<div align="center">
    
**[Documentation](https://mobilitydb.github.io/MEOS.js/) · [Examples](https://github.com/MobilityDB/MEOS.js-examples) · [MobilityDB](https://mobilitydb.com/)**

</div>

TypeScript/JavaScript bindings for [MEOS](https://libmeos.org/), the C library that powers [MobilityDB](https://mobilitydb.com/) spatiotemporal types.

MEOS is compiled to WebAssembly (wasm64/MEMORY64) via [Emscripten](https://emscripten.org/). MEOS.js wraps the resulting `.wasm` module in a typed TypeScript API so you can work with temporal values, spans, sets, and bounding boxes in Node.js or the browser.

```bash
npm install meos.js
```

> Requires a runtime with WebAssembly MEMORY64 (Node.js 22+, or a recent browser).

## Table of contents
- [Requirements](#requirements)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Using from JavaScript](#using-from-javascript)
- [Code Generation](#code-generation)
- [Tests](#tests)
- [Doc](#doc)
- [Memory management](#memory-management)
- [Viewers](#viewers)
- [DeckGL integration](#deckgl-integration)
- [Use Case Examples](#use-case-examples)

## Requirements

- **Docker**: only needed to build the WASM module from source. Not needed if you use the prebuilt files.
- **A JS engine with WebAssembly MEMORY64 support**: needed to *run* MEOS.js, because `meos.wasm` is compiled with `-sMEMORY64=1`. In practice:
    - server-side: **Node.js 22+**
    - browser-side: recent Chromium-based browsers or Firefox with the MEMORY64 proposal enabled

  `initMeos()` probes for MEMORY64 at startup and throws a clear error if the engine doesn't support it.

> **Node.js 22+** is additionally required to run the tests, the code generator, the TypeScript build and the docs. Not needed for the WASM build itself.

## Project Structure

```
MEOS.js/
├── codegen/                         ← Code generator
│   ├── res/
│   │   ├── meos-idl.json            ← MEOS API description (derived, not committed)
│   │   ├── bindings_c_header.c.template
│   │   └── functions_ts_header.ts.template
│   ├── FunctionsGenerator.ts        ← Emits the C glue + TS bindings
│   └── ObjectGenerator.ts           ← Emits the object layer from the catalog's objectModel
├── core/
│   ├── c-src/
│   │   └── bindings.c               ← Generated C glue
│   ├── functions/
│   │   ├── functions.generated.ts   ← Generated TS bindings
│   │   ├── constants.generated.ts   ← Generated constants of the MEOS macros
│   │   └── errors.generated.ts      ← Generated MEOS error codes and exception classes
│   ├── objects/
│   │   └── objects.generated.ts     ← Generated object layer, the classes `meos.js` exports
│   ├── runtime/
│   │   └── meos.ts                  ← WASM module loader
│   └── index.ts                     ← Public exports
├── GAP-LEDGER.md                    ← Generated: what the object layer defers, and why
├── viewer/                          ← `meos.js/viewer`, what every map viewer shares
├── deckgl/                          ← `meos.js/deckgl`, the deck.gl adapter and layers
├── wasm/                            ← Build output (meos.js, meos.wasm)
├── test/                            ← Unit tests (node:test + tsx)
├── docs/                            ← TypeDoc + VitePress sources & HTML
├── Dockerfile                       ← Multi-stage build: MEOS → WASM
└── package.json
```

The two-layer architecture consists of:
- **`codegen/`**: reads `codegen/res/meos-idl.json` and generates `core/c-src/bindings.c`, `core/functions/functions.generated.ts` and `core/functions/constants.generated.ts`, then `core/objects/objects.generated.ts` from the catalog's `objectModel`.
- **`core/`**: implements the high-level typed wrappers on top of the generated bindings, plus the runtime that loads the WASM module.

## Installation

### Use meos.js in your project

```bash
npm install meos.js
```

The published package bundles the compiled WASM module, so you need neither Docker nor a source checkout. What a map viewer needs is available under `meos.js/viewer` (see [Viewers](#viewers)), and the optional deck.gl integration under `meos.js/deckgl` (see [DeckGL integration](#deckgl-integration)).

> Requires a runtime with WebAssembly MEMORY64 (Node.js 22+, or a recent browser). See [Requirements](#requirements).

### Develop MEOS.js from source

Only needed to work on MEOS.js itself.

#### 1. Get the WASM module

```bash
docker build --output type=local,dest=./wasm --target wasm .
```

This produces `wasm/meos.js` and `wasm/meos.wasm`. The first build may take a while as it compiles PROJ, SQLite, JSON-C, H3, GDAL, and MobilityDB from source.

#### 2. Install dependencies

```bash
npm install
```

#### 3. Run the tests

```bash
npm test
```

### Build a release

A release links the library of the MobilityDB commit whose surface its committed wrappers describe,
so the module binds exactly that surface. The build names the commit:

```bash
docker build --build-arg MOBILITYDB_COMMIT=<sha> --output type=local,dest=./wasm --target wasm .
npm test
npm pack
```

The commit is the one `GAP-LEDGER.md` records, which the committed wrappers are generated from, and
the version is the one `package.json` states, the only place it is written. `npm version <version>
--no-git-tag-version` writes it there and in `package-lock.json`, and `npm pack` writes it into the
module that answers it (`MEOSJS_VERSION`).

## Using from JavaScript

MEOS.js is written in TypeScript for maintainability but ships as **plain JavaScript** (ES2022 / ESM) with bundled type declarations. You can use it from any JavaScript project without TypeScript in your toolchain.

`npm run build:ts` emits `dist/core/*.js` (the runtime) plus `dist/core/*.d.ts` (the types). From a plain JS file:

```js
import { initMeos, TsTzSpan } from 'meos.js';

await initMeos();
const span = TsTzSpan.fromText('[2020-01-01, 2021-01-01)');
console.log(span.toString());
span.free();
```

Everything works identically: every class (`TBool`, `TInt`, `TFloat`, `TGeomPoint`, ...), the factory `wrapTemporal`, the `using` / `[Symbol.dispose]` lifecycle (ES2023, not TS-specific). The bundled `.d.ts` files also give you IDE autocompletion and hover-docs in `.js` files.

The only thing TypeScript users get extra is **compile-time type checking at write-time**; the runtime surface is the same.

## Code Generation

The `codegen/` directory contains the generator that produces `core/c-src/bindings.c` and `core/functions/functions.generated.ts` from the [MEOS API](https://github.com/MobilityDB/MEOS-API) description file (`codegen/res/meos-idl.json`).

`meos-idl.json` is derived from MobilityDB rather than committed: the WASM build clones MobilityDB at `master`, so a tracked catalog would name a different commit than the library the module links against, and the two drift apart with nothing reporting it. The projection it produces — `bindings.c` and `functions.generated.ts` — is committed, because that is what a consumer of the published package compiles against.

**When to regenerate**: whenever the MEOS surface moves, or whenever `FunctionsGenerator.ts` / the templates change.

### The object layer

`codegen/ObjectGenerator.ts` projects the catalog's `objectModel`, the class hierarchy MEOS-API states for every binding, onto TypeScript, as the object generators of MEOS.NET and GoMEOS project it onto C# and Go. It writes one class per model class, with `extends` following the model's parent edges (`TFloatSeq` → `TFloat` → `TNumber` → `Temporal`). Each method is the model's canonical `ooName` and delegates to the flat wrapper `FunctionsGenerator.ts` emits for its function. A `wrap<Root>` factory reads a value's runtime type from its header, at the offset the catalog's struct layout gives, and returns the concrete class. The package's main export, `meos.js`, is that layer, as its subpath `meos.js/objects` is:

```ts
import { initMeos, TFloat } from 'meos.js';

await initMeos();
using seq = TFloat.fromText('[1@2000-01-01, 3@2000-01-02]');   // a TFloatSeq
console.log(seq.values(), seq.toString());
```

The operators the model assigns a class (`classes.<Class>.operators`: comparisons, arithmetic, distances, set and position operators) become one method per name, which chooses the MEOS function by its arguments' types, since TypeScript has no overloading: `tfloat.tAdd(1)` calls `add_tfloat_float`, `tfloat.nad(box)` calls `nad_tfloat_tbox`, and an argument the class's own overloads do not take goes to the inherited operator. An operation with its value on the right that another member answers (`10 + tfloat`, `tfloat.tAdd(10)`) has no method of its own, and one that none answers is a static member taking both operands (`TFloat.tSub(10, tfloat)` is `10 - tfloat`), as the model makes it (`receiver: none`).

The sets, spans and span sets the package root exports (`IntSet`, `FloatSpan`, `TsTzSpanSet`, the generic `Set`, `Span` and `SpanSet`, …) are these generated classes. Their methods are the model's canonical names (`IntSpan.fromText`, `IntSpan.make(1, 5)`, `asBinary`, `fromBinary`, `toSpanset`), an index such as `valueN(n)` counts from 1 as MEOS and SQL do, and a time duration or distance is the `Interval` value `{ time, day, month }` MEOS takes and answers, `time` in microseconds.

A method the model assigns but no marshalling rule can carry is left out and listed in `GAP-LEDGER.md` with the contract it lacks. The generator never fills such a gap by hand.

### Running the generator

```bash
npm run generate
```

This reads `codegen/res/meos-idl.json`, applies the templates in `codegen/res/`, and overwrites the generated files.

> **Do not edit `bindings.c`, `functions.generated.ts`, `constants.generated.ts`, `objects.generated.ts` or `GAP-LEDGER.md` manually**: any change will be lost the next time the generator runs. Manual overrides live in the templates (`codegen/res/*_header.*.template`).

### Deriving the catalog

One command derives the catalog from the latest MobilityDB master and regenerates this binding's surface from it:

```bash
tools/refresh-from-master.sh
```

It runs the shared `refresh-binding.sh` in [MEOS-API](https://github.com/MobilityDB/MEOS-API) — the same recipe CI's `provision-meos` action runs, so the by-hand path and the CI path cannot drift. The per-binding last leg is in `tools/refresh.conf`. Pass `--mdb <path>` to refresh against a local MobilityDB branch instead of master.

CI derives the catalog the same way on every push and fails when the committed projection differs from the freshly derived one. Each day MobilityDB master moves, `meos-surface-refresh.yml` opens the pull request that regenerates the projection.

## Tests

Unit tests live in `test/` and use Node's built-in test runner with `tsx` for on-the-fly TypeScript transpilation.

### Run all tests

```bash
npm test
```

### Run a specific test file

```bash
node --import tsx/esm --test test/types/boxes/test_TBox.ts
```

### Run a specific test by name

```bash
node --import tsx/esm --test --test-name-pattern="fromText" test/types/boxes/test_tbox.ts
```

## Doc

The API reference is generated by [TypeDoc](https://typedoc.org/) and served by [VitePress](https://vitepress.dev/). The published site lives at **https://mobilitydb.github.io/MEOS.js/** and is rebuilt by `.github/workflows/docs.yml` on every push to `main`.

### Build the API reference only

```bash
npm run docs:api
```

This invokes TypeDoc with the config in `typedoc.json` and writes Markdown pages to `docs/api/`.

### Run the docs site locally (with hot reload)

```bash
npm run docs:dev
```

### Build the static docs site

```bash
npm run docs:build
```

The output is placed under `docs/.vitepress/dist/`, which is what the GitHub Pages workflow deploys.

### Preview the built site

```bash
npm run docs:preview
```

## Memory management

Every MEOS.js object wraps a raw pointer allocated in WASM memory. This memory is **not** managed by the JavaScript garbage collector and must be freed explicitly.

**Option 1: manual `free()`**

```ts
const span = TsTzSpan.fromText('[2020-01-01, 2021-01-01)');
// ... use span ...
span.free();
```

**Option 2: `using`**

All types implement `[Symbol.dispose]()`, so you can use the [Explicit Resource Management](https://github.com/tc39/proposal-explicit-resource-management) syntax. The object is freed automatically when the block exits, even if an exception is thrown.

```ts
{
    using span = TsTzSpan.fromText('[2020-01-01, 2021-01-01)');
    console.log(span.toString());
} // span.free() called automatically here
```

> `using` requires TypeScript 5.2+ with `"lib": ["ES2022"]` or `"ESNext"` in `tsconfig.json`.

## Viewers

`meos.js/viewer` holds what every viewer needs whatever library draws its map, and depends on none. It reads moving objects as temporal points, from a file or from a server, and asks MEOS where each one is at the time of a clock:

```ts
import { initMeos } from 'meos.js';
import { positionAt, tgeompointsFromCollection, tgeompointsFromHexWKB } from 'meos.js/viewer';

await initMeos();
// The trips of a file, one hex WKB per line
const res = await fetch('data/trips.hexwkb');
const trips = tgeompointsFromHexWKB(await res.text());
// The trips of a collection of an OGC API – Moving Features server, such as MobilityAPI
const served = await tgeompointsFromCollection('http://localhost:8080', 'trips');
// Where a trip is at a timestamp, or null when it is not defined at it
const position = positionAt(trips[0], trips[0].startTimestamptz());   // [x, y] | null
```

The viewers of the ecosystem are built on it: [MobilityLeaflet](https://github.com/MobilityDB/MobilityLeaflet), [MobilityOpenLayers](https://github.com/MobilityDB/MobilityOpenLayers), [MobilityGeoServer](https://github.com/MobilityDB/MobilityGeoServer) and [MobilityDeck](https://github.com/MobilityDB/MobilityDeck). Since [MobilityAPI](https://github.com/MobilityDB/MobilityAPI) serves the trips of MobilityDB and of the other engines, each of them plays the trips of any engine.

See the [Viewers guide](https://mobilitydb.github.io/MEOS.js/guide/viewer) for each function and an animation.

## DeckGL integration

MEOS.js ships an optional, framework-free adapter for rendering temporal points with [deck.gl](https://deck.gl/)'s `TripsLayer`. It lives in two sub-exports so the core library never depends on deck.gl or React:

| Import | Depends on | Contents |
|---|---|---|
| `meos.js/deckgl` | nothing (only MEOS.js) | adapter, browser-side temporal helpers and shapes at a time |
| `meos.js/deckgl/layer` | `@deck.gl/*` (peer) | ready-to-use layer factories |

`@deck.gl/core`, `@deck.gl/geo-layers` and `@deck.gl/layers` are declared as **optional peer dependencies**: installing `meos.js` does not pull them in. Install them yourself when you use `meos.js/deckgl/layer`.

### Adapter

`tgeompointsToTrips` converts temporal points into the `{ path, timestamps }` shape `TripsLayer` expects, placing every trip on a single shared animation clock:

```ts
import { initMeos, TGeomPoint } from 'meos.js';
import { tgeompointsToTrips } from 'meos.js/deckgl';

await initMeos();
const trajectories = [/* TGeomPoint, … */];
const { trips, timeOrigin, timeRange } = tgeompointsToTrips(trajectories);
// trips: { path: [lng, lat][]; timestamps: number[] }[]
```

A trajectory with temporal gaps (a sequence set) maps to several `path`s.

### Browser-side temporal logic

The same sub-export wraps common MobilityDB operations so the temporal work runs in the browser instead of on a server:

```ts
import { atGeometry, atTime, tripsWithSpeed } from 'meos.js/deckgl';

atGeometry(t, 'POLYGON((…))');                            // clip to a zone   (tpoint_at_geom)
atTime(t, '[2024-01-15 09:00+00, 2024-01-15 09:10+00]');  // clip to a period (temporal_at_tstzspan)
tripsWithSpeed(t);                                        // trips + per-vertex speed (tpoint_speed)
```

### Ready-to-use layer

```ts
import { tripsLayerFromTGeompoints } from 'meos.js/deckgl/layer';

const layer = tripsLayerFromTGeompoints(trajectories, {
    currentTime,
    trailLength: 180,
    widthMinPixels: 4,
});
```

The layer renders standalone or **interleaved over a MapLibre basemap**, so it can sit on top of an existing map.

See the [DeckGL guide](https://mobilitydb.github.io/MEOS.js/guide/deckgl) for the full API.

## Use Case Examples

A complete, animated end-to-end demo (MEOS.js → adapter → `TripsLayer` interleaved over MapLibre, with in-browser zone/time/speed controls) lives in the [MEOS.js-examples](https://github.com/MobilityDB/MEOS.js-examples) repository.

### Ports of the MEOS examples

[MEOS.js-examples](https://github.com/MobilityDB/MEOS.js-examples) holds the ports of the C programs of MobilityDB's `meos/examples`, a comparison of each with its C program, and the browser demos and notebooks.

[Span]: https://mobilitydb.github.io/MEOS.js/api/classes/Span
[SpanSet]: https://mobilitydb.github.io/MEOS.js/api/classes/SpanSet
[IntSpan]: https://mobilitydb.github.io/MEOS.js/api/classes/IntSpan
[IntSpanSet]: https://mobilitydb.github.io/MEOS.js/api/classes/IntSpanSet
[IntSet]: https://mobilitydb.github.io/MEOS.js/api/classes/IntSet
[FloatSpan]: https://mobilitydb.github.io/MEOS.js/api/classes/FloatSpan
[FloatSpanSet]: https://mobilitydb.github.io/MEOS.js/api/classes/FloatSpanSet
[FloatSet]: https://mobilitydb.github.io/MEOS.js/api/classes/FloatSet
[BigIntSpan]: https://mobilitydb.github.io/MEOS.js/api/classes/BigIntSpan
[BigIntSpanSet]: https://mobilitydb.github.io/MEOS.js/api/classes/BigIntSpanSet
[BigIntSet]: https://mobilitydb.github.io/MEOS.js/api/classes/BigIntSet
[TextSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TextSet
[TsTzSpan]: https://mobilitydb.github.io/MEOS.js/api/classes/TsTzSpan
[TsTzSpanSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TsTzSpanSet
[TsTzSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TsTzSet
[DateSpan]: https://mobilitydb.github.io/MEOS.js/api/classes/DateSpan
[DateSpanSet]: https://mobilitydb.github.io/MEOS.js/api/classes/DateSpanSet
[DateSet]: https://mobilitydb.github.io/MEOS.js/api/classes/DateSet
[TBox]: https://mobilitydb.github.io/MEOS.js/api/classes/TBox
[STBox]: https://mobilitydb.github.io/MEOS.js/api/classes/STBox
[TBool]: https://mobilitydb.github.io/MEOS.js/api/classes/TBool
[TBoolInst]: https://mobilitydb.github.io/MEOS.js/api/classes/TBoolInst
[TBoolSeq]: https://mobilitydb.github.io/MEOS.js/api/classes/TBoolSeq
[TBoolSeqSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TBoolSeqSet
[TInt]: https://mobilitydb.github.io/MEOS.js/api/classes/TInt
[TIntInst]: https://mobilitydb.github.io/MEOS.js/api/classes/TIntInst
[TIntSeq]: https://mobilitydb.github.io/MEOS.js/api/classes/TIntSeq
[TIntSeqSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TIntSeqSet
[TFloat]: https://mobilitydb.github.io/MEOS.js/api/classes/TFloat
[TFloatInst]: https://mobilitydb.github.io/MEOS.js/api/classes/TFloatInst
[TFloatSeq]: https://mobilitydb.github.io/MEOS.js/api/classes/TFloatSeq
[TFloatSeqSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TFloatSeqSet
[TText]: https://mobilitydb.github.io/MEOS.js/api/classes/TText
[TTextInst]: https://mobilitydb.github.io/MEOS.js/api/classes/TTextInst
[TTextSeq]: https://mobilitydb.github.io/MEOS.js/api/classes/TTextSeq
[TTextSeqSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TTextSeqSet
[TGeomPoint]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeomPoint
[TGeomPointInst]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeomPointInst
[TGeomPointSeq]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeomPointSeq
[TGeomPointSeqSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeomPointSeqSet
[TGeogPoint]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeogPoint
[TGeogPointInst]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeogPointInst
[TGeogPointSeq]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeogPointSeq
[TGeogPointSeqSet]: https://mobilitydb.github.io/MEOS.js/api/classes/TGeogPointSeqSet
