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

/**
 * Generates three output files from src/builder/res/meos-idl.json:
 *
 *   c-src/bindings.c       — EMSCRIPTEN_KEEPALIVE wrapper functions compiled into
 *                            the WASM module.  Each wrapper adapts the MEOS C ABI
 *                            to the types that Emscripten's ccall can marshal.
 *
 *   src/core/functions.ts  — TypeScript functions that call their C counterpart
 *                            via Emscripten's Module.ccall().
 *
 *   core/functions/constants.generated.ts — a constant for each macro and each
 *                            enum value the catalog states (generateConstants).
 *
 *   core/functions/errors.generated.ts — the exception MEOS raises by and one
 *                            exception per error code, under the names the
 *                            catalog's error contract gives them (generateErrors).
 *
 * The IDL (meos-idl.json) is the MEOS-API catalog (produced by MEOS-API's run.py
 * from the MEOS C headers); this binding is a projection of it. Each "functions"
 * array entry carries:
 *   name        -> C function name
 *   file        -> originating header (meos.h / meos_geo.h)
 *   returnType  -> { c, canonical, typedef? }
 *   params      -> [{ name, cType, canonical, typedef? }]
 *
 * Every type decision reads `canonical`, resolving the names the catalog keeps
 * through its top-level `typedefs`, and names a type of its own from `typedef`
 * (see TypeMap). `c` / `cType` is only the spelling the C wrapper declares.
 *
 * Run: npm run generate
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * The licence banner every source file of the repository opens with, then one empty
 * line: the root LICENSE in the C comment form, seventy-seven stars opening and closing
 * it, as MobilityDB and MEOS.NET keep it in their tools/license/banner.txt. The files
 * `npm run generate` writes open with it, ahead of their marker.
 */
export const LICENSE_BANNER = [
	'/' + '*'.repeat(77),
	' *',
	...fs.readFileSync(path.resolve(__dirname, '../LICENSE'), 'utf-8')
		.replace(/\n$/, '').split('\n').map(line => (line ? ` * ${line}` : ' *')),
	' *',
	' ' + '*'.repeat(77) + '/',
].join('\n') + '\n\n';

// -------------------------------------------------------------------------
// IDL SCHEMA
// -------------------------------------------------------------------------

interface ReturnType {
	c: string;
	canonical: string;
	typedef?: string;
}
interface Param {
	name: string;
	cType: string;
	canonical: string;
	typedef?: string;
	/** Whether MEOS reads a NULL element of the array. */
	nullableElements?: boolean;
}
interface IdlFunction {
	name: string;
	file: string;
	/** The path the function's header is included by, under the install directory */
	include: string;
	variadic?: boolean;
	api: string;
	family: string;
	returnType: ReturnType;
	params: Param[];
	shape?: {
		outParams?: string[];
		nullable?: string[];
		noAnswer?: string;
		noAnswerTest?: NoAnswerTest;
	};
}
/** The test a scalar result answers nothing by: `result <op> value`. */
interface NoAnswerTest {
	op: '<' | '==';
	value: number;
}
interface IdlEnum {
	name: string;
	file?: string;
	vendored?: boolean;
	values?: { name: string; value: number }[];
	text?: unknown;
}
interface IdlErrorCode {
	name: string;
	value: number;
	meaning?: string;
	exception?: string;
}
interface IdlNamed {
	name: string;
}
interface IdlTypedef {
	name: string;
	canonical: string;
}
interface IdlMacro {
	name: string;
	file: string;
	value: unknown;
	vendored?: boolean;
}
interface Idl {
	functions: IdlFunction[];
	macros?: IdlMacro[];
	enums?: IdlEnum[];
	structs?: IdlNamed[];
	callbacks?: IdlNamed[];
	typedefs?: IdlTypedef[];
	objectModel?: { errors?: { enum?: string; base?: string; codes?: IdlErrorCode[] } };
}

// -------------------------------------------------------------------------
// CONFIGURATION
// -------------------------------------------------------------------------

/**
 * Functions whose wrappers are hand-written in the static file headers
 * (res/bindings_c_header.c.template and res/functions_ts_header.ts.template).
 *
 * The generator skips these silently. No SKIP comment is emitted because
 * the hand-written versions already exist in the output files via the header
 * template. Reasons a function ends up here:
 *
 *   - Init / lifecycle: meos_initialize / meos_finalize require a custom
 *     JavaScript promise wrapper that the generator cannot produce.
 *
 *   - Variadic / function-pointer callbacks: meos_error and
 *     meos_initialize_error_handler take C function-pointer arguments that
 *     Emscripten cannot marshal automatically.
 *
 *   - Release: meos_free, the function of libmeos that frees what MEOS
 *     returns, runs on cleanup paths and reads no error state (see
 *     #assertEveryWrapperChecksForErrors); the module exports it beside
 *     _malloc and the template calls it.
 *
 *
 * Every other public function is generated: a `char *` with its size is read
 * for that size, a NULL a string parameter accepts comes from the catalog's
 * `shape.nullable`, a `text *` MEOS writes beside a `bool` is a string or null,
 * and an index is MEOS's own, 1-based. The template holds the casts of the time
 * types of JavaScript, each a generated wrapper of a MEOS conversion and the
 * constructor of a JavaScript value.
 */
const MANUAL_FUNCTIONS = new Set([
	'meos_initialize',
	'meos_finalize',
	'meos_initialize_timezone',
	'meos_finalize_timezone',
	'meos_finalize_projsrs',
	'meos_finalize_ways',
	'meos_error',
	'meos_initialize_error_handler',
	'meos_free',
]);

/**
 * Param names that are hidden output-only size pointers.
 *
 * In the MEOS C API some functions accept a "size_t *size_out" that the callee
 * writes to report the number of bytes it produced (e.g. *_as_wkb functions).
 * Unlike the Java generator which allocates these internally and discards the
 * value, we expose size_out to the TypeScript caller: without it, the returned
 * Ptr to raw bytes would be unusable because the caller would not know how many
 * bytes to read from WASM linear memory.
 *
 * This set is intentionally empty. It is kept in place so that a future
 * maintainer can add param names that should be hidden again if needed.
 */
const OUTPUT_SIZE_PARAMS = new Set<string>();

// -------------------------------------------------------------------------
// TYPE MAPPING
// -------------------------------------------------------------------------

/**
 * Strips "const" qualifiers and normalises whitespace.
 */
const clean = (t: string) => t.replace(/\bconst\b/g, '').replace(/\s+/g, ' ').trim();

/**
 * How a slot crosses the ccall boundary.
 *
 *   void      no value
 *   bool      int at the C boundary, boolean in TypeScript
 *   string    char *, a JavaScript string
 *   text      text *, converted to and from char * by the C wrapper
 *   int64     a signed 64-bit integer, a BigInt at the boundary
 *   uint64    an unsigned 64-bit integer, a BigInt at the boundary
 *   number    a signed integer of at most 32 bits, an enum, or a floating point
 *   uint32    an unsigned 32-bit integer
 *   ptr       any pointer, a BigInt at the boundary and a Ptr in TypeScript
 *   datum     a PostgreSQL Datum, whose meaning depends on the base type
 *   callback  a C function pointer
 *   byvalue   a structure passed by value
 */
type Kind =
	| 'void' | 'bool' | 'string' | 'text' | 'int64' | 'uint64' | 'number' | 'uint32'
	| 'ptr' | 'datum' | 'callback' | 'byvalue';

interface Mapped {
	kind: Kind;
	/** The name the slot spells its scalar with: a kept name, a typedef or a C type. */
	name: string;
	/** The TypeScript type of the slot. */
	ts: string;
}

/** C standard types, by how they cross the ccall boundary in wasm64. */
const C_WIDTHS: Record<string, Kind> = {
	'int8_t': 'number', 'int16_t': 'number', 'int32_t': 'number', 'int': 'number',
	'short': 'number', 'char': 'number', 'signed char': 'number',
	'uint8_t': 'number', 'uint16_t': 'number', 'unsigned char': 'number',
	'unsigned short': 'number',
	'uint32_t': 'uint32', 'unsigned int': 'uint32', 'unsigned': 'uint32',
	'int64_t': 'int64', 'long': 'int64', 'long long': 'int64', 'ssize_t': 'int64',
	'intptr_t': 'int64',
	'uint64_t': 'uint64', 'unsigned long': 'uint64', 'unsigned long long': 'uint64',
	'size_t': 'uint64', 'uintptr_t': 'uint64',
	'float': 'number', 'double': 'number',
};

