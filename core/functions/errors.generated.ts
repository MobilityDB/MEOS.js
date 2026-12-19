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

/* AUTO-GENERATED - DO NOT EDIT. Run: npm run generate */
//
// The exceptions MEOS raises, as the catalog's error contract names them.

/** The exception every error MEOS raises is an instance of. */
export class MeosException extends Error {
	constructor(
		message: string,
		public readonly code: number,
		public readonly level: number,
	) {
		super(message);
		this.name = this.constructor.name;
	}

	override toString(): string {
		return `${this.name} (${this.code}): ${this.message}`;
	}
}

/** Unspecified internal error (MEOS_ERR_INTERNAL_ERROR, code 1). */
export class MeosInternalErrorException extends MeosException {}

/** Internal type error (MEOS_ERR_INTERNAL_TYPE_ERROR, code 2). */
export class MeosInternalTypeErrorException extends MeosException {}

/** Numeric value out of range (MEOS_ERR_VALUE_OUT_OF_RANGE, code 3). */
export class MeosValueOutOfRangeException extends MeosException {}

/** Internal division by zero error (MEOS_ERR_DIVISION_BY_ZERO, code 4). */
export class MeosDivisionByZeroException extends MeosException {}

/** Internal malloc error (MEOS_ERR_MEMORY_ALLOC_ERROR, code 5). */
export class MeosMemoryAllocErrorException extends MeosException {}

/** Internal aggregation error (MEOS_ERR_AGGREGATION_ERROR, code 6). */
export class MeosAggregationErrorException extends MeosException {}

/** Internal directory error (MEOS_ERR_DIRECTORY_ERROR, code 7). */
export class MeosDirectoryErrorException extends MeosException {}

/** Internal file error (MEOS_ERR_FILE_ERROR, code 8). */
export class MeosFileErrorException extends MeosException {}

/** Out of memory error (MEOS_ERR_OUT_OF_MEMORY, code 9). */
export class MeosOutOfMemoryException extends MeosException {}

/** Invalid argument (MEOS_ERR_INVALID_ARG, code 10). */
export class MeosInvalidArgException extends MeosException {}

/** Invalid argument type (MEOS_ERR_INVALID_ARG_TYPE, code 11). */
export class MeosInvalidArgTypeException extends MeosException {}

/** Invalid argument value (MEOS_ERR_INVALID_ARG_VALUE, code 12). */
export class MeosInvalidArgValueException extends MeosException {}

/** Feature not currently supported (MEOS_ERR_FEATURE_NOT_SUPPORTED, code 13). */
export class MeosFeatureNotSupportedException extends MeosException {}

/** Indeterminate collation (MEOS_ERR_INDETERMINATE_COLLATION, code 14). */
export class MeosIndeterminateCollationException extends MeosException {}

/** Syntax error (MEOS_ERR_SYNTAX_ERROR, code 15). */
export class MeosSyntaxErrorException extends MeosException {}

/** Operation returned null (MEOS_ERR_NULL_RESULT, code 16). */
export class MeosNullResultException extends MeosException {}

/** MFJSON input error (MEOS_ERR_MFJSON_INPUT, code 20). */
export class MeosMFJSONInputException extends MeosException {}

/** MFJSON output error (MEOS_ERR_MFJSON_OUTPUT, code 21). */
export class MeosMFJSONOutputException extends MeosException {}

/** Text input error (MEOS_ERR_TEXT_INPUT, code 22). */
export class MeosTextInputException extends MeosException {}

/** Text output error (MEOS_ERR_TEXT_OUTPUT, code 23). */
export class MeosTextOutputException extends MeosException {}

/** WKB input error (MEOS_ERR_WKB_INPUT, code 24). */
export class MeosWKBInputException extends MeosException {}

/** WKB output error (MEOS_ERR_WKB_OUTPUT, code 25). */
export class MeosWKBOutputException extends MeosException {}

/** GEOJSON input error (MEOS_ERR_GEOJSON_INPUT, code 26). */
export class MeosGeoJSONInputException extends MeosException {}

/** GEOJSON output error (MEOS_ERR_GEOJSON_OUTPUT, code 27). */
export class MeosGeoJSONOutputException extends MeosException {}

/** Regular expression error (MEOS_ERR_INVALID_REGULAR_EXPRESSION, code 29). */
export class MeosInvalidRegularExpressionException extends MeosException {}

/** Date or time value out of range (MEOS_ERR_DATETIME_OUT_OF_RANGE, code 30). */
export class MeosDatetimeOutOfRangeException extends MeosException {}

