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
import { tgeompointsToTrips, type Trip } from '../../deckgl/adapter.js';
import { tripsLayer, tripsLayerFromTGeompoints } from '../../deckgl/layer.js';
import { TGeomPoint } from '../../core/objects/objects.generated.js';

const SEQ =
	'SRID=4326;[POINT(4.35 50.85)@2024-01-15 09:00:00+00, POINT(4.36 50.86)@2024-01-15 09:05:00+00]';

before(async () => {
	await initMeos();
});

describe('tripsLayer (factory over trips)', () => {
	it('wires data and Trip accessors onto a TripsLayer', () => {
		const trips: Trip[] = [
			{
				path: [
					[0, 0],
					[1, 1],
				],
				timestamps: [0, 10],
			},
		];
		const layer = tripsLayer(trips);
		assert.equal(layer.constructor.name, 'TripsLayer');
		assert.equal(layer.props.data, trips);
		// deck.gl types accessors as a value-or-function union; cast to invoke.
		const getPath = layer.props.getPath as (d: Trip) => Trip['path'];
		const getTimestamps = layer.props.getTimestamps as (d: Trip) => Trip['timestamps'];
		assert.deepEqual(getPath(trips[0]), [
			[0, 0],
			[1, 1],
		]);
		assert.deepEqual(getTimestamps(trips[0]), [0, 10]);
	});

	it('accepts a TripCollection and lets props override defaults', () => {
		using t = TGeomPoint.fromText(SEQ);
		const collection = tgeompointsToTrips([t]);
		const layer = tripsLayer(collection, {
			id: 'my-trips',
			currentTime: 120,
			trailLength: 60,
		});
		assert.equal(layer.props.id, 'my-trips');
		assert.equal(layer.props.currentTime, 120);
		assert.equal(layer.props.data, collection.trips);
	});
});

describe('tripsLayerFromTGeompoints (one-call convenience)', () => {
	it('converts temporal points and builds the layer', () => {
		using t = TGeomPoint.fromText(SEQ);
		const layer = tripsLayerFromTGeompoints([t], { id: 'stib' });
		const data = layer.props.data as Trip[];
		assert.equal(layer.props.id, 'stib');
		assert.equal(data.length, 1);
		assert.equal(data[0].path.length, 2);
		assert.deepEqual(data[0].path[0], [4.35, 50.85]);
	});
});
