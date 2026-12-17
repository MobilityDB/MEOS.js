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
	MeosInternalError,
	MeosInternalTypeError,
	MeosValueOutOfRangeError,
	MeosDivisionByZeroError,
	MeosMemoryAllocError,
	MeosAggregationError,
	MeosDirectoryError,
	MeosFileError,
	MeosArgumentError,
	MeosInvalidArgError,
	MeosInvalidArgTypeError,
	MeosInvalidArgValueError,
	MeosFeatureNotSupported,
	MeosIoError,
	MeosMfJsonInputError,
	MeosMfJsonOutputError,
	MeosTextInputError,
	MeosTextOutputError,
	MeosWkbInputError,
	MeosWkbOutputError,
	MeosGeoJsonInputError,
	MeosGeoJsonOutputError,
	makeMeosException,
} from '../../core/functions/errors.js';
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
		[MEOS_ERR_INTERNAL_ERROR, MeosInternalError],
		[MEOS_ERR_INTERNAL_TYPE_ERROR, MeosInternalTypeError],
		[MEOS_ERR_VALUE_OUT_OF_RANGE, MeosValueOutOfRangeError],
		[MEOS_ERR_DIVISION_BY_ZERO, MeosDivisionByZeroError],
		[MEOS_ERR_MEMORY_ALLOC_ERROR, MeosMemoryAllocError],
		[MEOS_ERR_AGGREGATION_ERROR, MeosAggregationError],
		[MEOS_ERR_DIRECTORY_ERROR, MeosDirectoryError],
		[MEOS_ERR_FILE_ERROR, MeosFileError],
		[MEOS_ERR_INVALID_ARG, MeosInvalidArgError],
		[MEOS_ERR_INVALID_ARG_TYPE, MeosInvalidArgTypeError],
		[MEOS_ERR_INVALID_ARG_VALUE, MeosInvalidArgValueError],
		[MEOS_ERR_FEATURE_NOT_SUPPORTED, MeosFeatureNotSupported],
		[MEOS_ERR_MFJSON_INPUT, MeosMfJsonInputError],
		[MEOS_ERR_MFJSON_OUTPUT, MeosMfJsonOutputError],
		[MEOS_ERR_TEXT_INPUT, MeosTextInputError],
		[MEOS_ERR_TEXT_OUTPUT, MeosTextOutputError],
		[MEOS_ERR_WKB_INPUT, MeosWkbInputError],
		[MEOS_ERR_WKB_OUTPUT, MeosWkbOutputError],
		[MEOS_ERR_GEOJSON_INPUT, MeosGeoJsonInputError],
		[MEOS_ERR_GEOJSON_OUTPUT, MeosGeoJsonOutputError],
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
	it('IntSet.fromString with invalid WKT throws MeosTextInputError', () => {
		assert.throws(
			() => IntSet.fromText('not-a-set'),
			(err: unknown) => {
				assert.ok(
					err instanceof MeosTextInputError,
					`got ${(err as Error).constructor.name}`
				);
				assert.equal(err.code, MEOS_ERR_TEXT_INPUT);
				return true;
			}
		);
	});

	it('IntSpan.fromString with invalid WKT throws MeosTextInputError', () => {
		assert.throws(() => IntSpan.fromText('garbage'), MeosTextInputError);
	});

	it('FloatSet.fromString with invalid WKT throws MeosTextInputError', () => {
		assert.throws(() => FloatSet.fromText('{not, a, float, set}'), MeosTextInputError);
	});

	it('TsTzSpan.fromString with invalid WKT throws MeosTextInputError', () => {
		assert.throws(() => TsTzSpan.fromText('not-a-span'), MeosTextInputError);
	});
});

describe('MEOS integration - WKB input errors', () => {
	it('IntSet.fromHexWKB with invalid hex throws MeosWkbInputError', () => {
		assert.throws(
			() => IntSet.fromHexWKB('DEADBEEF'),
			(err: unknown) => {
				assert.ok(
					err instanceof MeosWkbInputError,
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
	it('MeosTextInputError is a proper Error subclass', () => {
		let caught: unknown;
		try {
			IntSet.fromText('bad');
		} catch (e) {
			caught = e;
		}
		assert.ok(caught instanceof Error);
		assert.ok(caught instanceof MeosException);
		assert.ok(caught instanceof MeosTextInputError);
	});
});
