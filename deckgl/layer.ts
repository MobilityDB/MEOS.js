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
 * Ready-to-use DeckGL layer for MobilityDB trajectories.
 *
 * Thin factory over {@link './adapter'}: it produces a configured `TripsLayer`,
 * wiring `data`/`getPath`/`getTimestamps` from the adapter's `Trip` shape. It is
 * a *factory*, not a subclass — robust across deck.gl versions and decoupled
 * from the layer lifecycle. `@deck.gl/*` are peerDependencies.
 *
 * The layer renders identically on a standalone Deck or interleaved over a
 * MapLibre basemap, so it can sit on top of an existing MapLibre map.
 */

import type { Accessor, Color, LayerProps } from '@deck.gl/core';
import { H3HexagonLayer, TripsLayer, type TripsLayerProps } from '@deck.gl/geo-layers';
import { PolygonLayer, ScatterplotLayer } from '@deck.gl/layers';
import {
	tgeompointsToTrips,
	type Trip,
	type TripCollection,
	type ToTripsOptions,
	type CoordsSource,
	type MfjsonSource,
} from './adapter.js';
import type { CircleShape, HexagonShape, PolygonShape, Shape } from './shapes.js';

/** TripsLayer props except `data`, which the factory derives from the trips. */
export type MobilityTripsLayerProps = Partial<Omit<TripsLayerProps<Trip>, 'data'>>;

/**
 * Build a configured `TripsLayer` from already-converted trips (or a
 * `TripCollection`). Pure — no MEOS dependency.
 *
 * `getPath`/`getTimestamps` default to the `Trip` shape but can be overridden
 * via `props`; `data` is always taken from `source`.
 */
export function tripsLayer(
	source: Trip[] | TripCollection,
	props: MobilityTripsLayerProps = {}
): TripsLayer<Trip> {
	const data = Array.isArray(source) ? source : source.trips;
	const { id = 'mobility-trips', getPath, getTimestamps, ...rest } = props;
	return new TripsLayer<Trip>({
		id,
		getPath: getPath ?? ((d: Trip) => d.path),
		getTimestamps: getTimestamps ?? ((d: Trip) => d.timestamps),
		...rest,
		data,
	});
}

/**
 * Convenience: convert temporal points and build the layer in one call.
 *
 * If you need the shared `timeRange`/`timeOrigin` to drive the animation clock
 * (e.g. a time slider), call {@link tgeompointsToTrips} then {@link tripsLayer}
 * directly — this convenience discards that metadata.
 */
export function tripsLayerFromTGeompoints(
	tgeompoints: (CoordsSource | MfjsonSource)[],
	props: MobilityTripsLayerProps = {},
	options: ToTripsOptions = {}
): TripsLayer<Trip> {
	return tripsLayer(tgeompointsToTrips(tgeompoints, options), props);
}

/** The props the layers of `shapesLayer` share; `data` comes from the shapes. */
export type ShapesLayerProps = Partial<Omit<LayerProps, 'data'>> & {
	filled?: boolean;
	stroked?: boolean;
	getFillColor?: Accessor<Shape, Color>;
	getLineColor?: Accessor<Shape, Color>;
	lineWidthMinPixels?: number;
};

/** The layers of `shapesLayer`: circles, polygons and H3 cells, in this order. */
export type ShapesLayers = [
	ScatterplotLayer<CircleShape>, PolygonLayer<PolygonShape>, H3HexagonLayer<HexagonShape>,
];

/**
 * Build the layers that draw the shapes of `shapesAt`: a `ScatterplotLayer` for
 * the circles, a `PolygonLayer` for the polygons and an `H3HexagonLayer` for the
 * cells, each with the id of the props and the name of its shape. The three are
 * always answered, one without shapes being empty, so deck.gl keeps each layer
 * from one frame to the next. Pure, with no MEOS dependency.
 */
export function shapesLayer(shapes: Shape[], props: ShapesLayerProps = {}): ShapesLayers {
	const { id = 'mobility-shapes', ...rest } = props;
	const of = <T extends Shape>(type: T['type']) => shapes.filter((s): s is T => s.type === type);
	return [
		new ScatterplotLayer<CircleShape>({
			...rest,
			id: `${id}-circle`,
			data: of<CircleShape>('circle'),
			getPosition: d => d.center,
			getRadius: d => d.radius,
			radiusUnits: 'meters',
		}),
		new PolygonLayer<PolygonShape>({
			...rest,
			id: `${id}-polygon`,
			data: of<PolygonShape>('polygon'),
			getPolygon: d => d.polygon,
		}),
		new H3HexagonLayer<HexagonShape>({
			extruded: false,
			...rest,
			id: `${id}-hexagon`,
			data: of<HexagonShape>('hexagon'),
			getHexagon: d => d.hexagon,
		}),
	];
}
