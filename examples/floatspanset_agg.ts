// Port of meos/examples/floatspanset_agg.c, whose #main it mirrors: reads the
// float span sets of data/floatspanset.csv and prints the union of those of
// each of ten groups.

import { performance } from 'node:perf_hooks';

import { FloatSpanSet, SpanSet } from '../core/index.js';
import { fields, print, printElapsed, records } from './common.js';

const NUM_GROUPS = 10;

export function run(): number {
	const start = performance.now();

	const groups: SpanSet[][] = Array.from({ length: NUM_GROUPS }, () => []);
	let numRecords = 0;
	let numNulls = 0;
	for (const line of records('data/floatspanset.csv')) {
		// A record is k,"<span set>", the span set not empty
		const f = fields(line, 2);
		if (f.length !== 2 || f[1].length < 3 || !f[1].startsWith('"') || !f[1].endsWith('"')) {
			print('Record with missing values ignored\n');
			numNulls++;
			continue;
		}
		numRecords++;
		const k = Number(f[0]);
		const ss = FloatSpanSet.fromText(f[1].slice(1, -1));
		groups[k % NUM_GROUPS].push(ss);
		print(`k: ${k}, spanset: ${ss.asText(3)}\n`);
	}
	print(`\n${numRecords} records read.\n${numNulls} incomplete records ignored.\n`);

	for (let i = 0; i < NUM_GROUPS; i++) {
		const union = SpanSet.spansetUnionAgg(groups[i]);
		print('----------\n');
		print(`Group: ${i + 1}\n`);
		print('----------\n');
		print(`spanset: ${union?.asText(3)}\n`);
	}

	printElapsed(start);
	return 0;
}