/** TypeScript aliases the header template declares for kept PostgreSQL names, each with its type. */
export const TS_KEPT_ALIASES = new Map([['TimestampTz', 'bigint'], ['DateADT', 'number']]);

/**
 * Maps a slot's type from the catalog alone.
 *
 * The slot's `canonical` states its type as MEOS declares it: a C standard
 * type, a structure, an enum or a callback by its name, or a name PostgreSQL
 * declares (TimestampTz, DateADT, Datum, text, ...) that the top-level
 * `typedefs` list resolves to its C type. The slot's `typedef` names a type of
 * its own over a width (H3Index over uint64_t), which the binding exposes under
 * that name. A name none of these resolve is recorded as unresolved, and the
 * generator stops on it rather than guessing a mapping. C_WIDTHS, the C
 * standard types, is the one place a type is written by hand.
 */
class TypeMap {
	private readonly structs: Set<string>;
	private readonly enums: Set<string>;
	private readonly callbacks: Set<string>;
	private readonly typedefs: Map<string, string>;
	/** Names a slot `typedef` gives a type of its own, with the TypeScript type each aliases. */
	readonly ownTypes = new Map<string, string>();
	readonly unresolved: string[] = [];

	constructor(idl: Idl) {
		this.structs = new Set((idl.structs ?? []).map(s => s.name));
		this.enums = new Set((idl.enums ?? []).map(e => e.name));
		this.callbacks = new Set((idl.callbacks ?? []).map(c => c.name));
		this.typedefs = new Map((idl.typedefs ?? []).map(t => [t.name, t.canonical]));
	}

	/** True when the name is one a binding can map: a C type or a catalog entry. */
	private known(base: string): boolean {
		return base === 'void' || base === 'bool' || base in C_WIDTHS ||
			this.structs.has(base) || this.enums.has(base) ||
			this.callbacks.has(base) || this.typedefs.has(base);
	}

	/** The C type a kept name stands for, following `typedefs` to a C type. */
	private resolve(name: string): string {
		let t = name;
		for (let hops = 0; this.typedefs.has(t) && hops < 8; hops++)
			t = clean(this.typedefs.get(t)!);
		return t;
	}

	/** Maps one slot; `where` names the function and slot an error reports. */
	map(slot: { canonical?: string; typedef?: string }, where: string): Mapped {
		const canon = slot.canonical;
		if (canon === undefined) return this.fail('the slot states no canonical type', where);
		// A function pointer spelled out rather than named by a callback entry.
		if (/\(\s*\*\s*\)/.test(canon)) return { kind: 'callback', name: canon, ts: 'Ptr' };

		const c = clean(canon);
		const stars = (c.match(/\*/g) ?? []).length;
		const spelled = c.replace(/\*/g, '').trim();
		// A structure only `struct` names, which the catalog does not lay out.
		const tagged = /^(struct|union|enum)\s+/.test(spelled);
		const base = spelled.replace(/^(struct|union|enum)\s+/, '').trim();

		if (!tagged && !this.known(base))
			return this.fail(`type '${base}' of '${canon}' is neither a C type nor a catalog entry`, where);

		if (stars > 0) {
			if (base === 'Datum') return { kind: 'datum', name: base, ts: 'Ptr' };
			if (stars === 1 && base === 'char') return { kind: 'string', name: base, ts: 'string' };
			if (stars === 1 && base === 'text') return { kind: 'text', name: base, ts: 'string' };
			return { kind: 'ptr', name: base, ts: 'Ptr' };
		}

		if (base === 'void') return { kind: 'void', name: base, ts: 'void' };
		if (base === 'bool') return { kind: 'bool', name: base, ts: 'boolean' };
		if (base === 'Datum') return { kind: 'datum', name: base, ts: 'number' };
		if (this.callbacks.has(base)) return { kind: 'callback', name: base, ts: 'Ptr' };
		if (this.enums.has(base) || /^enum\s/.test(spelled))
			return { kind: 'number', name: base, ts: 'number' };
		if (tagged || this.structs.has(base)) return { kind: 'byvalue', name: base, ts: base };

		const width = this.resolve(base);
		const kind = C_WIDTHS[width];
		if (kind === undefined)
			return this.fail(`type '${base}' resolves to '${width}', which is not a C scalar`, where);

		if (slot.typedef !== undefined) {
			// A type of its own over a width, exposed under its name: a bigint when
			// the width is 64 bits, so no value above 2^53 is rounded.
			this.ownTypes.set(slot.typedef, is64Kind(kind) ? 'bigint' : 'number');
			return { kind, name: slot.typedef, ts: slot.typedef };
		}
		// An integer of 64 bits is a bigint, so no value above 2^53 is rounded; one of
		// 32 bits or fewer is a number, which holds it exactly. A name PostgreSQL
		// declares keeps its alias, which the header declares by the same rule.
		return {
			kind, name: base,
			ts: TS_KEPT_ALIASES.has(base) ? base : (is64Kind(kind) ? 'bigint' : 'number'),
		};
	}

	/** Maps the type a pointer slot points to, for the bool+result idiom. */
	mapPointee(slot: { canonical: string; typedef?: string }, where: string): Mapped {
		const canonical = slot.canonical.replace(/\*\s*$/, '').trim();
		return this.map({ canonical, typedef: slot.typedef }, where);
	}

	private fail(reason: string, where: string): Mapped {
		this.unresolved.push(`${where}: ${reason}`);
		return { kind: 'number', name: '?', ts: 'never' };
	}
}

const is64Kind = (k: Kind) => k === 'int64' || k === 'uint64';

/** Set once the catalog is read; every generator function maps through it. */
let types: TypeMap;

const retOf = (fn: IdlFunction): Mapped => types.map(fn.returnType, `${fn.name} result`);
const argOf = (fn: IdlFunction, p: Param): Mapped => types.map(p, `${fn.name} param '${p.name}'`);

/** True for a slot whose 64 bits ccall carries as a BigInt. */
const is64 = (m: Mapped) => is64Kind(m.kind);

/** True for the PostgreSQL timestamps the C wrapper declares as long long. */
const isTimestamp = (m: Mapped) =>
	m.kind === 'int64' && (m.name === 'TimestampTz' || m.name === 'Timestamp');

/**
 * The expression a TypeScript wrapper returns for a 64-bit value, which ccall
 * hands back as a signed BigInt: read as unsigned when the width is, and kept a
 * BigInt, as every integer of 64 bits the binding passes is.
 */
function from64(m: Mapped, expr: string): string {
	return m.kind === 'uint64' ? `BigInt.asUintN(64, ${expr})` : expr;
}

// -------------------------------------------------------------------------
// BOOL+RESULT PATTERN DETECTION
// -------------------------------------------------------------------------

/**
 * Describes the resolved types for a function that follows the bool+result
 * C idiom (see detectBoolResult).
 */
interface BoolResultInfo {
	/** The hidden output parameter whose address is passed to the inner call. */
	resultParam: Param;
	/** Dereferenced C type written into *result, as the header spells it (e.g. "int64", "Set *"). */
	resultBaseType: string;
	/** The mapped type of *result. */
	result: Mapped;
	/** C return type for the generated _w wrapper. */
	cWrapRet: string;
	/** TypeScript return type for the generated TS wrapper. */
	tsWrapRet: string;
	/**
	 * The C type the wrapper writes the answer through when MEOS answers nothing
	 * with a false `bool` (#answersOutParam), or undefined where the wrapper
	 * returns the value itself.
	 */
	cOut?: string;
}

/**
 * The test the catalog states a scalar result answers nothing by
 * (`shape.noAnswerTest`), or undefined.
 */
function noAnswerTest(fn: IdlFunction): NoAnswerTest | undefined {
	const t = fn.shape?.noAnswerTest;
	if (!t) return undefined;
	if (t.op !== '<' && t.op !== '==')
		types.unresolved.push(`${fn.name}: no-answer test '${t.op}' has no TypeScript comparison`);
	return t;
}

/**
 * Whether the catalog states a `bool` function answers through its one
 * out-parameter and answers nothing when the `bool` is false
 * (`shape.noAnswer` "false" with one `shape.outParams`).
 */
function answersOutParam(fn: IdlFunction): boolean {
	return fn.shape?.noAnswer === 'false' && (fn.shape.outParams ?? []).length === 1;
}

