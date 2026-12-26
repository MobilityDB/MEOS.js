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
// The rows a function answers, read by the object layer (#asRows of
// codegen/ObjectGenerator.ts) as every binding reads them: a list of records,
// one a row, its fields the columns the catalog states, in their order, the
// record named after the SQL type of the row, else after the function. The
// values are those MobilityDB's SQL functions answer for the same arguments, as
// test_out_parameters.ts checks the arrays the records are read from.

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { Geo, Jsonb, Pose, STBox, TBox, Text, TFloat, TGeometry, TGeomPoint, TInt, TsTzSpanSet }
	from '../../core/objects/objects.generated.js';

before(async () => {
	await initMeos();
});

// A day, in the microseconds of a TimestampTz; 0 is 2000-01-01 00:00:00+00.
const DAY = 86_400_000_000n;

describe('generated object layer: the rows of a function, as records', () => {
	it('unnests a temporal integer into each value with its time', () => {
		using t = TInt.fromText('[1@2000-01-01, 2@2000-01-02, 1@2000-01-03]');
		const rows = t.unnest();
		assert.deepEqual(rows.map(r => r.value), [1, 2]);
		for (const r of rows) assert.ok(r.time instanceof TsTzSpanSet);
		assert.equal(rows[1].time.toString(), '{[2000-01-02 00:00:00+00, 2000-01-03 00:00:00+00)}');
		rows.forEach(r => r.time.free());
	});

	it('unnests a temporal geometry into its geometries', () => {
		using t = TGeometry.fromText('{Point(1 1)@2000-01-01, Point(2 2)@2000-01-02}');
		const rows = t.unnest();
		assert.deepEqual(rows.map(r => r.value.asText(6)), ['POINT(1 1)', 'POINT(2 2)']);
		rows.forEach(r => { r.value.free(); r.time.free(); });
	});

	it('splits a temporal float by time into each piece with the start of its bin', () => {
		using t = TFloat.fromText('[1@2000-01-01, 2@2000-01-02, 3@2000-01-03]');
		const rows = t.timeSplit({ time: 0n, day: 1, month: 0 }, 0n);
		// Bins of a day from the origin: the third holds the last instant alone.
		assert.deepEqual(rows.map(r => r.time), [0n, DAY, 2n * DAY]);
		for (const r of rows) assert.ok(r.temp instanceof TFloat);
		assert.equal(rows[2].temp.toString(), '[3@2000-01-03 00:00:00+00]');
		rows.forEach(r => r.temp.free());
	});

	it('answers the keys of a JSON object with the value of each', () => {
		using jb = Jsonb.fromText('{"a": 1, "b": "x"}', false);
		assert.deepEqual(jb.each().map(r => r.value.toString()), ['1', '"x"']);
		const texts = jb.eachText();
		assert.equal(texts.length, 2);
		for (const r of texts) assert.ok(r.key instanceof Text && r.value instanceof Text);
	});

	it('numbers the tiles of a box from one', () => {
		using box = TBox.fromText('TBOXINT XT([1,5),[2000-01-01, 2000-01-02])');
		const tiles = box.valueTilesInt(2, 0, true);
		assert.deepEqual(tiles.map(r => r.index), [1, 2, 3]);
		for (const r of tiles) assert.ok(r.tile instanceof TBox);
		tiles.forEach(r => r.tile.free());
	});

	it('answers the quaternion of a pose as one row', () => {
		using pose = Pose.fromText('Pose(Point(1 1), 0)');
		assert.deepEqual(pose.quaternion(), { w: 1, x: 0, y: 0, z: 0 });
	});

	it('answers the tile geometry of a temporal point as one row with its times', () => {
		using t = TGeomPoint.fromText('[Point(1 1)@2000-01-01, Point(2 2)@2000-01-02, Point(3 3)@2000-01-03]');
		using bounds = STBox.fromText('STBOX XT(((0,0),(10,10)),[2000-01-01, 2000-01-04])');
		const row = t.asMVTGeom(bounds);
		assert.ok(row);
		assert.ok(row.geom instanceof Geo);
		assert.equal(row.times.length, 2);
		assert.ok(row.times[0] < row.times[1]);
		row.geom.free();
	});
});
