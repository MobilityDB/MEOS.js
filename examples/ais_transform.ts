// Port of meos/examples/ais_transform.c, whose #main it mirrors: transforms
// an AIS trip from SRID 4326 to SRID 25832.

import { TGeomPoint } from '../core/index.js';
import { print } from './common.js';

export function run(): number {
	const trip = TGeomPoint.fromText(
		'SRID=4326;[POINT(6.369747 55.209627)@2023-01-08 18:21:44+01,' +
		'POINT(6.368953 55.210777)@2023-01-08 18:22:55+01,' +
		'POINT(6.368603 55.211165)@2023-01-08 18:23:15+01,' +
		'POINT(6.367535 55.212192)@2023-01-08 18:23:44+01,' +
		'POINT(6.36672 55.21301)@2023-01-08 18:24:05+01,' +
		'POINT(6.355373 55.22781)@2023-01-08 18:30:15+01,' +
		'POINT(6.35513 55.228128)@2023-01-08 18:30:25+01,' +
		'POINT(6.352437 55.23207)@2023-01-08 18:32:54+01,' +
		'POINT(6.352097 55.232548)@2023-01-08 18:33:15+01,' +
		'POINT(6.351793 55.23299)@2023-01-08 18:33:34+01]');
	print('----------------------------\n');
	print(' Original trip in SRID 4326\n');
	print(`----------------------------\n${trip.asEWKT(6)}\n`);

	const tripOut = trip.transform(25832);
	print('--------------------------------\n');
	print(' Transformed trip in SRID 25832\n');
	print(`--------------------------------\n${tripOut.asEWKT(6)}\n`);
	return 0;
}
