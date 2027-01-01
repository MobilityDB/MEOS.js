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
// The macros of the MEOS headers whose value the catalog states.

// === meos_geo.h ===

/** The C macro LWFLAG_Z of meos_geo.h */
export const LWFLAG_Z = 1;
/** The C macro LWFLAG_M of meos_geo.h */
export const LWFLAG_M = 2;
/** The C macro LWFLAG_BBOX of meos_geo.h */
export const LWFLAG_BBOX = 4;
/** The C macro LWFLAG_GEODETIC of meos_geo.h */
export const LWFLAG_GEODETIC = 8;
/** The C macro LWFLAG_READONLY of meos_geo.h */
export const LWFLAG_READONLY = 16;
/** The C macro LWFLAG_SOLID of meos_geo.h */
export const LWFLAG_SOLID = 32;
/** The C macro WKB_ISO of meos_geo.h */
export const WKB_ISO = 1;
/** The C macro WKB_SFSQL of meos_geo.h */
export const WKB_SFSQL = 2;
/** The C macro WKB_EXTENDED of meos_geo.h */
export const WKB_EXTENDED = 4;
/** The C macro WKB_NDR of meos_geo.h */
export const WKB_NDR = 8;
/** The C macro WKB_XDR of meos_geo.h */
export const WKB_XDR = 16;
/** The C macro WKB_HEX of meos_geo.h */
export const WKB_HEX = 32;
/** The C macro WKB_NO_NPOINTS of meos_geo.h */
export const WKB_NO_NPOINTS = 64;
/** The C macro WKB_NO_SRID of meos_geo.h */
export const WKB_NO_SRID = 128;
/** The C macro WKT_ISO of meos_geo.h */
export const WKT_ISO = 1;
/** The C macro WKT_SFSQL of meos_geo.h */
export const WKT_SFSQL = 2;
/** The C macro WKT_EXTENDED of meos_geo.h */
export const WKT_EXTENDED = 4;
/** The C macro SRID_MAXIMUM of meos_geo.h */
export const SRID_MAXIMUM = 999999;
/** The C macro SRID_USER_MAXIMUM of meos_geo.h */
export const SRID_USER_MAXIMUM = 998999;
/** The C macro SRID_UNKNOWN of meos_geo.h */
export const SRID_UNKNOWN = 0;
/** The C macro SRID_INVALID of meos_geo.h */
export const SRID_INVALID = 1000001;

// === meos_internal.h ===

/** The C macro MEOS_ARRAY_INITIAL_SIZE of meos_internal.h */
export const MEOS_ARRAY_INITIAL_SIZE = 16;
/** The C macro MEOS_FLAG_BYVAL of meos_internal.h */
export const MEOS_FLAG_BYVAL = 1;
/** The C macro MEOS_FLAG_ORDERED of meos_internal.h */
export const MEOS_FLAG_ORDERED = 2;
/** The C macro MEOS_FLAG_CONTINUOUS of meos_internal.h */
export const MEOS_FLAG_CONTINUOUS = 2;
/** The C macro MEOS_FLAGS_INTERP of meos_internal.h */
export const MEOS_FLAGS_INTERP = 12;
/** The C macro MEOS_FLAG_X of meos_internal.h */
export const MEOS_FLAG_X = 16;
/** The C macro MEOS_FLAG_Z of meos_internal.h */
export const MEOS_FLAG_Z = 32;
/** The C macro MEOS_FLAG_T of meos_internal.h */
export const MEOS_FLAG_T = 64;
/** The C macro MEOS_FLAG_GEODETIC of meos_internal.h */
export const MEOS_FLAG_GEODETIC = 128;
/** The C macro MEOS_FLAG_GEOM of meos_internal.h */
export const MEOS_FLAG_GEOM = 256;
/** The C macro MEOS_FLAG_PARTS of meos_internal.h */
export const MEOS_FLAG_PARTS = 512;
/** The C macro MEOS_FLAG_WHOLE of meos_internal.h */
export const MEOS_FLAG_WHOLE = 1024;
/** The C macro SKIPLIST_MAXLEVEL of meos_internal.h */
export const SKIPLIST_MAXLEVEL = 32;

// === meos_internal_geo.h ===

/** The C macro G2FLAG_EXTENDED of meos_internal_geo.h */
export const G2FLAG_EXTENDED = 16;

// === meos_s2cell.h ===

/** The C macro S2_MIN_LEVEL of meos_s2cell.h */
export const S2_MIN_LEVEL = 0;
/** The C macro S2_MAX_LEVEL of meos_s2cell.h */
export const S2_MAX_LEVEL = 30;
/** The C macro S2_NUM_FACES of meos_s2cell.h */
export const S2_NUM_FACES = 6;
/** The C macro S2_TOKEN_MAXLEN of meos_s2cell.h */
export const S2_TOKEN_MAXLEN = 16;

