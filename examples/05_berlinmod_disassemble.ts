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

// Port of meos/examples/05_berlinmod_disassemble.c, whose #main it mirrors:
// reads the BerlinMOD trips of data/berlinmod_trips.csv and writes their
// instants to data/berlinmod_instants.csv in the order of their timestamps,
// an instant of a lower trip first on a tie, as the C program's search for
// the earliest next instant orders them.

import * as fs from 'node:fs';
import { performance } from 'node:perf_hooks';

import * as F from '../core/functions/functions.generated.js';
import { Temporal, type TGeo } from '../core/index.js';
import { fields, print, printElapsed, records } from './common.js';

interface Trip {
	tripId: number;
	vehId: number;
	day: number;
	seq: number;
	instants: Temporal[];
}

/** The next instant of a trip, keyed by its timestamp and then its trip */
interface Next {
	t: bigint;
	trip: number;
	n: number;
}

function before(a: Next, b: Next): boolean {
	return a.t < b.t || (a.t === b.t && a.trip < b.trip);
}

/** A binary heap of the next instant of each trip, the earliest at its root */
class Heap {
	private readonly items: Next[] = [];

	get size(): number {
		return this.items.length;
	}

	push(item: Next): void {
		const a = this.items;
		a.push(item);
		let i = a.length - 1;
		while (i > 0) {
			const parent = (i - 1) >> 1;
			if (!before(a[i], a[parent])) break;
			[a[i], a[parent]] = [a[parent], a[i]];
			i = parent;
		}
	}

	pop(): Next {
		const a = this.items;
		const top = a[0];
		const last = a.pop()!;
		if (a.length > 0) {
			a[0] = last;
			let i = 0;
			for (;;) {
				const l = 2 * i + 1;
				const r = l + 1;
				let m = i;
				if (l < a.length && before(a[l], a[m])) m = l;
				if (r < a.length && before(a[r], a[m])) m = r;
				if (m === i) break;
				[a[i], a[m]] = [a[m], a[i]];
				i = m;
			}
		}
		return top;
	}
}

export function run(): number {
	const start = performance.now();

	const trips: Trip[] = [];
	for (const line of records('data/berlinmod_trips.csv')) {
		const f = fields(line, 5);
		if (f.length !== 5 || f.includes('')) {
			print('Trip record with missing values\n');
			return 1;
		}
		trips.push({
			tripId: Number(f[0]), vehId: Number(f[1]), day: F.date_in(f[2]), seq: Number(f[3]),
			instants: Temporal.fromHexWKB(f[4]).instants(),
		});
	}

	// The next instant of each trip, the earliest first
	const next = new Heap();
	trips.forEach((trip, i) => next.push({ t: trip.instants[0].startTimestamptz(), trip: i, n: 0 }));

	const lines = ['tripid,vehid,day,seqno,geom,t'];
	while (next.size > 0) {
		const at = next.pop();
		const trip = trips[at.trip];
		const geom = (trip.instants[at.n] as TGeo).startValue().asEWKT(6);
		lines.push(`${trip.tripId},${trip.vehId},${F.date_out(trip.day)},${trip.seq},${geom},` +
			F.timestamptz_out(at.t));
		if (at.n + 1 < trip.instants.length) {
			next.push({ t: trip.instants[at.n + 1].startTimestamptz(), trip: at.trip, n: at.n + 1 });
		}
	}
	fs.writeFileSync('data/berlinmod_instants.csv', lines.join('\n') + '\n');

	print(`${trips.length} trip records read from file 'berlinmod_trips.csv'.`);
	print(`\n${lines.length - 1} observation records written in file 'berlinmod_instants.csv'.\n`);
	printElapsed(start);
	return 0;
}
