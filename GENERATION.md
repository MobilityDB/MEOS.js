# MEOS.js generation

MEOS.js is a projection of the MEOS-API catalog (`meos-idl.json`), derived from MobilityDB master.
This document states the rule every MobilityDB binding follows, as MobilityDB's
`doc/contributing/generation/BINDINGS.md` writes it, and how MEOS.js meets each part of it.

## The generators

- `codegen/FunctionsGenerator.ts` writes the flat layer: the C wrappers of `core/c-src/bindings.c`,
  which the WebAssembly module exports, and their TypeScript calls in
  `core/functions/functions.generated.ts`; and, in `core/functions/constants.generated.ts`, a
  constant for each macro of a MEOS header the catalog states a value for, named as MEOS names it
  (`WKB_XDR`), and for each value of an enum of a MEOS header a binding passes as a number, the
  error codes and levels among them (`MEOS_ERR_INVALID_ARG`, `MEOS_WARNING`), which the package
  exports beside the classes. An enum the catalog gives a text pair crosses as its text, so its
  values are no constant.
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
   parsed from the installed headers of a libmeos build (`build-libmeos: 'true'`), and the
   `Dockerfile` builds the module from a clone of master. MEOS.js departs from this part in one
   way: the module and the catalog are two clones of master, which name one commit only while
   master does not move between them.
5. **A binding's object layer is generated from the catalog's object model.**
   `objects.generated.ts` is the object model's projection, 155 classes, and the package's main
   export, `meos.js`, exports it whole, as the subpath `meos.js/objects` does.
   A function whose catalog signatures state the columns of its rows (`sqlSignatures[].columns`)
   answers an array of records, one a row, or the record of its one row, as every binding does
   (#asRows): the record is an interface of `readonly` fields, the columns in their order in
   camel case (`W` is `w`, `frame_id` is `frameId`), named after the SQL type of the row, each
   word spelled as the class of that name spells it (`time_tfloat` is `TimeTFloat`,
   `int_tstzspanset` is `IntTsTzSpanSet`), or after the SQL function where the row is a `record`
   (`jsonbEach` is `JsonbEach`). A member whose signatures over a class name several records goes
   to the classes below it, each answering its own (`TFloat.timeSplit` answers `TimeTFloat[]`). A
   struct of the record's name and fields stands for it (`GeomVal`); one of other fields
   (`ValueCount`, which carries a percent) is declared in the module alone, and the generation
   stops if a member of the layer answers or takes it. Over the catalog of MobilityDB
   `b4b85824c2` the layer declares 66 records.
   The arrays a function fills beside the one it answers follow it in a tuple, or are the fields of
   the record the catalog states for the function (`objectModel.records`); an array flagging the
   absent elements of the answered one (`arrayShape.nulls`) makes them `null`, so
   `Raster.dumpValues()` answers `(number | null)[]`, `null` at a nodata pixel.
   A text is a JavaScript string wherever it crosses, alone or as an element of an array: the
   C wrapper converts a `text *` it takes or answers alone (`cstring_to_text`,
   `text_to_cstring`), and the object layer converts each element of an array of `text *`
   through the two functions of the module that do the same (`makeText` for an array it takes,
   `takeText` for an array MEOS answers, which frees each text), so `TText.values()` answers
   `string[]` and `Jsonb.deleteArray(keys)` takes one.
   A null element of an array a method takes is a NULL, refused before the call with the error
   MobilityDB raises for one, `null array element not allowed in this context` (`_refuseNull`),
   and the method of an aggregate skips a null value, as an aggregate skips a NULL row.
  A null given for an argument is a NULL as well: MEOS answers its error for an argument it
  needs, and reads one whose NULL has a meaning (`shape.nullable`).

## Who releases a value

MEOS allocates every value it answers in the WebAssembly heap, which the JavaScript collector does not
see. Each pointer has one owner (`_own` in `objects.generated.ts`), which every object over that pointer
shares: the factory wrapping a pointer an object already holds (`wrapTemporal(v.ptr)`), a reader
re-typing its answer and a narrowing override all answer an object sharing the owner, so the value is
released once. The owner releases it on `free()` or at the end of a `using` block, after which every
object over it answers a `ptr` of 0, and otherwise once no object over it is reachable, through a
`FinalizationRegistry`. A second `free()` does nothing.

What the owner does is read from the catalog (MEOS-API's `parser/ownership.py`), never from a rule
of this generator:

- `release`: the releaser every function answering one value of a class's C type states. `free`
  releases with `meos_free`; a named releaser (`rtree_free`, `sptree_free`, `skiplist_free`, a
  cursor's `close`) is the class's release, and its method releases through the owner. A class the
  catalog states no release of (`MeosArray`, `PCSchema`, `Raster`) is left unreleased.
- `params[].ownership` `freed` or `replaced`: the call frees the argument or its answer replaces it
  (`temporal_append_tinstant`'s `temp`), so after the call the argument's owner gives it up
  (`_giveUp`) and its `ptr` reads 0. A member taking the values of an array argument stays in the
  flat layer, listed in `GAP-LEDGER.md`.
- `params[].ownership` `borrowed`: the answer reads the argument until it is released, so its owner
  holds the argument's (`_keepAlive`): a cursor keeps the tree it walks.
- `ownership` `borrowed` on a result: MEOS keeps it, so a member answering one as a class stays in
  the flat layer.

`releaseCount()` answers the number of values the layer has released, which
`test/objects/test_release.ts` reads.

A value the flat layer converts to and from a JavaScript value is released by the wrapper that
converts it. The C wrapper makes a text of each string it hands MEOS (`cstring_to_text`) and frees it
once MEOS returns; a text MEOS answers, alone or through an out-parameter, is freed once
`text_to_cstring` has copied it, since every function answering one states `ownership` `caller`, and
the TypeScript wrapper frees that string, as it frees a `char *` MEOS answers, once it has read it
(`takeString`); a `const char *` MEOS answers is its own. `test/functions/test_text_release.ts` reads
the heap over two hundred calls of each.

## What is written by hand

`core/runtime/meos.ts` and `core/index.ts`. MEOS.js's own
version pair, `meosjs_version` and `meosjs_full_version` with `MEOSJS_VERSION`, is written into
`core/functions/version.generated.ts` by `tools/write-version.mjs`, its names derived from the
binding's name, `MEOS.js`, and its version read from `package.json`, as MobilityDuck writes
`mobilityduckVersion`.

## What is open

- Rule 2: the flat layer binds the internal functions too.
- Rule 3: the wrappers declare each prototype from the catalog signature, and include a header,
  by its `include` path, only for the types it defines.
- Rule 4: the catalog is derived from the MEOS the module links, one commit.
- Rule 5: the object model assigns `tpointinst_make` no class, so a temporal point instant of a
  geometry is built through the flat layer.
