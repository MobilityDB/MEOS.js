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
 * MEOS.js → DeckGL adapter (core, framework-free).
 *
 * Converts a temporal point (TGeomPoint / TGeogPoint) into the
 * `{ path, timestamps }` structure consumed by DeckGL's TripsLayer.
 *
 * This module intentionally depends on neither `deck.gl` nor `react`, nor on
 * the classes of MEOS.js: it only needs a value answering its interpolation,
 * the coordinates and timestamps of its instants and its sequences (see
 * {@link CoordsSource}), as a MEOS.js `TGeomPoint` does, or one exposing
 * `asMFJSON()` (see {@link MfjsonSource}). The bridge to MEOS is the MobilityDB
 * data model, and the one MEOS function it calls converts a timestamp.
 */

import { extractSegments, divisorFor, mfjsonDatetimeToMs } from './mfjson.js';
import { timestamptz_to_unix_us, type TimestampTz } from '../core/functions/functions.generated.js';

export { mfjsonDatetimeToMs } from './mfjson.js';

// Anything that can serialize itself to MF-JSON — i.e. a MEOS.js `Temporal`.
export interface MfjsonSource {
	asMFJSON(
		option?: number,
		flags?: number,
		precision?: number,
		srs?: string | null
	): string;
}

// A temporal point answering its interpolation (`interp`), the x, y and z
// coordinates and the timestamps of its instants (`coords`, MEOS tpoint_coords)
// and its sequences, each a temporal point answering the same: a MEOS.js
// `TGeomPoint` or `TGeogPoint`.
export interface CoordsSource {
	interp(): string;
	coords(): { readonly xcoords: number[]; readonly ycoords: number[]; readonly times: TimestampTz[] };
	sequences(): unknown[];
}

// One renderable trip segment, in the shape DeckGL's TripsLayer expects.
export interface Trip {
	// Ordered `[lng, lat]` positions.
	path: [number, number][];
	// Timestamps aligned with `path`, relative to a shared origin (see options).
	timestamps: number[];
}

export interface ToTripsOptions {
	/**
	 * Epoch milliseconds used as `t = 0` for the produced timestamps.
	 * Defaults to the earliest instant of the input(s). Passing a shared value
	 * keeps several trips on the same animation clock.
	 */
	timeOrigin?: number;
	// Output unit for `timestamps`. Default `'seconds'`.
	timeUnit?: 'seconds' | 'milliseconds';
	// Coordinate decimal precision requested from MEOS for a value read from
	// its MF-JSON. Default `6`; the coordinates of a `CoordsSource` are exact.
	precision?: number;
}

// Many trips sharing a single animation clock.
export interface TripCollection {
	trips: Trip[];
	// Epoch milliseconds corresponding to `t = 0`.
	timeOrigin: number;
	// `[0, max]` extent of the timestamps, in the chosen `timeUnit`.
	timeRange: [number, number];
}

// One segment of a trip, its timestamps in Unix milliseconds.
interface Segment {
	path: [number, number][];
	ms: number[];
}

// The segment of the instants of a temporal point, from their coordinates and
// their timestamps in Unix milliseconds. A timestamp counts microseconds, so MEOS
// converts the first one and the others follow by their difference from it, one
// call into MEOS per segment.
function segmentOfCoords(t: CoordsSource): Segment {
	const { xcoords, ycoords, times } = t.coords();
	const first = times[0];
	const origin = timestamptz_to_unix_us(first);
	return {
		path: xcoords.map((x, i) => [x, ycoords[i]] as [number, number]),
		ms: times.map(ts => Number(origin + (ts - first)) / 1000),
	};
}

// The segments of a temporal point: read from the coordinates of its instants
// when it answers them, one segment for an instant or a discrete sequence and
// one per sequence else, or parsed from its MF-JSON.
function segmentsOf(t: CoordsSource | MfjsonSource, precision: number): Segment[] {
	if ('coords' in t) {
		const interp = t.interp();
		if (interp === 'None' || interp === 'Discrete') return [segmentOfCoords(t)];
		const sequences = t.sequences() as (CoordsSource & { free?(): void })[];
		try {
			return sequences.map(segmentOfCoords);
		} finally {
			for (const seq of sequences) seq.free?.();
		}
	}
	return extractSegments(t.asMFJSON(0, 3, precision, null)).map(seg => ({
		path: (seg.coordinates ?? []).map(c => [c[0], c[1]] as [number, number]),
		ms: seg.datetimes.map(mfjsonDatetimeToMs),
	}));
}

// Earliest instant across all segments, in Unix milliseconds (0 when there are none).
function minMs(segments: Segment[]): number {
	let min = Infinity;
	for (const seg of segments) for (const ms of seg.ms) if (ms < min) min = ms;
	return Number.isFinite(min) ? min : 0;
}

function segmentToTrip(seg: Segment, origin: number, divisor: number): Trip {
	return { path: seg.path, timestamps: seg.ms.map(ms => (ms - origin) / divisor) };
}

/**
 * Convert a single temporal point to its renderable segments.
 *
 * Returns an array because a sequence-set (a trip with temporal gaps) maps to
 * several disjoint paths; an instant or a single sequence yields one entry.
 */
export function tgeompointToTrips(t: CoordsSource | MfjsonSource, opts: ToTripsOptions = {}): Trip[] {
	const segments = segmentsOf(t, opts.precision ?? 6);
	const origin = opts.timeOrigin ?? minMs(segments);
	const divisor = divisorFor(opts.timeUnit);
	return segments.map(seg => segmentToTrip(seg, origin, divisor));
}

/**
 * Convert many temporal points onto a single shared animation clock.
 *
 * The time origin defaults to the earliest instant across *all* inputs, so the
 * resulting trips stay synchronized — the manual step MobilityDeck did by hand.
 */
export function tgeompointsToTrips(
	ts: (CoordsSource | MfjsonSource)[],
	opts: ToTripsOptions = {}
): TripCollection {
	const precision = opts.precision ?? 6;
	const allSegments = ts.flatMap(t => segmentsOf(t, precision));
	const origin = opts.timeOrigin ?? minMs(allSegments);
	const divisor = divisorFor(opts.timeUnit);

	let maxRel = 0;
	const trips: Trip[] = [];
	for (const seg of allSegments) {
		const trip = segmentToTrip(seg, origin, divisor);
		for (const t of trip.timestamps) if (t > maxRel) maxRel = t;
		trips.push(trip);
	}
	return { trips, timeOrigin: origin, timeRange: [0, maxRel] };
}
