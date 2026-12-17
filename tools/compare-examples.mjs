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

// Hold each port under examples/ to the output of the C program it ports.
//
// examples/<name>.ts ports MobilityDB's meos/examples/<name>.c. For each port
// this builds the C program against the installed libmeos (found through
// pkg-config), runs it and the port in UTC from one copy of meos/examples (the
// directory whose data/ both read and write), and fails when the two print
// anything different, the C program's elapsed-time line aside, since no two
// runs share it.
//
// One difference is not the port's: the module computes in WebAssembly with
// the libm of Emscripten, whose sin, cos and atan2 differ in their last bit
// from those of glibc on some arguments, so a length summed over thousands of
// geodesic segments differs at about 1e-11 of itself from the native one, and
// a number printed to six decimals can end one unit apart. A line differing in
// that alone, each number written with the same decimals and at most one unit
// of its last one apart, is reported and accepted; any other difference fails.
//
// It is laid out as its twins, PyMEOS's and MEOS.NET's
// tools/compare_examples.py, whose #printed and #main it mirrors.
//
// Usage: node tools/compare-examples.mjs <MobilityDB checkout>
// The module the ports load is wasm/meos.js (npm run build:wasm).

import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUNNER = path.join(ROOT, 'examples', 'run.ts');
// Resolved from this repository: the ports run from a copy of meos/examples,
// where no node_modules is.
const TSX = import.meta.resolve('tsx/esm');
const SHARED = new Set(['common.ts', 'run.ts']);
const ELAPSED = /^The program took .* seconds to execute$/;

/**
 * The lines a program prints in UTC from cwd, its elapsed-time line aside, or
 * null when it fails, its error output then printed.
 */
function printed(cmd, args, cwd) {
	const run = spawnSync(cmd, args, {
		cwd, env: { ...process.env, TZ: 'UTC' }, encoding: 'utf-8', maxBuffer: 1 << 28,
	});
	if (run.status !== 0) {
		console.log(`::error::${[cmd, ...args].join(' ')} exited with ${run.status ?? run.signal}:\n${run.stderr}`);
		return null;
	}
	const lines = run.stdout.split('\n');
	if (lines[lines.length - 1] === '') lines.pop();
	return lines.filter(line => !ELAPSED.test(line));
}

const NUMBER = /-?\d+(?:\.(\d+))?/g;

/**
 * Whether two lines differ only in the last digit of numbers, each written
 * with the same decimals and at most one unit of its last one apart; an
 * integer, a count or an identifier, is never apart.
 */
function lastDigitApart(cLine, jsLine) {
	const text = line => line.replace(NUMBER, '#');
	if (text(cLine) !== text(jsLine)) return false;
	const cNums = [...cLine.matchAll(NUMBER)];
	const jsNums = [...jsLine.matchAll(NUMBER)];
	return cNums.every((c, i) => {
		const js = jsNums[i];
		const decimals = (c[1] ?? '').length;
		if ((js[1] ?? '').length !== decimals) return false;
		if (decimals === 0) return c[0] === js[0];
		const units = n => BigInt(n[0].replace('.', ''));
		const apart = units(c) - units(js);
		return apart >= -1n && apart <= 1n;
	});
}

/** The first lines at which two outputs differ, each pair as the C program and the port print it */
function difference(cLines, jsLines, name) {
	const out = [`--- ${name}.c`, `+++ ${name}.ts`];
	for (let i = 0; i < Math.max(cLines.length, jsLines.length) && out.length < 42; i++) {
		if (cLines[i] === jsLines[i]) continue;
		out.push(`@@ line ${i + 1}`);
		if (i < cLines.length) out.push(`-${cLines[i]}`);
		if (i < jsLines.length) out.push(`+${jsLines[i]}`);
	}
	return out.join('\n');
}

function main() {
	if (process.argv.length !== 3) {
		console.error('usage: node tools/compare-examples.mjs <MobilityDB checkout>');
		return 2;
	}
	const mdb = path.resolve(process.argv[2]);
	const meosFlags = execFileSync('pkg-config', ['--cflags', '--libs', 'meos'], { encoding: 'utf-8' })
		.trim().split(/\s+/);
	const ports = fs.readdirSync(path.join(ROOT, 'examples'))
		.filter(f => f.endsWith('.ts') && !SHARED.has(f)).sort();
	if (ports.length === 0) {
		console.log(`::error::no port under ${path.join(ROOT, 'examples')}`);
		return 1;
	}

	let failed = false;
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'meosjs-examples-'));
	try {
		const work = path.join(tmp, 'examples');
		fs.cpSync(path.join(mdb, 'meos', 'examples'), work, { recursive: true });
		for (const port of ports) {
			const name = port.slice(0, -'.ts'.length);
			const program = path.join(tmp, name);
			execFileSync('cc', ['-o', program, path.join(mdb, 'meos', 'examples', `${name}.c`), ...meosFlags, '-lm'],
				{ stdio: 'inherit' });
			const cLines = printed(program, [], work);
			const jsLines = printed(process.execPath, ['--import', TSX, RUNNER, name], work);
			if (cLines === null || jsLines === null) {
				failed = true;
			} else if (cLines.length === jsLines.length && cLines.every((line, i) => line === jsLines[i])) {
				console.log(`same output: examples/${name}.ts and meos/examples/${name}.c (${cLines.length} lines)`);
			} else if (cLines.length === jsLines.length &&
				cLines.every((line, i) => line === jsLines[i] || lastDigitApart(line, jsLines[i]))) {
				const apart = cLines.flatMap((line, i) => line === jsLines[i] ? [] : [`  line ${i + 1}: ${line} | ${jsLines[i]}`]);
				console.log(`same output: examples/${name}.ts and meos/examples/${name}.c (${cLines.length} lines), ` +
					`${apart.length} apart in the last digit of a number:\n${apart.join('\n')}`);
			} else {
				failed = true;
				console.log(`::error::examples/${name}.ts prints what meos/examples/${name}.c does not:`);
				console.log(difference(cLines, jsLines, name));
			}
		}
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
	return failed ? 1 : 0;
}

process.exitCode = main();
