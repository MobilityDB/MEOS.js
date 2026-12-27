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
import { Geo, Geography, Geometry, GeomSet, Temporal, TBool, TBoolInst, TBoolSeq, TGeogPoint, TGeomPoint, TInt, TText } from '../../core/objects/objects.generated.js';

// A reader a class inherits from an ancestor reads any value of the ancestor
// (temporal_from_hexwkb reads the WKB of every temporal type), and the factory
// wraps the value read in its own class. Read through a class, a value of another
// class is refused with a TypeError, as tgeompoint_in refuses the text of another
// type; read through the ancestor, it is answered in its class, as
// test_objects.ts reads values through the factory.

before(async () => {
	await initMeos();
});

describe('generated object layer: a reader answers a value of its class', () => {
	it('refuses the WKB of a temporal geography point read as a temporal geometry point', () => {
		using g = TGeogPoint.fromText('[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02]');
		assert.throws(() => TGeomPoint.fromHexWKB(g.asHexWKB()), TypeError);
		assert.throws(() => TGeomPoint.fromBinary(g.asBinary()), TypeError);
	});

	it('refuses the EWKB of a temporal geography point read as a temporal geometry point', () => {
		using g = TGeogPoint.fromText('SRID=4326;[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02]');
		assert.throws(() => TGeomPoint.fromHexEWKB(g.asHexEWKB()), TypeError);
		assert.throws(() => TGeomPoint.fromEWKB(g.asEWKB()), TypeError);
		using p = TGeomPoint.fromText('SRID=4326;[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02]');
		using read = TGeomPoint.fromHexEWKB(p.asHexEWKB());
		assert.ok(read instanceof TGeomPoint);
		assert.equal(read.SRID(), 4326);
	});

	it('refuses the WKB of a temporal integer read as a temporal text', () => {
		using i = TInt.fromText('[1@2001-01-01, 2@2001-01-02]');
		assert.throws(() => TText.fromHexWKB(i.asHexWKB()), TypeError);
	});

	it('answers the value of any class read through the class that declares the reader', () => {
		using g = TGeogPoint.fromText('[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02]');
		using read = Temporal.fromHexWKB(g.asHexWKB());
		assert.ok(read instanceof TGeogPoint);
		assert.equal(read.toString(), g.toString());
	});

	it('answers a value of the class it is read through', () => {
		using g = TGeomPoint.fromText('[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02]');
		using read = TGeomPoint.fromHexWKB(g.asHexWKB());
		assert.ok(read instanceof TGeomPoint);
		assert.equal(read.toString(), g.toString());
	});

	it('refuses the text of another subtype read through a subtype', () => {
		assert.throws(() => TBoolInst.fromText('[t@2001-01-01, f@2001-01-02]'), TypeError);
		using seq = TBoolSeq.fromText('[t@2001-01-01, f@2001-01-02]');
		assert.ok(seq instanceof TBoolSeq);
		using any = TBool.fromText('t@2001-01-01');
		assert.ok(any instanceof TBoolInst);
	});
});

describe('generated object layer: a geometry and a geography are values of their own classes', () => {
	const POINT = '{"type":"Point","coordinates":[4,50]}';

	it('answers each in its class through the readers of the parent', () => {
		using planar = Geo.fromText('POINT(1 2)', 0);
		assert.ok(planar instanceof Geometry);
		using geodetic = Geography.fromEWKT('POINT(4 50)');
		assert.ok(geodetic instanceof Geography);
		assert.equal(geodetic.asText(6), 'POINT(4 50)');
	});

	it('reads every format of a geometry as a Geometry', () => {
		using point = Geometry.fromEWKT('SRID=4326;POINT(4 50)');
		using json = Geometry.fromGeoJSON(POINT);
		using binary = Geometry.fromBinary(point.asEWKB(), 4326);
		using hex = Geometry.fromHexEWKB(point.asHexEWKB());
		for (const read of [json, binary, hex]) {
			assert.ok(read instanceof Geometry);
			assert.equal(read.asText(6), 'POINT(4 50)');
		}
	});

	it('reads the hexadecimal format of a geography back as a Geography alone', () => {
		using geodetic = Geography.fromEWKT('POINT(4 50)');
		const hex = geodetic.asHexEWKB();
		using back = Geography.fromHexEWKB(hex);
		assert.ok(back instanceof Geography);
		assert.ok(!(back instanceof Geometry));
	});

	it('answers a member typed as a geometry with the members of a Geometry', () => {
		using trip = TGeomPoint.fromText('[Point(0 0)@2000-01-01, Point(2 0)@2000-01-02]');
		using start = trip.startValue();
		assert.ok(start instanceof Geometry);
		assert.equal(start.minimumBoundingRadius().radius, 0);
		using set = GeomSet.fromText('{Point(0 0), Point(1 1)}');
		using end = set.endValue();
		assert.ok(end instanceof Geometry);
	});
});
