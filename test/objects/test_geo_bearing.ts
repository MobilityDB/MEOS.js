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
import { Geometry, TFloat, TGeomPoint } from '../../core/objects/objects.generated.js';

// The bearing from a point, as SQL answers bearing(geometry, geometry) and
// bearing(geometry, tgeompoint): one member of Geo, which the object layer
// (codegen/ObjectGenerator.ts) dispatches on the type of its argument.

before(async () => {
	await initMeos();
});

describe('generated object layer: the bearing from a point', () => {
	it('answers the bearing from a point to another point as a number', () => {
		using origin = Geometry.fromText('Point(0 0)', 0);
		using north = Geometry.fromText('Point(0 1)', 0);
		using east = Geometry.fromText('Point(1 0)', 0);
		assert.equal(origin.bearing(north), 0);
		assert.equal(origin.bearing(east), Math.PI / 2);
	});

	it('answers the bearing from a point to a temporal point as a temporal float', () => {
		using origin = Geometry.fromText('Point(0 0)', 0);
		using t = TGeomPoint.fromText('{Point(0 1)@2001-01-01 00:00:00+00, Point(1 0)@2001-01-02 00:00:00+00}');
		const answer = origin.bearing(t);
		assert.ok(answer instanceof TFloat);
		using bearing = answer as TFloat;
		// MEOS writes a float with 15 decimal digits: pi / 2 is 1.570796326794897.
		assert.equal(bearing.toString(),
			'{0@2001-01-01 00:00:00+00, 1.570796326794897@2001-01-02 00:00:00+00}');
	});
});
