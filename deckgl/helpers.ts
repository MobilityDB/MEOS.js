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
 * MEOS.js → DeckGL helpers: run MobilityDB temporal logic in the browser,
 * then hand the result to the adapter.
 *
 * Unlike {@link './adapter'}, these are MEOS-specific (they import core types
 * to call restriction/derivation operators) — but still free of `deck.gl` and
 * `react`. They own the WASM lifecycle of every intermediate value they create.
 */

import { Geo, TGeomPoint, TsTzSpan, type TFloat, type TInt } from '../core/objects/objects.generated.js';
import type { Trip, ToTripsOptions } from './adapter.js';
import { tgeompointToTrips } from './adapter.js';
import {
	extractSegments,
	minTimestampMs,
	divisorFor,
	relativeTimestamps,
} from './mfjson.js';

/**
 * Restrict a trajectory to a geometry (a zone) and return the renderable trips.
 *
 * Empty intersection yields `[]`. The intermediate restricted value is freed.
 * The zone WKT is read in the trajectory's own SRID (MEOS geo_from_text), so
 * plain lon/lat WKT works against 4326 data; the zone is freed.
 */
export function atGeometry(
	t: TGeomPoint,
	wkt: string,
	opts: ToTripsOptions = {}
): Trip[] {
	const zone = Geo.fromText(wkt, t.SRID());
	try {
		const restricted = t.atGeometry(zone);
		if (restricted === null) return [];
		try {
			return tgeompointToTrips(restricted, opts);
		} finally {
			restricted.free();
		}
	} finally {
		zone.free();
	}
}

/**
 * Restrict a trajectory to a time span and return the renderable trips.
 *
 * `period` may be a TsTzSpan or its textual form (e.g.
 * `'[2024-01-15 09:00+00, 2024-01-15 09:10+00]'`). A span passed as a string is
 * created and freed internally; a TsTzSpan instance is left to the caller.
 * Empty intersection yields `[]`.
 */
export function atTime(
	t: TGeomPoint,
	period: string | TsTzSpan,
	opts: ToTripsOptions = {}
): Trip[] {
	const ownsSpan = typeof period === 'string';
	const span = ownsSpan ? TsTzSpan.fromText(period) : period;
	try {
		const restricted = t.atTstzspan(span);
		if (restricted === null) return []; // no temporal overlap
		try {
			return tgeompointToTrips(restricted, opts);
		} finally {
			restricted.free();
		}
	} finally {
		if (ownsSpan) span.free();
	}
}

/** The values of one segment of a temporal number. */
export interface ValueSegment {
	values: number[];
	// Timestamps aligned with `values`, relative to the origin (see options).
	timestamps: number[];
}

/**
 * A per-segment scalar series aligned in time with a trajectory's vertices, its
 * values the instantaneous speed (CRS units per second).
 */
export type SpeedSegment = ValueSegment;

/**
 * The values and timestamps of a temporal number, one segment per sequence, for
 * a chart whose cursor follows the clock. A gap in time separates two segments.
 * The values of a step sequence hold until the next timestamp.
 */
export function valueSeries(t: TFloat | TInt, opts: ToTripsOptions = {}): ValueSegment[] {
	const segments = extractSegments(t.asMFJSON(0, 3, opts.precision ?? 6, null));
	const origin = opts.timeOrigin ?? minTimestampMs(segments);
	const divisor = divisorFor(opts.timeUnit);
	return segments.map(seg => ({
		values: (seg.values ?? []).slice(),
		timestamps: relativeTimestamps(seg.datetimes, origin, divisor),
	}));
}

/**
 * Compute instantaneous speed as a per-segment scalar series.
 *
 * The temporal float of MEOS `tpoint_speed`, on the spheroid for a geography, is
 * read and freed. Segments align one-to-one with those of {@link tgeompointToTrips}
 * on the same trajectory. An input with no movement (e.g. an instant) yields `[]`.
 */
export function speedSeries(t: TGeomPoint, opts: ToTripsOptions = {}): SpeedSegment[] {
	const speed = t.speed(true);
	if (speed === null) return [];
	try {
		return valueSeries(speed as TFloat, opts);
	} finally {
		speed.free();
	}
}

// A trip whose vertices carry an instantaneous speed, ready for color mapping.
export type SpeedTrip = Trip & { speeds: number[] };

/**
 * Convert a trajectory to trips enriched with a per-vertex speed channel.
 *
 * Trips and speeds are computed on the same shared clock and zipped by segment
 * and vertex; a structural mismatch throws rather than silently misaligning.
 */
export function tripsWithSpeed(t: TGeomPoint, opts: ToTripsOptions = {}): SpeedTrip[] {
	const trips = tgeompointToTrips(t, opts);
	const speeds = speedSeries(t, opts);
	if (trips.length !== speeds.length) {
		throw new Error(
			`speed/trip segment count mismatch: ${trips.length} vs ${speeds.length}`
		);
	}
	return trips.map((trip, i) => {
		const seg = speeds[i];
		if (seg.values.length !== trip.path.length) {
			throw new Error(
				`speed/vertex length mismatch in segment ${i}: ${seg.values.length} vs ${trip.path.length}`
			);
		}
		return { ...trip, speeds: seg.values };
	});
}
