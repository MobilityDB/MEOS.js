/*****************************************************************************
 *
 * This MobilityDB code is provided under The PostgreSQL License.
 * Copyright (c) 2020-2026, Université libre de Bruxelles and MobilityDB
 * contributors
 *
 * Permission to use, copy, modify, and distribute this software and its
 * documentation for any purpose, without fee, and without a written
 * agreement is hereby granted, provided that the above copyright notice and
 * this paragraph and the following two paragraphs appear in all copies.
 *
 * IN NO EVENT SHALL UNIVERSITE LIBRE DE BRUXELLES BE LIABLE TO ANY PARTY FOR
 * DIRECT, INDIRECT, SPECIAL, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, INCLUDING
 * LOST PROFITS, ARISING OUT OF THE USE OF THIS SOFTWARE AND ITS DOCUMENTATION,
 * EVEN IF UNIVERSITE LIBRE DE BRUXELLES HAS BEEN ADVISED OF THE POSSIBILITY
 * OF SUCH DAMAGE.
 *
 * UNIVERSITE LIBRE DE BRUXELLES SPECIFICALLY DISCLAIMS ANY WARRANTIES,
 * INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY
 * AND FITNESS FOR A PARTICULAR PURPOSE. THE SOFTWARE PROVIDED HEREUNDER IS ON
 * AN "AS IS" BASIS, AND UNIVERSITE LIBRE DE BRUXELLES HAS NO OBLIGATIONS TO
 * PROVIDE MAINTENANCE, SUPPORT, UPDATES, ENHANCEMENTS, OR MODIFICATIONS.
 *
 *****************************************************************************/

/**
 * Public API surface for MEOS.js.
 */

export { initMeos, getModule } from './runtime/meos.js';
export * from './functions/errors.generated.js';
export { MEOSJS_VERSION, meosjs_version, meosjs_full_version } from './functions/version.generated.js';
// The classes are the generated object layer's (codegen/ObjectGenerator.ts), every family of the
// object model: the collections, the boxes and the temporal types, each with the class of each of
// its subtypes, wrapTemporal answering a MEOS pointer in the class of its type and subtype. The
// subpath meos.js/objects answers the same module.
export * from './objects/objects.generated.js';
// The constants of the macros of the MEOS headers (codegen/FunctionsGenerator.ts), such as the
// WKB_XDR a writer of WKB takes, named as MEOS names them.
export * from './functions/constants.generated.js';