/** Non-numeric SQL/JSON item (MEOS_ERR_NON_NUMERIC_SQL_JSON_ITEM, code 31). */
export class MeosNonNumericSQLJSONItemException extends MeosException {}

/** Invalid argument for an SQL/JSON datetime function (MEOS_ERR_INVALID_ARGUMENT_FOR_SQL_JSON_DATETIME_FUNCTION, code 32). */
export class MeosInvalidArgumentForSQLJSONDatetimeFunctionException extends MeosException {}

/** More than one SQL/JSON item (MEOS_ERR_MORE_THAN_ONE_SQL_JSON_ITEM, code 33). */
export class MeosMoreThanOneSQLJSONItemException extends MeosException {}

/** Singleton SQL/JSON item required (MEOS_ERR_SINGLETON_SQL_JSON_ITEM_REQUIRED, code 34). */
export class MeosSingletonSQLJSONItemRequiredException extends MeosException {}

/** SQL/JSON array not found (MEOS_ERR_SQL_JSON_ARRAY_NOT_FOUND, code 35). */
export class MeosSQLJSONArrayNotFoundException extends MeosException {}

/** Invalid SQL/JSON subscript (MEOS_ERR_INVALID_SQL_JSON_SUBSCRIPT, code 36). */
export class MeosInvalidSQLJSONSubscriptException extends MeosException {}

/** SQL/JSON object not found (MEOS_ERR_SQL_JSON_OBJECT_NOT_FOUND, code 37). */
export class MeosSQLJSONObjectNotFoundException extends MeosException {}

/** SQL/JSON member not found (MEOS_ERR_SQL_JSON_MEMBER_NOT_FOUND, code 38). */
export class MeosSQLJSONMemberNotFoundException extends MeosException {}

/** SQL/JSON number not found (MEOS_ERR_SQL_JSON_NUMBER_NOT_FOUND, code 39). */
export class MeosSQLJSONNumberNotFoundException extends MeosException {}

/** Duplicate JSON object key value (MEOS_ERR_DUPLICATE_JSON_OBJECT_KEY_VALUE, code 40). */
export class MeosDuplicateJSONObjectKeyValueException extends MeosException {}

/** Undefined object (MEOS_ERR_UNDEFINED_OBJECT, code 41). */
export class MeosUndefinedObjectException extends MeosException {}

type ExceptionCtor = new (message: string, code: number, level: number) => MeosException;

const EXCEPTION_MAP = new Map<number, ExceptionCtor>([
	[1, MeosInternalErrorException],
	[2, MeosInternalTypeErrorException],
	[3, MeosValueOutOfRangeException],
	[4, MeosDivisionByZeroException],
	[5, MeosMemoryAllocErrorException],
	[6, MeosAggregationErrorException],
	[7, MeosDirectoryErrorException],
	[8, MeosFileErrorException],
	[9, MeosOutOfMemoryException],
	[10, MeosInvalidArgException],
	[11, MeosInvalidArgTypeException],
	[12, MeosInvalidArgValueException],
	[13, MeosFeatureNotSupportedException],
	[14, MeosIndeterminateCollationException],
	[15, MeosSyntaxErrorException],
	[16, MeosNullResultException],
	[20, MeosMFJSONInputException],
	[21, MeosMFJSONOutputException],
	[22, MeosTextInputException],
	[23, MeosTextOutputException],
	[24, MeosWKBInputException],
	[25, MeosWKBOutputException],
	[26, MeosGeoJSONInputException],
	[27, MeosGeoJSONOutputException],
	[29, MeosInvalidRegularExpressionException],
	[30, MeosDatetimeOutOfRangeException],
	[31, MeosNonNumericSQLJSONItemException],
	[32, MeosInvalidArgumentForSQLJSONDatetimeFunctionException],
	[33, MeosMoreThanOneSQLJSONItemException],
	[34, MeosSingletonSQLJSONItemRequiredException],
	[35, MeosSQLJSONArrayNotFoundException],
	[36, MeosInvalidSQLJSONSubscriptException],
	[37, MeosSQLJSONObjectNotFoundException],
	[38, MeosSQLJSONMemberNotFoundException],
	[39, MeosSQLJSONNumberNotFoundException],
	[40, MeosDuplicateJSONObjectKeyValueException],
	[41, MeosUndefinedObjectException],
]);

/** The exception of the code MEOS raised by, or MeosException for a code the contract does not state. */
export function makeMeosException(code: number, level: number, message: string): MeosException {
	const Ctor = EXCEPTION_MAP.get(code) ?? MeosException;
	return new Ctor(message, code, level);
}
