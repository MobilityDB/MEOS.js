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

/**
 * MEOS.js → DeckGL shapes: what a moving value looks like at a time of the clock.
 *
 * MEOS answers the value of each frame (`valueAtTimestamp`), so nothing is
 * interpolated here, and a shape is stated as deck.gl draws it: positions in
 * longitude and latitude, lengths in meters. `deck.gl` is not a dependency of
 * this module.
 */

import type { TimestampTz } from '../core/functions/functions.generated.js';
import {
	CBuffer, Geo, Geometry, H3Index,
	type TCBuffer, type TGeography, type TGeometry, type TH3Index, type TRGeometry,
} from '../core/objects/objects.generated.js';

/** A temporal value whose shape at a time is a circle, a polygon or an H3 cell. */
export type ShapeSource = TCBuffer | TGeometry | TGeography | TRGeometry | TH3Index;

interface ShapeOf<T extends string> {
	type: T;
	// The position of the value in the list given to `shapesAt`.
	index: number;
}

/** The circle of a circular buffer, its radius in meters on the ground. */
export interface CircleShape extends ShapeOf<'circle'> {
	center: [number, number];
	radius: number;
}

/** A polygon: its outer ring, then its holes. */
export interface PolygonShape extends ShapeOf<'polygon'> {
	polygon: [number, number][][];
}

/** An H3 cell, by its index in hexadecimal. */
export interface HexagonShape extends ShapeOf<'hexagon'> {
	hexagon: string;
}

export type Shape = CircleShape | PolygonShape | HexagonShape;

const LONLAT = 4326;

type GeoJson = { type: string; coordinates: unknown };

// A geometry or geography in longitude and latitude, as GeoJSON.
function lonLat(geo: Geo): GeoJson {
	using moved = geo.transform(LONLAT);
	return JSON.parse(moved.asGeoJSON(0)) as GeoJson;
}

// The geography of a point that MEOS answers as a geometry.
const geogOf = (point: Geo): Geo => (point as Geometry).toGeog();

// A circular buffer is planar and has no longitude and latitude of its own, so
// its center is transformed, and its radius is the distance on the spheroid
// from the center to the point of the circle east of it.
function circleOf(value: CBuffer, index: number): CircleShape {
	using point = value.point();
	const radius = value.radius() ?? 0;
	const [x, y] = (JSON.parse(point.asGeoJSON(0)) as { coordinates: [number, number] }).coordinates;
	using east = Geometry.fromText(`Point(${x + radius} ${y})`, point.SRID());
	using center = point.transform(LONLAT);
	using edge = east.transform(LONLAT);
	using from = geogOf(center);
	using to = geogOf(edge);
	const { coordinates } = JSON.parse(center.asGeoJSON(0)) as { coordinates: [number, number] };
	return { type: 'circle', index, center: coordinates, radius: from.distance(to, true) ?? 0 };
}

function polygonsOf(value: Geo, index: number): PolygonShape[] {
	const { type, coordinates } = lonLat(value);
	if (type === 'Polygon')
		return [{ type: 'polygon', index, polygon: coordinates as PolygonShape['polygon'] }];
	if (type === 'MultiPolygon')
		return (coordinates as PolygonShape['polygon'][])
			.map(polygon => ({ type: 'polygon', index, polygon }));
	throw new TypeError(`value ${index} is a ${type} at this time, not a polygon`);
}

/**
 * The shape of each value at a time of the clock: a circle for a `TCBuffer`,
 * the polygons of a `TGeometry`, `TGeography` or `TRGeometry`, the cell of a
 * `TH3Index`. A value that is not defined at the time has no shape; `index`
 * states which value each shape is of.
 * @param values Temporal values, those of a planar type with their SRID
 * @param t Timestamp, as the timestamps of MEOS.js count it
 */
export function shapesAt(values: ShapeSource[], t: TimestampTz): Shape[] {
	return values.flatMap((source, index): Shape[] => {
		const value = source.valueAtTimestamp(t, true);
		if (value === null) return [];
		if (value instanceof H3Index)
			return [{ type: 'hexagon', index, hexagon: value.toString() }];
		using held = value;
		return held instanceof CBuffer ? [circleOf(held, index)] : polygonsOf(held, index);
	});
}
