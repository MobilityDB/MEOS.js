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
