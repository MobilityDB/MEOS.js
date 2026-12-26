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

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { TGeomPoint } from '../../core/objects/objects.generated.js';
import {
	tgeompointToTrips,
	tgeompointsToTrips,
	mfjsonDatetimeToMs,
} from '../../deckgl/adapter.js';

const T0 = '2024-01-15 09:00:00+00';
const T1 = '2024-01-15 09:05:00+00';
const T2 = '2024-01-15 09:10:00+00';

const INST = `SRID=4326;POINT(4.35 50.85)@${T0}`;
const SEQ = `SRID=4326;[POINT(4.35 50.85)@${T0}, POINT(4.36 50.86)@${T1}, POINT(4.37 50.85)@${T2}]`;
// Sequence set: two sub-sequences separated by a temporal gap.
const SEQSET =
	`SRID=4326;{[POINT(4.35 50.85)@${T0}, POINT(4.36 50.86)@${T1}],` +
	`[POINT(4.40 50.88)@2024-01-15 09:20:00+00, POINT(4.41 50.89)@2024-01-15 09:25:00+00]}`;

before(async () => {
	await initMeos();
});

describe('mfjsonDatetimeToMs', () => {
	it('parses the "+00" offset MEOS emits (Date.parse alone returns NaN)', () => {
		const ms = mfjsonDatetimeToMs('2024-01-15T09:00:00+00');
		assert.equal(ms, Date.parse('2024-01-15T09:00:00Z'));
	});

	it('parses "Z" and fractional/offset variants', () => {
		assert.equal(
			mfjsonDatetimeToMs('2024-01-15T09:00:00Z'),
			Date.parse('2024-01-15T09:00:00Z')
		);
		assert.equal(
			mfjsonDatetimeToMs('2024-01-15T09:00:00+00:00'),
			Date.parse('2024-01-15T09:00:00Z')
		);
	});

	it('throws on unparseable input rather than returning NaN', () => {
		assert.throws(() => mfjsonDatetimeToMs('not-a-date'));
	});

	it('keeps the microseconds, as the timestamps read from the coordinates do', () => {
		const times = ['1969-12-31 23:59:58.000001+00', '1969-12-31 23:59:59.5+00',
			'1970-01-01 00:00:00.25+00', '2024-01-15 09:00:00.123456+00'];
		const t = TGeomPoint.fromEWKT(
			`SRID=4326;[${times.map((at, i) => `POINT(${i} ${i * i})@${at}`).join(', ')}]`);
		const opts = { timeOrigin: 0, timeUnit: 'milliseconds' } as const;
		const [read] = tgeompointToTrips(t, opts);
		const [parsed] = tgeompointToTrips({ asMFJSON: (...args) => t.asMFJSON(...args) }, opts);
		assert.deepEqual(parsed.timestamps, [-1999.999, -500, 250, 1705309200123.456]);
		assert.deepEqual(parsed, read);
		t.free();
	});
});

describe('tgeompointToTrips - sequence', () => {
	it('produces one trip with aligned path/timestamps', () => {
		using t = TGeomPoint.fromText(SEQ);
		const trips = tgeompointToTrips(t);
		assert.equal(trips.length, 1);
		assert.equal(trips[0].path.length, 3);
		assert.equal(trips[0].timestamps.length, 3);
		assert.deepEqual(trips[0].path[0], [4.35, 50.85]);
	});

	it('starts timestamps at 0 (origin = first instant) in seconds', () => {
		using t = TGeomPoint.fromText(SEQ);
		const [trip] = tgeompointToTrips(t);
		assert.equal(trip.timestamps[0], 0);
		assert.equal(trip.timestamps[1], 300); // +5 min
		assert.equal(trip.timestamps[2], 600); // +10 min
	});

	it('honours timeUnit: milliseconds', () => {
		using t = TGeomPoint.fromText(SEQ);
		const [trip] = tgeompointToTrips(t, { timeUnit: 'milliseconds' });
		assert.equal(trip.timestamps[1], 300_000);
	});
});

describe('tgeompointToTrips - sequence set (the gap case)', () => {
	it('splits a gapped trajectory into one trip per sub-sequence', () => {
		using t = TGeomPoint.fromText(SEQSET);
		const trips = tgeompointToTrips(t);
		assert.equal(trips.length, 2);
		assert.equal(trips[0].path.length, 2);
		assert.equal(trips[1].path.length, 2);
		// Both segments share the same origin (the global first instant).
		assert.equal(trips[0].timestamps[0], 0);
		assert.equal(trips[1].timestamps[0], 20 * 60); // 09:20 - 09:00 = 1200s
	});
});

describe('tgeompointToTrips - instant', () => {
	it('produces a single one-point trip', () => {
		using t = TGeomPoint.fromText(INST);
		const trips = tgeompointToTrips(t);
		assert.equal(trips.length, 1);
		assert.equal(trips[0].path.length, 1);
		assert.deepEqual(trips[0].path[0], [4.35, 50.85]);
		assert.equal(trips[0].timestamps[0], 0);
	});
});

describe('tgeompointToTrips - coordinates against MF-JSON', () => {
	// A source answering MF-JSON alone, the path the adapter takes for it
	const mfjsonOnly = (t: TGeomPoint) => ({
		asMFJSON: (o?: number, f?: number, p?: number, s?: string | null) => t.asMFJSON(o, f, p, s),
	});
	const DISCRETE = `SRID=4326;{POINT(4.35 50.85)@${T0}, POINT(4.36 50.86)@${T1}}`;
	for (const [name, wkt] of [['instant', INST], ['sequence', SEQ], ['sequence set', SEQSET], ['discrete sequence', DISCRETE]]) {
		it(`answers the trips of a ${name} its MF-JSON gives`, () => {
			using t = TGeomPoint.fromText(wkt);
			assert.deepEqual(tgeompointToTrips(t), tgeompointToTrips(mfjsonOnly(t)));
		});
	}
});

describe('tgeompointsToTrips - shared clock', () => {
	it('aligns multiple trips on one origin and reports the range', () => {
		using a = TGeomPoint.fromText(SEQ); // 09:00 → 09:10
		using b = TGeomPoint.fromText(
			`SRID=4326;[POINT(4.30 50.80)@2024-01-15 09:03:00+00, POINT(4.31 50.81)@2024-01-15 09:30:00+00]`
		);
		const { trips, timeOrigin, timeRange } = tgeompointsToTrips([a, b]);
		assert.equal(trips.length, 2);
		assert.equal(timeOrigin, mfjsonDatetimeToMs('2024-01-15T09:00:00+00'));
		// b starts 3 min after the shared origin, not at 0.
		assert.equal(trips[1].timestamps[0], 180);
		// Range spans to the latest instant (09:30 = 1800s).
		assert.deepEqual(timeRange, [0, 1800]);
	});
});

describe('timestamps read from the coordinates', () => {
	it('are those of every instant, to the microsecond, on both sides of 1970', () => {
		const times = ['1969-12-31 23:59:58.000001+00', '1969-12-31 23:59:59.5+00',
			'1970-01-01 00:00:00.25+00', '2024-01-15 09:00:00.123456+00'];
		const t = TGeomPoint.fromEWKT(
			`SRID=4326;[${times.map((at, i) => `POINT(${i} ${i * i})@${at}`).join(', ')}]`);
		const [trip] = tgeompointToTrips(t, { timeOrigin: 0, timeUnit: 'milliseconds' });
		assert.deepEqual(trip.timestamps, [-1999.999, -500, 250, 1705309200123.456]);
		t.free();
	});
});