/**
 * The C type a no-answer wrapper writes the value through, and how the
 * TypeScript wrapper reads it from the 8-byte slot it passes: a pointer and a
 * 64-bit integer whole, a floating point as a double, every narrower integer as
 * an int.
 */
function outSlot(m: Mapped, ptrType: string | undefined): { c: string; read: string } {
	if (m.kind === 'text') return { c: 'char *', read: 'takeString(Number(_v.getBigUint64(0, true)))' };
	if (ptrType !== undefined) return { c: ptrType, read: 'Number(_v.getBigUint64(0, true))' };
	if (m.kind === 'int64') return { c: 'long long', read: '_v.getBigInt64(0, true)' };
	if (m.kind === 'uint64') return { c: 'unsigned long long', read: '_v.getBigUint64(0, true)' };
	if (m.kind === 'bool') return { c: 'int', read: '_v.getInt32(0, true) !== 0' };
	if (m.kind === 'uint32') return { c: 'unsigned int', read: '_v.getUint32(0, true)' };
	if (m.name === 'double' || m.name === 'float') return { c: 'double', read: '_v.getFloat64(0, true)' };
	return { c: 'int', read: '_v.getInt32(0, true)' };
}

/**
 * Detects the bool+result C idiom and returns wrapper type information.
 *
 * Many MEOS functions follow the pattern:
 *   bool fn(..., T *result)   -> success flag + value written via pointer
 *   bool fn(..., T **result)  -> success flag + pointer written via pointer-to-pointer
 *
 * The generator hides the "result" parameter from the JS caller and instead:
 *   - In the C wrapper: declares a local variable, passes its address, and
 *     returns the value directly (or NULL / 0 on failure).
 *   - In the TS wrapper: removes "result" from the parameter list and adjusts
 *     the return type to the actual value type.
 *
 * Example: single-pointer case (double -> number):
 *   C:   bool stbox_xmax(STBox *box, double *result)
 *   _w:  double stbox_xmax_w(STBox *box) {
 *          double r;
 *          if (!stbox_xmax(box, &r)) return 0.0;
 *          return r;
 *        }
 *   TS:  export function stbox_xmax(box: Ptr): number { ... }
 *
 * Example: double-pointer case (T** -> Ptr):
 *   C:   bool spanset_find_value(SpanSet *ss, Datum d, int **result)
 *   _w:  int * spanset_find_value_w(SpanSet *ss, Datum d) {
 *          int *r;
 *          if (!spanset_find_value(ss, d, &r)) return NULL;
 *          return r;
 *        }
 *   TS:  export function spanset_find_value(ss: Ptr, d: Ptr): Ptr { ... }
 *
 * Where the catalog states a false `bool` answers nothing (`shape.noAnswer`
 * "false" with one `shape.outParams`), that parameter is the result whatever its
 * name, and the wrappers keep the flag instead of folding it into a 0 or NULL
 * that is also a value: the C wrapper returns the flag and writes the value
 * through a slot the TypeScript wrapper passes (`cOut`), and the TypeScript
 * wrapper answers the value or null (readAnswer).
 *   _w:  int bigintset_value_n_w(const Set * s, int n, long long *_out) {
 *          int64_t r;
 *          if (!bigintset_value_n(s, n, &r)) return 0;
 *          *_out = (long long) r;
 *          return 1;
 *        }
 *   TS:  export function bigintset_value_n(s: Ptr, n: number): bigint | null { ... }
 *
 * Returns null if the function does not match the pattern.
 */
function detectBoolResult(fn: IdlFunction): BoolResultInfo | null {
	if (retOf(fn).kind !== 'bool') return null;

	// A "result" param must be either a single or double pointer. A single
	// pointer to const is an input MEOS reads, never an answer it writes,
	// e.g. bool index_result_id(const MeosArray *result, int n, int64 *id).
	// A double pointer the catalog states MEOS writes (`shape.outParams`) is the
	// answer whatever its name, `text **value` of ttext_value_at_timestamptz as
	// `text **result` of ttext_value_n.
	const outs = fn.shape?.outParams ?? [];
	// The catalog names the parameter MEOS answers through when a false `bool`
	// answers nothing, whatever its name and its pointer depth.
	const answer = answersOutParam(fn);
	const rp = answer ? fn.params.find(p => p.name === outs[0]) : fn.params.find(p => {
		const c = clean(p.canonical ?? '');
		if (p.name !== 'result') return outs.length === 1 && outs[0] === p.name && c.includes('**');
		return c.includes('**') || (c.endsWith('*') && !/^\s*const\b/.test(p.canonical));
	});
	if (!rp) return null;
	const where = `${fn.name} param '${rp.name}'`;

	// Double-pointer case: bool fn(..., T **result) -> wrapper returns T*
	if (clean(rp.canonical).includes('**')) {
		const ptrType = clean(rp.cType).replace(/\*$/, '').trim();
		const result = types.mapPointee(rp, where);
		if (answer) {
			const ts = result.kind === 'text' ? 'string' : 'Ptr';
			return {
				resultParam: rp, resultBaseType: ptrType, result, cWrapRet: 'int',
				tsWrapRet: `${ts} | null`, cOut: outSlot(result, ptrType).c,
			};
		}
		// A `text *` MEOS writes is a string to the caller, converted by the C
		// wrapper as a `text *` return is, and absent where MEOS answers false.
		if (result.kind === 'text') {
			return { resultParam: rp, resultBaseType: ptrType, result, cWrapRet: 'char *', tsWrapRet: 'string | null' };
		}
		return {
			resultParam: rp,
			resultBaseType: ptrType,
			result,
			cWrapRet: ptrType,
			tsWrapRet: 'Ptr',
		};
	}

	// Single-pointer case: bool fn(..., T *result) -> wrapper returns T
	const base = clean(rp.cType).replace(/\*$/, '').trim();
	const m = types.mapPointee(rp, where);
	if (m.kind === 'byvalue' || m.kind === 'datum' || m.kind === 'callback' || m.kind === 'void')
		types.unresolved.push(`${where}: *result of type '${m.name}' has no ccall value`);

	// The C wrapper's return type for the dereferenced value.
	let cRet: string;
	if (is64(m)) cRet = 'long long';
	else if (m.name === 'double') cRet = 'double';
	else if (m.kind === 'bool') cRet = 'int';
	else cRet = base;

	if (answer)
		return {
			resultParam: rp, resultBaseType: base, result: m, cWrapRet: 'int',
			tsWrapRet: `${m.ts} | null`, cOut: outSlot(m, undefined).c,
		};
	return {
		resultParam: rp,
		resultBaseType: base,
		result: m,
		cWrapRet: cRet,
		tsWrapRet: m.ts,
	};
}

// -------------------------------------------------------------------------
// SKIP LOGIC
// -------------------------------------------------------------------------

/**
 * Returns a human-readable skip reason if the function cannot be auto-generated,
 * or null if it should be generated.
 *
 * The generator aims for full API coverage: all pointer and double-pointer types
 * (including T**, uint8_t*, Interval*, text**) are mapped to the opaque Ptr
 * (number) type, matching the strategy used by the Java generator which maps
 * every unresolvable pointer type to java.Pointer.  A function pointer the
 * catalog states, spelled out or named by its callback entry, is a Ptr too:
 * the address Module.addFunction() returns for a JavaScript function, which
 * the C wrapper passes on under the callback's own C type.
 *
 * The only cases that remain un-generatable are:
 *
 *   - Datum return or param: Datum is an opaque, internal-only tagged value
 *     that cannot be marshalled to a JS scalar.  It appears only on internal
 *     functions; the user-facing API is the typed *_meos.c wrapper.
 *
 *   - A structure by value (Interval, no pointer): passing a C struct by value
 *     through Emscripten ccall is not supported.  A pointer to one is handled
 *     normally as Ptr.
 */
function shouldSkip(fn: IdlFunction): string | null {
	if (retOf(fn).kind === 'datum')
		return 'internal Datum return — use the typed *_meos.c wrapper';
	for (const p of fn.params) {
		const m = argOf(fn, p);
		if (m.kind === 'datum')
			return `internal Datum param '${p.name}' — use the typed *_meos.c wrapper`;
		if (m.kind === 'byvalue') return `${m.name} by-value param '${p.name}'`;
	}
	return null;
}

