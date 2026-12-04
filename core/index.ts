/**
 * Public API surface for MEOS.js.
 */

export { initMeos, getModule } from './runtime/meos.js';
export * from './functions/errors.js';
export { MEOSJS_VERSION, meosjs_version, meosjs_full_version } from './functions/version.js';
// The classes are the generated object layer's (codegen/ObjectGenerator.ts), every family of the
// object model: the collections, the boxes and the temporal types, each with the class of each of
// its subtypes, wrapTemporal answering a MEOS pointer in the class of its type and subtype. The
// subpath meos.js/objects answers the same module.
export * from './objects/objects.generated.js';
// The constants of the macros of the MEOS headers (codegen/FunctionsGenerator.ts), such as the
// WKB_XDR a writer of WKB takes, named as MEOS names them.
export * from './functions/constants.generated.js';
