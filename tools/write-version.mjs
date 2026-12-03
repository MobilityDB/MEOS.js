// Write core/functions/package-version.generated.ts from package.json, the one place the version
// of meos.js is stated. A module of core/ cannot read package.json in a browser, so the version
// reaches it through this generated module; npm runs this script as the `prepare` lifecycle
// script, on `npm install`, `npm ci` and before `npm pack` and `npm publish`, and the generated
// file is not tracked.
//
//   node tools/write-version.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
if (typeof version !== 'string' || version === '')
	throw new Error('package.json states no version');

writeFileSync(new URL('core/functions/package-version.generated.ts', root),
	'// Generated from package.json by tools/write-version.mjs. Do not edit.\n\n' +
	'/** The version of the meos.js package, the one package.json states */\n' +
	`export const MEOSJS_VERSION = ${JSON.stringify(version)};\n`);