// === stats_state.h ===

/** The C macro STATS_DEFAULT_NBINS of stats_state.h */
export const STATS_DEFAULT_NBINS = 100;

// === temporal.h ===

/** The C macro GET_MAX of temporal.h */
export const GET_MAX = false;
/** The C macro GET_MIN of temporal.h */
export const GET_MIN = true;
/** The C macro NORMALIZE of temporal.h */
export const NORMALIZE = true;
/** The C macro REST_AT of temporal.h */
export const REST_AT = true;
/** The C macro REST_MINUS of temporal.h */
export const REST_MINUS = false;

// === type_inout.h ===

/** The C macro OUT_DEFAULT_DECIMAL_DIGITS of type_inout.h */
export const OUT_DEFAULT_DECIMAL_DIGITS = 15;

//
// The values of the enums of the MEOS headers a binding passes as a number.

// === errorCode of meos.h ===

/** Successful operation (MEOS_SUCCESS of the enum errorCode of meos.h) */
export const MEOS_SUCCESS = 0;
/** Unspecified internal error (MEOS_ERR_INTERNAL_ERROR of the enum errorCode of meos.h) */
export const MEOS_ERR_INTERNAL_ERROR = 1;
/** Internal type error (MEOS_ERR_INTERNAL_TYPE_ERROR of the enum errorCode of meos.h) */
export const MEOS_ERR_INTERNAL_TYPE_ERROR = 2;
/** Numeric value out of range (MEOS_ERR_VALUE_OUT_OF_RANGE of the enum errorCode of meos.h) */
export const MEOS_ERR_VALUE_OUT_OF_RANGE = 3;
/** Internal division by zero error (MEOS_ERR_DIVISION_BY_ZERO of the enum errorCode of meos.h) */
export const MEOS_ERR_DIVISION_BY_ZERO = 4;
/** Internal malloc error (MEOS_ERR_MEMORY_ALLOC_ERROR of the enum errorCode of meos.h) */
export const MEOS_ERR_MEMORY_ALLOC_ERROR = 5;
/** Internal aggregation error (MEOS_ERR_AGGREGATION_ERROR of the enum errorCode of meos.h) */
export const MEOS_ERR_AGGREGATION_ERROR = 6;
/** Internal directory error (MEOS_ERR_DIRECTORY_ERROR of the enum errorCode of meos.h) */
export const MEOS_ERR_DIRECTORY_ERROR = 7;
/** Internal file error (MEOS_ERR_FILE_ERROR of the enum errorCode of meos.h) */
export const MEOS_ERR_FILE_ERROR = 8;
/** Out of memory error (MEOS_ERR_OUT_OF_MEMORY of the enum errorCode of meos.h) */
export const MEOS_ERR_OUT_OF_MEMORY = 9;
/** Invalid argument (MEOS_ERR_INVALID_ARG of the enum errorCode of meos.h) */
export const MEOS_ERR_INVALID_ARG = 10;
/** Invalid argument type (MEOS_ERR_INVALID_ARG_TYPE of the enum errorCode of meos.h) */
export const MEOS_ERR_INVALID_ARG_TYPE = 11;
/** Invalid argument value (MEOS_ERR_INVALID_ARG_VALUE of the enum errorCode of meos.h) */
export const MEOS_ERR_INVALID_ARG_VALUE = 12;
/** Feature not currently supported (MEOS_ERR_FEATURE_NOT_SUPPORTED of the enum errorCode of meos.h) */
export const MEOS_ERR_FEATURE_NOT_SUPPORTED = 13;
/** Indeterminate collation (MEOS_ERR_INDETERMINATE_COLLATION of the enum errorCode of meos.h) */
export const MEOS_ERR_INDETERMINATE_COLLATION = 14;
/** Syntax error (MEOS_ERR_SYNTAX_ERROR of the enum errorCode of meos.h) */
export const MEOS_ERR_SYNTAX_ERROR = 15;
/** Operation returned null (MEOS_ERR_NULL_RESULT of the enum errorCode of meos.h) */
export const MEOS_ERR_NULL_RESULT = 16;
/** MFJSON input error (MEOS_ERR_MFJSON_INPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_MFJSON_INPUT = 20;
/** MFJSON output error (MEOS_ERR_MFJSON_OUTPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_MFJSON_OUTPUT = 21;
/** Text input error (MEOS_ERR_TEXT_INPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_TEXT_INPUT = 22;
/** Text output error (MEOS_ERR_TEXT_OUTPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_TEXT_OUTPUT = 23;
/** WKB input error (MEOS_ERR_WKB_INPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_WKB_INPUT = 24;
/** WKB output error (MEOS_ERR_WKB_OUTPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_WKB_OUTPUT = 25;
/** GEOJSON input error (MEOS_ERR_GEOJSON_INPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_GEOJSON_INPUT = 26;
/** GEOJSON output error (MEOS_ERR_GEOJSON_OUTPUT of the enum errorCode of meos.h) */
export const MEOS_ERR_GEOJSON_OUTPUT = 27;
/** Regular expression error (MEOS_ERR_INVALID_REGULAR_EXPRESSION of the enum errorCode of meos.h) */
export const MEOS_ERR_INVALID_REGULAR_EXPRESSION = 29;
/** Date or time value out of range (MEOS_ERR_DATETIME_OUT_OF_RANGE of the enum errorCode of meos.h) */
export const MEOS_ERR_DATETIME_OUT_OF_RANGE = 30;
/** Non-numeric SQL/JSON item (MEOS_ERR_NON_NUMERIC_SQL_JSON_ITEM of the enum errorCode of meos.h) */
export const MEOS_ERR_NON_NUMERIC_SQL_JSON_ITEM = 31;
/** Invalid argument for an SQL/JSON datetime function (MEOS_ERR_INVALID_ARGUMENT_FOR_SQL_JSON_DATETIME_FUNCTION of the enum errorCode of meos.h) */
export const MEOS_ERR_INVALID_ARGUMENT_FOR_SQL_JSON_DATETIME_FUNCTION = 32;
/** More than one SQL/JSON item (MEOS_ERR_MORE_THAN_ONE_SQL_JSON_ITEM of the enum errorCode of meos.h) */
export const MEOS_ERR_MORE_THAN_ONE_SQL_JSON_ITEM = 33;
/** Singleton SQL/JSON item required (MEOS_ERR_SINGLETON_SQL_JSON_ITEM_REQUIRED of the enum errorCode of meos.h) */
export const MEOS_ERR_SINGLETON_SQL_JSON_ITEM_REQUIRED = 34;
/** SQL/JSON array not found (MEOS_ERR_SQL_JSON_ARRAY_NOT_FOUND of the enum errorCode of meos.h) */
export const MEOS_ERR_SQL_JSON_ARRAY_NOT_FOUND = 35;
/** Invalid SQL/JSON subscript (MEOS_ERR_INVALID_SQL_JSON_SUBSCRIPT of the enum errorCode of meos.h) */
export const MEOS_ERR_INVALID_SQL_JSON_SUBSCRIPT = 36;
/** SQL/JSON object not found (MEOS_ERR_SQL_JSON_OBJECT_NOT_FOUND of the enum errorCode of meos.h) */
export const MEOS_ERR_SQL_JSON_OBJECT_NOT_FOUND = 37;
/** SQL/JSON member not found (MEOS_ERR_SQL_JSON_MEMBER_NOT_FOUND of the enum errorCode of meos.h) */
export const MEOS_ERR_SQL_JSON_MEMBER_NOT_FOUND = 38;
/** SQL/JSON number not found (MEOS_ERR_SQL_JSON_NUMBER_NOT_FOUND of the enum errorCode of meos.h) */
export const MEOS_ERR_SQL_JSON_NUMBER_NOT_FOUND = 39;
/** Duplicate JSON object key value (MEOS_ERR_DUPLICATE_JSON_OBJECT_KEY_VALUE of the enum errorCode of meos.h) */
export const MEOS_ERR_DUPLICATE_JSON_OBJECT_KEY_VALUE = 40;
/** Undefined object (MEOS_ERR_UNDEFINED_OBJECT of the enum errorCode of meos.h) */
export const MEOS_ERR_UNDEFINED_OBJECT = 41;

