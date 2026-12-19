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

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { FloatSet, IntSet, IntSpan, TsTzSpan } from '../../core/objects/objects.generated.js';
import {
	MeosException,
	MeosInternalErrorException,
	MeosInternalTypeErrorException,
	MeosValueOutOfRangeException,
	MeosDivisionByZeroException,
	MeosMemoryAllocErrorException,
	MeosAggregationErrorException,
	MeosDirectoryErrorException,
	MeosFileErrorException,
	MeosInvalidArgException,
	MeosInvalidArgTypeException,
	MeosInvalidArgValueException,
	MeosFeatureNotSupportedException,
	MeosMFJSONInputException,
	MeosMFJSONOutputException,
	MeosTextInputException,
	MeosTextOutputException,
	MeosWKBInputException,
	MeosWKBOutputException,
	MeosGeoJSONInputException,
	MeosGeoJSONOutputException,
	makeMeosException,
} from '../../core/functions/errors.generated.js';
import {
	MEOS_ERR_INTERNAL_ERROR,
	MEOS_ERR_INTERNAL_TYPE_ERROR,
	MEOS_ERR_VALUE_OUT_OF_RANGE,
	MEOS_ERR_DIVISION_BY_ZERO,
	MEOS_ERR_MEMORY_ALLOC_ERROR,
	MEOS_ERR_AGGREGATION_ERROR,
	MEOS_ERR_DIRECTORY_ERROR,
	MEOS_ERR_FILE_ERROR,
	MEOS_ERR_INVALID_ARG,
	MEOS_ERR_INVALID_ARG_TYPE,
	MEOS_ERR_INVALID_ARG_VALUE,
	MEOS_ERR_FEATURE_NOT_SUPPORTED,
	MEOS_ERR_MFJSON_INPUT,
	MEOS_ERR_MFJSON_OUTPUT,
	MEOS_ERR_TEXT_INPUT,
	MEOS_ERR_TEXT_OUTPUT,
	MEOS_ERR_WKB_INPUT,
	MEOS_ERR_WKB_OUTPUT,
	MEOS_ERR_GEOJSON_INPUT,
	MEOS_ERR_GEOJSON_OUTPUT,
	MEOS_ERROR,
} from '../../core/functions/constants.generated.js';

before(async () => {
	await initMeos();
});

// -------------------------------------------------------------------------
// MAKEMEOSEXCEPTION - DISPATCH UNIT TESTS
// -------------------------------------------------------------------------

