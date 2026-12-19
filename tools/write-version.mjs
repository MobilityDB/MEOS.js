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

// Write core/functions/version.generated.ts, the version pair of this binding under its own name,
// beside the version pair of the MEOS it links (meos_version and meos_full_version, generated in
// functions.generated.ts from the catalog), as binding_version of MobilityDuck's
// tools/codegen_duck_udfs.py writes mobilityduckVersion. From BINDING come the names: the constant
// MEOSJS_VERSION and the functions meosjs_version and meosjs_full_version, the binding's name
// lower-cased without its dot, in the C naming functions.generated.ts uses. The version is the one
// package.json states. A module of core/ cannot read package.json in a browser, so the version
// reaches it through this generated module; npm runs this script as the `prepare` lifecycle
// script, on `npm install`, `npm ci` and before `npm pack` and `npm publish`, and the generated
// file is not tracked.
//
//   node tools/write-version.mjs
import { readFileSync, writeFileSync } from 'node:fs';

/** The name of this binding, from which the names of its version pair are derived */
const BINDING = 'MEOS.js';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
if (typeof version !== 'string' || version === '')
	throw new Error('package.json states no version');

const lower = BINDING.toLowerCase().replace(/[^a-z0-9]/g, '');
const constant = `${lower.toUpperCase()}_VERSION`;

writeFileSync(new URL('core/functions/version.generated.ts', root),
	'// Generated from package.json by tools/write-version.mjs. Do not edit.\n\n' +
	"import { meos_full_version } from './functions.generated.js';\n\n" +
	`/** The version of the ${BINDING} package, the one package.json states */\n` +
	`export const ${constant} = ${JSON.stringify(version)};\n\n` +
	`/** The version of ${BINDING}, its name first, as #meos_version answers MEOS's */\n` +
	`export function ${lower}_version(): string {\n` +
	`\treturn \`${BINDING} \${${constant}}\`;\n` +
	'}\n\n' +
	'/**\n' +
	` * The version of ${BINDING} followed by the string of #meos_full_version: the MEOS\n` +
	' * library it links and MEOS\'s dependencies\n' +
	' */\n' +
	`export function ${lower}_full_version(): string {\n` +
	`\treturn \`\${${lower}_version()}, \${meos_full_version()}\`;\n` +
	'}\n');
