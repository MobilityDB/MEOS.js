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

// Port of meos/examples/geo_inout.c, whose #main it mirrors: writes a point,
// a linestring and a polygon in WKT, GeoJSON and HexEWKB, reads each back and
// checks it is the same geometry.

import { Geo, Geometry, WKB_XDR } from '../core/index.js';
import { print } from './common.js';

export function run(): number {
	const geos = [
		['Point', 'POINT(1 1)'],
		['Linestring', 'Linestring(1 1,2 2,1 1)'],
		['Polygon', 'Polygon((1 1,1 2,2 2,2 1,1 1))'],
	].map(([name, wkt]) => {
		const gs = Geo.fromText(wkt, 4326);
		return { name, wkt, gs, text: gs.asText(6), geojson: gs.asGeoJSON(1, 6, null), hexwkb: gs.asHexEWKB(WKB_XDR) };
	});

	// Read the WKT back in the SRID WKT does not state
	for (const g of geos) {
		if (!g.gs.same(Geo.fromText(g.text, 4326))) {
			print(`ERROR: Distinct input and output geometries in WKT\n${g.wkt}\n${g.text}\n`);
		}
	}
	for (const g of geos) {
		if (!g.gs.same(Geo.fromGeoJSON(g.geojson))) {
			print(`ERROR: Distinct input and output geometries in GeoJSON\n${g.wkt}\n${g.geojson}\n`);
		}
	}
	for (const g of geos) {
		if (!g.gs.same(Geometry.fromHexEWKB(g.hexwkb))) {
			print(`ERROR: Distinct input and output geometries in HexEWKB\n${g.wkt}\n${g.hexwkb}\n`);
		}
	}

	for (const g of geos) {
		// The rule of the C program, one dash shorter than its title
		const rule = '-'.repeat(g.name.length + 3);
		print(`\n${rule}\n| ${g.name} |\n${rule}\n\n` +
			`WKT:\n----\n${g.wkt}\n\n` +
			`Text:\n-----\n${g.text}\n\n` +
			`GeoJSON:\n--------\n${g.geojson}\n` +
			`HexWKB:\n-------\n${g.hexwkb}\n`);
	}
	return 0;
}
