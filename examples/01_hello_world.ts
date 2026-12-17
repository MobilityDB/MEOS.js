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
