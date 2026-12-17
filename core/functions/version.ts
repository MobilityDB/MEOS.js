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

// The version of MEOS.js, under its own name.
//
// Each binding answers its own version under its own name, and the version of
// the MEOS library it links under MEOS's name: #meos_version and
// #meos_full_version, generated in functions.generated.ts from the catalog.
// These two stand beside #meos_full_version, which the full version calls, as
// PyMEOS-CFFI's pymeos_cffi_version and pymeos_cffi_full_version stand beside
// its own. The package version is stated once, in package.json; a module of core/
// cannot read package.json in a browser, so tools/write-version.mjs writes it into
// package-version.generated.ts, which npm's prepare lifecycle script regenerates.

import { meos_full_version } from './functions.generated.js';
import { MEOSJS_VERSION } from './package-version.generated.js';

export { MEOSJS_VERSION };

/** The version of MEOS.js, its name first, as #meos_version answers MEOS's */
export function meosjs_version(): string {
	return `MEOS.js ${MEOSJS_VERSION}`;
}

/**
 * The version of MEOS.js followed by the string of #meos_full_version: the MEOS
 * library it links and MEOS's dependencies
 */
export function meosjs_full_version(): string {
	return `${meosjs_version()}, ${meos_full_version()}`;
}