// -------------------------------------------------------------------------
// C WRAPPER GENERATION
// -------------------------------------------------------------------------

/**
 * Returns the C type used in the _w function signature for a given param type.
 *
 * Emscripten's ccall can only marshal a small set of C types directly.
 * This function maps MEOS-specific types to their ABI-compatible equivalents:
 *   bool       -> int           (no C99 bool in ccall ABI)
 *   TimestampTz/Timestamp → long long  (int64 microseconds)
 *   text *     -> const char *  (converted via cstring_to_text in the body)
 *   everything else passes through unchanged
 */
function cWrapParamType(cType: string, m: Mapped): string {
	if (m.kind === 'bool') return 'int';
	if (isTimestamp(m)) return 'long long';
	if (m.kind === 'text') return 'const char *';
	return cType;
}

/**
 * Returns the C return type used in the _w function signature.
 *
 * Mirrors cWrapParamType for return types:
 *   bool   -> int
 *   TimestampTz/Timestamp → long long
 *   text * -> char *   (converted via text_to_cstring in the body)
 */
function cWrapRetType(cType: string, m: Mapped): string {
	if (m.kind === 'bool') return 'int';
	if (isTimestamp(m)) return 'long long';
	if (m.kind === 'text') return 'char *';
	return cType;
}

/**
 * Builds the expression used to forward a _w param to the inner MEOS call.
 *
 * For most types the param name is passed as-is.  Special cases:
 *   bool        -> (bool) name         re-cast from int
 *   TimestampTz -> (TimestampTz) name  re-cast from long long
 *   Timestamp   -> (Timestamp) name
 *   text *      -> cstring_to_text(name)  convert C string to PG text*
 */
function cCastExpr(name: string, m: Mapped): string {
	if (m.kind === 'bool') return `(bool) ${name}`;
	if (isTimestamp(m)) return `(${m.name}) ${name}`;
	if (m.kind === 'text') return `_txt_${name}`;
	return name;
}

/**
 * The texts a wrapper makes of the strings it is handed (cstring_to_text), one
 * local each that #cCastExpr passes to MEOS, and their release once MEOS
 * returns: MEOS reads a text it takes and keeps none (no `text *` parameter
 * states an ownership), so the wrapper that makes it frees it.
 */
function textArgs(fn: IdlFunction, params: IdlParam[]): { make: string[]; free: string[] } {
	const texts = params.filter(p => argOf(fn, p).kind === 'text').map(p => p.name);
	return {
		make: texts.map(n => `  text *_txt_${n} = cstring_to_text(${n});`),
		free: texts.map(n => `  free(_txt_${n});`),
	};
}

/**
 * The C string of a text MEOS answers, which the caller owns (every function
 * answering a `text *` states `ownership` `caller`): the text is freed once
 * text_to_cstring has copied it, and the TypeScript wrapper frees the string
 * once it has read it (takeString).
 */
function textAnswer(text: string, into: string): string[] {
	return [`  ${into} = text_to_cstring(${text});`, `  free(${text});`];
}

/**
 * Generates the complete EMSCRIPTEN_KEEPALIVE C wrapper for one IDL function.
 *
 * Two code paths are taken:
 *
 * 1. bool+result pattern (detected by detectBoolResult):
 *    The "result" param is replaced by a local variable; its address is passed
 *    to the inner call.  The wrapper returns the value directly (or a zero/NULL
 *    sentinel on failure).
 *
 *    Example: stbox_xmax (double result):
 *      EMSCRIPTEN_KEEPALIVE
 *      double stbox_xmax_w(STBox *box) {
 *        double r;
 *        if (!stbox_xmax(box, &r)) return 0.0;
 *        return r;
 *      }
 *
 * 2. Normal path:
 *    - void    -> call with no return
 *    - bool    -> cast return to (int)
 *    - text *  -> call text_to_cstring on the returned PG text pointer
 *    - all other types → return value directly
 *
 *    Example: text * return (text_lower):
 *      EMSCRIPTEN_KEEPALIVE
 *      char *text_lower_w(const char *txt) {
 *        text *_t = text_lower(cstring_to_text(txt));
 *        if (!_t) return NULL;
 *        return text_to_cstring(_t);
 *      }
 */
/**
 * The `size_t *` a `char *` return's shape lists in `outParams`, or undefined. It
 * states the size of the string the call answers, its terminator included, so the
 * C wrapper keeps it and the TypeScript wrapper reads the string for it
 * (#generateSizedStringWrapper).
 */
function stringSizeOut(fn: IdlFunction): string | undefined {
	if (clean(fn.returnType.c) !== 'char *' || fn.returnType.c.includes('const')) return undefined;
	const outs = fn.shape?.outParams ?? [];
	return fn.params.find(p => outs.includes(p.name) && clean(p.cType) === 'size_t *')?.name;
}

function generateCWrapper(fn: IdlFunction): string {
	const boolResult = detectBoolResult(fn);
	if (boolResult) {
		const { resultParam, resultBaseType, result, cWrapRet, cOut } = boolResult;
		const visible = fn.params.filter(
			p => p !== resultParam && !OUTPUT_SIZE_PARAMS.has(p.name)
		);
		const hasSzOut = fn.params.some(p => OUTPUT_SIZE_PARAMS.has(p.name));
		const sigParts = visible.map(p => `${cWrapParamType(p.cType, argOf(fn, p))} ${p.name}`);
		// A false `bool` that answers nothing keeps the flag as the return and
		// writes the value through the slot the TypeScript wrapper passes.
		if (cOut !== undefined) sigParts.push(`${cOut} *_out`);
		const sig = sigParts.join(', ');
		const args = fn.params
			.map(p => {
				if (p === resultParam) return '&r';
				if (OUTPUT_SIZE_PARAMS.has(p.name)) return '&sz';
				return cCastExpr(p.name, argOf(fn, p));
			})
			.join(', ');
		const zeroVal = cWrapRet === 'double' ? '0.0' : cWrapRet.endsWith('*') ? 'NULL' : '0';
		let castRet = 'r';
		if (cWrapRet === 'long long') castRet = '(long long) r';
		else if (result.kind === 'bool') castRet = '(int) r';
		const t = textArgs(fn, fn.params.filter(p => p !== resultParam && !OUTPUT_SIZE_PARAMS.has(p.name)));
		// The call, then the release of the texts it was handed, then the test of
		// whether MEOS wrote an answer.
		const call = t.free.length
			? [`  bool _found = ${fn.name}(${args});`, ...t.free, `  if (!_found) return ${cOut !== undefined ? '0' : zeroVal};`]
			: [`  if (!${fn.name}(${args})) return ${cOut !== undefined ? '0' : zeroVal};`];
		if (cOut !== undefined) {
			const value = result.kind === 'text' ? textAnswer('r', '*_out')
				: [`  *_out = ${cOut.endsWith('*') ? 'r' : `(${cOut}) r`};`];
			return [
				'EMSCRIPTEN_KEEPALIVE',
				`int ${fn.name}_w(${sig}) {`,
				...(hasSzOut ? ['  size_t sz;'] : []),
				...t.make,
				`  ${resultBaseType} r;`,
				...call,
				...value,
				'  return 1;',
				'}',
			].join('\n');
		}
		const lines = [
			'EMSCRIPTEN_KEEPALIVE',
			`${cWrapRet} ${fn.name}_w(${sig}) {`,
			...(hasSzOut ? ['  size_t sz;'] : []),
			...t.make,
			`  ${resultBaseType} r;`,
			...call,
			...(result.kind === 'text'
				? ['  char *_s;', ...textAnswer('r', '_s'), '  return _s;']
				: [`  return ${castRet};`]),
			'}',
		];
		return lines.join('\n');
	}

	const ret = retOf(fn);
	const wrapRet = cWrapRetType(fn.returnType.c, ret);
	const visible = fn.params.filter(p => !OUTPUT_SIZE_PARAMS.has(p.name));
	const hasSzOut = fn.params.some(p => OUTPUT_SIZE_PARAMS.has(p.name));

	const sig = visible.map(p => `${cWrapParamType(p.cType, argOf(fn, p))} ${p.name}`).join(', ');
	const args = fn.params
		.map(p => (OUTPUT_SIZE_PARAMS.has(p.name) ? '&sz' : cCastExpr(p.name, argOf(fn, p))))
		.join(', ');

	const lines: string[] = ['EMSCRIPTEN_KEEPALIVE', `${wrapRet} ${fn.name}_w(${sig}) {`];
	if (hasSzOut) lines.push('  size_t sz;');
	const t = textArgs(fn, visible);
	lines.push(...t.make);
	const callExpr = `${fn.name}(${args})`;
	if (ret.kind === 'void') {
		lines.push(`  ${callExpr};`, ...t.free);
	} else if (ret.kind === 'bool') {
		if (t.free.length) lines.push(`  int _r = (int) ${callExpr};`, ...t.free, '  return _r;');
		else lines.push(`  return (int) ${callExpr};`);
	} else if (ret.kind === 'text') {
		lines.push(`  text *_t = ${callExpr};`, ...t.free);
		lines.push(`  if (!_t) return NULL;`);
		lines.push('  char *_s;', ...textAnswer('_t', '_s'), '  return _s;');
	} else if (t.free.length) {
		lines.push(`  ${wrapRet} _r = ${callExpr};`, ...t.free, '  return _r;');
	} else {
		lines.push(`  return ${callExpr};`);
	}
	lines.push('}');
	return lines.join('\n');
}

