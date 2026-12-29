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
import { timestamptz_in } from '../../core/functions/functions.generated.js';
import {
	TCBuffer, TFloat, TGeometry, TH3Index, TInt, TRGeometry,
} from '../../core/objects/objects.generated.js';
import { valueSeries } from '../../deckgl/helpers.js';
import { shapesLayer } from '../../deckgl/layer.js';
import { shapesAt, type CircleShape, type PolygonShape, type Shape } from '../../deckgl/shapes.js';

const T0 = '2024-01-15 09:00:00+00';
const T1 = '2024-01-15 09:10:00+00';
const at = (text: string) => timestamptz_in(text, -1);
let middle: bigint;

const near = (actual: number, expected: number, tolerance: number) =>
	assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);

before(async () => {
	await initMeos();
	middle = at('2024-01-15 09:05:00+00');
});

describe('shapesAt', () => {
	it('answers the circle of a circular buffer, its radius on the ground', () => {
		// At the latitude of Brussels a unit of SRID 3857 is about 0.63 meters
		using t = TCBuffer.fromText(`SRID=3857;[Cbuffer(Point(484000 6590000),100)@${T0}, ` +
			`Cbuffer(Point(484200 6590000),300)@${T1}]`);
		const [circle, ...rest] = shapesAt([t], middle) as CircleShape[];
		assert.equal(rest.length, 0);
		assert.equal(circle.type, 'circle');
		near(circle.center[0], 484100 / 6378137 * 180 / Math.PI, 1e-9);
		const latitude = 2 * Math.atan(Math.exp(6590000 / 6378137)) - Math.PI / 2;
		near(circle.center[1], latitude * 180 / Math.PI, 1e-9);
		// The spheroid's parallel at that latitude, 200 units of longitude along it
		const e2 = 0.00669437999014;
		near(circle.radius, 200 * Math.cos(latitude) / Math.sqrt(1 - e2 * Math.sin(latitude) ** 2), 1e-3);
	});

	it('answers the polygon of a geometry, with its holes, until the next one', () => {
		const first = 'Polygon((4 50,5 50,5 51,4 50),(4.8 50.2,4.9 50.2,4.9 50.3,4.8 50.2))';
		using t = TGeometry.fromText(`SRID=4326;[${first}@${T0}, Polygon((1 1,2 1,2 2,1 1))@${T1}]`);
		assert.deepEqual(shapesAt([t], middle), [{ type: 'polygon', index: 0, polygon: [
			[[4, 50], [5, 50], [5, 51], [4, 50]],
			[[4.8, 50.2], [4.9, 50.2], [4.9, 50.3], [4.8, 50.2]],
		] }]);
	});

	it('answers one shape per polygon of a multipolygon', () => {
		using t = TGeometry.fromText(
			`SRID=4326;MultiPolygon(((0 0,1 0,1 1,0 0)),((2 2,3 2,3 3,2 2)))@${T0}`);
		const shapes = shapesAt([t], at(T0)) as PolygonShape[];
		assert.deepEqual(shapes.map(s => [s.index, s.polygon[0][0]]), [[0, [0, 0]], [0, [2, 2]]]);
	});

	it('moves a rigid geometry between its instants', () => {
		using t = TRGeometry.fromText('SRID=4326;Polygon((0 0,0.2 0,0.2 0.1,0 0));' +
			`[Pose(Point(4 50),0)@${T0}, Pose(Point(5 50),0)@${T1}]`);
		const [shape] = shapesAt([t], middle) as PolygonShape[];
		near(shape.polygon[0][0][0], 4.5, 1e-9);
		near(shape.polygon[0][1][0], 4.7, 1e-9);
	});

	it('answers the cell of an H3 index', () => {
		using t = TH3Index.fromText(`[8a1fa4926007fff@${T0}, 8a1fa4926007fff@${T1}]`);
		assert.deepEqual(shapesAt([t], middle),
			[{ type: 'hexagon', index: 0, hexagon: '8a1fa4926007fff' }]);
	});

	it('leaves out a value not defined at the time and keeps the index of the others', () => {
		using early = TH3Index.fromText(`8a1fa4926007fff@${T0}`);
		using t = TH3Index.fromText(`[8a1fa4926007fff@${T0}, 8a1fa4926007fff@${T1}]`);
		assert.deepEqual(shapesAt([early, t], middle).map(s => s.index), [1]);
	});

	it('refuses a geometry that is not a polygon', () => {
		using t = TGeometry.fromText(`SRID=4326;Linestring(0 0,1 1)@${T0}`);
		assert.throws(() => shapesAt([t], at(T0)), TypeError);
	});
});

describe('shapesLayer', () => {
	const shapes: Shape[] = [
		{ type: 'circle', index: 0, center: [4, 50], radius: 10 },
		{ type: 'polygon', index: 1, polygon: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
		{ type: 'hexagon', index: 2, hexagon: '8a1fa4926007fff' },
	];

	it('gives each layer the shapes it draws', () => {
		const layers = shapesLayer(shapes, { id: 'fleet', opacity: 0.5 });
		assert.deepEqual(layers.map(l => l.id), ['fleet-circle', 'fleet-polygon', 'fleet-hexagon']);
		assert.deepEqual(layers.map(l => l.props.data), shapes.map(s => [s]));
		assert.deepEqual(layers.map(l => l.props.opacity), [0.5, 0.5, 0.5]);
		assert.equal(layers[0].props.radiusUnits, 'meters');
	});

	it('answers the three layers when there is no shape', () => {
		assert.deepEqual(shapesLayer([]).map(l => (l.props.data as Shape[]).length), [0, 0, 0]);
	});
});

describe('valueSeries', () => {
	it('answers one segment per sequence on one clock', () => {
		using t = TFloat.fromText(`{[1@${T0}, 2.5@${T1}], [3@2024-01-15 09:20:00+00]}`);
		assert.deepEqual(valueSeries(t), [
			{ values: [1, 2.5], timestamps: [0, 600] }, { values: [3], timestamps: [1200] }]);
	});

	it('reads an instant, in the unit and from the origin asked', () => {
		using t = TInt.fromText(`5@${T1}`);
		assert.deepEqual(valueSeries(t, { timeOrigin: Date.parse('2024-01-15T09:00:00Z'),
			timeUnit: 'milliseconds' }), [{ values: [5], timestamps: [600000] }]);
	});
});
