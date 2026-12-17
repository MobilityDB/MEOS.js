#!/usr/bin/env node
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

// Type-check the code of the guide against the package it documents.
//
// Every `ts` and `js` block of docs/guide/*.md is compiled with the package's own
// tsconfig, `meos.js` and each of its subpaths resolving to the sources the
// package exports (package.json `exports`, a `dist/` path read back as its
// source). A page is one module: its imports are taken together at the top, as a
// reader takes them once for the page, and each block is a scope of its own, so
// a block declares what it uses. A reported error names the line of the page.
//
// A block importing a module the package does not install (an application's map
// library, say) cannot be checked here: it is skipped and named, never passed.
// A run that read no block proves nothing about the guide, so it fails.
//
// `npm run check:guide` fails locally exactly as it fails in CI.

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const GUIDE = join(ROOT, 'docs', 'guide');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

// The module names the package answers, each with the source its build compiles.
const paths = {};
for (const [sub, target] of Object.entries(pkg.exports)) {
	const name = sub === '.' ? pkg.name : `${pkg.name}/${sub.replace(/^\.\//, '')}`;
	const js = typeof target === 'string' ? target : target.import;
	paths[name] = [join(ROOT, js.replace(/^\.\/dist\//, '').replace(/\.js$/, '.ts'))];
}

const FENCE = /^```(ts|typescript|js|javascript)\s*$([\s\S]*?)^```\s*$/gm;
const IMPORT = /^\s*import\s[\s\S]*?\sfrom\s+'([^']+)';?\s*$/gm;
const NAMED = /^\s*import\s+(type\s+)?\{([^}]*)\}\s+from\s+'([^']+)';?\s*$/;

// A bare module the guide may import: one of the package's own, or one installed.
const resolvable = (mod) =>
	mod in paths || mod.startsWith('.') || mod.startsWith('node:')
	|| existsSync(join(ROOT, 'node_modules', ...mod.split('/').slice(0, mod.startsWith('@') ? 2 : 1)));

const work = mkdtempSync(join(tmpdir(), 'meosjs-guide-'));
const where = new Map();   // module file -> [[module line, page, page line]]
const skipped = [];
let blocks = 0;

for (const page of readdirSync(GUIDE).filter((f) => f.endsWith('.md')).sort()) {
	const text = readFileSync(join(GUIDE, page), 'utf8');
	const named = new Map();   // module -> Set of names, a `type` import kept apart
	const other = new Set();   // default and namespace imports, as written
	const bodies = [];
	for (const m of text.matchAll(FENCE)) {
		// The code starts on the fence's own line, its first line the fence's empty rest.
		const startLine = text.slice(0, m.index).split('\n').length;
		const code = m[2];
		const mods = [...code.matchAll(IMPORT)].map((i) => i[1]);
		const missing = mods.filter((mod) => !resolvable(mod));
		if (missing.length) {
			skipped.push(`docs/guide/${page}:${startLine}: imports ${missing.join(', ')}, which the package does not install`);
			continue;
		}
		blocks += 1;
		for (const i of code.matchAll(IMPORT)) {
			const n = i[0].match(NAMED);
			if (!n) { other.add(i[0].trim()); continue; }
			const key = `${n[1] ? 'type ' : ''}${n[3]}`;
			if (!named.has(key)) named.set(key, new Set());
			for (const name of n[2].split(',').map((s) => s.trim()).filter(Boolean)) named.get(key).add(name);
		}
		// The block's lines stay where they are, an import line left blank.
		bodies.push({ startLine, lines: code.replace(IMPORT, (s) => s.replace(/[^\n]/g, '')).split('\n') });
	}
	if (!bodies.length) continue;
	const out = [];
	for (const [key, names] of named) {
		const [type, mod] = key.startsWith('type ') ? ['type ', key.slice(5)] : ['', key];
		out.push(`import ${type}{ ${[...names].join(', ')} } from '${mod}';`);
	}
	out.push(...other, 'export {};');
	const map = [];
	bodies.forEach((b, k) => {
		out.push(`async function _block${k + 1}() {`);
		map.push([out.length + 1, page, b.startLine]);
		out.push(...b.lines, '}');
	});
	const file = join(work, page.replace(/\.md$/, '.ts'));
	writeFileSync(file, out.join('\n') + '\n');
	where.set(file, map);
}

if (blocks === 0) {
	console.error(`check-guide: read no code block under ${GUIDE}; a check over nothing proves nothing.`);
	process.exit(1);
}

writeFileSync(join(work, 'tsconfig.json'), JSON.stringify({
	extends: join(ROOT, 'tsconfig.json'),
	compilerOptions: {
		noEmit: true, rootDir: '/', declaration: false,
		noUnusedLocals: false, noUnusedParameters: false,
		typeRoots: [join(ROOT, 'node_modules', '@types')], paths,
	},
	include: [join(work, '*.ts')],
}));

const tsc = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', join(work, 'tsconfig.json')], { encoding: 'utf8' });
// An error in a module file is reported at the line of the page it came from.
const report = (tsc.stdout + tsc.stderr).split('\n').filter(Boolean).map((line) => {
	const m = line.match(/^(.*?\.ts)\((\d+),(\d+)\): (.*)$/);
	const file = m && resolve(m[1]);
	if (!m || !where.has(file)) return line;
	const at = Number(m[2]);
	const [modLine, page, pageLine] = where.get(file).filter(([l]) => l <= at).pop() ?? [];
	return modLine ? `docs/guide/${page}:${pageLine + at - modLine}:${m[3]}: ${m[4]}` : line;
});
rmSync(work, { recursive: true, force: true });

for (const s of skipped) console.log(`skipped ${s}`);
if (tsc.status !== 0) {
	console.error(report.join('\n'));
	console.error(`check-guide: ${report.filter((l) => / error TS/.test(l)).length} error(s) in ${blocks} block(s).`);
	process.exit(1);
}
console.log(`check-guide: ${blocks} block(s) of docs/guide type-check against ${Object.keys(paths).join(', ')}; ${skipped.length} skipped.`);
