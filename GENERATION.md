# MEOS.js generation

MEOS.js is a projection of the MEOS-API catalog (`meos-idl.json`), derived from MobilityDB master.
This document states the rule every MobilityDB binding follows, as MobilityDB's
`doc/contributing/generation/BINDINGS.md` writes it, and how MEOS.js meets each part of it.

## The generators

- `codegen/FunctionsGenerator.ts` writes the flat layer: the C wrappers of `core/c-src/bindings.c`,
  which the WebAssembly module exports, and their TypeScript calls in
  `core/functions/functions.generated.ts`.
- `codegen/ObjectGenerator.ts` writes the object layer, `core/objects/objects.generated.ts`, from the
  catalog's `objectModel`; the package exports it as `meos.js/objects`.
- `npm run generate` runs both over `codegen/res/meos-idl.json`; `npm run build:wasm` builds the
  module from MobilityDB master (`Dockerfile`).

## The rule, part by part

1. **A binding binds every catalog function of an enabled family.** The flat layer keeps no list of
   headers or families: its headers are those of the functions it binds, read from the catalog, so a
   new family reaches it with the next catalog. No build option drops a family.
2. **A binding has two layers.** MEOS.js departs from this part: its flat layer binds the functions
   the catalog states `public` (`api`) and leaves the internal ones out, where the rule binds them in
   the low-level layer and leaves the `meos_internal` group out of the user-facing one only.
3. **A function is declared from its catalog signature.** MEOS.js departs from this part. Each C
   wrapper and its TypeScript call are written from the catalog signature, but the wrappers call
   MEOS through the prototypes of the headers `bindings.c` includes, one `#include` per catalog
   `file`; the catalog's `include` field, the header's path under the install directory, is not read.
4. **A binding generates from the catalog of the MEOS it builds against.** CI derives the catalog
   through MEOS-API's `provision-meos` action at MobilityDB master (`.github/workflows/build.yml`),
   and the `Dockerfile` builds the module from a clone of master. MEOS.js departs from this part in
   two ways: the catalog is parsed from the source checkout (`build-libmeos` keeps its default,
   `false`), not from the installed headers, and the module and the catalog are two clones of master,
   which name one commit only while master does not move between them.
5. **A binding's object layer is generated from the catalog's object model.**
   `objects.generated.ts` is the object model's projection, 155 classes, and the package's main
   export, `meos.js`, exports it whole, as the subpath `meos.js/objects` does.

## What is written by hand

`core/functions/errors.ts`, `ptr_array.ts`,
`wkb.ts`, `version.ts` (MEOS.js's own version, which the catalog does not state), `core/runtime/meos.ts`
and `core/index.ts`.

## What is open

- Rule 2: the flat layer binds the internal functions too.
- Rule 3: the wrappers declare each prototype from the catalog signature, and include a header,
  by its `include` path, only for the types it defines.
- Rule 4: the catalog is derived from the installed headers of the MEOS the module links, one commit.
- Rule 5: the object model assigns `tpointinst_make` no class, so a temporal point instant of a
  geometry is built through the flat layer; and the value a `text **` out-parameter answers
  (`TText.valueAtTimestamptz`) is a `Text` the layer cannot read as a string, where every other
  `text` crosses as one.
