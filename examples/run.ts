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
