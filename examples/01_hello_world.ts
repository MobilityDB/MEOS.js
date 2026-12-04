// Port of meos/examples/01_hello_world.c: reads temporal points in WKT and
// prints them in MF-JSON.

import { TGeomPoint } from '../core/index.js';
import { print } from './common.js';

function show(banner: string, wkt: string): void {
	const mfjson = TGeomPoint.fromText(wkt).asMFJSON(1, 3, 6, null);
	print(`\n${banner}WKT:\n----\n${wkt}\n\nMF-JSON:\n--------\n${mfjson}\n`);
}

export function run(): number {
	show('--------------------\n' +
		'| Temporal Instant |\n' +
		'--------------------\n\n',
		'POINT(1 1)@2000-01-01');
	show('-------------------------------------------------\n' +
		'| Temporal Sequence with Discrete Interpolation |\n' +
		'-------------------------------------------------\n',
		'{POINT(1 1)@2000-01-01, POINT(2 2)@2000-01-02}');
	show('-----------------------------------------------\n' +
		'| Temporal Sequence with Linear Interpolation |\n' +
		'-----------------------------------------------\n',
		'[POINT(1 1)@2000-01-01, POINT(2 2)@2000-01-02]');
	show('--------------------------------------------\n' +
		'| Temporal Sequence with Step Interpolation |\n' +
		'--------------------------------------------\n',
		'Interp=Step;[POINT(1 1)@2000-01-01, POINT(2 2)@2000-01-02]');
	show('---------------------------------------------------\n' +
		'| Temporal Sequence Set with Linear Interpolation |\n' +
		'---------------------------------------------------\n',
		'{[POINT(1 1)@2000-01-01, POINT(2 2)@2000-01-02],' +
		'[POINT(3 3)@2000-01-03, POINT(3 3)@2000-01-04]}');
	show('------------------------------------------------\n' +
		'| Temporal Sequence Set with Step Interpolation |\n' +
		'------------------------------------------------\n',
		'Interp=Step;{[POINT(1 1)@2000-01-01, POINT(2 2)@2000-01-02],' +
		'[POINT(3 3)@2000-01-03, POINT(3 3)@2000-01-04]}');
	return 0;
}
