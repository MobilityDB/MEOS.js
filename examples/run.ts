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

// Ports of the MEOS examples of MobilityDB (meos/examples). Each file is named
// after the C program it ports and prints what that program prints;
// tools/compare-examples.mjs holds each port to it.
//
// Usage: node --import tsx/esm examples/run.ts <program>, e.g. 01_hello_world,
// run from the meos/examples directory whose data/ the programs read and write.
// The module initializes MEOS in UTC (meos_init_lib of core/c-src), the zone
// the comparison runs the C programs in.

import { initMeos } from '../core/index.js';
import { run as helloWorld } from './01_hello_world.js';
import { run as aisAssemble } from './03_ais_assemble.js';
import { run as berlinmodDisassemble } from './05_berlinmod_disassemble.js';
import { run as berlinmodClip } from './06_berlinmod_clip.js';
import { run as berlinmodSimplify } from './08_berlinmod_simplify.js';
import { run as aisTransform } from './ais_transform.js';
import { run as floatspansetAgg } from './floatspanset_agg.js';
import { run as geoInout } from './geo_inout.js';

const ports: Record<string, () => number> = {
	'01_hello_world': helloWorld,
	'03_ais_assemble': aisAssemble,
	'05_berlinmod_disassemble': berlinmodDisassemble,
	'06_berlinmod_clip': berlinmodClip,
	'08_berlinmod_simplify': berlinmodSimplify,
	ais_transform: aisTransform,
	floatspanset_agg: floatspansetAgg,
	geo_inout: geoInout,
};

const name = process.argv[2];
const port = name === undefined ? undefined : ports[name];
if (process.argv.length !== 3 || port === undefined) {
	process.stderr.write(`usage: run.ts <program>, one of: ${Object.keys(ports).join(', ')}\n`);
	process.exit(2);
}
await initMeos();
process.exitCode = port();
