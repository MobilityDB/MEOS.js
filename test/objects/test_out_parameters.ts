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
import {
	Geo, Geometry, IntSpan, Jsonb, MeosArray, Raster, RTree, RTreeNNCursor, SpanSet, STBox, TFloat, TGeomPoint, TInt,
} from '../../core/objects/objects.generated.js';

// The values MEOS writes through a method's out-parameters, read by the object
// layer (codegen/ObjectGenerator.ts) as MEOS.NET's tools/objectgen.py reads them:
// the arrays MEOS fills beside the one it answers, a scalar beside an answer of
// its own, and a MEOS value whose address MEOS writes.

before(async () => {
	await initMeos();
});

// MobilityDB's meos/test/raster_test.c raster_values: a 3x3 raster in SRID 4326
// whose band 1 holds eight distinct values and one nodata pixel.
const RASTER_VALUES =
	'0100000100000000000000f03f000000000000f0bf0000000000000000000000000000'
	+ '084000000000000000000000000000000000e6100000030003004a003c1cc600002041'
	+ '003c1cc60000f04100002042000048420000704200008c420000a0420000b442';

describe('generated object layer: arrays MEOS fills beside the one it answers', () => {
	it('unnests a temporal integer into each value and the time it takes it', () => {
		using t = TInt.fromText('[1@2000-01-01, 2@2000-01-02, 1@2000-01-03]');
		const rows = t.unnest();
		// One row per value with its time, read with the count MEOS writes for both arrays.
		assert.deepEqual(rows.map(r => r.value).sort(), [1, 2]);
		for (const r of rows) assert.ok(r.time instanceof SpanSet);
		rows.forEach(r => r.time.free());
	});

	it('splits a temporal float into bins, each with the value it starts at', () => {
		using t = TFloat.fromText('[1@2000-01-01, 5@2000-01-05]');
		const rows = t.valueSplit(2);
		// Bins of size 2 from the origin 0 cover 1 to 5: [0, 2), [2, 4) and [4, 6).
		assert.deepEqual(rows.map(r => r.number), [0, 2, 4]);
		for (const r of rows) assert.ok(r.tnumber instanceof TFloat);
		rows.forEach(r => r.tnumber.free());
	});

	it('answers the keys of a JSON object with the value of each', () => {
		using jb = Jsonb.fromText('{"a": 1, "b": [2, 3]}', false);
		const rows = jb.each();
		assert.equal(rows.length, 2);
		assert.deepEqual(rows.map(r => r.value.toString()), ['1', '[2, 3]']);
		rows.forEach(r => r.value.free());
	});

	it('answers the instants of a point as the arrays of one record', () => {
		for (const [text, z] of [
			['[Point(1 2)@2000-01-01, Point(3 4)@2000-01-02]', []],
			['[Point Z(1 2 3)@2000-01-01, Point Z(3 4 6)@2000-01-02]', [3, 6]],
		] as const) {
			const coords = TGeomPoint.fromText(text).coords();
			assert.deepEqual(coords.xcoords, [1, 3]);
			assert.deepEqual(coords.ycoords, [2, 4]);
			assert.deepEqual(coords.zcoords, z);
			assert.equal(coords.times[1] - coords.times[0], 86_400_000_000n);
		}
	});

	it('dumps the values of a band, a nodata pixel null', () => {
		using raster = Raster.fromHexWKB(RASTER_VALUES)!;
		// raster_dump_values answers every pixel and flags the nodata ones, as
		// MobilityDB's meos/test/raster_test.c asserts of its own raster.
		const values = raster.dumpValues(1, true);
		assert.equal(values.length, 9);
		assert.equal(values.filter(v => v === null).length, 1);
		assert.equal(values.reduce<number>((s, v) => s + (v ?? 0), 0),
			10 + 30 + 40 + 50 + 60 + 70 + 80 + 90);
	});
});

describe('generated object layer: a value MEOS answers beside the arrays it fills', () => {
	it('answers the tile geometry of a temporal point with the time of each vertex', () => {
		// MobilityDB's 076_tpoint_analytics regression: three vertices in the tile
		// of the box (0,0),(1000,1000), snapped to integers as ST_AsMVTGeom snaps
		// them, times in seconds from the Unix epoch.
		using t = TGeomPoint.fromText('[Point(0 0)@2001-01-01 00:00:00+00, '
			+ 'Point(100 100)@2001-01-02 00:00:00+00, Point(200 50)@2001-01-03 00:00:00+00]');
		using bounds = STBox.fromText('STBOX X((0,0),(1000,1000))');
		const answer = t.asMVTGeom(bounds);
		assert.ok(answer);
		const { geom, times } = answer;
		assert.ok(geom instanceof Geo);
		assert.equal(geom.asText(6), 'LINESTRING(0 4096,410 3686,819 3891)');
		assert.deepEqual(times, [978307200n, 978393600n, 978480000n]);
		geom.free();
	});

	it('answers null for a temporal point with no representation in the tile', () => {
		using t = TGeomPoint.fromText('Point(5000 5000)@2001-01-01 00:00:00+00');
		using bounds = STBox.fromText('STBOX X((0,0),(1000,1000))');
		assert.equal(t.asMVTGeom(bounds), null);
	});
});

describe('generated object layer: the values the catalog names a record of', () => {
	it('answers the circle bounding a geometry as its center and its radius', () => {
		using line = Geometry.fromEWKT('LINESTRING(0 0,2 0)');
		const circle = line.minimumBoundingRadius();
		using center = circle.center;
		assert.match(center.asText(6), /POINT\(1 0\)$/);
		assert.equal(circle.radius, 1);
		assert.deepEqual(Object.keys(circle), ['center', 'radius']);
	});

	it('answers each step of a nearest-neighbour walk as an id and its distance', () => {
		using tree = RTree.createIntspan();
		for (const [text, id] of [['[1, 3)', 1n], ['[11, 14)', 5000000000n]] as const) {
			using s = IntSpan.fromText(text);
			assert.ok(tree.insertSpan(s, id));
		}
		using query = IntSpan.fromText('[1, 3)');
		using cursor = RTreeNNCursor.openSpan(tree, query);
		assert.deepEqual(cursor.next(), { id: 1n, distance: 0 });
		const second = cursor.next();
		assert.equal(second?.id, 5000000000n);
		assert.ok(second!.distance > 0);
		assert.equal(cursor.next(), null);
	});
});

describe('generated object layer: the ids an index search answers', () => {
	it('fills the array made for them, and refuses to read past the last id', () => {
		using tree = RTree.createIntspan();
		for (const [text, id] of [['[1, 3)', 1n], ['[11, 14)', 5000000000n]] as const) {
			using s = IntSpan.fromText(text);
			assert.ok(tree.insertSpan(s, id));
		}
		using query = IntSpan.fromText('[12, 13)');
		const found = MeosArray.createIndexResult();
		assert.equal(tree.searchSpan('overlaps', query, found), 1);
		assert.equal(found.id(0), 5000000000n);
		assert.throws(() => found.id(1), /Invalid array index 1/);
		found.destroy();
	});
});