// -------------------------------------------------------------------------
// TYPESCRIPT WRAPPER GENERATION
// -------------------------------------------------------------------------

/**
 * A `char *` return read for the size MEOS writes, through the template's
 * `readString`, as `readWkb` reads a byte buffer: the size leaves the
 * TypeScript signature and the string and its size slot are freed. Each other
 * slot crosses as #generateTsWrapper passes it.
 */
function generateSizedStringWrapper(fn: IdlFunction, sizeOut: string): string {
	const params = fn.params
		.filter(p => p.name !== sizeOut)
		.map(p => `${safeName(p.name)}: ${paramTs(fn, p)}`)
		.join(', ');
	const argTypes = fn.params
		.map(p => {
			if (p.name === sizeOut) return 'ptrArgType()';
			const m = argOf(fn, p);
			return m.ts === 'Ptr' ? 'ptrArgType()' : `'${emArgType(m)}'`;
		})
		.join(', ');
	const argVals = fn.params
		.map(p => {
			if (p.name === sizeOut) return 'ptrArgVal(_sizeOut)';
			const m = argOf(fn, p);
			if (m.ts === 'Ptr') return `ptrArgVal(${safeName(p.name)})`;
			return toCallArg(safeName(p.name), m);
		})
		.join(', ');
	return [
		`export function ${fn.name}(${params}): string {`,
		`\treturn readString(_sizeOut => callPtr('${fn.name}_w', [${argTypes}], [${argVals}]));`,
		'}',
	].join('\n');
}

/**
 * Emscripten ccall argument type tag for a mapped slot.
 *
 * ccall accepts four runtime type tags: 'number', 'string', 'boolean', 'bigint'.
 * Every 64-bit integer (TimestampTz, TimeADT, int64_t, size_t, H3Index, ...)
 * crosses as a BigInt. char* / text* are marshalled as JavaScript strings.
 * A pointer crosses as a BigInt too, through ptrArgType().
 * void params return null (no arg type).
 * Everything else (int, enum, double…) maps to 'number'.
 */
type EmType = 'number' | 'string' | 'bigint' | null;

function emArgType(m: Mapped): EmType {
	if (m.kind === 'string' || m.kind === 'text') return 'string';
	if (is64(m)) return 'bigint';
	if (m.kind === 'void') return null;
	return 'number';
}

/**
 * Emscripten ccall return type tag for a mapped result.
 *
 * Every 64-bit integer comes back as 'bigint', strings as 'string', every other
 * scalar (bool-as-int, int, enum, double) as 'number'.  Void returns null.
 */
function emRetType(m: Mapped): EmType {
	if (m.kind === 'void') return null;
	if (m.kind === 'string' || m.kind === 'text') return 'string';
	if (is64(m)) return 'bigint';
	return 'number';
}

/**
 * The TypeScript type of a mapped slot (see TypeMap.map).
 *
 *   bool               -> boolean
 *   TimestampTz        -> TimestampTz  (alias for bigint, microseconds since 2000-01-01 UTC)
 *   DateADT            -> DateADT      (alias for number, days since 2000-01-01)
 *   char* / text*      -> string
 *   T* / T**           -> Ptr          (opaque WASM linear memory address)
 *   a slot `typedef`   -> that name    (alias for bigint over 64 bits, e.g. H3Index)
 *   every other scalar -> number
 */
/**
 * The TypeScript type of a parameter: its slot's, admitting null for a string
 * the catalog states MEOS accepts as NULL (`shape.nullable`, the `srs` of
 * temporal_as_mfjson). ccall passes a null string as a NULL pointer.
 */
function paramTs(fn: IdlFunction, p: Param): string {
	const m = argOf(fn, p);
	const nullable = (m.kind === 'string' || m.kind === 'text') && (fn.shape?.nullable ?? []).includes(p.name);
	return nullable ? `${tsType(m)} | null` : tsType(m);
}

function tsType(m: Mapped): string {
	return m.ts;
}

/**
 * Builds the JavaScript expression used to forward a TS wrapper param to ccall.
 *
 * ccall expects:
 *   bool        				-> 1 / 0      (not true/false)
 *   everything else, a 64-bit integer held as a bigint among them
 *   					-> pass through unchanged
 */
function toCallArg(name: string, m: Mapped): string {
	if (m.kind === 'bool') return `${name} ? 1 : 0`;
	return name;
}

/**
 * The condition on `_r` under which a scalar result answers nothing, read from
 * the catalog's `shape.noAnswerTest`, or undefined. A 64-bit result compares
 * with a BigInt.
 */
function noAnswerCheck(fn: IdlFunction, m: Mapped): string | undefined {
	const t = noAnswerTest(fn);
	if (!t) return undefined;
	const scalar = m.kind === 'number' || m.kind === 'uint32' || is64(m);
	if (!scalar || m.ts === 'boolean') {
		types.unresolved.push(`${fn.name}: no-answer test on a ${m.name} result, which is not a scalar`);
		return undefined;
	}
	return `_r ${t.op === '==' ? '===' : t.op} ${is64(m) ? `${t.value}n` : t.value}`;
}

/** The expression a wrapper returns for a scalar ccall hands back as 'number'. */
function fromNumber(m: Mapped, expr: string): string {
	// ccall reads a wasm i32 as signed, so an unsigned 32-bit value above 2^31
	// arrives negative until it is read as unsigned.
	return m.kind === 'uint32' ? `(${expr}) >>> 0` : expr;
}

/**
 * TypeScript reserved words that must be renamed when used as param names.
 * A trailing underscore is appended (e.g. "type" -> "type_").
 */
const TS_KEYWORDS = new Set([
	'break',
	'case',
	'catch',
	'class',
	'const',
	'continue',
	'debugger',
	'default',
	'delete',
	'do',
	'else',
	'enum',
	'export',
	'extends',
	'false',
	'finally',
	'for',
	'function',
	'if',
	'import',
	'in',
	'instanceof',
	'new',
	'null',
	'return',
	'super',
	'switch',
	'this',
	'throw',
	'true',
	'try',
	'typeof',
	'var',
	'void',
	'while',
	'with',
	'as',
	'implements',
	'interface',
	'let',
	'package',
	'private',
	'protected',
	'public',
	'static',
	'yield',
	'type',
	'declare',
]);

const safeName = (n: string) => (TS_KEYWORDS.has(n) ? `${n}_` : n);

/**
 * Generates the exported TypeScript function that calls the _w C wrapper via ccall.
 *
 * Two code paths mirror those in generateCWrapper:
 *
 * 1. bool+result pattern: the "result" param is removed from the TS signature
 *    and the return type is replaced with the actual value type.
 *
 *    Example: stbox_xmax:
 *      export function stbox_xmax(box: Ptr): number {
 *        return call<number>('stbox_xmax_w', 'number', ['number'], [box]);
 *      }
 *
 *    Where the catalog states a false `bool` answers nothing, the wrapper passes
 *    an 8-byte slot through readAnswer and answers its value or null.
 *
 * 2. Normal path: return type determines the ccall tag and TS return type:
 *    - void    		-> call with no return value
 *    - bool    		-> ccall returns 'number'; compare !== 0 for boolean
 *    - char*   		-> ccall returns 'string'
 *    - text*   		-> same as char* (the C wrapper already called text_to_cstring)
 *    - all other types -> ccall returns 'number' (int, double, Ptr…)
 *
 *    Example: tbool_in (string input):
 *      export function tbool_in(input: string): Ptr {
 *        return call<Ptr>('tbool_in_w', 'number', ['string'], [input]);
 *      }
 */
