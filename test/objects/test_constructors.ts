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
	CBuffer, Pose, TCBuffer, TCBufferInst, TFloat, TGeomPoint, TPose, TPoseInst,
} from '../../core/objects/objects.generated.js';

// SQL builds a temporal circular buffer from a temporal point and a temporal float,
// tcbuffer(tgeompoint, tfloat), and a temporal pose alike: neither argument is a value
// of the class built, so the constructor is a static taking both.

const T1 = '2026-01-01 00:00:00+00';
const T2 = '2026-01-01 01:00:00+00';

before(async () => {
	await initMeos();
});

describe('generated object layer: a constructor from values of other classes', () => {
	const point = () => TGeomPoint.fromText(`SRID=3857;[Point(0 0)@${T1}, Point(10 0)@${T2}]`);
	const number = () => TFloat.fromText(`[1@${T1}, 2@${T2}]`);

	it('TCBuffer.make takes a temporal point and a temporal radius', () => {
		using p = point();
		using radius = number();
		using made = TCBuffer.make(p, radius);
		using expected = TCBuffer.fromText(
			`SRID=3857;[Cbuffer(Point(0 0),1)@${T1}, Cbuffer(Point(10 0),2)@${T2}]`);
		assert.ok(made instanceof TCBuffer);
		assert.ok(made.eq(expected));
	});

	it('TPose.make takes a temporal point and a temporal angle', () => {
		using p = point();
		using angle = number();
		using made = TPose.make(p, angle);
		using expected = TPose.fromText(
			`SRID=3857;[Pose(Point(0 0),1)@${T1}, Pose(Point(10 0),2)@${T2}]`);
		assert.ok(made instanceof TPose);
		assert.ok(made.eq(expected));
	});

	it('TCBufferInst.make takes a circular buffer and a timestamp, or passes its arguments on', () => {
		using source = TCBuffer.fromText(`Cbuffer(Point(1 2),3)@${T1}`);
		using value = CBuffer.fromText('Cbuffer(Point(1 2),3)');
		using made = TCBufferInst.make(value, source.startTimestamptz());
		assert.ok(made instanceof TCBufferInst);
		assert.ok(made.eq(source));
		using p = point();
		using radius = number();
		using passed = TCBufferInst.make(p, radius);
		using direct = TCBuffer.make(p, radius);
		assert.ok(passed!.eq(direct!));
	});

	it('TPoseInst.make takes a pose and a timestamp, or passes its arguments on', () => {
		using source = TPose.fromText(`Pose(Point(1 2),0.5)@${T1}`);
		using value = Pose.fromText('Pose(Point(1 2),0.5)');
		using made = TPoseInst.make(value, source.startTimestamptz());
		assert.ok(made instanceof TPoseInst);
		assert.ok(made.eq(source));
		using p = point();
		using angle = number();
		using passed = TPoseInst.make(p, angle);
		using direct = TPose.make(p, angle);
		assert.ok(passed!.eq(direct!));
	});

	it('copy stays a method of the value it copies', () => {
		using p = point();
		using copied = p.copy();
		assert.ok(copied.eq(p));
	});
});