describe('makeMeosException - dispatch', () => {
	const cases: [number, new (...a: never[]) => MeosException][] = [
		[MEOS_ERR_INTERNAL_ERROR, MeosInternalErrorException],
		[MEOS_ERR_INTERNAL_TYPE_ERROR, MeosInternalTypeErrorException],
		[MEOS_ERR_VALUE_OUT_OF_RANGE, MeosValueOutOfRangeException],
		[MEOS_ERR_DIVISION_BY_ZERO, MeosDivisionByZeroException],
		[MEOS_ERR_MEMORY_ALLOC_ERROR, MeosMemoryAllocErrorException],
		[MEOS_ERR_AGGREGATION_ERROR, MeosAggregationErrorException],
		[MEOS_ERR_DIRECTORY_ERROR, MeosDirectoryErrorException],
		[MEOS_ERR_FILE_ERROR, MeosFileErrorException],
		[MEOS_ERR_INVALID_ARG, MeosInvalidArgException],
		[MEOS_ERR_INVALID_ARG_TYPE, MeosInvalidArgTypeException],
		[MEOS_ERR_INVALID_ARG_VALUE, MeosInvalidArgValueException],
		[MEOS_ERR_FEATURE_NOT_SUPPORTED, MeosFeatureNotSupportedException],
		[MEOS_ERR_MFJSON_INPUT, MeosMFJSONInputException],
		[MEOS_ERR_MFJSON_OUTPUT, MeosMFJSONOutputException],
		[MEOS_ERR_TEXT_INPUT, MeosTextInputException],
		[MEOS_ERR_TEXT_OUTPUT, MeosTextOutputException],
		[MEOS_ERR_WKB_INPUT, MeosWKBInputException],
		[MEOS_ERR_WKB_OUTPUT, MeosWKBOutputException],
		[MEOS_ERR_GEOJSON_INPUT, MeosGeoJSONInputException],
		[MEOS_ERR_GEOJSON_OUTPUT, MeosGeoJSONOutputException],
	];

	for (const [code, Ctor] of cases) {
		it(`code ${code} → ${Ctor.name}`, () => {
			const err = makeMeosException(code, MEOS_ERROR, 'test');
			assert.ok(
				err instanceof Ctor,
				`expected ${Ctor.name}, got ${err.constructor.name}`
			);
			assert.ok(err instanceof MeosException);
			assert.equal(err.code, code);
			assert.equal(err.level, MEOS_ERROR);
			assert.equal(err.message, 'test');
		});
	}

	it('unknown code falls back to base MeosException', () => {
		const err = makeMeosException(9999, MEOS_ERROR, 'unknown');
		assert.ok(err instanceof MeosException);
		assert.equal(err.constructor.name, 'MeosException');
		assert.equal(err.code, 9999);
	});

	it('unknown code 0 with non-zero level still throws MeosException', () => {
		const err = makeMeosException(0, MEOS_ERROR, 'unknown zero-code error');
		assert.ok(err instanceof MeosException);
		assert.equal(err.code, 0);
	});
});

// -------------------------------------------------------------------------
// REAL MEOS ERRORS FROM INVALID INPUT
// -------------------------------------------------------------------------

describe('MEOS integration - text input errors', () => {
	it('IntSet.fromString with invalid WKT throws MeosTextInputException', () => {
		assert.throws(
			() => IntSet.fromText('not-a-set'),
			(err: unknown) => {
				assert.ok(
					err instanceof MeosTextInputException,
					`got ${(err as Error).constructor.name}`
				);
				assert.equal(err.code, MEOS_ERR_TEXT_INPUT);
				return true;
			}
		);
	});

	it('IntSpan.fromString with invalid WKT throws MeosTextInputException', () => {
		assert.throws(() => IntSpan.fromText('garbage'), MeosTextInputException);
	});

	it('FloatSet.fromString with invalid WKT throws MeosTextInputException', () => {
		assert.throws(() => FloatSet.fromText('{not, a, float, set}'), MeosTextInputException);
	});

	it('TsTzSpan.fromString with invalid WKT throws MeosTextInputException', () => {
		assert.throws(() => TsTzSpan.fromText('not-a-span'), MeosTextInputException);
	});
});

describe('MEOS integration - WKB input errors', () => {
	it('IntSet.fromHexWKB with invalid hex throws MeosWKBInputException', () => {
		assert.throws(
			() => IntSet.fromHexWKB('DEADBEEF'),
			(err: unknown) => {
				assert.ok(
					err instanceof MeosWKBInputException,
					`got ${(err as Error).constructor.name}`
				);
				assert.equal(err.code, MEOS_ERR_WKB_INPUT);
				return true;
			}
		);
	});

	it('IntSpan.fromHexWKB with invalid hex throws some MeosException', () => {
		assert.throws(() => IntSpan.fromHexWKB('DEADBEEF'), MeosException);
	});
});

describe('MEOS integration - thrown error is instanceof Error', () => {
	it('MeosTextInputException is a proper Error subclass', () => {
		let caught: unknown;
		try {
			IntSet.fromText('bad');
		} catch (e) {
			caught = e;
		}
		assert.ok(caught instanceof Error);
		assert.ok(caught instanceof MeosException);
		assert.ok(caught instanceof MeosTextInputException);
	});
});