function generateTsWrapper(fn: IdlFunction): string {
	const sizeOut = stringSizeOut(fn);
	if (sizeOut) return generateSizedStringWrapper(fn, sizeOut);
	const boolResult = detectBoolResult(fn);
	const resultParam = boolResult?.resultParam;
	const visible = fn.params.filter(
		p => p !== resultParam && !OUTPUT_SIZE_PARAMS.has(p.name)
	);
	const params = visible
		.map(p => `${safeName(p.name)}: ${paramTs(fn, p)}`)
		.join(', ');
	const argTypes = `[${visible
		.map(p => {
			const m = argOf(fn, p);
			if (m.ts === 'Ptr') return 'ptrArgType()';
			const t = emArgType(m);
			return t === null ? 'null' : `'${t}'`;
		})
		.join(', ')}]`;
	const argVals = `[${visible.map(p => {
		const m = argOf(fn, p);
		if (m.ts === 'Ptr') return `ptrArgVal(${safeName(p.name)})`;
		return toCallArg(safeName(p.name), m);
	}).join(', ')}]`;

	if (boolResult?.cOut !== undefined) {
		// The flag MEOS returns says whether it wrote the value: readAnswer passes
		// the slot, checks the error state, and reads the slot or answers null.
		const { result, tsWrapRet, resultParam } = boolResult;
		const ptrType = clean(resultParam.canonical).includes('**') ? boolResult.resultBaseType : undefined;
		const read = outSlot(result, ptrType).read;
		const types_ = argTypes.replace(/\]$/, `${visible.length ? ', ' : ''}ptrArgType()]`);
		const vals = argVals.replace(/\]$/, `${visible.length ? ', ' : ''}ptrArgVal(_out)]`);
		return [
			`export function ${fn.name}(${params}): ${tsWrapRet} {`,
			`\treturn readAnswer(_out => call<number>('${fn.name}_w', 'number', ${types_}, ${vals}), _v => ${read});`,
			'}',
		].join('\n');
	}
	if (boolResult) {
		const { result, tsWrapRet } = boolResult;
		const lines = [`export function ${fn.name}(${params}): ${tsWrapRet} {`];
		if (tsWrapRet === 'string | null') {
			// The string the C wrapper allocates is read and freed; NULL is absent.
			lines.push(`\tconst _p = callPtr('${fn.name}_w', ${argTypes}, ${argVals});`);
			lines.push(`\tcheckMeosError();`);
			lines.push(`\treturn takeString(_p);`);
			lines.push('}');
			return lines.join('\n');
		} else if (tsWrapRet === 'Ptr') {
			lines.push(`\tconst _r = callPtr('${fn.name}_w', ${argTypes}, ${argVals});`);
		} else if (tsWrapRet === 'boolean') {
			lines.push(
				`\tconst _r = call<number>('${fn.name}_w', 'number', ${argTypes}, ${argVals}) !== 0;`
			);
		} else if (is64(result)) {
			lines.push(
				`\tconst _r = ${from64(result, `call<bigint>('${fn.name}_w', 'bigint', ${argTypes}, ${argVals})`)};`
			);
		} else {
			lines.push(
				`\tconst _r = ${fromNumber(result, `call<${tsWrapRet}>('${fn.name}_w', 'number', ${argTypes}, ${argVals})`)};`
			);
		}
		lines.push(`\tcheckMeosError();`);
		lines.push(`\treturn _r;`);
		lines.push('}');
		return lines.join('\n');
	}

	const ret = retOf(fn);
	const retTs = tsType(ret);
	const emRet = emRetType(ret);
	const emRetStr = emRet === null ? 'null' : `'${emRet}'`;
	// A scalar the catalog states answers nothing by a test answers null then.
	const absent = noAnswerCheck(fn, ret);
	const answer = absent ? `${absent} ? null : _r` : '_r';

	const lines: string[] = [`export function ${fn.name}(${params}): ${absent ? `${retTs} | null` : retTs} {`];
	if (ret.kind === 'void') {
		lines.push(`\tcall<void>('${fn.name}_w', null, ${argTypes}, ${argVals});`);
		lines.push(`\tcheckMeosError();`);
	} else if (ret.kind === 'bool') {
		lines.push(
			`\tconst _r = call<number>('${fn.name}_w', 'number', ${argTypes}, ${argVals}) !== 0;`
		);
		lines.push(`\tcheckMeosError();`);
		lines.push(`\treturn _r;`);
	} else if (ret.kind === 'text' || (ret.kind === 'string' && !fn.returnType.c.includes('const'))) {
		// A string the caller owns (a text the C wrapper converts, a `char *`
		// MEOS answers with `ownership` `caller`) is read and freed; NULL, which
		// MEOS answers only with an error, reads as ''.
		lines.push(`\tconst _p = callPtr('${fn.name}_w', ${argTypes}, ${argVals});`);
		lines.push(`\tcheckMeosError();`);
		lines.push(`\treturn takeString(_p) ?? '';`);
	} else if (ret.kind === 'string') {
		// A `const char *` is MEOS's own (`ownership` `borrowed`): it is read, never freed.
		lines.push(
			`\tconst _r = call<string>('${fn.name}_w', 'string', ${argTypes}, ${argVals});`
		);
		lines.push(`\tcheckMeosError();`);
		lines.push(`\treturn _r;`);
	} else if (retTs === 'Ptr') {
		lines.push(`\tconst _r = callPtr('${fn.name}_w', ${argTypes}, ${argVals});`);
		lines.push(`\tcheckMeosError();`);
		lines.push(`\treturn _r;`);
	} else if (is64(ret)) {
		lines.push(
			`\tconst _r = ${from64(ret, `call<bigint>('${fn.name}_w', 'bigint', ${argTypes}, ${argVals})`)};`
		);
		lines.push(`\tcheckMeosError();`);
		lines.push(`\treturn ${answer};`);
	} else {
		lines.push(
			`\tconst _r = ${fromNumber(ret, `call<${retTs}>('${fn.name}_w', ${emRetStr}, ${argTypes}, ${argVals})`)};`
		);
		lines.push(`\tcheckMeosError();`);
		lines.push(`\treturn ${answer};`);
	}
	lines.push('}');
	return lines.join('\n');
}

// -------------------------------------------------------------------------
// ENTRY POINT
// -------------------------------------------------------------------------

/**
 * What the generator does with each public function, decided in this one place
 * for both the flat surface main() writes and the signatures the object layer
 * (ObjectGenerator.ts) builds its methods on, so the two cannot disagree about
 * which functions have a wrapper.
 */
type Verdict = 'emit' | 'manual' | 'duplicate' | 'skip';

function* classify(fns: IdlFunction[]): Generator<{ fn: IdlFunction; verdict: Verdict; reason?: string }> {
	const seen = new Set<string>();
	for (const fn of fns) {
		if (MANUAL_FUNCTIONS.has(fn.name)) {
			yield { fn, verdict: 'manual' };
			continue;
		}
		const key = `${fn.name}#${fn.params.length}`;
		if (seen.has(key)) {
			yield { fn, verdict: 'duplicate' };
			continue;
		}
		seen.add(key);
		const reason = shouldSkip(fn);
		yield reason ? { fn, verdict: 'skip', reason } : { fn, verdict: 'emit' };
	}
}

/**
 * The C declaration of a function, from its catalog signature. The name is
 * parenthesized, which keeps a function-like macro of the same name from
 * expanding over the declaration, and a variadic function ends in `...`. A slot of
 * a type of its own over a width (`typedef`: Quadbin over uint64_t) is declared by
 * that name, as its header declares it.
 */
function declaration(fn: IdlFunction): string {
	const spelled = (type: string, own?: string) => own ? type.replace(/\b(?!const\b)\w+/, own) : type;
	const params = [...fn.params.map(p => spelled(p.cType, p.typedef)), ...(fn.variadic ? ['...'] : [])];
	return `extern ${spelled(fn.returnType.c, fn.returnType.typedef)} (${fn.name})(${params.join(', ') || 'void'});`;
}

/** The catalog path the generators read, staged by tools/refresh.conf. */
export const IDL_PATH = path.resolve(__dirname, 'res/meos-idl.json');

