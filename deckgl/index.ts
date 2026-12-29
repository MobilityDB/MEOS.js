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
 * Public surface for the optional `meos.js/deckgl` adapter.
 *
 * Framework-free: converts MEOS.js temporal points into DeckGL TripsLayer data,
 * answers the shape of the other spatial types at a time, and runs MobilityDB temporal logic (zone/time restriction, speed) in the
 * browser. `deck.gl` / `react` are not dependencies of this module.
 */

// Adapter (pure data-shape transform).
export type { CoordsSource, MfjsonSource, Trip, ToTripsOptions, TripCollection } from './adapter.js';
export { tgeompointToTrips, tgeompointsToTrips, mfjsonDatetimeToMs } from './adapter.js';

// Helpers (MEOS temporal logic -> trips).
export type { SpeedSegment, SpeedTrip, ValueSegment } from './helpers.js';
export { atGeometry, atTime, speedSeries, tripsWithSpeed, valueSeries } from './helpers.js';

// Shapes (the circle, polygon or cell of a value at a time).
export type { CircleShape, HexagonShape, PolygonShape, Shape, ShapeSource } from './shapes.js';
export { shapesAt } from './shapes.js';
