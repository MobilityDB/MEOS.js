# Error Handling

When MEOS encounters a problem (malformed input, an out-of-range index, an unsupported
operation), it sets internal C globals that MEOS.js reads after every wrapper call.
`checkMeosError()` translates those globals into a typed JavaScript exception and throws it.

## Exception hierarchy

Every MEOS exception extends `MeosException`, which itself extends the standard `Error`.
Each error code MEOS raises by has its own class directly under `MeosException`, named
as the MEOS catalog names it, the same name in every MEOS binding: `Meos` + the code's
words + `Exception` (`MEOS_ERR_TEXT_INPUT` raises a `MeosTextInputException`). The
classes are generated from the catalog; the table at the end lists them all.

```
Error
└── MeosException                     base class - carries .code and .level
    ├── MeosInternalErrorException    code 1
    ├── MeosInternalTypeErrorException code 2
    ├── ...
    └── MeosUndefinedObjectException  code 41
```

## Catching errors

```ts
import {
    MeosException,
    MeosTextInputException,
    MeosWKBInputException,
    IntSet,
} from 'meos.js';

// Catch a specific error type
try {
    const s = IntSet.fromText('not-a-set');
} catch (err) {
    if (err instanceof MeosTextInputException) {
        console.error('Invalid text input:', err.message);
    }
}

// Catch any of several error types
try {
    const s = IntSet.fromHexWKB('DEADBEEF');
} catch (err) {
    if (err instanceof MeosWKBInputException || err instanceof MeosTextInputException) {
        console.error(`Input error [code ${err.code}]:`, err.message);
    }
}

// Catch any MEOS error
try {
    const s = IntSet.fromText('bad');
} catch (err) {
    if (err instanceof MeosException) {
        console.error(err.toString());
        // prints: MeosTextInputException (22): Could not parse ...
    }
}
```

## Exception properties

Every `MeosException` exposes:

| Property | Type | Description |
|---|---|---|
| `message` | `string` | Human-readable error message from MEOS |
| `code` | `number` | MEOS error code (mirrors `meos.h`) |
| `level` | `number` | PostgreSQL severity (21 for errors) |
| `name` | `string` | Class name, e.g. `"MeosTextInputException"` |

```ts
try {
    IntSet.fromText('bad');
} catch (err) {
    if (err instanceof MeosException) {
        console.log(err.name);    // "MeosTextInputException"
        console.log(err.code);    // 22
        console.log(err.level);   // 21
        console.log(err.message); // "Could not parse ..."
    }
}
```

## Notices and warnings

Not every MEOS message is a fatal error. MEOS uses PostgreSQL severity levels:

| Level | Value | MEOS.js behaviour |
|---|---|---|
| NOTICE | 18 | `console.info(...)` - execution continues |
| WARNING | 19 | `console.warn(...)` - execution continues |
| ERROR | 21 | throws a `MeosException` subclass |

Notices and warnings are logged automatically; you do not need to handle them.

## Error codes reference