/** One parameter of an emitted TypeScript wrapper. */
export interface WrapperParam {
	/** The parameter's name in the catalog. */
	name: string;
	/** Its name in the TypeScript wrapper. */
	tsName: string;
	/** The TypeScript type the wrapper takes. */
	ts: string;
	/** The slot's type as the catalog states it. */
	canonical: string;
	/** How the slot crosses the boundary. */
	kind: Kind;
}

/** The signature of one emitted TypeScript wrapper, as main() writes it. */
export interface WrapperSignature {
	params: WrapperParam[];
	/** The TypeScript type the wrapper answers. */
	ret: string;
	/** How the answer crossed the boundary. */
	retKind: Kind;
	/**
	 * The catalog type of the value the wrapper answers: the return's, or for
	 * the bool+result idiom the type MEOS writes through `result`, which the
	 * wrapper answers in place of the flag.
	 */
	retCanonical: string;
	/** The wrapper answers the value of a bool+result call (absent as 0/null). */
	folded: boolean;
	/**
	 * The wrapper answers null where the catalog states MEOS answers nothing
	 * (`shape.noAnswerTest`, or a false `bool` beside its one out-parameter),
	 * and `ret` ends in ` | null`.
	 */
	noAnswer: boolean;
}

/**
 * The signature of every wrapper the flat surface emits, keyed by C function
 * name, computed by the same classification and type map main() uses.
 */
export function emittedSignatures(idl: Idl): Map<string, WrapperSignature> {
	types = new TypeMap(idl);
	const out = new Map<string, WrapperSignature>();
	const fns = (idl.functions ?? []).filter(f => f.api === 'public');
	for (const { fn, verdict } of classify(fns)) {
		if (verdict !== 'emit') continue;
		const sizeOut = stringSizeOut(fn);
		const boolResult = sizeOut ? null : detectBoolResult(fn);
		const visible = fn.params.filter(
			p => p !== boolResult?.resultParam && p.name !== sizeOut && !OUTPUT_SIZE_PARAMS.has(p.name)
		);
		const params = visible.map(p => {
			const m = argOf(fn, p);
			return { name: p.name, tsName: safeName(p.name), ts: paramTs(fn, p), canonical: p.canonical, kind: m.kind };
		});
		if (boolResult) {
			out.set(fn.name, {
				params, ret: boolResult.tsWrapRet, retKind: boolResult.result.kind,
				retCanonical: clean(boolResult.resultParam.canonical).replace(/\*\s*$/, '').trim(),
				folded: true, noAnswer: boolResult.cOut !== undefined,
			});
		} else {
			const r = retOf(fn);
			const absent = !sizeOut && noAnswerCheck(fn, r) !== undefined;
			out.set(fn.name, {
				params, ret: sizeOut ? 'string' : absent ? `${r.ts} | null` : r.ts,
				retKind: sizeOut ? 'string' : r.kind,
				retCanonical: clean(fn.returnType.canonical), folded: false, noAnswer: absent,
			});
		}
	}
	stopOnUnresolvedTypes();
	return out;
}

/** The TypeScript type each type of its own aliases (bigint over 64 bits, else number). */
export function ownTypeAliases(): Map<string, string> {
	return new Map(types.ownTypes);
}

/** The types of their own the last emittedSignatures() run named, sorted. */
export function ownTypeNames(): string[] {
	return [...types.ownTypes.keys()].sort();
}

export type { Idl, IdlFunction, Kind };

function main(): void {
	const idlPath = IDL_PATH;
	const bindingsPath = path.resolve(__dirname, '../core/c-src/bindings.c');
	const functionsPath = path.resolve(__dirname, '../core/functions/functions.generated.ts');
	const constantsPath = path.resolve(__dirname, '../core/functions/constants.generated.ts');
	const errorsPath = path.resolve(__dirname, '../core/functions/errors.generated.ts');

	console.log('Reading IDL:', idlPath);
	const idl: Idl = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
	types = new TypeMap(idl);

	// The emitted surface is every function the catalog calls public. `api` is
	// derived from the @ingroup doxygen tag in MEOS's own sources, so the binding
	// asks MEOS what it publishes rather than deciding from the header a symbol
	// happens to be declared in.
	//
	// Each of them is declared from its catalog signature, as MobilityDuck's
	// gen_meos_declarations declares its own, after the headers they come from, which
	// define the types the signatures name; both are taken from the catalog, a header by
	// its `include`. A header list written here is a copy of that set kept by hand,
	// and it goes stale in one direction only: a family MobilityDB adds is absent
	// from the copy, so its whole surface is dropped with nothing reporting it.
	// MEOS installs a family's umbrella only when the family is built, and the
	// image builds them all, so every header named here is present.
	const fns: IdlFunction[] = (idl.functions ?? []).filter(f => f.api === 'public');

	const includes = [...new Set(fns.map(f => f.include))]
		.sort((a, b) => Number(a !== 'meos.h') - Number(b !== 'meos.h') || (a < b ? -1 : 1))
		.map(h => `#include <${h}>`).join('\n');
	const declarations = [...new Map(fns.map(f => [f.name, f])).values()]
		.sort((a, b) => a.name < b.name ? -1 : 1).map(declaration).join('\n');
	// The marker banner is emitted here rather than stored in the source templates
	// (which are hand-edited). Its text is assembled from parts so this generator is
	// not itself flagged by tooling that scans for the marker.
	const BANNER = LICENSE_BANNER + '/* AUTO-GENERATED - DO NOT ' + 'EDIT. Run: npm run generate */\n';
	let cOut = BANNER + fs.readFileSync(
		path.resolve(__dirname, 'res/bindings_c_header.c.template'),
		'utf-8'
	).replace('/* @GENERATED_INCLUDES@ */', includes)
		.replace('/* @GENERATED_DECLARATIONS@ */', () => declarations);
	let tsOut = BANNER + fs.readFileSync(
		path.resolve(__dirname, 'res/functions_ts_header.ts.template'),
		'utf-8'
	);

	const tsHeaderEnd = tsOut.length;
	const stats = { generated: 0, skipped: 0, manual: 0, duplicates: 0 };
	let lastFile = '';

	for (const { fn, verdict, reason } of classify(fns)) {
		if (verdict === 'manual') {
			stats.manual++;
			continue;
		}
		if (verdict === 'duplicate') {
			stats.duplicates++;
			continue;
		}
		if (verdict === 'skip') {
			cOut += `/* SKIP ${fn.name}: ${reason} */\n`;
			tsOut += `// SKIP ${fn.name}: ${reason}\n`;
			stats.skipped++;
			continue;
		}

		if (fn.file !== lastFile) {
			cOut += `\n/* === ${fn.file} === */\n\n`;
			tsOut += `\n// === ${fn.file} ===\n\n`;
			lastFile = fn.file;
		}

		cOut += generateCWrapper(fn) + '\n\n';
		tsOut += generateTsWrapper(fn) + '\n\n';
		stats.generated++;
	}

	stopOnUnresolvedTypes();

	// Each type of its own a slot `typedef` names is declared once, as an alias
	// of the TypeScript type its width crosses as.
	const ownTypes = [...types.ownTypes].sort(([a], [b]) => a.localeCompare(b))
		.map(([name, ts]) => `export type ${name} = ${ts};\n`).join('');
	if (ownTypes)
		tsOut = tsOut.slice(0, tsHeaderEnd) +
			'\n// --- Types of their own the catalog names over a width ---\n\n' +
			ownTypes + tsOut.slice(tsHeaderEnd);

	assertEveryWrapperChecksForErrors(tsOut);

	fs.writeFileSync(bindingsPath, cOut);
	fs.writeFileSync(functionsPath, tsOut);
	fs.writeFileSync(constantsPath, BANNER + generateConstants(idl));
	fs.writeFileSync(errorsPath, BANNER + generateErrors(idl));

	console.log(
		`Done.  Generated: ${stats.generated}  Skipped: ${stats.skipped}  Manual: ${stats.manual}  Duplicates: ${stats.duplicates}`
	);
	console.log('  ->', bindingsPath);
	console.log('  ->', functionsPath);
	console.log('  ->', constantsPath);
}