// === errorLevel of meos.h ===

/** The value MEOS_INFO of the enum errorLevel of meos.h */
export const MEOS_INFO = 17;
/** The value MEOS_NOTICE of the enum errorLevel of meos.h */
export const MEOS_NOTICE = 18;
/** The value MEOS_WARNING of the enum errorLevel of meos.h */
export const MEOS_WARNING = 19;
/** The value MEOS_ERROR of the enum errorLevel of meos.h */
export const MEOS_ERROR = 21;

// === SkipListType of meos_internal.h ===

/** The value SKIPLIST_TEMPORAL of the enum SkipListType of meos_internal.h */
export const SKIPLIST_TEMPORAL = 0;
/** The value SKIPLIST_KEYVALUE of the enum SkipListType of meos_internal.h */
export const SKIPLIST_KEYVALUE = 1;

// === spatialRel of meos_internal_geo.h ===

/** The value INTERSECTS of the enum spatialRel of meos_internal_geo.h */
export const INTERSECTS = 0;
/** The value CONTAINS of the enum spatialRel of meos_internal_geo.h */
export const CONTAINS = 1;
/** The value TOUCHES of the enum spatialRel of meos_internal_geo.h */
export const TOUCHES = 2;
/** The value COVERS of the enum spatialRel of meos_internal_geo.h */
export const COVERS = 3;