| Code | Constant | Class | Meaning |
|---|---|---|---|
| 1 | `MEOS_ERR_INTERNAL_ERROR` | `MeosInternalErrorException` | Unspecified internal error |
| 2 | `MEOS_ERR_INTERNAL_TYPE_ERROR` | `MeosInternalTypeErrorException` | Internal type error |
| 3 | `MEOS_ERR_VALUE_OUT_OF_RANGE` | `MeosValueOutOfRangeException` | Numeric value out of range |
| 4 | `MEOS_ERR_DIVISION_BY_ZERO` | `MeosDivisionByZeroException` | Internal division by zero error |
| 5 | `MEOS_ERR_MEMORY_ALLOC_ERROR` | `MeosMemoryAllocErrorException` | Internal malloc error |
| 6 | `MEOS_ERR_AGGREGATION_ERROR` | `MeosAggregationErrorException` | Internal aggregation error |
| 7 | `MEOS_ERR_DIRECTORY_ERROR` | `MeosDirectoryErrorException` | Internal directory error |
| 8 | `MEOS_ERR_FILE_ERROR` | `MeosFileErrorException` | Internal file error |
| 9 | `MEOS_ERR_OUT_OF_MEMORY` | `MeosOutOfMemoryException` | Out of memory error |
| 10 | `MEOS_ERR_INVALID_ARG` | `MeosInvalidArgException` | Invalid argument |
| 11 | `MEOS_ERR_INVALID_ARG_TYPE` | `MeosInvalidArgTypeException` | Invalid argument type |
| 12 | `MEOS_ERR_INVALID_ARG_VALUE` | `MeosInvalidArgValueException` | Invalid argument value |
| 13 | `MEOS_ERR_FEATURE_NOT_SUPPORTED` | `MeosFeatureNotSupportedException` | Feature not currently supported |
| 14 | `MEOS_ERR_INDETERMINATE_COLLATION` | `MeosIndeterminateCollationException` | Indeterminate collation |
| 15 | `MEOS_ERR_SYNTAX_ERROR` | `MeosSyntaxErrorException` | Syntax error |
| 16 | `MEOS_ERR_NULL_RESULT` | `MeosNullResultException` | Operation returned null |
| 20 | `MEOS_ERR_MFJSON_INPUT` | `MeosMFJSONInputException` | MFJSON input error |
| 21 | `MEOS_ERR_MFJSON_OUTPUT` | `MeosMFJSONOutputException` | MFJSON output error |
| 22 | `MEOS_ERR_TEXT_INPUT` | `MeosTextInputException` | Text input error |
| 23 | `MEOS_ERR_TEXT_OUTPUT` | `MeosTextOutputException` | Text output error |
| 24 | `MEOS_ERR_WKB_INPUT` | `MeosWKBInputException` | WKB input error |
| 25 | `MEOS_ERR_WKB_OUTPUT` | `MeosWKBOutputException` | WKB output error |
| 26 | `MEOS_ERR_GEOJSON_INPUT` | `MeosGeoJSONInputException` | GEOJSON input error |
| 27 | `MEOS_ERR_GEOJSON_OUTPUT` | `MeosGeoJSONOutputException` | GEOJSON output error |
| 29 | `MEOS_ERR_INVALID_REGULAR_EXPRESSION` | `MeosInvalidRegularExpressionException` | Regular expression error |
| 30 | `MEOS_ERR_DATETIME_OUT_OF_RANGE` | `MeosDatetimeOutOfRangeException` | Date or time value out of range |
| 31 | `MEOS_ERR_NON_NUMERIC_SQL_JSON_ITEM` | `MeosNonNumericSQLJSONItemException` | Non-numeric SQL/JSON item |
| 32 | `MEOS_ERR_INVALID_ARGUMENT_FOR_SQL_JSON_DATETIME_FUNCTION` | `MeosInvalidArgumentForSQLJSONDatetimeFunctionException` | Invalid argument for an SQL/JSON datetime function |
| 33 | `MEOS_ERR_MORE_THAN_ONE_SQL_JSON_ITEM` | `MeosMoreThanOneSQLJSONItemException` | More than one SQL/JSON item |
| 34 | `MEOS_ERR_SINGLETON_SQL_JSON_ITEM_REQUIRED` | `MeosSingletonSQLJSONItemRequiredException` | Singleton SQL/JSON item required |
| 35 | `MEOS_ERR_SQL_JSON_ARRAY_NOT_FOUND` | `MeosSQLJSONArrayNotFoundException` | SQL/JSON array not found |
| 36 | `MEOS_ERR_INVALID_SQL_JSON_SUBSCRIPT` | `MeosInvalidSQLJSONSubscriptException` | Invalid SQL/JSON subscript |
| 37 | `MEOS_ERR_SQL_JSON_OBJECT_NOT_FOUND` | `MeosSQLJSONObjectNotFoundException` | SQL/JSON object not found |
| 38 | `MEOS_ERR_SQL_JSON_MEMBER_NOT_FOUND` | `MeosSQLJSONMemberNotFoundException` | SQL/JSON member not found |
| 39 | `MEOS_ERR_SQL_JSON_NUMBER_NOT_FOUND` | `MeosSQLJSONNumberNotFoundException` | SQL/JSON number not found |
| 40 | `MEOS_ERR_DUPLICATE_JSON_OBJECT_KEY_VALUE` | `MeosDuplicateJSONObjectKeyValueException` | Duplicate JSON object key value |
| 41 | `MEOS_ERR_UNDEFINED_OBJECT` | `MeosUndefinedObjectException` | Undefined object |

All constants and classes are exported from the top-level `meos.js` package.