/**
 * The constant of each macro the catalog states a value for, named as MEOS
 * names it, in the order of the headers and, within one, of the definitions: a
 * value MEOS names, such as the WKB_XDR geo_as_hexewkb takes, is passed by its
 * name rather than by a number copied out of a header. A macro of a vendored
 * header, as the PostgreSQL macros of pg_numeric.h are, is not MEOS's surface,
 * the vendored functions not being either. A value of 64 bits past the integers
 * a number holds exactly is a bigint; one of a kind no constant states stops
 * the run.
 *
 * Then the constant of each value of each enum of a MEOS header, as MEOS.NET's
 * tools/objectgen.py #run_enums projects every catalog enum: the error codes
 * the error handler raises by (errorCode, described by the meaning the error
 * taxonomy of the object model states for each, as #error_codes_file of the
 * same generator describes them) and the levels it raises at (errorLevel). An
 * enum the catalog gives a text pair (`enums[].text`) crosses every binding as
 * its text, so its values are no constant of the binding; a vendored enum is
 * left out as a vendored macro is.
 */
function generateConstants(idl: Idl): string {
	const macros = (idl.macros ?? []).filter(m => !m.vendored);
	const seen = new Set<string>();
	const declare = (name: string, what: string): void => {
		if (seen.has(name)) {
			console.error(`\nERROR: the catalog states the ${what} ${name} twice\n`);
			process.exit(1);
		}
		seen.add(name);
	};
	const files = [...new Set(macros.map(m => m.file))].sort();
	let out = '//\n// The macros of the MEOS headers whose value the catalog states.\n';
	for (const file of files) {
		out += `\n// === ${file} ===\n\n`;
		for (const m of macros.filter(m => m.file === file)) {
			declare(m.name, 'macro');
			out += `/** The C macro ${m.name} of ${m.file} */\nexport const ${m.name} = ${constantValue(m)};\n`;
		}
	}
	const errors = idl.objectModel?.errors;
	const meaning = new Map((errors?.codes ?? []).map(c => [c.name, c.meaning]));
	const enums = (idl.enums ?? []).filter(e => !e.vendored && !e.text);
	out += '\n//\n// The values of the enums of the MEOS headers a binding passes as a number.\n';
	for (const e of enums) {
		out += `\n// === ${e.name} of ${e.file} ===\n\n`;
		for (const v of e.values ?? []) {
			declare(v.name, 'enum value');
			const what = e.name === errors?.enum ? meaning.get(v.name) : undefined;
			out += what
				? `/** ${what} (${v.name} of the enum ${e.name} of ${e.file}) */\n`
				: `/** The value ${v.name} of the enum ${e.name} of ${e.file} */\n`;
			out += `export const ${v.name} = ${v.value};\n`;
		}
	}
	return out;
}

/**
 * The exceptions MEOS raises, as the catalog's error contract
 * (`objectModel.errors`) names them: its `base`, every error MEOS raises being
 * one, and under it the `exception` of each code but success, each code its
 * own class directly under the base. makeMeosException builds the exception of
 * a code, and the base itself for a code the contract does not state. A
 * contract without its base, or a code without its exception, stops the run.
 */
function generateErrors(idl: Idl): string {
	const errors = idl.objectModel?.errors;
	const base = errors?.base;
	const codes = (errors?.codes ?? []).filter(c => c.value !== 0);
	const unnamed = codes.filter(c => !c.exception).map(c => c.name);
	if (!base || codes.length === 0 || unnamed.length > 0) {
		console.error(
			`\nERROR: the catalog's error contract names ${base ? `no exception for ${unnamed.join(', ')}` : 'no base'}\n`);
		process.exit(1);
	}
	let out = '//\n// The exceptions MEOS raises, as the catalog\'s error contract names them.\n\n';
	out += `/** The exception every error MEOS raises is an instance of. */\n`;
	out += `export class ${base} extends Error {\n`;
	out += '\tconstructor(\n\t\tmessage: string,\n\t\tpublic readonly code: number,\n\t\tpublic readonly level: number,\n\t) {\n';
	out += '\t\tsuper(message);\n\t\tthis.name = this.constructor.name;\n\t}\n\n';
	out += '\toverride toString(): string {\n\t\treturn `${this.name} (${this.code}): ${this.message}`;\n\t}\n}\n';
	for (const c of codes) {
		out += `\n/** ${c.meaning ?? c.name} (${c.name}, code ${c.value}). */\n`;
		out += `export class ${c.exception} extends ${base} {}\n`;
	}
	out += `\ntype ExceptionCtor = new (message: string, code: number, level: number) => ${base};\n\n`;
	out += 'const EXCEPTION_MAP = new Map<number, ExceptionCtor>([\n';
	for (const c of codes) out += `\t[${c.value}, ${c.exception}],\n`;
	out += ']);\n\n';
	out += `/** The exception of the code MEOS raised by, or ${base} for a code the contract does not state. */\n`;
	out += `export function makeMeosException(code: number, level: number, message: string): ${base} {\n`;
	out += `\tconst Ctor = EXCEPTION_MAP.get(code) ?? ${base};\n\treturn new Ctor(message, code, level);\n}\n`;
	return out;
}

function constantValue(m: IdlMacro): string {
	const v = m.value;
	if (typeof v === 'boolean') return String(v);
	if (typeof v === 'number' && Number.isInteger(v)) {
		return Number.isSafeInteger(v) ? String(v) : `${BigInt(v)}n`;
	}
	console.error(`\nERROR: the macro ${m.name} of ${m.file} has the value ${JSON.stringify(v)}, which no constant states\n`);
	process.exit(1);
}

/**
 * Fail generation if any slot of an emitted function has a type the catalog
 * does not resolve (see TypeMap): a wrapper over a type the generator guessed
 * marshals a value ccall reads differently from how MEOS writes it, which no
 * error state reports.
 */
function stopOnUnresolvedTypes(): void {
	const unresolved = [...new Set(types.unresolved)];
	if (unresolved.length === 0) return;
	console.error(
		`\nERROR: ${unresolved.length} slot(s) have a type the catalog does not resolve:\n` +
		unresolved.map((u) => `  - ${u}`).join('\n') +
		'\n\nA slot maps from its `canonical` type, a name the catalog keeps resolving through ' +
		'its top-level `typedefs`. Regenerate the catalog with a MEOS-API that states them, or ' +
		'map the C type in C_WIDTHS.\n'
	);
	process.exit(1);
}

/**
 * Fail generation if any emitted wrapper calls into MEOS without consulting the
 * error state afterwards.
 *
 * MEOS reports a failure out of band and returns a sentinel that is a valid
 * value of the wrapper's own return type -- 0 is a real TimestampTz, false is a
 * real answer -- so a caller reading only the value cannot tell a failure from a
 * result. Every generated wrapper emits the check, which leaves the hand-written
 * ones in the template as the only place the invariant can lapse; this asserts
 * over the whole emitted file so it cannot lapse silently.
 *
 * ALLOWED lists the wrappers that must not check, each for a reason: meos_free
 * runs on cleanup paths, and checkMeosError() clears the state as it reads it,
 * so checking there consumes an error the next real call is meant to raise.
 * Growing this list is a decision, which is the point of it being explicit.
 */
function assertEveryWrapperChecksForErrors(tsOut: string): void {
	const ALLOWED = new Set(['meos_free', 'checkMeosError', 'call', 'callPtr']);
	const offenders: string[] = [];

	for (const block of tsOut.split(/\n(?=export function )/)) {
		const name = /^export function (\w+)/.exec(block)?.[1];
		if (!name || ALLOWED.has(name)) continue;
		const callsMeos = /\bcall(<[^>]*>)?\(|\bcallPtr\(/.test(block);
		// readString and readAnswer check once the call they are given has returned
		const checks = block.includes('checkMeosError()') || block.includes('return readString(')
			|| block.includes('return readAnswer(');
		if (callsMeos && !checks) offenders.push(name);
	}

	if (offenders.length > 0) {
		console.error(
			`\nERROR: ${offenders.length} wrapper(s) call MEOS without checkMeosError():\n` +
			offenders.map((n) => `  - ${n}`).join('\n') +
			'\n\nA MEOS sentinel is a valid value of the return type, so the error state is the ' +
			'only way a caller can tell a failure from a result. Add checkMeosError() after the ' +
			'call, or add the name to ALLOWED with the reason it must not check.\n'
		);
		process.exit(1);
	}
}

// Run only when invoked as a script, so ObjectGenerator.ts can import the
// signatures without regenerating the flat surface.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
