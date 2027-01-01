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
import { getModule } from '../runtime/meos.js';

// WASM linear memory address, held as a JS number (safe up to 2^53).
export type Ptr = number;

// PostgreSQL TimestampTz - microseconds since 2000-01-01 UTC, an integer of
// 64 bits and thus a bigint, as every integer of 64 bits the binding passes
export type TimestampTz = bigint;

// PostgreSQL DateADT - days since 2000-01-01
export type DateADT = number;

function call<T>(
	name: string,
	ret: 'number' | 'bigint' | 'string' | 'boolean' | null,
	argTypes: ('number' | 'string' | 'boolean' | 'bigint')[],
	args: unknown[]
): T {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return getModule().ccall(name, ret as any, argTypes as any, args) as T;
}

// --- wasm64 pointer support ---
//
// MEOS.js targets wasm64 (MEMORY64=1) exclusively. Emscripten represents
// pointer arguments and return values as JS BigInt with ccall. The helpers
// below centralise that conversion so every generated wrapper stays uniform.

/** ccall arg-type tag for a Ptr parameter (always 'bigint' in wasm64). */
export function ptrArgType(): 'bigint' { return 'bigint'; }

/** Converts a Ptr to the BigInt value ccall expects in wasm64. */
// A null given from JavaScript crosses as the null pointer, for which MEOS answers its error.
export function ptrArgVal(p: Ptr): bigint { return BigInt(p ?? 0); }

/** Calls a MEOS function that returns a Ptr (BigInt from ccall → number). */
export function callPtr(
	name: string,
	argTypes: ('number' | 'string' | 'boolean' | 'bigint')[],
	args: unknown[]
): Ptr {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return Number(getModule().ccall(name, 'bigint' as any, argTypes as any, args) as bigint);
}

// --- Error handling ---
//
// errlevel mirrors PostgreSQL severity constants: NOTICE=18, WARNING=19, ERROR=21.
// After every generated wrapper call, checkMeosError() reads the C globals written
// by _meos_error_handler (registered in meos_init_lib) and throws if errcode != 0.
//
// The exceptions (MeosException, and under it MeosInvalidArgException, …) are
// those of errors.generated.ts, built by makeMeosException().

import { makeMeosException } from './errors.generated.js';
import { MEOS_NOTICE, MEOS_WARNING } from './constants.generated.js';
export * from './errors.generated.js';

export function checkMeosError(): void {
	const code  = call<number>('meos_err_code',  'number', [], []);
	const level = call<number>('meos_err_level', 'number', [], []);
	if (code === 0 && level === 0) return;
	const msg = call<string>('meos_err_msg', 'string', [], []);
	call<void>('meos_err_clear', null, [], []);
	if (level === MEOS_NOTICE) {
		console.info(`MEOS notice [${code}]: ${msg}`);
	} else if (level === MEOS_WARNING) {
		console.warn(`MEOS warning [${code}]: ${msg}`);
	} else {
		throw makeMeosException(code, level, msg);
	}
}

// --- Hand-written wrappers (special logic) ---

/**
 * Free a MEOS-allocated pointer.
 *
 * The one wrapper that deliberately does NOT call checkMeosError(): the check
 * clears the error state as it reads it, so on a cleanup path it would consume
 * a pending error that the next real call is meant to raise, or throw out of a
 * `finally` and mask the failure being cleaned up after. Freeing reports
 * nothing of its own.
 */
export function meos_free(ptr: Ptr): void {
	call<void>('meos_free', null, [ptrArgType()], [ptrArgVal(ptr)]);
}

/**
 * A copy of `bytes` in the WASM heap, at least one byte long, freed with
 * `meos_free`: `_malloc`, the allocator `meos_free` and MEOS share, then a copy
 * through HEAPU8.
 */
export function heapCopy(bytes: Uint8Array): Ptr {
	const mod = getModule();
	const ptr = Number(mod._malloc(BigInt(Math.max(bytes.length, 1))));
	if (!ptr) throw new RangeError('the WASM heap cannot hold ' + bytes.length + ' more bytes');
	// Read the heap after the allocation: a growth during it replaces the view
	mod.HEAPU8.set(bytes, ptr);
	return ptr;
}

/**
 * Calls a MEOS `*_as_wkb` or `*_as_ewkb` writer and returns its bytes.
 *
 * `write(sizeOut)` receives the address of a `size_t` the writer fills with the
 * length of the buffer it returns. The bytes are copied out of the WASM heap
 * into a `Uint8Array` the caller owns, and both the size slot and the MEOS
 * buffer are freed with `_meos_free`, the allocator `heapCopy` and MEOS share.
 */
export function readWkb(write: (sizeOut: Ptr) => Ptr): Uint8Array {
	const mod = getModule();
	// size_t is 8 bytes in wasm64
	const sizeOut: Ptr = heapCopy(new Uint8Array(8));
	let wkb: Ptr = 0;
	try {
		wkb = write(sizeOut);
		// Read the heap after the call: a growth during it replaces the view
		const heap = mod.HEAPU8;
		const size = Number(
			new DataView(heap.buffer, heap.byteOffset + sizeOut, 8).getBigUint64(0, /* littleEndian */ true)
		);
		return heap.slice(wkb, wkb + size);
	} finally {
		if (wkb) (mod._meos_free as (p: bigint) => void)(BigInt(wkb));
		(mod._meos_free as (p: bigint) => void)(BigInt(sizeOut));
	}
}

const UTF8 = new TextDecoder();

/**
 * The string a MEOS writer answers, read for the size it states and freed.
 *
 * `write(sizeOut)` receives the address of a `size_t` the writer fills with the
 * size of the string it returns, its terminator included, as `readWkb`
 * gives a byte buffer's. The string and the size slot are freed with `_meos_free`.
 * A null string, for which MEOS wrote no size, answers '', as ccall's 'string'
 * return answers it.
 */
export function readString(write: (sizeOut: Ptr) => Ptr): string {
	const mod = getModule();
	// size_t is 8 bytes in wasm64
	const sizeOut: Ptr = heapCopy(new Uint8Array(8));
	let str: Ptr = 0;
	try {
		str = write(sizeOut);
		checkMeosError();
		if (!str) return '';
		// Read the heap after the call: a growth during it replaces the view
		const heap = mod.HEAPU8;
		const size = Number(
			new DataView(heap.buffer, heap.byteOffset + sizeOut, 8).getBigUint64(0, /* littleEndian */ true)
		);
		return UTF8.decode(heap.subarray(str, str + size - 1));
	} finally {
		if (str) (mod._meos_free as (p: bigint) => void)(BigInt(str));
		(mod._meos_free as (p: bigint) => void)(BigInt(sizeOut));
	}
}

/**
 * The value a MEOS function writes through its one out-parameter, or null where
 * the `bool` it returns is false, which the catalog states as no answer
 * (`shape.noAnswer` "false").
 *
 * `call(slot)` receives the address of an 8-byte slot the C wrapper writes the
 * value into, and answers the flag, as readString passes its size slot. The
 * error state is checked once the call returns, and the slot is freed with
 * `_meos_free`; `read` reads the value from it only when the flag is set.
 */
export function readAnswer<T>(call: (slot: Ptr) => number, read: (v: DataView) => T): T | null {
	const mod = getModule();
	const slot: Ptr = heapCopy(new Uint8Array(8));
	try {
		const found = call(slot) !== 0;
		checkMeosError();
		if (!found) return null;
		// Read the heap after the call: a growth during it replaces the view
		const heap = mod.HEAPU8;
		return read(new DataView(heap.buffer, heap.byteOffset + slot, 8));
	} finally {
		(mod._meos_free as (p: bigint) => void)(BigInt(slot));
	}
}

// --- Casts of the time types of JavaScript through the MEOS conversions ---
//
// Each cast calls the generated wrapper of a MEOS conversion and builds the
// JavaScript value with its constructor, as the casts of PyMEOS-CFFI, JMEOS,
// GoMEOS and MEOS.NET do, under the same names. A Date counts milliseconds from
// the Unix epoch, coarser than MEOS's microseconds: a timestamp read as a Date
// drops the microseconds below a millisecond toward the past, as MobilityNebula
// reads its milliseconds, and a Date read as a timestamp is exact. JavaScript
// holds an interval, a time and a time with time zone in no type of its own, so
// they cast to and from their parts.

/** The parts of an interval: months, days and microseconds. */
export interface IntervalParts { months: number; days: number; microseconds: bigint; }

/** The parts of a time with time zone: its microseconds from midnight and its
 * offset in seconds east of UTC. */
export interface TimetzParts { microseconds: bigint; offsetSeconds: number; }

/** Calls `fill` with a slot of `bytes` bytes MEOS writes, reads it, frees it. */
function withSlot<T>(bytes: number, fill: (slot: Ptr) => void, read: (v: DataView) => T): T {
	const mod = getModule();
	const slot: Ptr = heapCopy(new Uint8Array(bytes));
	try {
		fill(slot);
		// Read the heap after the call: a growth during it replaces the view
		const heap = mod.HEAPU8;
		return read(new DataView(heap.buffer, heap.byteOffset + slot, bytes));
	} finally {
		(mod._meos_free as (p: bigint) => void)(BigInt(slot));
	}
}

/** Floor division of a bigint by a positive bigint. */
const floorDiv = (a: bigint, b: bigint): bigint => (a - (((a % b) + b) % b)) / b;

/** A Date as a timestamptz, through unix_us_to_timestamptz. */
export function datetime_to_timestamptz(d: Date): TimestampTz {
	return unix_us_to_timestamptz(BigInt(d.getTime()) * 1000n);
}

/** A timestamptz as a Date, through timestamptz_to_unix_us, the microseconds
 * below a millisecond dropped toward the past. */
export function timestamptz_to_datetime(ts: TimestampTz): Date {
	return new Date(Number(floorDiv(timestamptz_to_unix_us(ts), 1000n)));
}

/** The clock of a Date in UTC as a timestamp, through unix_us_to_timestamp. */
export function datetime_to_timestamp(d: Date): bigint {
	return unix_us_to_timestamp(BigInt(d.getTime()) * 1000n);
}

/** A timestamp as a Date whose UTC clock reads it, through timestamp_to_unix_us,
 * the microseconds below a millisecond dropped toward the past. */
export function timestamp_to_datetime(ts: bigint): Date {
	return new Date(Number(floorDiv(timestamp_to_unix_us(ts), 1000n)));
}

/** The date of a Date in UTC as a date, through unix_days_to_date. */
export function date_to_date_adt(d: Date): DateADT {
	return unix_days_to_date(Math.floor(d.getTime() / 86_400_000));
}

/** A date as the Date of its midnight UTC, through date_to_unix_days. */
export function date_adt_to_date(d: DateADT): Date {
	return new Date(date_to_unix_days(d) * 86_400_000);
}

/** Parts as an interval, through interval_from_parts. */
export function timedelta_to_interval(p: IntervalParts): Ptr {
	return interval_from_parts(p.months, p.days, p.microseconds);
}

/** An interval as its parts, through interval_to_parts. */
export function interval_to_timedelta(interv: Ptr): IntervalParts {
	return withSlot(16, slot => interval_to_parts(interv, slot, slot + 4, slot + 8),
		v => ({ months: v.getInt32(0, true), days: v.getInt32(4, true), microseconds: v.getBigInt64(8, true) }));
}

/** Microseconds from midnight as a time, through time_from_parts. */
export function time_to_time_adt(microseconds: bigint): bigint {
	return time_from_parts(microseconds);
}

/** A time as its microseconds from midnight, through time_to_parts. */
export function time_adt_to_time(t: bigint): bigint {
	return withSlot(8, slot => time_to_parts(t, slot), v => v.getBigInt64(0, true));
}

/** Parts as a time with time zone, through timetz_from_parts. */
export function timetz_to_timetz_adt(p: TimetzParts): Ptr {
	return timetz_from_parts(p.microseconds, p.offsetSeconds);
}

/** A time with time zone as its parts, through timetz_to_parts. */
export function timetz_adt_to_timetz(timetz: Ptr): TimetzParts {
	return withSlot(16, slot => timetz_to_parts(timetz, slot, slot + 8),
		v => ({ microseconds: v.getBigInt64(0, true), offsetSeconds: v.getInt32(8, true) }));
}

/**
 * The C string a wrapper allocates, read and freed: what MEOS answers through
 * a `text **` beside a `bool`, which the C wrapper converts with text_to_cstring.
 * A NULL pointer is the answer MEOS did not find, so it answers null where
 * ccall's 'string' return would answer ''.
 */
export function takeString(ptr: Ptr): string | null {
	if (!ptr) return null;
	const mod = getModule();
	try {
		return mod.UTF8ToString(ptr);
	} finally {
		(mod._meos_free as (p: bigint) => void)(BigInt(ptr));
	}
}

/**
 * The `text *` of a string, for an array of texts MEOS takes: an element of it
 * crosses as a string, as a `text *` a wrapper takes alone does. The caller
 * frees it with meos_free.
 */
export function makeText(str: string): Ptr {
	const _r = callPtr('meos_text_from_cstring', ['string'], [str]);
	checkMeosError();
	return _r;
}

/**
 * The string of a `text *` of an array MEOS answers, which it frees: an element
 * of it crosses as a string, as a `text *` a wrapper answers alone does.
 */
export function takeText(ptr: Ptr): string {
	if (!ptr) throw new Error('takeText: an array of texts holds no text at this position');
	try {
		const _r = callPtr('meos_text_to_cstring', [ptrArgType()], [ptrArgVal(ptr)]);
		checkMeosError();
		return takeString(_r)!;
	} finally {
		meos_free(ptr);
	}
}

// --- Generated wrappers ---

// --- Types of their own the catalog names over a width ---

export type H3Index = bigint;
export type Quadbin = bigint;
export type S2CellId = bigint;

// === meos.h ===

export function bool_in(str: string): boolean {
	const _r = call<number>('bool_in_w', 'number', ['string'], [str]) !== 0;
	checkMeosError();
	return _r;
}

export function bool_out(b: boolean): string {
	return readString(_sizeOut => callPtr('bool_out_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(_sizeOut)]));
}

export function float8_out(num: number, maxdd: number): string {
	return readString(_sizeOut => callPtr('float8_out_w', ['number', 'number', ptrArgType()], [num, maxdd, ptrArgVal(_sizeOut)]));
}

export function date_in(str: string): DateADT {
	const _r = call<DateADT>('date_in_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function date_out(date: DateADT): string {
	return readString(_sizeOut => callPtr('date_out_w', ['number', ptrArgType()], [date, ptrArgVal(_sizeOut)]));
}

export function interval_cmp(interv1: Ptr, interv2: Ptr): number {
	const _r = call<number>('interval_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]);
	checkMeosError();
	return _r;
}

export function interval_in(str: string, typmod: number): Ptr {
	const _r = callPtr('interval_in_w', ['string', 'number'], [str, typmod]);
	checkMeosError();
	return _r;
}

export function interval_out(interv: Ptr): string {
	return readString(_sizeOut => callPtr('interval_out_w', [ptrArgType(), ptrArgType()], [ptrArgVal(interv), ptrArgVal(_sizeOut)]));
}

export function time_in(str: string, typmod: number): bigint {
	const _r = call<bigint>('time_in_w', 'bigint', ['string', 'number'], [str, typmod]);
	checkMeosError();
	return _r;
}

export function time_out(time: bigint): string {
	return readString(_sizeOut => callPtr('time_out_w', ['bigint', ptrArgType()], [time, ptrArgVal(_sizeOut)]));
}

export function timestamp_in(str: string, typmod: number): bigint {
	const _r = call<bigint>('timestamp_in_w', 'bigint', ['string', 'number'], [str, typmod]);
	checkMeosError();
	return _r;
}

export function timestamp_out(ts: bigint): string {
	return readString(_sizeOut => callPtr('timestamp_out_w', ['bigint', ptrArgType()], [ts, ptrArgVal(_sizeOut)]));
}

export function timestamptz_in(str: string, typmod: number): TimestampTz {
	const _r = call<bigint>('timestamptz_in_w', 'bigint', ['string', 'number'], [str, typmod]);
	checkMeosError();
	return _r;
}

export function timestamptz_out(tstz: TimestampTz): string {
	return readString(_sizeOut => callPtr('timestamptz_out_w', ['bigint', ptrArgType()], [tstz, ptrArgVal(_sizeOut)]));
}

export function cstring_to_text(str: string): string {
	const _p = callPtr('cstring_to_text_w', ['string'], [str]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function text_in(str: string): string {
	const _p = callPtr('text_in_w', ['string'], [str]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function text_out(txt: string): string {
	return readString(_sizeOut => callPtr('text_out_w', ['string', ptrArgType()], [txt, ptrArgVal(_sizeOut)]));
}

export function text_cmp(txt1: string, txt2: string, collid: number): number {
	const _r = call<number>('text_cmp_w', 'number', ['string', 'string', 'number'], [txt1, txt2, collid]);
	checkMeosError();
	return _r;
}

export function text_initcap(txt: string): string {
	const _p = callPtr('text_initcap_w', ['string'], [txt]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function text_lower(txt: string): string {
	const _p = callPtr('text_lower_w', ['string'], [txt]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function text_upper(txt: string): string {
	const _p = callPtr('text_upper_w', ['string'], [txt]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function textcat_text_text(txt1: string, txt2: string): string {
	const _p = callPtr('textcat_text_text_w', ['string', 'string'], [txt1, txt2]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function meos_initialize_allocator(malloc_fn: Ptr, realloc_fn: Ptr, free_fn: Ptr): void {
	call<void>('meos_initialize_allocator_w', null, [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(malloc_fn), ptrArgVal(realloc_fn), ptrArgVal(free_fn)]);
	checkMeosError();
}

export function meos_array_create(elem_size: number): Ptr {
	const _r = callPtr('meos_array_create_w', ['number'], [elem_size]);
	checkMeosError();
	return _r;
}

export function meos_array_add(array: Ptr, value: Ptr): void {
	call<void>('meos_array_add_w', null, [ptrArgType(), ptrArgType()], [ptrArgVal(array), ptrArgVal(value)]);
	checkMeosError();
}

export function meos_array_get(array: Ptr, n: number): Ptr {
	const _r = callPtr('meos_array_get_w', [ptrArgType(), 'number'], [ptrArgVal(array), n]);
	checkMeosError();
	return _r;
}

export function meos_array_count(array: Ptr): number {
	const _r = call<number>('meos_array_count_w', 'number', [ptrArgType()], [ptrArgVal(array)]);
	checkMeosError();
	return _r;
}

export function meos_array_reset(array: Ptr): void {
	call<void>('meos_array_reset_w', null, [ptrArgType()], [ptrArgVal(array)]);
	checkMeosError();
}

export function meos_array_reset_free(array: Ptr): void {
	call<void>('meos_array_reset_free_w', null, [ptrArgType()], [ptrArgVal(array)]);
	checkMeosError();
}

export function meos_array_destroy(array: Ptr): void {
	call<void>('meos_array_destroy_w', null, [ptrArgType()], [ptrArgVal(array)]);
	checkMeosError();
}

export function meos_array_destroy_free(array: Ptr): void {
	call<void>('meos_array_destroy_free_w', null, [ptrArgType()], [ptrArgVal(array)]);
	checkMeosError();
}

export function meos_errno(): number {
	const _r = call<number>('meos_errno_w', 'number', [], []);
	checkMeosError();
	return _r;
}

export function meos_errno_set(err: number): number {
	const _r = call<number>('meos_errno_set_w', 'number', ['number'], [err]);
	checkMeosError();
	return _r;
}

export function meos_errno_restore(err: number): number {
	const _r = call<number>('meos_errno_restore_w', 'number', ['number'], [err]);
	checkMeosError();
	return _r;
}

export function meos_errno_reset(): number {
	const _r = call<number>('meos_errno_reset_w', 'number', [], []);
	checkMeosError();
	return _r;
}

export function meos_initialize_noexit_error_handler(): void {
	call<void>('meos_initialize_noexit_error_handler_w', null, [], []);
	checkMeosError();
}

export function meos_initialize_interrupt_handler(handler: Ptr): void {
	call<void>('meos_initialize_interrupt_handler_w', null, [ptrArgType()], [ptrArgVal(handler)]);
	checkMeosError();
}

export function indexsearchop_name(op: number): string {
	const _r = call<string>('indexsearchop_name_w', 'string', ['number'], [op]);
	checkMeosError();
	return _r;
}

export function indexsearchop_from_string(str: string): number {
	const _r = call<number>('indexsearchop_from_string_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function index_result_create(): Ptr {
	const _r = callPtr('index_result_create_w', [], []);
	checkMeosError();
	return _r;
}

export function index_result_id(result: Ptr, n: number, id: Ptr): boolean {
	const _r = call<number>('index_result_id_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(result), n, ptrArgVal(id)]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_create_intspan(): Ptr {
	const _r = callPtr('rtree_create_intspan_w', [], []);
	checkMeosError();
	return _r;
}

export function rtree_create_bigintspan(): Ptr {
	const _r = callPtr('rtree_create_bigintspan_w', [], []);
	checkMeosError();
	return _r;
}

export function rtree_create_floatspan(): Ptr {
	const _r = callPtr('rtree_create_floatspan_w', [], []);
	checkMeosError();
	return _r;
}

export function rtree_create_datespan(): Ptr {
	const _r = callPtr('rtree_create_datespan_w', [], []);
	checkMeosError();
	return _r;
}

export function rtree_create_tstzspan(): Ptr {
	const _r = callPtr('rtree_create_tstzspan_w', [], []);
	checkMeosError();
	return _r;
}

export function rtree_create_tbox(): Ptr {
	const _r = callPtr('rtree_create_tbox_w', [], []);
	checkMeosError();
	return _r;
}

export function rtree_create_stbox(): Ptr {
	const _r = callPtr('rtree_create_stbox_w', [], []);
	checkMeosError();
	return _r;
}

export function rtree_free(rtree: Ptr): void {
	call<void>('rtree_free_w', null, [ptrArgType()], [ptrArgVal(rtree)]);
	checkMeosError();
}

export function rtree_num_entries(rtree: Ptr): number {
	const _r = call<number>('rtree_num_entries_w', 'number', [ptrArgType()], [ptrArgVal(rtree)]);
	checkMeosError();
	return _r;
}

export function rtree_mem_size(rtree: Ptr): bigint {
	const _r = call<bigint>('rtree_mem_size_w', 'bigint', [ptrArgType()], [ptrArgVal(rtree)]);
	checkMeosError();
	return _r;
}

export function rtree_height(rtree: Ptr): number {
	const _r = call<number>('rtree_height_w', 'number', [ptrArgType()], [ptrArgVal(rtree)]);
	checkMeosError();
	return _r;
}

export function rtree_insert_temporal(rtree: Ptr, temp: Ptr, id: bigint): boolean {
	const _r = call<number>('rtree_insert_temporal_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(rtree), ptrArgVal(temp), id]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_insert_temporal_split(rtree: Ptr, temp: Ptr, id: bigint, maxboxes: number): boolean {
	const _r = call<number>('rtree_insert_temporal_split_w', 'number', [ptrArgType(), ptrArgType(), 'bigint', 'number'], [ptrArgVal(rtree), ptrArgVal(temp), id, maxboxes]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_join(rtree1: Ptr, rtree2: Ptr, op: number, result: Ptr): number {
	const _r = call<number>('rtree_join_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rtree1), ptrArgVal(rtree2), op, ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function rtree_search_temporal(rtree: Ptr, op: number, temp: Ptr, result: Ptr): number {
	const _r = call<number>('rtree_search_temporal_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(rtree), op, ptrArgVal(temp), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function rtree_search_temporal_dedup(rtree: Ptr, op: number, temp: Ptr, maxboxes: number, result: Ptr): number {
	const _r = call<number>('rtree_search_temporal_dedup_w', 'number', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rtree), op, ptrArgVal(temp), maxboxes, ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function rtree_nn_cursor_next(cursor: Ptr, id_out: Ptr, dist_out: Ptr): boolean {
	const _r = call<number>('rtree_nn_cursor_next_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(cursor), ptrArgVal(id_out), ptrArgVal(dist_out)]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_nn_cursor_close(cursor: Ptr): void {
	call<void>('rtree_nn_cursor_close_w', null, [ptrArgType()], [ptrArgVal(cursor)]);
	checkMeosError();
}

export function rtree_insert_span(rtree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('rtree_insert_span_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(rtree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_load_span(rtree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('rtree_load_span_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(rtree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_search_span(rtree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('rtree_search_span_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(rtree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function rtree_nn_cursor_open_span(rtree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('rtree_nn_cursor_open_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rtree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function rtree_insert_tbox(rtree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('rtree_insert_tbox_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(rtree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_load_tbox(rtree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('rtree_load_tbox_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(rtree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_search_tbox(rtree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('rtree_search_tbox_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(rtree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function rtree_nn_cursor_open_tbox(rtree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('rtree_nn_cursor_open_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rtree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function rtree_insert_stbox(rtree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('rtree_insert_stbox_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(rtree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_load_stbox(rtree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('rtree_load_stbox_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(rtree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_search_stbox(rtree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('rtree_search_stbox_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(rtree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function rtree_nn_cursor_open_stbox(rtree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('rtree_nn_cursor_open_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rtree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function sptreekind_name(kind: number): string {
	const _r = call<string>('sptreekind_name_w', 'string', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptreekind_from_string(str: string): number {
	const _r = call<number>('sptreekind_from_string_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function sptree_create_intspan(kind: number): Ptr {
	const _r = callPtr('sptree_create_intspan_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptree_create_bigintspan(kind: number): Ptr {
	const _r = callPtr('sptree_create_bigintspan_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptree_create_floatspan(kind: number): Ptr {
	const _r = callPtr('sptree_create_floatspan_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptree_create_datespan(kind: number): Ptr {
	const _r = callPtr('sptree_create_datespan_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptree_create_tstzspan(kind: number): Ptr {
	const _r = callPtr('sptree_create_tstzspan_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptree_create_tbox(kind: number): Ptr {
	const _r = callPtr('sptree_create_tbox_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptree_create_stbox(kind: number): Ptr {
	const _r = callPtr('sptree_create_stbox_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function sptree_free(sptree: Ptr): void {
	call<void>('sptree_free_w', null, [ptrArgType()], [ptrArgVal(sptree)]);
	checkMeosError();
}

export function sptree_num_entries(sptree: Ptr): number {
	const _r = call<number>('sptree_num_entries_w', 'number', [ptrArgType()], [ptrArgVal(sptree)]);
	checkMeosError();
	return _r;
}

export function sptree_mem_size(sptree: Ptr): bigint {
	const _r = call<bigint>('sptree_mem_size_w', 'bigint', [ptrArgType()], [ptrArgVal(sptree)]);
	checkMeosError();
	return _r;
}

export function sptree_height(sptree: Ptr): number {
	const _r = call<number>('sptree_height_w', 'number', [ptrArgType()], [ptrArgVal(sptree)]);
	checkMeosError();
	return _r;
}

export function sptree_insert_temporal(sptree: Ptr, temp: Ptr, id: bigint): boolean {
	const _r = call<number>('sptree_insert_temporal_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(sptree), ptrArgVal(temp), id]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_insert_temporal_split(sptree: Ptr, temp: Ptr, id: bigint, maxboxes: number): boolean {
	const _r = call<number>('sptree_insert_temporal_split_w', 'number', [ptrArgType(), ptrArgType(), 'bigint', 'number'], [ptrArgVal(sptree), ptrArgVal(temp), id, maxboxes]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_join(sptree1: Ptr, sptree2: Ptr, op: number, result: Ptr): number {
	const _r = call<number>('sptree_join_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(sptree1), ptrArgVal(sptree2), op, ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function sptree_search_temporal(sptree: Ptr, op: number, temp: Ptr, result: Ptr): number {
	const _r = call<number>('sptree_search_temporal_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(sptree), op, ptrArgVal(temp), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function sptree_search_temporal_dedup(sptree: Ptr, op: number, temp: Ptr, maxboxes: number, result: Ptr): number {
	const _r = call<number>('sptree_search_temporal_dedup_w', 'number', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(sptree), op, ptrArgVal(temp), maxboxes, ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function sptree_nn_cursor_next(cursor: Ptr, id_out: Ptr, dist_out: Ptr): boolean {
	const _r = call<number>('sptree_nn_cursor_next_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(cursor), ptrArgVal(id_out), ptrArgVal(dist_out)]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_nn_cursor_close(cursor: Ptr): void {
	call<void>('sptree_nn_cursor_close_w', null, [ptrArgType()], [ptrArgVal(cursor)]);
	checkMeosError();
}

export function sptree_insert_span(sptree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('sptree_insert_span_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(sptree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_load_span(sptree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('sptree_load_span_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(sptree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_search_span(sptree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('sptree_search_span_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(sptree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function sptree_nn_cursor_open_span(sptree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('sptree_nn_cursor_open_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(sptree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function sptree_insert_tbox(sptree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('sptree_insert_tbox_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(sptree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_load_tbox(sptree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('sptree_load_tbox_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(sptree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_search_tbox(sptree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('sptree_search_tbox_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(sptree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function sptree_nn_cursor_open_tbox(sptree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('sptree_nn_cursor_open_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(sptree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function sptree_insert_stbox(sptree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('sptree_insert_stbox_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(sptree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_load_stbox(sptree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('sptree_load_stbox_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(sptree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_search_stbox(sptree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('sptree_search_stbox_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(sptree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function sptree_nn_cursor_open_stbox(sptree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('sptree_nn_cursor_open_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(sptree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function meos_initialize_collation(): void {
	call<void>('meos_initialize_collation_w', null, [], []);
	checkMeosError();
}

export function meos_finalize_collation(): void {
	call<void>('meos_finalize_collation_w', null, [], []);
	checkMeosError();
}

export function meos_finalize_relate(): void {
	call<void>('meos_finalize_relate_w', null, [], []);
	checkMeosError();
}

export function meos_set_datestyle(newval: string, extra: Ptr): boolean {
	const _r = call<number>('meos_set_datestyle_w', 'number', ['string', ptrArgType()], [newval, ptrArgVal(extra)]) !== 0;
	checkMeosError();
	return _r;
}

export function meos_set_intervalstyle(newval: string, extra: number): boolean {
	const _r = call<number>('meos_set_intervalstyle_w', 'number', ['string', 'number'], [newval, extra]) !== 0;
	checkMeosError();
	return _r;
}

export function meos_get_datestyle(): string {
	return readString(_sizeOut => callPtr('meos_get_datestyle_w', [ptrArgType()], [ptrArgVal(_sizeOut)]));
}

export function meos_get_intervalstyle(): string {
	return readString(_sizeOut => callPtr('meos_get_intervalstyle_w', [ptrArgType()], [ptrArgVal(_sizeOut)]));
}

export function meos_set_spatial_ref_sys_csv(path: string): void {
	call<void>('meos_set_spatial_ref_sys_csv_w', null, ['string'], [path]);
	checkMeosError();
}

export function meos_set_ways_csv(path: string): void {
	call<void>('meos_set_ways_csv_w', null, ['string'], [path]);
	checkMeosError();
}

export function meos_version(): string {
	return readString(_sizeOut => callPtr('meos_version_w', [ptrArgType()], [ptrArgVal(_sizeOut)]));
}

export function meos_full_version(): string {
	return readString(_sizeOut => callPtr('meos_full_version_w', [ptrArgType()], [ptrArgVal(_sizeOut)]));
}

export function bigintset_in(str: string): Ptr {
	const _r = callPtr('bigintset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function bigintspan_expand(s: Ptr, value: bigint): Ptr {
	const _r = callPtr('bigintspan_expand_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), value]);
	checkMeosError();
	return _r;
}

export function bigintspan_in(str: string): Ptr {
	const _r = callPtr('bigintspan_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function bigintspanset_in(str: string): Ptr {
	const _r = callPtr('bigintspanset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function dateset_in(str: string): Ptr {
	const _r = callPtr('dateset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function datespan_in(str: string): Ptr {
	const _r = callPtr('datespan_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function datespanset_in(str: string): Ptr {
	const _r = callPtr('datespanset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function floatset_in(str: string): Ptr {
	const _r = callPtr('floatset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function floatspan_expand(s: Ptr, value: number): Ptr {
	const _r = callPtr('floatspan_expand_w', [ptrArgType(), 'number'], [ptrArgVal(s), value]);
	checkMeosError();
	return _r;
}

export function floatspan_in(str: string): Ptr {
	const _r = callPtr('floatspan_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function floatspanset_in(str: string): Ptr {
	const _r = callPtr('floatspanset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function intset_in(str: string): Ptr {
	const _r = callPtr('intset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function intspan_expand(s: Ptr, value: number): Ptr {
	const _r = callPtr('intspan_expand_w', [ptrArgType(), 'number'], [ptrArgVal(s), value]);
	checkMeosError();
	return _r;
}

export function intspan_in(str: string): Ptr {
	const _r = callPtr('intspan_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function intspanset_in(str: string): Ptr {
	const _r = callPtr('intspanset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function set_as_hexwkb(s: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('set_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), variant, ptrArgVal(_sizeOut)]));
}

export function set_as_wkb(s: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('set_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function set_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('set_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function set_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('set_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function set_out(s: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('set_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), maxdd, ptrArgVal(_sizeOut)]));
}

export function span_as_hexwkb(s: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('span_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), variant, ptrArgVal(_sizeOut)]));
}

export function span_as_wkb(s: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('span_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function span_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('span_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function span_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('span_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function span_out(s: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('span_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), maxdd, ptrArgVal(_sizeOut)]));
}

export function spanset_as_hexwkb(ss: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('spanset_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), variant, ptrArgVal(_sizeOut)]));
}

export function spanset_as_wkb(ss: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('spanset_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function spanset_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('spanset_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function spanset_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('spanset_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function spanset_out(ss: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('spanset_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), maxdd, ptrArgVal(_sizeOut)]));
}

export function textset_in(str: string): Ptr {
	const _r = callPtr('textset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tstzset_in(str: string): Ptr {
	const _r = callPtr('tstzset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tstzspan_in(str: string): Ptr {
	const _r = callPtr('tstzspan_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tstzspanset_in(str: string): Ptr {
	const _r = callPtr('tstzspanset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function bigintset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('bigintset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function bigintspan_make(lower: bigint, upper: bigint, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('bigintspan_make_w', ['bigint', 'bigint', 'number', 'number'], [lower, upper, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function dateset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('dateset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function datespan_make(lower: DateADT, upper: DateADT, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('datespan_make_w', ['number', 'number', 'number', 'number'], [lower, upper, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function floatset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('floatset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function floatspan_make(lower: number, upper: number, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('floatspan_make_w', ['number', 'number', 'number', 'number'], [lower, upper, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function intset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('intset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function intspan_make(lower: number, upper: number, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('intspan_make_w', ['number', 'number', 'number', 'number'], [lower, upper, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function set_copy(s: Ptr): Ptr {
	const _r = callPtr('set_copy_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function span_copy(s: Ptr): Ptr {
	const _r = callPtr('span_copy_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function spanset_copy(ss: Ptr): Ptr {
	const _r = callPtr('spanset_copy_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spanset_make(spans: Ptr, count: number): Ptr {
	const _r = callPtr('spanset_make_w', [ptrArgType(), 'number'], [ptrArgVal(spans), count]);
	checkMeosError();
	return _r;
}

export function textset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('textset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function tstzset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('tstzset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function tstzspan_make(lower: TimestampTz, upper: TimestampTz, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('tstzspan_make_w', ['bigint', 'bigint', 'number', 'number'], [lower, upper, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function bigint_to_set(i: bigint): Ptr {
	const _r = callPtr('bigint_to_set_w', ['bigint'], [i]);
	checkMeosError();
	return _r;
}

export function bigint_to_span(i: bigint): Ptr {
	const _r = callPtr('bigint_to_span_w', ['bigint'], [i]);
	checkMeosError();
	return _r;
}

export function bigint_to_spanset(i: bigint): Ptr {
	const _r = callPtr('bigint_to_spanset_w', ['bigint'], [i]);
	checkMeosError();
	return _r;
}

export function date_to_set(d: DateADT): Ptr {
	const _r = callPtr('date_to_set_w', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function date_to_span(d: DateADT): Ptr {
	const _r = callPtr('date_to_span_w', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function date_to_spanset(d: DateADT): Ptr {
	const _r = callPtr('date_to_spanset_w', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function date_to_unix_days(d: DateADT): number {
	const _r = call<number>('date_to_unix_days_w', 'number', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function dateset_origins(s: Ptr, zone: string): Ptr {
	const _r = callPtr('dateset_origins_w', [ptrArgType(), 'string'], [ptrArgVal(s), zone]);
	checkMeosError();
	return _r;
}

export function dateset_origins_interval(s: Ptr, zone: string, local: Ptr): Ptr {
	const _r = callPtr('dateset_origins_interval_w', [ptrArgType(), 'string', ptrArgType()], [ptrArgVal(s), zone, ptrArgVal(local)]);
	checkMeosError();
	return _r;
}

export function dateset_to_tstzset(s: Ptr): Ptr {
	const _r = callPtr('dateset_to_tstzset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function datespan_to_tstzspan(s: Ptr): Ptr {
	const _r = callPtr('datespan_to_tstzspan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function datespan_weekdays(s: Ptr, weekdays: number): Ptr {
	const _r = callPtr('datespan_weekdays_w', [ptrArgType(), 'number'], [ptrArgVal(s), weekdays]);
	checkMeosError();
	return _r;
}

export function datespanset_to_tstzspanset(ss: Ptr): Ptr {
	const _r = callPtr('datespanset_to_tstzspanset_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function float_to_set(d: number): Ptr {
	const _r = callPtr('float_to_set_w', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function float_to_span(d: number): Ptr {
	const _r = callPtr('float_to_span_w', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function float_to_spanset(d: number): Ptr {
	const _r = callPtr('float_to_spanset_w', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function floatset_to_intset(s: Ptr): Ptr {
	const _r = callPtr('floatset_to_intset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspan_to_intspan(s: Ptr): Ptr {
	const _r = callPtr('floatspan_to_intspan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspan_to_bigintspan(s: Ptr): Ptr {
	const _r = callPtr('floatspan_to_bigintspan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspanset_to_intspanset(ss: Ptr): Ptr {
	const _r = callPtr('floatspanset_to_intspanset_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function int_to_set(i: number): Ptr {
	const _r = callPtr('int_to_set_w', ['number'], [i]);
	checkMeosError();
	return _r;
}

export function int_to_span(i: number): Ptr {
	const _r = callPtr('int_to_span_w', ['number'], [i]);
	checkMeosError();
	return _r;
}

export function int_to_spanset(i: number): Ptr {
	const _r = callPtr('int_to_spanset_w', ['number'], [i]);
	checkMeosError();
	return _r;
}

export function intset_to_floatset(s: Ptr): Ptr {
	const _r = callPtr('intset_to_floatset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intspan_to_floatspan(s: Ptr): Ptr {
	const _r = callPtr('intspan_to_floatspan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intspan_to_bigintspan(s: Ptr): Ptr {
	const _r = callPtr('intspan_to_bigintspan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigintspan_to_intspan(s: Ptr): Ptr {
	const _r = callPtr('bigintspan_to_intspan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigintspan_to_floatspan(s: Ptr): Ptr {
	const _r = callPtr('bigintspan_to_floatspan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intspanset_to_floatspanset(ss: Ptr): Ptr {
	const _r = callPtr('intspanset_to_floatspanset_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function interval_from_parts(months: number, days: number, us: bigint): Ptr {
	const _r = callPtr('interval_from_parts_w', ['number', 'number', 'bigint'], [months, days, us]);
	checkMeosError();
	return _r;
}

export function interval_to_parts(interv: Ptr, months: Ptr, days: Ptr, us: Ptr): boolean {
	const _r = call<number>('interval_to_parts_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(interv), ptrArgVal(months), ptrArgVal(days), ptrArgVal(us)]) !== 0;
	checkMeosError();
	return _r;
}

export function set_to_span(s: Ptr): Ptr {
	const _r = callPtr('set_to_span_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function set_to_spanset(s: Ptr): Ptr {
	const _r = callPtr('set_to_spanset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function span_to_spanset(s: Ptr): Ptr {
	const _r = callPtr('span_to_spanset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function text_to_set(txt: string): Ptr {
	const _r = callPtr('text_to_set_w', ['string'], [txt]);
	checkMeosError();
	return _r;
}

export function timestamp_to_unix_us(ts: bigint): bigint {
	const _r = call<bigint>('timestamp_to_unix_us_w', 'bigint', ['bigint'], [ts]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_set(t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_to_set_w', ['bigint'], [t]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_span(t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_to_span_w', ['bigint'], [t]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_spanset(t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_to_spanset_w', ['bigint'], [t]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_unix_ms(t: TimestampTz): bigint {
	const _r = call<bigint>('timestamptz_to_unix_ms_w', 'bigint', ['bigint'], [t]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_unix_us(t: TimestampTz): bigint {
	const _r = call<bigint>('timestamptz_to_unix_us_w', 'bigint', ['bigint'], [t]);
	checkMeosError();
	return _r;
}

export function tstzset_to_dateset(s: Ptr): Ptr {
	const _r = callPtr('tstzset_to_dateset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspan_to_datespan(s: Ptr): Ptr {
	const _r = callPtr('tstzspan_to_datespan_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_to_datespanset(ss: Ptr): Ptr {
	const _r = callPtr('tstzspanset_to_datespanset_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function unix_days_to_date(days: number): DateADT {
	const _r = call<DateADT>('unix_days_to_date_w', 'number', ['number'], [days]);
	checkMeosError();
	return _r;
}

export function unix_ms_to_timestamptz(ms: bigint): TimestampTz {
	const _r = call<bigint>('unix_ms_to_timestamptz_w', 'bigint', ['bigint'], [ms]);
	checkMeosError();
	return _r;
}

export function unix_us_to_timestamp(us: bigint): bigint {
	const _r = call<bigint>('unix_us_to_timestamp_w', 'bigint', ['bigint'], [us]);
	checkMeosError();
	return _r;
}

export function unix_us_to_timestamptz(us: bigint): TimestampTz {
	const _r = call<bigint>('unix_us_to_timestamptz_w', 'bigint', ['bigint'], [us]);
	checkMeosError();
	return _r;
}

export function bigintset_end_value(s: Ptr): bigint {
	const _r = call<bigint>('bigintset_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigintset_start_value(s: Ptr): bigint {
	const _r = call<bigint>('bigintset_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigintset_value_n(s: Ptr, n: number): bigint | null {
	return readAnswer(_out => call<number>('bigintset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function bigintset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('bigintset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function bigintspan_lower(s: Ptr): bigint {
	const _r = call<bigint>('bigintspan_lower_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigintspan_upper(s: Ptr): bigint {
	const _r = call<bigint>('bigintspan_upper_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigintspan_width(s: Ptr): bigint {
	const _r = call<bigint>('bigintspan_width_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigintspanset_lower(ss: Ptr): bigint {
	const _r = call<bigint>('bigintspanset_lower_w', 'bigint', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function bigintspanset_upper(ss: Ptr): bigint {
	const _r = call<bigint>('bigintspanset_upper_w', 'bigint', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function bigintspanset_width(ss: Ptr, boundspan: boolean): bigint {
	const _r = call<bigint>('bigintspanset_width_w', 'bigint', [ptrArgType(), 'number'], [ptrArgVal(ss), boundspan ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function dateset_end_value(s: Ptr): DateADT {
	const _r = call<DateADT>('dateset_end_value_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function dateset_start_value(s: Ptr): DateADT {
	const _r = call<DateADT>('dateset_start_value_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function dateset_value_n(s: Ptr, n: number): DateADT | null {
	return readAnswer(_out => call<number>('dateset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getInt32(0, true));
}

export function dateset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('dateset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function datespan_duration(s: Ptr): Ptr {
	const _r = callPtr('datespan_duration_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function datespan_lower(s: Ptr): DateADT {
	const _r = call<DateADT>('datespan_lower_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function datespan_upper(s: Ptr): DateADT {
	const _r = call<DateADT>('datespan_upper_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function datespanset_date_n(ss: Ptr, n: number): DateADT | null {
	return readAnswer(_out => call<number>('datespanset_date_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), n, ptrArgVal(_out)]), _v => _v.getInt32(0, true));
}

export function datespanset_dates(ss: Ptr): Ptr {
	const _r = callPtr('datespanset_dates_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function datespanset_duration(ss: Ptr, boundspan: boolean): Ptr {
	const _r = callPtr('datespanset_duration_w', [ptrArgType(), 'number'], [ptrArgVal(ss), boundspan ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function datespanset_end_date(ss: Ptr): DateADT {
	const _r = call<DateADT>('datespanset_end_date_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function datespanset_lower(ss: Ptr): DateADT {
	const _r = call<DateADT>('datespanset_lower_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function datespanset_num_dates(ss: Ptr): number {
	const _r = call<number>('datespanset_num_dates_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function datespanset_start_date(ss: Ptr): DateADT {
	const _r = call<DateADT>('datespanset_start_date_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function datespanset_upper(ss: Ptr): DateADT {
	const _r = call<DateADT>('datespanset_upper_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function floatset_end_value(s: Ptr): number {
	const _r = call<number>('floatset_end_value_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatset_start_value(s: Ptr): number {
	const _r = call<number>('floatset_start_value_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatset_value_n(s: Ptr, n: number): number | null {
	return readAnswer(_out => call<number>('floatset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function floatset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('floatset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function floatspan_lower(s: Ptr): number {
	const _r = call<number>('floatspan_lower_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspan_upper(s: Ptr): number {
	const _r = call<number>('floatspan_upper_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspan_width(s: Ptr): number {
	const _r = call<number>('floatspan_width_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspanset_lower(ss: Ptr): number {
	const _r = call<number>('floatspanset_lower_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function floatspanset_upper(ss: Ptr): number {
	const _r = call<number>('floatspanset_upper_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function floatspanset_width(ss: Ptr, boundspan: boolean): number {
	const _r = call<number>('floatspanset_width_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), boundspan ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function intset_end_value(s: Ptr): number {
	const _r = call<number>('intset_end_value_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intset_start_value(s: Ptr): number {
	const _r = call<number>('intset_start_value_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intset_value_n(s: Ptr, n: number): number | null {
	return readAnswer(_out => call<number>('intset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getInt32(0, true));
}

export function intset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('intset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function intspan_lower(s: Ptr): number {
	const _r = call<number>('intspan_lower_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intspan_upper(s: Ptr): number {
	const _r = call<number>('intspan_upper_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intspan_width(s: Ptr): number {
	const _r = call<number>('intspan_width_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intspanset_lower(ss: Ptr): number {
	const _r = call<number>('intspanset_lower_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intspanset_upper(ss: Ptr): number {
	const _r = call<number>('intspanset_upper_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intspanset_width(ss: Ptr, boundspan: boolean): number {
	const _r = call<number>('intspanset_width_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), boundspan ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function set_hash(s: Ptr): number {
	const _r = (call<number>('set_hash_w', 'number', [ptrArgType()], [ptrArgVal(s)])) >>> 0;
	checkMeosError();
	return _r;
}

export function set_hash_extended(s: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('set_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(s), seed]));
	checkMeosError();
	return _r;
}

export function set_mem_size(s: Ptr): number {
	const _r = call<number>('set_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function set_num_values(s: Ptr): number {
	const _r = call<number>('set_num_values_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function span_hash(s: Ptr): number {
	const _r = (call<number>('span_hash_w', 'number', [ptrArgType()], [ptrArgVal(s)])) >>> 0;
	checkMeosError();
	return _r;
}

export function span_hash_extended(s: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('span_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(s), seed]));
	checkMeosError();
	return _r;
}

export function span_lower_inc(s: Ptr): boolean {
	const _r = call<number>('span_lower_inc_w', 'number', [ptrArgType()], [ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function span_upper_inc(s: Ptr): boolean {
	const _r = call<number>('span_upper_inc_w', 'number', [ptrArgType()], [ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_end_span(ss: Ptr): Ptr {
	const _r = callPtr('spanset_end_span_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spanset_hash(ss: Ptr): number {
	const _r = (call<number>('spanset_hash_w', 'number', [ptrArgType()], [ptrArgVal(ss)])) >>> 0;
	checkMeosError();
	return _r;
}

export function spanset_hash_extended(ss: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('spanset_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(ss), seed]));
	checkMeosError();
	return _r;
}

export function spanset_lower_inc(ss: Ptr): boolean {
	const _r = call<number>('spanset_lower_inc_w', 'number', [ptrArgType()], [ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_mem_size(ss: Ptr): number {
	const _r = call<number>('spanset_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spanset_num_spans(ss: Ptr): number {
	const _r = call<number>('spanset_num_spans_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spanset_span(ss: Ptr): Ptr {
	const _r = callPtr('spanset_span_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spanset_span_n(ss: Ptr, i: number): Ptr {
	const _r = callPtr('spanset_span_n_w', [ptrArgType(), 'number'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function spanset_spanarr(ss: Ptr, count: Ptr): Ptr {
	const _r = callPtr('spanset_spanarr_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function spanset_start_span(ss: Ptr): Ptr {
	const _r = callPtr('spanset_start_span_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spanset_upper_inc(ss: Ptr): boolean {
	const _r = call<number>('spanset_upper_inc_w', 'number', [ptrArgType()], [ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function textset_end_value(s: Ptr): string {
	const _p = callPtr('textset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function textset_start_value(s: Ptr): string {
	const _p = callPtr('textset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function textset_value_n(s: Ptr, n: number): string | null {
	return readAnswer(_out => call<number>('textset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => takeString(Number(_v.getBigUint64(0, true))));
}

export function textset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('textset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tstzset_end_value(s: Ptr): TimestampTz {
	const _r = call<bigint>('tstzset_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzset_start_value(s: Ptr): TimestampTz {
	const _r = call<bigint>('tstzset_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzset_value_n(s: Ptr, n: number): TimestampTz | null {
	return readAnswer(_out => call<number>('tstzset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tstzset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tstzset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tstzspan_duration(s: Ptr): Ptr {
	const _r = callPtr('tstzspan_duration_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspan_lower(s: Ptr): TimestampTz {
	const _r = call<bigint>('tstzspan_lower_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspan_upper(s: Ptr): TimestampTz {
	const _r = call<bigint>('tstzspan_upper_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_duration(ss: Ptr, boundspan: boolean): Ptr {
	const _r = callPtr('tstzspanset_duration_w', [ptrArgType(), 'number'], [ptrArgVal(ss), boundspan ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tstzspanset_end_timestamptz(ss: Ptr): TimestampTz {
	const _r = call<bigint>('tstzspanset_end_timestamptz_w', 'bigint', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_lower(ss: Ptr): TimestampTz {
	const _r = call<bigint>('tstzspanset_lower_w', 'bigint', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_num_timestamps(ss: Ptr): number {
	const _r = call<number>('tstzspanset_num_timestamps_w', 'number', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_start_timestamptz(ss: Ptr): TimestampTz {
	const _r = call<bigint>('tstzspanset_start_timestamptz_w', 'bigint', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_timestamps(ss: Ptr): Ptr {
	const _r = callPtr('tstzspanset_timestamps_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_timestamptz_n(ss: Ptr, n: number): TimestampTz | null {
	return readAnswer(_out => call<number>('tstzspanset_timestamptz_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), n, ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tstzspanset_upper(ss: Ptr): TimestampTz {
	const _r = call<bigint>('tstzspanset_upper_w', 'bigint', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function bigintset_scale(s: Ptr, width: bigint): Ptr {
	const _r = callPtr('bigintset_scale_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function bigintset_shift_scale(s: Ptr, shift: bigint, width: bigint): Ptr {
	const _r = callPtr('bigintset_shift_scale_w', [ptrArgType(), 'bigint', 'bigint'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function bigintset_shift(s: Ptr, shift: bigint): Ptr {
	const _r = callPtr('bigintset_shift_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function bigintspan_scale(s: Ptr, width: bigint): Ptr {
	const _r = callPtr('bigintspan_scale_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function bigintspan_shift_scale(s: Ptr, shift: bigint, width: bigint): Ptr {
	const _r = callPtr('bigintspan_shift_scale_w', [ptrArgType(), 'bigint', 'bigint'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function bigintspan_shift(s: Ptr, shift: bigint): Ptr {
	const _r = callPtr('bigintspan_shift_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function bigintspanset_scale(ss: Ptr, width: bigint): Ptr {
	const _r = callPtr('bigintspanset_scale_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), width]);
	checkMeosError();
	return _r;
}

export function bigintspanset_shift_scale(ss: Ptr, shift: bigint, width: bigint): Ptr {
	const _r = callPtr('bigintspanset_shift_scale_w', [ptrArgType(), 'bigint', 'bigint'], [ptrArgVal(ss), shift, width]);
	checkMeosError();
	return _r;
}

export function bigintspanset_shift(ss: Ptr, shift: bigint): Ptr {
	const _r = callPtr('bigintspanset_shift_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), shift]);
	checkMeosError();
	return _r;
}

export function dateset_scale(s: Ptr, width: number): Ptr {
	const _r = callPtr('dateset_scale_w', [ptrArgType(), 'number'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function dateset_shift_scale(s: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('dateset_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function dateset_shift(s: Ptr, shift: number): Ptr {
	const _r = callPtr('dateset_shift_w', [ptrArgType(), 'number'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function datespan_scale(s: Ptr, width: number): Ptr {
	const _r = callPtr('datespan_scale_w', [ptrArgType(), 'number'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function datespan_shift_scale(s: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('datespan_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function datespan_shift(s: Ptr, shift: number): Ptr {
	const _r = callPtr('datespan_shift_w', [ptrArgType(), 'number'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function datespanset_scale(ss: Ptr, width: number): Ptr {
	const _r = callPtr('datespanset_scale_w', [ptrArgType(), 'number'], [ptrArgVal(ss), width]);
	checkMeosError();
	return _r;
}

export function datespanset_shift_scale(ss: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('datespanset_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(ss), shift, width]);
	checkMeosError();
	return _r;
}

export function datespanset_shift(ss: Ptr, shift: number): Ptr {
	const _r = callPtr('datespanset_shift_w', [ptrArgType(), 'number'], [ptrArgVal(ss), shift]);
	checkMeosError();
	return _r;
}

export function floatset_ceil(s: Ptr): Ptr {
	const _r = callPtr('floatset_ceil_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatset_degrees(s: Ptr, normalize: boolean): Ptr {
	const _r = callPtr('floatset_degrees_w', [ptrArgType(), 'number'], [ptrArgVal(s), normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function floatset_floor(s: Ptr): Ptr {
	const _r = callPtr('floatset_floor_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatset_radians(s: Ptr): Ptr {
	const _r = callPtr('floatset_radians_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatset_scale(s: Ptr, width: number): Ptr {
	const _r = callPtr('floatset_scale_w', [ptrArgType(), 'number'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function floatset_shift_scale(s: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('floatset_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function floatset_shift(s: Ptr, shift: number): Ptr {
	const _r = callPtr('floatset_shift_w', [ptrArgType(), 'number'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function floatspan_ceil(s: Ptr): Ptr {
	const _r = callPtr('floatspan_ceil_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspan_degrees(s: Ptr, normalize: boolean): Ptr {
	const _r = callPtr('floatspan_degrees_w', [ptrArgType(), 'number'], [ptrArgVal(s), normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function floatspan_floor(s: Ptr): Ptr {
	const _r = callPtr('floatspan_floor_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspan_radians(s: Ptr): Ptr {
	const _r = callPtr('floatspan_radians_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function floatspan_round(s: Ptr, maxdd: number): Ptr {
	const _r = callPtr('floatspan_round_w', [ptrArgType(), 'number'], [ptrArgVal(s), maxdd]);
	checkMeosError();
	return _r;
}

export function floatspan_scale(s: Ptr, width: number): Ptr {
	const _r = callPtr('floatspan_scale_w', [ptrArgType(), 'number'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function floatspan_shift_scale(s: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('floatspan_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function floatspan_shift(s: Ptr, shift: number): Ptr {
	const _r = callPtr('floatspan_shift_w', [ptrArgType(), 'number'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function floatspanset_ceil(ss: Ptr): Ptr {
	const _r = callPtr('floatspanset_ceil_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function floatspanset_floor(ss: Ptr): Ptr {
	const _r = callPtr('floatspanset_floor_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function floatspanset_degrees(ss: Ptr, normalize: boolean): Ptr {
	const _r = callPtr('floatspanset_degrees_w', [ptrArgType(), 'number'], [ptrArgVal(ss), normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function floatspanset_radians(ss: Ptr): Ptr {
	const _r = callPtr('floatspanset_radians_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function floatspanset_round(ss: Ptr, maxdd: number): Ptr {
	const _r = callPtr('floatspanset_round_w', [ptrArgType(), 'number'], [ptrArgVal(ss), maxdd]);
	checkMeosError();
	return _r;
}

export function floatspanset_scale(ss: Ptr, width: number): Ptr {
	const _r = callPtr('floatspanset_scale_w', [ptrArgType(), 'number'], [ptrArgVal(ss), width]);
	checkMeosError();
	return _r;
}

export function floatspanset_shift_scale(ss: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('floatspanset_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(ss), shift, width]);
	checkMeosError();
	return _r;
}

export function floatspanset_shift(ss: Ptr, shift: number): Ptr {
	const _r = callPtr('floatspanset_shift_w', [ptrArgType(), 'number'], [ptrArgVal(ss), shift]);
	checkMeosError();
	return _r;
}

export function intset_scale(s: Ptr, width: number): Ptr {
	const _r = callPtr('intset_scale_w', [ptrArgType(), 'number'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function intset_shift_scale(s: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('intset_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function intset_shift(s: Ptr, shift: number): Ptr {
	const _r = callPtr('intset_shift_w', [ptrArgType(), 'number'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function intspan_scale(s: Ptr, width: number): Ptr {
	const _r = callPtr('intspan_scale_w', [ptrArgType(), 'number'], [ptrArgVal(s), width]);
	checkMeosError();
	return _r;
}

export function intspan_shift_scale(s: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('intspan_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(s), shift, width]);
	checkMeosError();
	return _r;
}

export function intspan_shift(s: Ptr, shift: number): Ptr {
	const _r = callPtr('intspan_shift_w', [ptrArgType(), 'number'], [ptrArgVal(s), shift]);
	checkMeosError();
	return _r;
}

export function intspanset_scale(ss: Ptr, width: number): Ptr {
	const _r = callPtr('intspanset_scale_w', [ptrArgType(), 'number'], [ptrArgVal(ss), width]);
	checkMeosError();
	return _r;
}

export function intspanset_shift_scale(ss: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('intspanset_shift_scale_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(ss), shift, width]);
	checkMeosError();
	return _r;
}

export function intspanset_shift(ss: Ptr, shift: number): Ptr {
	const _r = callPtr('intspanset_shift_w', [ptrArgType(), 'number'], [ptrArgVal(ss), shift]);
	checkMeosError();
	return _r;
}

export function tstzspan_expand(s: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tstzspan_expand_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function set_round(s: Ptr, maxdd: number): Ptr {
	const _r = callPtr('set_round_w', [ptrArgType(), 'number'], [ptrArgVal(s), maxdd]);
	checkMeosError();
	return _r;
}

export function textcat_text_textset(txt: string, s: Ptr): Ptr {
	const _r = callPtr('textcat_text_textset_w', ['string', ptrArgType()], [txt, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function textcat_textset_text(s: Ptr, txt: string): Ptr {
	const _r = callPtr('textcat_textset_text_w', [ptrArgType(), 'string'], [ptrArgVal(s), txt]);
	checkMeosError();
	return _r;
}

export function textset_initcap(s: Ptr): Ptr {
	const _r = callPtr('textset_initcap_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function textset_lower(s: Ptr): Ptr {
	const _r = callPtr('textset_lower_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function textset_upper(s: Ptr): Ptr {
	const _r = callPtr('textset_upper_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function timestamptz_tprecision(t: TimestampTz, duration: Ptr, torigin: TimestampTz, zone: string): TimestampTz {
	const _r = call<bigint>('timestamptz_tprecision_w', 'bigint', ['bigint', ptrArgType(), 'bigint', 'string'], [t, ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function tstzset_scale(s: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tstzset_scale_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tstzset_shift(s: Ptr, shift: Ptr): Ptr {
	const _r = callPtr('tstzset_shift_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(shift)]);
	checkMeosError();
	return _r;
}

export function tstzset_shift_scale(s: Ptr, shift: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tstzset_shift_scale_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(shift), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tstzset_tprecision(s: Ptr, duration: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('tstzset_tprecision_w', [ptrArgType(), ptrArgType(), 'bigint', 'string'], [ptrArgVal(s), ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function tstzspan_scale(s: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tstzspan_scale_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tstzspan_shift(s: Ptr, shift: Ptr): Ptr {
	const _r = callPtr('tstzspan_shift_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(shift)]);
	checkMeosError();
	return _r;
}

export function tstzspan_shift_scale(s: Ptr, shift: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tstzspan_shift_scale_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(shift), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tstzspan_tprecision(s: Ptr, duration: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('tstzspan_tprecision_w', [ptrArgType(), ptrArgType(), 'bigint', 'string'], [ptrArgVal(s), ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function tstzspanset_scale(ss: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tstzspanset_scale_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_shift(ss: Ptr, shift: Ptr): Ptr {
	const _r = callPtr('tstzspanset_shift_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(shift)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_shift_scale(ss: Ptr, shift: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tstzspanset_shift_scale_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(shift), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_tprecision(ss: Ptr, duration: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('tstzspanset_tprecision_w', [ptrArgType(), ptrArgType(), 'bigint', 'string'], [ptrArgVal(ss), ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function set_cmp(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('set_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function set_eq(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('set_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function set_ge(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('set_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function set_gt(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('set_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function set_le(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('set_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function set_lt(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('set_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function set_ne(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('set_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function set_sortkey(s: Ptr, size: Ptr): Ptr {
	const _r = callPtr('set_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function span_cmp(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('span_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function span_eq(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('span_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function span_ge(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('span_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function span_gt(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('span_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function span_le(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('span_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function span_lt(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('span_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function span_ne(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('span_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function span_sortkey(s: Ptr, size: Ptr): Ptr {
	const _r = callPtr('span_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function spanset_cmp(ss1: Ptr, ss2: Ptr): number {
	const _r = call<number>('spanset_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function spanset_eq(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('spanset_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_ge(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('spanset_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_gt(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('spanset_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_le(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('spanset_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_lt(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('spanset_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_ne(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('spanset_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function spanset_sortkey(ss: Ptr, size: Ptr): Ptr {
	const _r = callPtr('spanset_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function set_spans(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('set_spans_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function set_merge_each_n_spans(s: Ptr, elems_per_span: number, count: Ptr): Ptr {
	const _r = callPtr('set_merge_each_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), elems_per_span, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function set_merge_n_spans(s: Ptr, span_count: number, count: Ptr): Ptr {
	const _r = callPtr('set_merge_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), span_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function set_merge_query_spans(s: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('set_merge_query_spans_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function set_split_each_n_spans(s: Ptr, elems_per_span: number, count: Ptr): Ptr {
	const _r = callPtr('set_split_each_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), elems_per_span, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function set_split_n_spans(s: Ptr, span_count: number, count: Ptr): Ptr {
	const _r = callPtr('set_split_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), span_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function spanset_spans(ss: Ptr, count: Ptr): Ptr {
	const _r = callPtr('spanset_spans_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function spanset_merge_each_n_spans(ss: Ptr, elems_per_span: number, count: Ptr): Ptr {
	const _r = callPtr('spanset_merge_each_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), elems_per_span, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function spanset_merge_n_spans(ss: Ptr, span_count: number, count: Ptr): Ptr {
	const _r = callPtr('spanset_merge_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), span_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function spanset_merge_query_spans(ss: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('spanset_merge_query_spans_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function spanset_split_each_n_spans(ss: Ptr, elems_per_span: number, count: Ptr): Ptr {
	const _r = callPtr('spanset_split_each_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), elems_per_span, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function spanset_split_n_spans(ss: Ptr, span_count: number, count: Ptr): Ptr {
	const _r = callPtr('spanset_split_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ss), span_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function adjacent_span_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('adjacent_span_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_span_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('adjacent_span_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_span_float(s: Ptr, d: number): boolean {
	const _r = call<number>('adjacent_span_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_span_int(s: Ptr, i: number): boolean {
	const _r = call<number>('adjacent_span_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('adjacent_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('adjacent_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_span_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('adjacent_span_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_bigint_span(i: bigint, s: Ptr): boolean {
	const _r = call<number>('adjacent_bigint_span_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_bigint_spanset(i: bigint, ss: Ptr): boolean {
	const _r = call<number>('adjacent_bigint_spanset_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_date_span(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('adjacent_date_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_date_spanset(d: DateADT, ss: Ptr): boolean {
	const _r = call<number>('adjacent_date_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_float_span(d: number, s: Ptr): boolean {
	const _r = call<number>('adjacent_float_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_float_spanset(d: number, ss: Ptr): boolean {
	const _r = call<number>('adjacent_float_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_int_span(i: number, s: Ptr): boolean {
	const _r = call<number>('adjacent_int_span_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_int_spanset(i: number, ss: Ptr): boolean {
	const _r = call<number>('adjacent_int_spanset_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_timestamptz_span(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('adjacent_timestamptz_span_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_timestamptz_spanset(t: TimestampTz, ss: Ptr): boolean {
	const _r = call<number>('adjacent_timestamptz_spanset_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_spanset_bigint(ss: Ptr, i: bigint): boolean {
	const _r = call<number>('adjacent_spanset_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_spanset_date(ss: Ptr, d: DateADT): boolean {
	const _r = call<number>('adjacent_spanset_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_spanset_float(ss: Ptr, d: number): boolean {
	const _r = call<number>('adjacent_spanset_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_spanset_int(ss: Ptr, i: number): boolean {
	const _r = call<number>('adjacent_spanset_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_spanset_timestamptz(ss: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('adjacent_spanset_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('adjacent_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('adjacent_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_bigint_set(i: bigint, s: Ptr): boolean {
	const _r = call<number>('contained_bigint_set_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_bigint_span(i: bigint, s: Ptr): boolean {
	const _r = call<number>('contained_bigint_span_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_bigint_spanset(i: bigint, ss: Ptr): boolean {
	const _r = call<number>('contained_bigint_spanset_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_date_set(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('contained_date_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_date_span(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('contained_date_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_date_spanset(d: DateADT, ss: Ptr): boolean {
	const _r = call<number>('contained_date_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_float_set(d: number, s: Ptr): boolean {
	const _r = call<number>('contained_float_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_float_span(d: number, s: Ptr): boolean {
	const _r = call<number>('contained_float_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_float_spanset(d: number, ss: Ptr): boolean {
	const _r = call<number>('contained_float_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_int_set(i: number, s: Ptr): boolean {
	const _r = call<number>('contained_int_set_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_int_span(i: number, s: Ptr): boolean {
	const _r = call<number>('contained_int_span_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_int_spanset(i: number, ss: Ptr): boolean {
	const _r = call<number>('contained_int_spanset_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_set_set(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('contained_set_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('contained_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contained_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('contained_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_text_set(txt: string, s: Ptr): boolean {
	const _r = call<number>('contained_text_set_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_timestamptz_set(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('contained_timestamptz_set_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_timestamptz_span(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('contained_timestamptz_span_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_timestamptz_spanset(t: TimestampTz, ss: Ptr): boolean {
	const _r = call<number>('contained_timestamptz_spanset_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('contains_set_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('contains_set_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_float(s: Ptr, d: number): boolean {
	const _r = call<number>('contains_set_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_int(s: Ptr, i: number): boolean {
	const _r = call<number>('contains_set_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_set(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('contains_set_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_text(s: Ptr, t: string): boolean {
	const _r = call<number>('contains_set_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('contains_set_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_span_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('contains_span_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_span_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('contains_span_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_span_float(s: Ptr, d: number): boolean {
	const _r = call<number>('contains_span_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_span_int(s: Ptr, i: number): boolean {
	const _r = call<number>('contains_span_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('contains_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contains_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_span_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('contains_span_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_spanset_bigint(ss: Ptr, i: bigint): boolean {
	const _r = call<number>('contains_spanset_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_spanset_date(ss: Ptr, d: DateADT): boolean {
	const _r = call<number>('contains_spanset_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_spanset_float(ss: Ptr, d: number): boolean {
	const _r = call<number>('contains_spanset_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_spanset_int(ss: Ptr, i: number): boolean {
	const _r = call<number>('contains_spanset_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('contains_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('contains_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_spanset_timestamptz(ss: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('contains_spanset_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_set_set(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('overlaps_set_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('overlaps_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overlaps_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('overlaps_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('overlaps_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('same_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_date_set(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('after_date_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_date_span(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('after_date_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_date_spanset(d: DateADT, ss: Ptr): boolean {
	const _r = call<number>('after_date_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_set_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('after_set_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function after_set_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('after_set_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function after_span_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('after_span_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function after_span_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('after_span_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function after_spanset_date(ss: Ptr, d: DateADT): boolean {
	const _r = call<number>('after_spanset_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function after_spanset_timestamptz(ss: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('after_spanset_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]) !== 0;
	checkMeosError();
	return _r;
}

export function after_timestamptz_set(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('after_timestamptz_set_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_timestamptz_span(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('after_timestamptz_span_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_timestamptz_spanset(t: TimestampTz, ss: Ptr): boolean {
	const _r = call<number>('after_timestamptz_spanset_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_date_set(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('before_date_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_date_span(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('before_date_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_date_spanset(d: DateADT, ss: Ptr): boolean {
	const _r = call<number>('before_date_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_set_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('before_set_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function before_set_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('before_set_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function before_span_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('before_span_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function before_span_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('before_span_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function before_spanset_date(ss: Ptr, d: DateADT): boolean {
	const _r = call<number>('before_spanset_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function before_spanset_timestamptz(ss: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('before_spanset_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]) !== 0;
	checkMeosError();
	return _r;
}

export function before_timestamptz_set(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('before_timestamptz_set_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_timestamptz_span(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('before_timestamptz_span_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_timestamptz_spanset(t: TimestampTz, ss: Ptr): boolean {
	const _r = call<number>('before_timestamptz_spanset_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_bigint_set(i: bigint, s: Ptr): boolean {
	const _r = call<number>('left_bigint_set_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_bigint_span(i: bigint, s: Ptr): boolean {
	const _r = call<number>('left_bigint_span_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_bigint_spanset(i: bigint, ss: Ptr): boolean {
	const _r = call<number>('left_bigint_spanset_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_float_set(d: number, s: Ptr): boolean {
	const _r = call<number>('left_float_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_float_span(d: number, s: Ptr): boolean {
	const _r = call<number>('left_float_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_float_spanset(d: number, ss: Ptr): boolean {
	const _r = call<number>('left_float_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_int_set(i: number, s: Ptr): boolean {
	const _r = call<number>('left_int_set_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_int_span(i: number, s: Ptr): boolean {
	const _r = call<number>('left_int_span_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_int_spanset(i: number, ss: Ptr): boolean {
	const _r = call<number>('left_int_spanset_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_set_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('left_set_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function left_set_float(s: Ptr, d: number): boolean {
	const _r = call<number>('left_set_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function left_set_int(s: Ptr, i: number): boolean {
	const _r = call<number>('left_set_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function left_set_set(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('left_set_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_set_text(s: Ptr, txt: string): boolean {
	const _r = call<number>('left_set_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(s), txt]) !== 0;
	checkMeosError();
	return _r;
}

export function left_span_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('left_span_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function left_span_float(s: Ptr, d: number): boolean {
	const _r = call<number>('left_span_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function left_span_int(s: Ptr, i: number): boolean {
	const _r = call<number>('left_span_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function left_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('left_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('left_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_spanset_bigint(ss: Ptr, i: bigint): boolean {
	const _r = call<number>('left_spanset_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function left_spanset_float(ss: Ptr, d: number): boolean {
	const _r = call<number>('left_spanset_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function left_spanset_int(ss: Ptr, i: number): boolean {
	const _r = call<number>('left_spanset_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function left_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('left_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('left_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_text_set(txt: string, s: Ptr): boolean {
	const _r = call<number>('left_text_set_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_date_set(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('overafter_date_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_date_span(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('overafter_date_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_date_spanset(d: DateADT, ss: Ptr): boolean {
	const _r = call<number>('overafter_date_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_set_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('overafter_set_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_set_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('overafter_set_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_span_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('overafter_span_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_span_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('overafter_span_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_spanset_date(ss: Ptr, d: DateADT): boolean {
	const _r = call<number>('overafter_spanset_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_spanset_timestamptz(ss: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('overafter_spanset_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_timestamptz_set(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('overafter_timestamptz_set_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_timestamptz_span(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('overafter_timestamptz_span_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_timestamptz_spanset(t: TimestampTz, ss: Ptr): boolean {
	const _r = call<number>('overafter_timestamptz_spanset_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_date_set(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('overbefore_date_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_date_span(d: DateADT, s: Ptr): boolean {
	const _r = call<number>('overbefore_date_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_date_spanset(d: DateADT, ss: Ptr): boolean {
	const _r = call<number>('overbefore_date_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_set_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('overbefore_set_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_set_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('overbefore_set_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_span_date(s: Ptr, d: DateADT): boolean {
	const _r = call<number>('overbefore_span_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_span_timestamptz(s: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('overbefore_span_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_spanset_date(ss: Ptr, d: DateADT): boolean {
	const _r = call<number>('overbefore_spanset_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_spanset_timestamptz(ss: Ptr, t: TimestampTz): boolean {
	const _r = call<number>('overbefore_spanset_timestamptz_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_timestamptz_set(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('overbefore_timestamptz_set_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_timestamptz_span(t: TimestampTz, s: Ptr): boolean {
	const _r = call<number>('overbefore_timestamptz_span_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_timestamptz_spanset(t: TimestampTz, ss: Ptr): boolean {
	const _r = call<number>('overbefore_timestamptz_spanset_w', 'number', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_bigint_set(i: bigint, s: Ptr): boolean {
	const _r = call<number>('overleft_bigint_set_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_bigint_span(i: bigint, s: Ptr): boolean {
	const _r = call<number>('overleft_bigint_span_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_bigint_spanset(i: bigint, ss: Ptr): boolean {
	const _r = call<number>('overleft_bigint_spanset_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_float_set(d: number, s: Ptr): boolean {
	const _r = call<number>('overleft_float_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_float_span(d: number, s: Ptr): boolean {
	const _r = call<number>('overleft_float_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_float_spanset(d: number, ss: Ptr): boolean {
	const _r = call<number>('overleft_float_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_int_set(i: number, s: Ptr): boolean {
	const _r = call<number>('overleft_int_set_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_int_span(i: number, s: Ptr): boolean {
	const _r = call<number>('overleft_int_span_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_int_spanset(i: number, ss: Ptr): boolean {
	const _r = call<number>('overleft_int_spanset_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_set_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('overleft_set_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_set_float(s: Ptr, d: number): boolean {
	const _r = call<number>('overleft_set_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_set_int(s: Ptr, i: number): boolean {
	const _r = call<number>('overleft_set_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_set_set(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('overleft_set_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_set_text(s: Ptr, txt: string): boolean {
	const _r = call<number>('overleft_set_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(s), txt]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_span_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('overleft_span_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_span_float(s: Ptr, d: number): boolean {
	const _r = call<number>('overleft_span_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_span_int(s: Ptr, i: number): boolean {
	const _r = call<number>('overleft_span_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('overleft_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overleft_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_spanset_bigint(ss: Ptr, i: bigint): boolean {
	const _r = call<number>('overleft_spanset_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_spanset_float(ss: Ptr, d: number): boolean {
	const _r = call<number>('overleft_spanset_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_spanset_int(ss: Ptr, i: number): boolean {
	const _r = call<number>('overleft_spanset_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('overleft_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('overleft_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_text_set(txt: string, s: Ptr): boolean {
	const _r = call<number>('overleft_text_set_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_bigint_set(i: bigint, s: Ptr): boolean {
	const _r = call<number>('overright_bigint_set_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_bigint_span(i: bigint, s: Ptr): boolean {
	const _r = call<number>('overright_bigint_span_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_bigint_spanset(i: bigint, ss: Ptr): boolean {
	const _r = call<number>('overright_bigint_spanset_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_float_set(d: number, s: Ptr): boolean {
	const _r = call<number>('overright_float_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_float_span(d: number, s: Ptr): boolean {
	const _r = call<number>('overright_float_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_float_spanset(d: number, ss: Ptr): boolean {
	const _r = call<number>('overright_float_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_int_set(i: number, s: Ptr): boolean {
	const _r = call<number>('overright_int_set_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_int_span(i: number, s: Ptr): boolean {
	const _r = call<number>('overright_int_span_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_int_spanset(i: number, ss: Ptr): boolean {
	const _r = call<number>('overright_int_spanset_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_set_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('overright_set_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_set_float(s: Ptr, d: number): boolean {
	const _r = call<number>('overright_set_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_set_int(s: Ptr, i: number): boolean {
	const _r = call<number>('overright_set_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_set_set(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('overright_set_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_set_text(s: Ptr, txt: string): boolean {
	const _r = call<number>('overright_set_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(s), txt]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_span_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('overright_span_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_span_float(s: Ptr, d: number): boolean {
	const _r = call<number>('overright_span_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_span_int(s: Ptr, i: number): boolean {
	const _r = call<number>('overright_span_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('overright_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overright_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_spanset_bigint(ss: Ptr, i: bigint): boolean {
	const _r = call<number>('overright_spanset_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_spanset_float(ss: Ptr, d: number): boolean {
	const _r = call<number>('overright_spanset_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_spanset_int(ss: Ptr, i: number): boolean {
	const _r = call<number>('overright_spanset_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('overright_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('overright_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_text_set(txt: string, s: Ptr): boolean {
	const _r = call<number>('overright_text_set_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_bigint_set(i: bigint, s: Ptr): boolean {
	const _r = call<number>('right_bigint_set_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_bigint_span(i: bigint, s: Ptr): boolean {
	const _r = call<number>('right_bigint_span_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_bigint_spanset(i: bigint, ss: Ptr): boolean {
	const _r = call<number>('right_bigint_spanset_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_float_set(d: number, s: Ptr): boolean {
	const _r = call<number>('right_float_set_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_float_span(d: number, s: Ptr): boolean {
	const _r = call<number>('right_float_span_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_float_spanset(d: number, ss: Ptr): boolean {
	const _r = call<number>('right_float_spanset_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_int_set(i: number, s: Ptr): boolean {
	const _r = call<number>('right_int_set_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_int_span(i: number, s: Ptr): boolean {
	const _r = call<number>('right_int_span_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_int_spanset(i: number, ss: Ptr): boolean {
	const _r = call<number>('right_int_spanset_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_set_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('right_set_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function right_set_float(s: Ptr, d: number): boolean {
	const _r = call<number>('right_set_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function right_set_int(s: Ptr, i: number): boolean {
	const _r = call<number>('right_set_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function right_set_set(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('right_set_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_set_text(s: Ptr, txt: string): boolean {
	const _r = call<number>('right_set_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(s), txt]) !== 0;
	checkMeosError();
	return _r;
}

export function right_span_bigint(s: Ptr, i: bigint): boolean {
	const _r = call<number>('right_span_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function right_span_float(s: Ptr, d: number): boolean {
	const _r = call<number>('right_span_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]) !== 0;
	checkMeosError();
	return _r;
}

export function right_span_int(s: Ptr, i: number): boolean {
	const _r = call<number>('right_span_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]) !== 0;
	checkMeosError();
	return _r;
}

export function right_span_span(s1: Ptr, s2: Ptr): boolean {
	const _r = call<number>('right_span_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_span_spanset(s: Ptr, ss: Ptr): boolean {
	const _r = call<number>('right_span_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_spanset_bigint(ss: Ptr, i: bigint): boolean {
	const _r = call<number>('right_spanset_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function right_spanset_float(ss: Ptr, d: number): boolean {
	const _r = call<number>('right_spanset_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]) !== 0;
	checkMeosError();
	return _r;
}

export function right_spanset_int(ss: Ptr, i: number): boolean {
	const _r = call<number>('right_spanset_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), i]) !== 0;
	checkMeosError();
	return _r;
}

export function right_spanset_span(ss: Ptr, s: Ptr): boolean {
	const _r = call<number>('right_spanset_span_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_spanset_spanset(ss1: Ptr, ss2: Ptr): boolean {
	const _r = call<number>('right_spanset_spanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_text_set(txt: string, s: Ptr): boolean {
	const _r = call<number>('right_text_set_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_bigint_set(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('intersection_bigint_set_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_bigint_span(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('intersection_bigint_span_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_bigint_spanset(i: bigint, ss: Ptr): Ptr {
	const _r = callPtr('intersection_bigint_spanset_w', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intersection_date_set(d: DateADT, s: Ptr): Ptr {
	const _r = callPtr('intersection_date_set_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_date_span(d: DateADT, s: Ptr): Ptr {
	const _r = callPtr('intersection_date_span_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_date_spanset(d: DateADT, ss: Ptr): Ptr {
	const _r = callPtr('intersection_date_spanset_w', ['number', ptrArgType()], [d, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intersection_float_set(d: number, s: Ptr): Ptr {
	const _r = callPtr('intersection_float_set_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_float_span(d: number, s: Ptr): Ptr {
	const _r = callPtr('intersection_float_span_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_float_spanset(d: number, ss: Ptr): Ptr {
	const _r = callPtr('intersection_float_spanset_w', ['number', ptrArgType()], [d, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intersection_int_set(i: number, s: Ptr): Ptr {
	const _r = callPtr('intersection_int_set_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_int_span(i: number, s: Ptr): Ptr {
	const _r = callPtr('intersection_int_span_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_int_spanset(i: number, ss: Ptr): Ptr {
	const _r = callPtr('intersection_int_spanset_w', ['number', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intersection_set_bigint(s: Ptr, i: bigint): Ptr {
	const _r = callPtr('intersection_set_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function intersection_set_date(s: Ptr, d: DateADT): Ptr {
	const _r = callPtr('intersection_set_date_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function intersection_set_float(s: Ptr, d: number): Ptr {
	const _r = callPtr('intersection_set_float_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function intersection_set_int(s: Ptr, i: number): Ptr {
	const _r = callPtr('intersection_set_int_w', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function intersection_set_set(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('intersection_set_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function intersection_set_span(set: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_set_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_spanset(set: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('intersection_set_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intersection_set_text(s: Ptr, txt: string): Ptr {
	const _r = callPtr('intersection_set_text_w', [ptrArgType(), 'string'], [ptrArgVal(s), txt]);
	checkMeosError();
	return _r;
}

export function intersection_set_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('intersection_set_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function intersection_span_bigint(s: Ptr, i: bigint): Ptr {
	const _r = callPtr('intersection_span_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function intersection_span_date(s: Ptr, d: DateADT): Ptr {
	const _r = callPtr('intersection_span_date_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function intersection_span_float(s: Ptr, d: number): Ptr {
	const _r = callPtr('intersection_span_float_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function intersection_span_int(s: Ptr, i: number): Ptr {
	const _r = callPtr('intersection_span_int_w', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function intersection_span_set(s: Ptr, set: Ptr): Ptr {
	const _r = callPtr('intersection_span_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function intersection_span_span(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('intersection_span_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function intersection_span_spanset(s: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('intersection_span_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function intersection_span_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('intersection_span_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_bigint(ss: Ptr, i: bigint): Ptr {
	const _r = callPtr('intersection_spanset_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_date(ss: Ptr, d: DateADT): Ptr {
	const _r = callPtr('intersection_spanset_date_w', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_float(ss: Ptr, d: number): Ptr {
	const _r = callPtr('intersection_spanset_float_w', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_int(ss: Ptr, i: number): Ptr {
	const _r = callPtr('intersection_spanset_int_w', [ptrArgType(), 'number'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_set(ss: Ptr, set: Ptr): Ptr {
	const _r = callPtr('intersection_spanset_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_span(ss: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_spanset_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_spanset(ss1: Ptr, ss2: Ptr): Ptr {
	const _r = callPtr('intersection_spanset_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function intersection_spanset_timestamptz(ss: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('intersection_spanset_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]);
	checkMeosError();
	return _r;
}

export function intersection_text_set(txt: string, s: Ptr): Ptr {
	const _r = callPtr('intersection_text_set_w', ['string', ptrArgType()], [txt, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_timestamptz_set(t: TimestampTz, s: Ptr): Ptr {
	const _r = callPtr('intersection_timestamptz_set_w', ['bigint', ptrArgType()], [t, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_timestamptz_span(t: TimestampTz, s: Ptr): Ptr {
	const _r = callPtr('intersection_timestamptz_span_w', ['bigint', ptrArgType()], [t, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_timestamptz_spanset(t: TimestampTz, ss: Ptr): Ptr {
	const _r = callPtr('intersection_timestamptz_spanset_w', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function minus_bigint_set(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('minus_bigint_set_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_bigint_span(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('minus_bigint_span_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_bigint_spanset(i: bigint, ss: Ptr): Ptr {
	const _r = callPtr('minus_bigint_spanset_w', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function minus_date_set(d: DateADT, s: Ptr): Ptr {
	const _r = callPtr('minus_date_set_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_date_span(d: DateADT, s: Ptr): Ptr {
	const _r = callPtr('minus_date_span_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_date_spanset(d: DateADT, ss: Ptr): Ptr {
	const _r = callPtr('minus_date_spanset_w', ['number', ptrArgType()], [d, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function minus_float_set(d: number, s: Ptr): Ptr {
	const _r = callPtr('minus_float_set_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_float_span(d: number, s: Ptr): Ptr {
	const _r = callPtr('minus_float_span_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_float_spanset(d: number, ss: Ptr): Ptr {
	const _r = callPtr('minus_float_spanset_w', ['number', ptrArgType()], [d, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function minus_int_set(i: number, s: Ptr): Ptr {
	const _r = callPtr('minus_int_set_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_int_span(i: number, s: Ptr): Ptr {
	const _r = callPtr('minus_int_span_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_int_spanset(i: number, ss: Ptr): Ptr {
	const _r = callPtr('minus_int_spanset_w', ['number', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function minus_set_bigint(s: Ptr, i: bigint): Ptr {
	const _r = callPtr('minus_set_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function minus_set_date(s: Ptr, d: DateADT): Ptr {
	const _r = callPtr('minus_set_date_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function minus_set_float(s: Ptr, d: number): Ptr {
	const _r = callPtr('minus_set_float_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function minus_set_int(s: Ptr, i: number): Ptr {
	const _r = callPtr('minus_set_int_w', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function minus_set_set(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('minus_set_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function minus_set_span(set: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_set_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_spanset(set: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('minus_set_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function minus_set_text(s: Ptr, txt: string): Ptr {
	const _r = callPtr('minus_set_text_w', [ptrArgType(), 'string'], [ptrArgVal(s), txt]);
	checkMeosError();
	return _r;
}

export function minus_set_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('minus_set_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function minus_span_bigint(s: Ptr, i: bigint): Ptr {
	const _r = callPtr('minus_span_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function minus_span_date(s: Ptr, d: DateADT): Ptr {
	const _r = callPtr('minus_span_date_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function minus_span_float(s: Ptr, d: number): Ptr {
	const _r = callPtr('minus_span_float_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function minus_span_int(s: Ptr, i: number): Ptr {
	const _r = callPtr('minus_span_int_w', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function minus_span_set(s: Ptr, set: Ptr): Ptr {
	const _r = callPtr('minus_span_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function minus_span_span(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('minus_span_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function minus_span_spanset(s: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('minus_span_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function minus_span_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('minus_span_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function minus_spanset_bigint(ss: Ptr, i: bigint): Ptr {
	const _r = callPtr('minus_spanset_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function minus_spanset_date(ss: Ptr, d: DateADT): Ptr {
	const _r = callPtr('minus_spanset_date_w', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function minus_spanset_float(ss: Ptr, d: number): Ptr {
	const _r = callPtr('minus_spanset_float_w', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function minus_spanset_int(ss: Ptr, i: number): Ptr {
	const _r = callPtr('minus_spanset_int_w', [ptrArgType(), 'number'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function minus_spanset_set(ss: Ptr, set: Ptr): Ptr {
	const _r = callPtr('minus_spanset_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function minus_spanset_span(ss: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_spanset_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_spanset_spanset(ss1: Ptr, ss2: Ptr): Ptr {
	const _r = callPtr('minus_spanset_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function minus_spanset_timestamptz(ss: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('minus_spanset_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]);
	checkMeosError();
	return _r;
}

export function minus_text_set(txt: string, s: Ptr): Ptr {
	const _r = callPtr('minus_text_set_w', ['string', ptrArgType()], [txt, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_timestamptz_set(t: TimestampTz, s: Ptr): Ptr {
	const _r = callPtr('minus_timestamptz_set_w', ['bigint', ptrArgType()], [t, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_timestamptz_span(t: TimestampTz, s: Ptr): Ptr {
	const _r = callPtr('minus_timestamptz_span_w', ['bigint', ptrArgType()], [t, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_timestamptz_spanset(t: TimestampTz, ss: Ptr): Ptr {
	const _r = callPtr('minus_timestamptz_spanset_w', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function union_bigint_set(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('union_bigint_set_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_bigint_span(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('union_bigint_span_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_bigint_spanset(i: bigint, ss: Ptr): Ptr {
	const _r = callPtr('union_bigint_spanset_w', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function union_date_set(d: DateADT, s: Ptr): Ptr {
	const _r = callPtr('union_date_set_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_date_span(d: DateADT, s: Ptr): Ptr {
	const _r = callPtr('union_date_span_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_date_spanset(d: DateADT, ss: Ptr): Ptr {
	const _r = callPtr('union_date_spanset_w', ['number', ptrArgType()], [d, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function union_float_set(d: number, s: Ptr): Ptr {
	const _r = callPtr('union_float_set_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_float_span(d: number, s: Ptr): Ptr {
	const _r = callPtr('union_float_span_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_float_spanset(d: number, ss: Ptr): Ptr {
	const _r = callPtr('union_float_spanset_w', ['number', ptrArgType()], [d, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function union_int_set(i: number, s: Ptr): Ptr {
	const _r = callPtr('union_int_set_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_int_span(i: number, s: Ptr): Ptr {
	const _r = callPtr('union_int_span_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_int_spanset(i: number, ss: Ptr): Ptr {
	const _r = callPtr('union_int_spanset_w', ['number', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function union_set_bigint(s: Ptr, i: bigint): Ptr {
	const _r = callPtr('union_set_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function union_set_date(s: Ptr, d: DateADT): Ptr {
	const _r = callPtr('union_set_date_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function union_set_float(s: Ptr, d: number): Ptr {
	const _r = callPtr('union_set_float_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function union_set_int(s: Ptr, i: number): Ptr {
	const _r = callPtr('union_set_int_w', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function union_set_set(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('union_set_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function union_set_span(set: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_set_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_spanset(set: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('union_set_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function union_set_text(s: Ptr, txt: string): Ptr {
	const _r = callPtr('union_set_text_w', [ptrArgType(), 'string'], [ptrArgVal(s), txt]);
	checkMeosError();
	return _r;
}

export function union_set_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('union_set_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function union_span_bigint(s: Ptr, i: bigint): Ptr {
	const _r = callPtr('union_span_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function union_span_date(s: Ptr, d: DateADT): Ptr {
	const _r = callPtr('union_span_date_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function union_span_float(s: Ptr, d: number): Ptr {
	const _r = callPtr('union_span_float_w', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function union_span_int(s: Ptr, i: number): Ptr {
	const _r = callPtr('union_span_int_w', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function union_span_set(s: Ptr, set: Ptr): Ptr {
	const _r = callPtr('union_span_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function union_span_span(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('union_span_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function union_span_spanset(s: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('union_span_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function union_span_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('union_span_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function union_spanset_bigint(ss: Ptr, i: bigint): Ptr {
	const _r = callPtr('union_spanset_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function union_spanset_date(ss: Ptr, d: DateADT): Ptr {
	const _r = callPtr('union_spanset_date_w', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function union_spanset_float(ss: Ptr, d: number): Ptr {
	const _r = callPtr('union_spanset_float_w', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function union_spanset_int(ss: Ptr, i: number): Ptr {
	const _r = callPtr('union_spanset_int_w', [ptrArgType(), 'number'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function union_spanset_set(ss: Ptr, set: Ptr): Ptr {
	const _r = callPtr('union_spanset_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function union_spanset_span(ss: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_spanset_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_spanset_spanset(ss1: Ptr, ss2: Ptr): Ptr {
	const _r = callPtr('union_spanset_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function union_spanset_timestamptz(ss: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('union_spanset_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]);
	checkMeosError();
	return _r;
}

export function union_text_set(txt: string, s: Ptr): Ptr {
	const _r = callPtr('union_text_set_w', ['string', ptrArgType()], [txt, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_timestamptz_set(t: TimestampTz, s: Ptr): Ptr {
	const _r = callPtr('union_timestamptz_set_w', ['bigint', ptrArgType()], [t, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_timestamptz_span(t: TimestampTz, s: Ptr): Ptr {
	const _r = callPtr('union_timestamptz_span_w', ['bigint', ptrArgType()], [t, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_timestamptz_spanset(t: TimestampTz, ss: Ptr): Ptr {
	const _r = callPtr('union_timestamptz_spanset_w', ['bigint', ptrArgType()], [t, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function distance_bigintset_bigintset(s1: Ptr, s2: Ptr): bigint {
	const _r = call<bigint>('distance_bigintset_bigintset_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_bigintset_bigintspan(set: Ptr, s: Ptr): bigint {
	const _r = call<bigint>('distance_bigintset_bigintspan_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_bigintset_bigintspanset(set: Ptr, ss: Ptr): bigint {
	const _r = call<bigint>('distance_bigintset_bigintspanset_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function distance_bigintspan_bigintspan(s1: Ptr, s2: Ptr): bigint {
	const _r = call<bigint>('distance_bigintspan_bigintspan_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_bigintspanset_bigintspan(ss: Ptr, s: Ptr): bigint {
	const _r = call<bigint>('distance_bigintspanset_bigintspan_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_bigintspanset_bigintspanset(ss1: Ptr, ss2: Ptr): bigint {
	const _r = call<bigint>('distance_bigintspanset_bigintspanset_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function distance_dateset_dateset(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_dateset_dateset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_dateset_datespan(set: Ptr, s: Ptr): number {
	const _r = call<number>('distance_dateset_datespan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_dateset_datespanset(set: Ptr, ss: Ptr): number {
	const _r = call<number>('distance_dateset_datespanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function distance_datespan_datespan(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_datespan_datespan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_datespanset_datespan(ss: Ptr, s: Ptr): number {
	const _r = call<number>('distance_datespanset_datespan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_datespanset_datespanset(ss1: Ptr, ss2: Ptr): number {
	const _r = call<number>('distance_datespanset_datespanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function distance_floatset_floatset(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_floatset_floatset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_floatset_floatspan(set: Ptr, s: Ptr): number {
	const _r = call<number>('distance_floatset_floatspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_floatset_floatspanset(set: Ptr, ss: Ptr): number {
	const _r = call<number>('distance_floatset_floatspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function distance_floatspan_floatspan(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_floatspan_floatspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_floatspanset_floatspan(ss: Ptr, s: Ptr): number {
	const _r = call<number>('distance_floatspanset_floatspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_floatspanset_floatspanset(ss1: Ptr, ss2: Ptr): number {
	const _r = call<number>('distance_floatspanset_floatspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function distance_intset_intset(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_intset_intset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_intset_intspan(set: Ptr, s: Ptr): number {
	const _r = call<number>('distance_intset_intspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_intset_intspanset(set: Ptr, ss: Ptr): number {
	const _r = call<number>('distance_intset_intspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function distance_intspan_intspan(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_intspan_intspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_intspanset_intspan(ss: Ptr, s: Ptr): number {
	const _r = call<number>('distance_intspanset_intspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_intspanset_intspanset(ss1: Ptr, ss2: Ptr): number {
	const _r = call<number>('distance_intspanset_intspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function distance_set_bigint(s: Ptr, i: bigint): bigint {
	const _r = call<bigint>('distance_set_bigint_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function distance_set_date(s: Ptr, d: DateADT): number {
	const _r = call<number>('distance_set_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function distance_set_float(s: Ptr, d: number): number {
	const _r = call<number>('distance_set_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function distance_set_int(s: Ptr, i: number): number {
	const _r = call<number>('distance_set_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function distance_set_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('distance_set_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function distance_span_bigint(s: Ptr, i: bigint): bigint {
	const _r = call<bigint>('distance_span_bigint_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function distance_span_date(s: Ptr, d: DateADT): number {
	const _r = call<number>('distance_span_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function distance_span_float(s: Ptr, d: number): number {
	const _r = call<number>('distance_span_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), d]);
	checkMeosError();
	return _r;
}

export function distance_span_int(s: Ptr, i: number): number {
	const _r = call<number>('distance_span_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(s), i]);
	checkMeosError();
	return _r;
}

export function distance_span_timestamptz(s: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('distance_span_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), t]);
	checkMeosError();
	return _r;
}

export function distance_spanset_bigint(ss: Ptr, i: bigint): bigint {
	const _r = call<bigint>('distance_spanset_bigint_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function distance_spanset_date(ss: Ptr, d: DateADT): number {
	const _r = call<number>('distance_spanset_date_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function distance_spanset_float(ss: Ptr, d: number): number {
	const _r = call<number>('distance_spanset_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), d]);
	checkMeosError();
	return _r;
}

export function distance_spanset_int(ss: Ptr, i: number): number {
	const _r = call<number>('distance_spanset_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(ss), i]);
	checkMeosError();
	return _r;
}

export function distance_spanset_timestamptz(ss: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('distance_spanset_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(ss), t]);
	checkMeosError();
	return _r;
}

export function distance_tstzset_tstzset(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('distance_tstzset_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_tstzset_tstzspan(set: Ptr, s: Ptr): Ptr {
	const _r = callPtr('distance_tstzset_tstzspan_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_tstzset_tstzspanset(set: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('distance_tstzset_tstzspanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(set), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspan_tstzspan(s1: Ptr, s2: Ptr): Ptr {
	const _r = callPtr('distance_tstzspan_tstzspan_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspanset_tstzspan(ss: Ptr, s: Ptr): Ptr {
	const _r = callPtr('distance_tstzspanset_tstzspan_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspanset_tstzspanset(ss1: Ptr, ss2: Ptr): Ptr {
	const _r = callPtr('distance_tstzspanset_tstzspanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss1), ptrArgVal(ss2)]);
	checkMeosError();
	return _r;
}

export function bigint_extent_transfn(state: Ptr, i: bigint): Ptr {
	const _r = callPtr('bigint_extent_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), i]);
	checkMeosError();
	return _r;
}

export function bigint_union_transfn(state: Ptr, i: bigint): Ptr {
	const _r = callPtr('bigint_union_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), i]);
	checkMeosError();
	return _r;
}

export function date_extent_transfn(state: Ptr, d: DateADT): Ptr {
	const _r = callPtr('date_extent_transfn_w', [ptrArgType(), 'number'], [ptrArgVal(state), d]);
	checkMeosError();
	return _r;
}

export function date_union_transfn(state: Ptr, d: DateADT): Ptr {
	const _r = callPtr('date_union_transfn_w', [ptrArgType(), 'number'], [ptrArgVal(state), d]);
	checkMeosError();
	return _r;
}

export function float_extent_transfn(state: Ptr, d: number): Ptr {
	const _r = callPtr('float_extent_transfn_w', [ptrArgType(), 'number'], [ptrArgVal(state), d]);
	checkMeosError();
	return _r;
}

export function float_union_transfn(state: Ptr, d: number): Ptr {
	const _r = callPtr('float_union_transfn_w', [ptrArgType(), 'number'], [ptrArgVal(state), d]);
	checkMeosError();
	return _r;
}

export function int_extent_transfn(state: Ptr, i: number): Ptr {
	const _r = callPtr('int_extent_transfn_w', [ptrArgType(), 'number'], [ptrArgVal(state), i]);
	checkMeosError();
	return _r;
}

export function int_union_transfn(state: Ptr, i: number): Ptr {
	const _r = callPtr('int_union_transfn_w', [ptrArgType(), 'number'], [ptrArgVal(state), i]);
	checkMeosError();
	return _r;
}

export function set_extent_transfn(state: Ptr, s: Ptr): Ptr {
	const _r = callPtr('set_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function set_union_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('set_union_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function set_union_finalfn(state: Ptr): Ptr {
	const _r = callPtr('set_union_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function set_union_transfn(state: Ptr, s: Ptr): Ptr {
	const _r = callPtr('set_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function setstate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('setstate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function setstate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('setstate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function span_extent_transfn(state: Ptr, s: Ptr): Ptr {
	const _r = callPtr('span_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function span_union_transfn(state: Ptr, s: Ptr): Ptr {
	const _r = callPtr('span_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function spanset_extent_transfn(state: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('spanset_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spanset_union_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('spanset_union_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function spanset_union_finalfn(state: Ptr): Ptr {
	const _r = callPtr('spanset_union_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function spanset_union_transfn(state: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('spanset_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function spansetstate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('spansetstate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function spansetstate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('spansetstate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function text_union_transfn(state: Ptr, txt: string): Ptr {
	const _r = callPtr('text_union_transfn_w', [ptrArgType(), 'string'], [ptrArgVal(state), txt]);
	checkMeosError();
	return _r;
}

export function timestamptz_extent_transfn(state: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_extent_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), t]);
	checkMeosError();
	return _r;
}

export function timestamptz_union_transfn(state: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_union_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), t]);
	checkMeosError();
	return _r;
}

export function span_stats_bounds(stats: Ptr, count: Ptr): Ptr {
	const _r = callPtr('span_stats_bounds_w', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function span_stats_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('span_stats_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function span_stats_finalfn(state: Ptr): Ptr {
	const _r = callPtr('span_stats_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function span_stats_free(stats: Ptr): void {
	call<void>('span_stats_free_w', null, [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
}

export function span_stats_joinsel(stats1: Ptr, oper: number, stats2: Ptr): number {
	const _r = call<number>('span_stats_joinsel_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(stats1), oper, ptrArgVal(stats2)]);
	checkMeosError();
	return _r;
}

export function span_stats_lengths(stats: Ptr, count: Ptr): Ptr {
	const _r = callPtr('span_stats_lengths_w', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function span_stats_make(spans: Ptr, count: number, nbins: number): Ptr {
	const _r = callPtr('span_stats_make_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(spans), count, nbins]);
	checkMeosError();
	return _r;
}

export function span_stats_sel(stats: Ptr, oper: number, s: Ptr): number {
	const _r = call<number>('span_stats_sel_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(stats), oper, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function span_stats_serialize(stats: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('span_stats_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function span_stats_transfn(state: Ptr, s: Ptr, nbins: number): Ptr {
	const _r = callPtr('span_stats_transfn_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(state), ptrArgVal(s), nbins]);
	checkMeosError();
	return _r;
}

export function stats_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('stats_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function statsstate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('statsstate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function statsstate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('statsstate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function bigint_get_bin(value: bigint, vsize: bigint, vorigin: bigint): bigint {
	const _r = call<bigint>('bigint_get_bin_w', 'bigint', ['bigint', 'bigint', 'bigint'], [value, vsize, vorigin]);
	checkMeosError();
	return _r;
}

export function bigintspan_bins(s: Ptr, vsize: bigint, vorigin: bigint, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('bigintspan_bins_w', [ptrArgType(), 'bigint', 'bigint', 'number', ptrArgType()], [ptrArgVal(s), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function bigintspan_get_bin(value: bigint, vsize: bigint, vorigin: bigint): Ptr {
	const _r = callPtr('bigintspan_get_bin_w', ['bigint', 'bigint', 'bigint'], [value, vsize, vorigin]);
	checkMeosError();
	return _r;
}

export function bigintspanset_bins(ss: Ptr, vsize: bigint, vorigin: bigint, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('bigintspanset_bins_w', [ptrArgType(), 'bigint', 'bigint', 'number', ptrArgType()], [ptrArgVal(ss), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function date_get_bin(d: DateADT, duration: Ptr, torigin: DateADT): DateADT {
	const _r = call<DateADT>('date_get_bin_w', 'number', ['number', ptrArgType(), 'number'], [d, ptrArgVal(duration), torigin]);
	checkMeosError();
	return _r;
}

export function datespan_bins(s: Ptr, duration: Ptr, torigin: DateADT, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('datespan_bins_w', [ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(s), ptrArgVal(duration), torigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function datespan_get_bin(d: DateADT, duration: Ptr, torigin: DateADT): Ptr {
	const _r = callPtr('datespan_get_bin_w', ['number', ptrArgType(), 'number'], [d, ptrArgVal(duration), torigin]);
	checkMeosError();
	return _r;
}

export function datespanset_bins(ss: Ptr, duration: Ptr, torigin: DateADT, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('datespanset_bins_w', [ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(ss), ptrArgVal(duration), torigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function float_get_bin(value: number, vsize: number, vorigin: number): number {
	const _r = call<number>('float_get_bin_w', 'number', ['number', 'number', 'number'], [value, vsize, vorigin]);
	checkMeosError();
	return _r;
}

export function floatspan_bins(s: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('floatspan_bins_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(s), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function floatspan_get_bin(value: number, vsize: number, vorigin: number): Ptr {
	const _r = callPtr('floatspan_get_bin_w', ['number', 'number', 'number'], [value, vsize, vorigin]);
	checkMeosError();
	return _r;
}

export function floatspanset_bins(ss: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('floatspanset_bins_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(ss), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function int_get_bin(value: number, vsize: number, vorigin: number): number {
	const _r = call<number>('int_get_bin_w', 'number', ['number', 'number', 'number'], [value, vsize, vorigin]);
	checkMeosError();
	return _r;
}

export function intspan_bins(s: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('intspan_bins_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(s), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function intspan_get_bin(value: number, vsize: number, vorigin: number): Ptr {
	const _r = callPtr('intspan_get_bin_w', ['number', 'number', 'number'], [value, vsize, vorigin]);
	checkMeosError();
	return _r;
}

export function intspanset_bins(ss: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('intspanset_bins_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(ss), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function timestamptz_get_bin(t: TimestampTz, duration: Ptr, torigin: TimestampTz, zone: string): TimestampTz {
	const _r = call<bigint>('timestamptz_get_bin_w', 'bigint', ['bigint', ptrArgType(), 'bigint', 'string'], [t, ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function tstzspan_bins(s: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tstzspan_bins_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(s), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tstzspan_get_bin(t: TimestampTz, duration: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('tstzspan_get_bin_w', ['bigint', ptrArgType(), 'bigint', 'string'], [t, ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function tstzspanset_bins(ss: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tstzspanset_bins_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(ss), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbox_as_hexwkb(bbox: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('tbox_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(_sizeOut)]));
}

export function tbox_as_wkb(bbox: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('tbox_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function tbox_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('tbox_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function tbox_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('tbox_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function tbox_in(str: string): Ptr {
	const _r = callPtr('tbox_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tbox_out(bbox: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tbox_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), maxdd, ptrArgVal(_sizeOut)]));
}

export function float_timestamptz_to_tbox(d: number, t: TimestampTz): Ptr {
	const _r = callPtr('float_timestamptz_to_tbox_w', ['number', 'bigint'], [d, t]);
	checkMeosError();
	return _r;
}

export function float_tstzspan_to_tbox(d: number, s: Ptr): Ptr {
	const _r = callPtr('float_tstzspan_to_tbox_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function int_timestamptz_to_tbox(i: number, t: TimestampTz): Ptr {
	const _r = callPtr('int_timestamptz_to_tbox_w', ['number', 'bigint'], [i, t]);
	checkMeosError();
	return _r;
}

export function bigint_timestamptz_to_tbox(i: bigint, t: TimestampTz): Ptr {
	const _r = callPtr('bigint_timestamptz_to_tbox_w', ['bigint', 'bigint'], [i, t]);
	checkMeosError();
	return _r;
}

export function int_tstzspan_to_tbox(i: number, s: Ptr): Ptr {
	const _r = callPtr('int_tstzspan_to_tbox_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function bigint_tstzspan_to_tbox(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('bigint_tstzspan_to_tbox_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function numspan_tstzspan_to_tbox(s: Ptr, p: Ptr): Ptr {
	const _r = callPtr('numspan_tstzspan_to_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(p)]);
	checkMeosError();
	return _r;
}

export function numspan_timestamptz_to_tbox(span: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('numspan_timestamptz_to_tbox_w', [ptrArgType(), 'bigint'], [ptrArgVal(span), t]);
	checkMeosError();
	return _r;
}

export function tbox_copy(bbox: Ptr): Ptr {
	const _r = callPtr('tbox_copy_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tbox_make(s: Ptr, p: Ptr): Ptr {
	const _r = callPtr('tbox_make_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(p)]);
	checkMeosError();
	return _r;
}

export function float_to_tbox(d: number): Ptr {
	const _r = callPtr('float_to_tbox_w', ['number'], [d]);
	checkMeosError();
	return _r;
}

export function int_to_tbox(i: number): Ptr {
	const _r = callPtr('int_to_tbox_w', ['number'], [i]);
	checkMeosError();
	return _r;
}

export function bigint_to_tbox(i: bigint): Ptr {
	const _r = callPtr('bigint_to_tbox_w', ['bigint'], [i]);
	checkMeosError();
	return _r;
}

export function set_to_tbox(s: Ptr): Ptr {
	const _r = callPtr('set_to_tbox_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function span_to_tbox(s: Ptr): Ptr {
	const _r = callPtr('span_to_tbox_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function spanset_to_tbox(ss: Ptr): Ptr {
	const _r = callPtr('spanset_to_tbox_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tbox_to_intspan(bbox: Ptr): Ptr {
	const _r = callPtr('tbox_to_intspan_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tbox_to_bigintspan(bbox: Ptr): Ptr {
	const _r = callPtr('tbox_to_bigintspan_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tbox_to_floatspan(bbox: Ptr): Ptr {
	const _r = callPtr('tbox_to_floatspan_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tbox_to_span(bbox: Ptr): Ptr {
	const _r = callPtr('tbox_to_span_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tbox_to_tstzspan(bbox: Ptr): Ptr {
	const _r = callPtr('tbox_to_tstzspan_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_tbox(t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_to_tbox_w', ['bigint'], [t]);
	checkMeosError();
	return _r;
}

export function tbox_hash(bbox: Ptr): number {
	const _r = (call<number>('tbox_hash_w', 'number', [ptrArgType()], [ptrArgVal(bbox)])) >>> 0;
	checkMeosError();
	return _r;
}

export function tbox_hash_extended(bbox: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('tbox_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(bbox), seed]));
	checkMeosError();
	return _r;
}

export function tbox_hast(bbox: Ptr): boolean {
	const _r = call<number>('tbox_hast_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_hasx(bbox: Ptr): boolean {
	const _r = call<number>('tbox_hasx_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_tmax(bbox: Ptr): TimestampTz | null {
	return readAnswer(_out => call<number>('tbox_tmax_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tbox_tmax_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('tbox_tmax_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tbox_tmin(bbox: Ptr): TimestampTz | null {
	return readAnswer(_out => call<number>('tbox_tmin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tbox_tmin_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('tbox_tmin_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tbox_xmax(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('tbox_xmax_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function tbox_xmax_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('tbox_xmax_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tbox_xmin(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('tbox_xmin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function tbox_xmin_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('tbox_xmin_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tboxfloat_xmax(bbox: Ptr): number {
	const _r = call<number>('tboxfloat_xmax_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tboxfloat_xmin(bbox: Ptr): number {
	const _r = call<number>('tboxfloat_xmin_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tboxint_xmax(bbox: Ptr): number {
	const _r = call<number>('tboxint_xmax_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tboxbigint_xmax(bbox: Ptr): bigint {
	const _r = call<bigint>('tboxbigint_xmax_w', 'bigint', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tboxint_xmin(bbox: Ptr): number {
	const _r = call<number>('tboxint_xmin_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tboxbigint_xmin(bbox: Ptr): bigint {
	const _r = call<bigint>('tboxbigint_xmin_w', 'bigint', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tfloatbox_expand(bbox: Ptr, d: number): Ptr {
	const _r = callPtr('tfloatbox_expand_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), d]);
	checkMeosError();
	return _r;
}

export function tintbox_expand(bbox: Ptr, i: number): Ptr {
	const _r = callPtr('tintbox_expand_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), i]);
	checkMeosError();
	return _r;
}

export function tbox_expand_time(bbox: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tbox_expand_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tbox_round(bbox: Ptr, maxdd: number): Ptr {
	const _r = callPtr('tbox_round_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), maxdd]);
	checkMeosError();
	return _r;
}

export function tfloatbox_scale_value(bbox: Ptr, width: number): Ptr {
	const _r = callPtr('tfloatbox_scale_value_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), width]);
	checkMeosError();
	return _r;
}

export function tfloatbox_shift_scale_value(bbox: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('tfloatbox_shift_scale_value_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(bbox), shift, width]);
	checkMeosError();
	return _r;
}

export function tfloatbox_shift_value(bbox: Ptr, shift: number): Ptr {
	const _r = callPtr('tfloatbox_shift_value_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), shift]);
	checkMeosError();
	return _r;
}

export function tintbox_scale_value(bbox: Ptr, width: number): Ptr {
	const _r = callPtr('tintbox_scale_value_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), width]);
	checkMeosError();
	return _r;
}

export function tintbox_shift_scale_value(bbox: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('tintbox_shift_scale_value_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(bbox), shift, width]);
	checkMeosError();
	return _r;
}

export function tintbox_shift_value(bbox: Ptr, shift: number): Ptr {
	const _r = callPtr('tintbox_shift_value_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), shift]);
	checkMeosError();
	return _r;
}

export function tbox_scale_time(bbox: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tbox_scale_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tbox_shift_scale_time(bbox: Ptr, shift: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('tbox_shift_scale_time_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(shift), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function tbox_shift_time(bbox: Ptr, shift: Ptr): Ptr {
	const _r = callPtr('tbox_shift_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(shift)]);
	checkMeosError();
	return _r;
}

export function tbigintbox_expand(bbox: Ptr, i: bigint): Ptr {
	const _r = callPtr('tbigintbox_expand_w', [ptrArgType(), 'bigint'], [ptrArgVal(bbox), i]);
	checkMeosError();
	return _r;
}

export function tbigintbox_scale_value(bbox: Ptr, width: bigint): Ptr {
	const _r = callPtr('tbigintbox_scale_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(bbox), width]);
	checkMeosError();
	return _r;
}

export function tbigintbox_shift_scale_value(bbox: Ptr, shift: bigint, width: bigint): Ptr {
	const _r = callPtr('tbigintbox_shift_scale_value_w', [ptrArgType(), 'bigint', 'bigint'], [ptrArgVal(bbox), shift, width]);
	checkMeosError();
	return _r;
}

export function tbigintbox_shift_value(bbox: Ptr, shift: bigint): Ptr {
	const _r = callPtr('tbigintbox_shift_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(bbox), shift]);
	checkMeosError();
	return _r;
}

export function union_tbox_tbox(box1: Ptr, box2: Ptr, strict: boolean): Ptr {
	const _r = callPtr('union_tbox_tbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(box1), ptrArgVal(box2), strict ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function intersection_tbox_tbox(box1: Ptr, box2: Ptr): Ptr {
	const _r = callPtr('intersection_tbox_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r;
}

export function adjacent_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('adjacent_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('contained_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('contains_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overlaps_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('same_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('after_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('before_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('left_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overafter_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overbefore_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overleft_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overright_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tbox_tbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('right_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('adjacent_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('adjacent_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('contains_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('contains_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overlaps_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overlaps_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('same_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('same_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('after_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('after_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('before_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('before_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('left_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('left_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overafter_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overafter_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overbefore_tbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tstzspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbefore_tstzspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overleft_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overleft_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overright_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overright_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_numspan_tbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('right_numspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tbox_numspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('right_tbox_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('adjacent_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contained_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contains_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overlaps_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('same_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('after_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('after_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('before_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('before_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overafter_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overafter_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overbefore_tbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tstzspanset_tbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbefore_tstzspanset_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_cmp(box1: Ptr, box2: Ptr): number {
	const _r = call<number>('tbox_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r;
}

export function tbox_eq(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tbox_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_ge(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tbox_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_gt(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tbox_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_le(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tbox_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_lt(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tbox_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_ne(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tbox_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbox_sortkey(bbox: Ptr, size: Ptr): Ptr {
	const _r = callPtr('tbox_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function tbool_from_mfjson(str: string): Ptr {
	const _r = callPtr('tbool_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tbool_in(str: string): Ptr {
	const _r = callPtr('tbool_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function temporal_as_hexwkb(temp: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('temporal_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), variant, ptrArgVal(_sizeOut)]));
}

export function temporal_as_mfjson(temp: Ptr, option: number, flags: number, maxdd: number, srs: string | null): string {
	return readString(_sizeOut => callPtr('temporal_as_mfjson_w', [ptrArgType(), 'number', 'number', 'number', 'string', ptrArgType()], [ptrArgVal(temp), option, flags, maxdd, srs, ptrArgVal(_sizeOut)]));
}

export function temporal_as_wkb(temp: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('temporal_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function wkb_variant_from_endian(endian: string | null): number {
	const _r = call<number>('wkb_variant_from_endian_w', 'number', ['string'], [endian]);
	checkMeosError();
	return _r;
}

export function interptype_name(interp: number): string {
	const _r = call<string>('interptype_name_w', 'string', ['number'], [interp]);
	checkMeosError();
	return _r;
}

export function interptype_from_string(str: string): number {
	const _r = call<number>('interptype_from_string_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tempsubtype_name(subtype: number): string {
	const _r = call<string>('tempsubtype_name_w', 'string', ['number'], [subtype]);
	checkMeosError();
	return _r;
}

export function tempsubtype_from_string(str: string): number {
	const _r = call<number>('tempsubtype_from_string_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function temporal_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('temporal_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function temporal_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('temporal_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function temporal_out(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('temporal_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function temparr_out(temparr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('temparr_out_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temparr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function tfloat_from_mfjson(str: string): Ptr {
	const _r = callPtr('tfloat_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tfloat_in(str: string): Ptr {
	const _r = callPtr('tfloat_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tint_from_mfjson(str: string): Ptr {
	const _r = callPtr('tint_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tbigint_from_mfjson(str: string): Ptr {
	const _r = callPtr('tbigint_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tint_in(str: string): Ptr {
	const _r = callPtr('tint_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tbigint_in(str: string): Ptr {
	const _r = callPtr('tbigint_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function ttext_from_mfjson(str: string): Ptr {
	const _r = callPtr('ttext_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function ttext_in(str: string): Ptr {
	const _r = callPtr('ttext_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tbool_from_base_temp(b: boolean, temp: Ptr): Ptr {
	const _r = callPtr('tbool_from_base_temp_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tboolinst_make(b: boolean, t: TimestampTz): Ptr {
	const _r = callPtr('tboolinst_make_w', ['number', 'bigint'], [b ? 1 : 0, t]);
	checkMeosError();
	return _r;
}

export function tboolseq_from_base_tstzset(b: boolean, s: Ptr): Ptr {
	const _r = callPtr('tboolseq_from_base_tstzset_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tboolseq_from_base_tstzspan(b: boolean, s: Ptr): Ptr {
	const _r = callPtr('tboolseq_from_base_tstzspan_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tboolseqset_from_base_tstzspanset(b: boolean, ss: Ptr): Ptr {
	const _r = callPtr('tboolseqset_from_base_tstzspanset_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function temporal_copy(temp: Ptr): Ptr {
	const _r = callPtr('temporal_copy_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_from_base_temp(d: number, temp: Ptr): Ptr {
	const _r = callPtr('tfloat_from_base_temp_w', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloatinst_make(d: number, t: TimestampTz): Ptr {
	const _r = callPtr('tfloatinst_make_w', ['number', 'bigint'], [d, t]);
	checkMeosError();
	return _r;
}

export function tfloatseq_from_base_tstzset(d: number, s: Ptr): Ptr {
	const _r = callPtr('tfloatseq_from_base_tstzset_w', ['number', ptrArgType()], [d, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tfloatseq_from_base_tstzspan(d: number, s: Ptr, interp: number): Ptr {
	const _r = callPtr('tfloatseq_from_base_tstzspan_w', ['number', ptrArgType(), 'number'], [d, ptrArgVal(s), interp]);
	checkMeosError();
	return _r;
}

export function tfloatseqset_from_base_tstzspanset(d: number, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tfloatseqset_from_base_tstzspanset_w', ['number', ptrArgType(), 'number'], [d, ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function tint_from_base_temp(i: number, temp: Ptr): Ptr {
	const _r = callPtr('tint_from_base_temp_w', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_from_base_temp(i: bigint, temp: Ptr): Ptr {
	const _r = callPtr('tbigint_from_base_temp_w', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tintinst_make(i: number, t: TimestampTz): Ptr {
	const _r = callPtr('tintinst_make_w', ['number', 'bigint'], [i, t]);
	checkMeosError();
	return _r;
}

export function tbigintinst_make(i: bigint, t: TimestampTz): Ptr {
	const _r = callPtr('tbigintinst_make_w', ['bigint', 'bigint'], [i, t]);
	checkMeosError();
	return _r;
}

export function tintseq_from_base_tstzset(i: number, s: Ptr): Ptr {
	const _r = callPtr('tintseq_from_base_tstzset_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tbigintseq_from_base_tstzset(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('tbigintseq_from_base_tstzset_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tintseq_from_base_tstzspan(i: number, s: Ptr): Ptr {
	const _r = callPtr('tintseq_from_base_tstzspan_w', ['number', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tbigintseq_from_base_tstzspan(i: bigint, s: Ptr): Ptr {
	const _r = callPtr('tbigintseq_from_base_tstzspan_w', ['bigint', ptrArgType()], [i, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tintseqset_from_base_tstzspanset(i: number, ss: Ptr): Ptr {
	const _r = callPtr('tintseqset_from_base_tstzspanset_w', ['number', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tbigintseqset_from_base_tstzspanset(i: bigint, ss: Ptr): Ptr {
	const _r = callPtr('tbigintseqset_from_base_tstzspanset_w', ['bigint', ptrArgType()], [i, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tsequence_make(instants: Ptr, count: number, lower_inc: boolean, upper_inc: boolean, interp: number, normalize: boolean): Ptr {
	const _r = callPtr('tsequence_make_w', [ptrArgType(), 'number', 'number', 'number', 'number', 'number'], [ptrArgVal(instants), count, lower_inc ? 1 : 0, upper_inc ? 1 : 0, interp, normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tsequenceset_make(sequences: Ptr, count: number, normalize: boolean): Ptr {
	const _r = callPtr('tsequenceset_make_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(sequences), count, normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tsequenceset_make_gaps(instants: Ptr, count: number, interp: number, maxt: Ptr, maxdist: number): Ptr {
	const _r = callPtr('tsequenceset_make_gaps_w', [ptrArgType(), 'number', 'number', ptrArgType(), 'number'], [ptrArgVal(instants), count, interp, ptrArgVal(maxt), maxdist]);
	checkMeosError();
	return _r;
}

export function ttext_from_base_temp(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('ttext_from_base_temp_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttextinst_make(txt: string, t: TimestampTz): Ptr {
	const _r = callPtr('ttextinst_make_w', ['string', 'bigint'], [txt, t]);
	checkMeosError();
	return _r;
}

export function ttextseq_from_base_tstzset(txt: string, s: Ptr): Ptr {
	const _r = callPtr('ttextseq_from_base_tstzset_w', ['string', ptrArgType()], [txt, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function ttextseq_from_base_tstzspan(txt: string, s: Ptr): Ptr {
	const _r = callPtr('ttextseq_from_base_tstzspan_w', ['string', ptrArgType()], [txt, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function ttextseqset_from_base_tstzspanset(txt: string, ss: Ptr): Ptr {
	const _r = callPtr('ttextseqset_from_base_tstzspanset_w', ['string', ptrArgType()], [txt, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tbool_to_tint(temp: Ptr): Ptr {
	const _r = callPtr('tbool_to_tint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_to_tstzspan(temp: Ptr): Ptr {
	const _r = callPtr('temporal_to_tstzspan_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_to_tint(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_to_tint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_to_tbigint(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_to_tbigint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_to_tfloat(temp: Ptr): Ptr {
	const _r = callPtr('tint_to_tfloat_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_to_tbigint(temp: Ptr): Ptr {
	const _r = callPtr('tint_to_tbigint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_to_tint(temp: Ptr): Ptr {
	const _r = callPtr('tbigint_to_tint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_to_tfloat(temp: Ptr): Ptr {
	const _r = callPtr('tbigint_to_tfloat_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_to_span(temp: Ptr): Ptr {
	const _r = callPtr('tnumber_to_span_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_to_tbox(temp: Ptr): Ptr {
	const _r = callPtr('tnumber_to_tbox_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbool_end_value(temp: Ptr): boolean {
	const _r = call<number>('tbool_end_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbool_start_value(temp: Ptr): boolean {
	const _r = call<number>('tbool_start_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbool_value(temp: Ptr): boolean {
	const _r = call<number>('tbool_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function tbool_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): boolean | null {
	return readAnswer(_out => call<number>('tbool_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tbool_value_n(temp: Ptr, n: number): boolean | null {
	return readAnswer(_out => call<number>('tbool_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tbool_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tbool_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbool_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tbool_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_duration(temp: Ptr, boundspan: boolean): Ptr {
	const _r = callPtr('temporal_duration_w', [ptrArgType(), 'number'], [ptrArgVal(temp), boundspan ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_end_instant(temp: Ptr): Ptr {
	const _r = callPtr('temporal_end_instant_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_end_sequence(temp: Ptr): Ptr {
	const _r = callPtr('temporal_end_sequence_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_end_timestamptz(temp: Ptr): TimestampTz {
	const _r = call<bigint>('temporal_end_timestamptz_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_hash(temp: Ptr): number {
	const _r = (call<number>('temporal_hash_w', 'number', [ptrArgType()], [ptrArgVal(temp)])) >>> 0;
	checkMeosError();
	return _r;
}

export function temporal_hash_extended(temp: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('temporal_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(temp), seed]));
	checkMeosError();
	return _r;
}

export function temporal_instant_n(temp: Ptr, n: number): Ptr {
	const _r = callPtr('temporal_instant_n_w', [ptrArgType(), 'number'], [ptrArgVal(temp), n]);
	checkMeosError();
	return _r;
}

export function temporal_instants(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_instants_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_interp(temp: Ptr): string {
	const _r = call<string>('temporal_interp_w', 'string', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_lower_inc(temp: Ptr): boolean {
	const _r = call<number>('temporal_lower_inc_w', 'number', [ptrArgType()], [ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_max_instant(temp: Ptr): Ptr {
	const _r = callPtr('temporal_max_instant_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_mem_size(temp: Ptr): number {
	const _r = call<number>('temporal_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_min_instant(temp: Ptr): Ptr {
	const _r = callPtr('temporal_min_instant_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_num_instants(temp: Ptr): number {
	const _r = call<number>('temporal_num_instants_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_num_sequences(temp: Ptr): number {
	const _r = call<number>('temporal_num_sequences_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_num_timestamps(temp: Ptr): number {
	const _r = call<number>('temporal_num_timestamps_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_segment_max_duration(temp: Ptr, duration: Ptr, strict: boolean): Ptr {
	const _r = callPtr('temporal_segment_max_duration_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(duration), strict ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_segment_min_duration(temp: Ptr, duration: Ptr, strict: boolean): Ptr {
	const _r = callPtr('temporal_segment_min_duration_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(duration), strict ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_segments(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_segments_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_sequence_n(temp: Ptr, i: number): Ptr {
	const _r = callPtr('temporal_sequence_n_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function temporal_sequences(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_sequences_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_start_instant(temp: Ptr): Ptr {
	const _r = callPtr('temporal_start_instant_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_start_sequence(temp: Ptr): Ptr {
	const _r = callPtr('temporal_start_sequence_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_start_timestamptz(temp: Ptr): TimestampTz {
	const _r = call<bigint>('temporal_start_timestamptz_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_stops(temp: Ptr, maxdist: number, minduration: Ptr): Ptr {
	const _r = callPtr('temporal_stops_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdist, ptrArgVal(minduration)]);
	checkMeosError();
	return _r;
}

export function temporal_subtype(temp: Ptr): string {
	const _r = call<string>('temporal_subtype_w', 'string', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_basetype_name(temp: Ptr): string {
	const _r = call<string>('temporal_basetype_name_w', 'string', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_time(temp: Ptr): Ptr {
	const _r = callPtr('temporal_time_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_timestamps(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_timestamps_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_timestamptz_n(temp: Ptr, n: number): TimestampTz | null {
	return readAnswer(_out => call<number>('temporal_timestamptz_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function temporal_upper_inc(temp: Ptr): boolean {
	const _r = call<number>('temporal_upper_inc_w', 'number', [ptrArgType()], [ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_valueset(temp: Ptr): Ptr {
	const _r = callPtr('temporal_valueset_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_end_value(temp: Ptr): number {
	const _r = call<number>('tfloat_end_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_min_value(temp: Ptr): number {
	const _r = call<number>('tfloat_min_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_max_value(temp: Ptr): number {
	const _r = call<number>('tfloat_max_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_start_value(temp: Ptr): number {
	const _r = call<number>('tfloat_start_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_value(temp: Ptr): number {
	const _r = call<number>('tfloat_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): number | null {
	return readAnswer(_out => call<number>('tfloat_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function tfloat_value_n(temp: Ptr, n: number): number | null {
	return readAnswer(_out => call<number>('tfloat_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function tfloat_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tfloat_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloat_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tfloat_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tinstant_timestamptz(inst: Ptr): TimestampTz {
	const _r = call<bigint>('tinstant_timestamptz_w', 'bigint', [ptrArgType()], [ptrArgVal(inst)]);
	checkMeosError();
	return _r;
}

export function tint_end_value(temp: Ptr): number {
	const _r = call<number>('tint_end_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_end_value(temp: Ptr): bigint {
	const _r = call<bigint>('tbigint_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_max_value(temp: Ptr): number {
	const _r = call<number>('tint_max_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_max_value(temp: Ptr): bigint {
	const _r = call<bigint>('tbigint_max_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_min_value(temp: Ptr): number {
	const _r = call<number>('tint_min_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_min_value(temp: Ptr): bigint {
	const _r = call<bigint>('tbigint_min_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_start_value(temp: Ptr): number {
	const _r = call<number>('tint_start_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_start_value(temp: Ptr): bigint {
	const _r = call<bigint>('tbigint_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_value(temp: Ptr): number {
	const _r = call<number>('tint_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_value(temp: Ptr): bigint {
	const _r = call<bigint>('tbigint_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): bigint | null {
	return readAnswer(_out => call<number>('tbigint_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tint_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): number | null {
	return readAnswer(_out => call<number>('tint_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => _v.getInt32(0, true));
}

export function tint_value_n(temp: Ptr, n: number): number | null {
	return readAnswer(_out => call<number>('tint_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getInt32(0, true));
}

export function tbigint_value_n(temp: Ptr, n: number): bigint | null {
	return readAnswer(_out => call<number>('tbigint_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tint_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tint_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tint_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tint_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tbigint_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tbigint_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnumber_avg_value(temp: Ptr): number {
	const _r = call<number>('tnumber_avg_value_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_integral(temp: Ptr): number {
	const _r = call<number>('tnumber_integral_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_twavg(temp: Ptr): number {
	const _r = call<number>('tnumber_twavg_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_valuespans(temp: Ptr): Ptr {
	const _r = callPtr('tnumber_valuespans_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttext_end_value(temp: Ptr): string {
	const _p = callPtr('ttext_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function ttext_max_value(temp: Ptr): string {
	const _p = callPtr('ttext_max_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function ttext_min_value(temp: Ptr): string {
	const _p = callPtr('ttext_min_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function ttext_start_value(temp: Ptr): string {
	const _p = callPtr('ttext_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function ttext_value(temp: Ptr): string {
	const _p = callPtr('ttext_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function ttext_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): string | null {
	return readAnswer(_out => call<number>('ttext_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => takeString(Number(_v.getBigUint64(0, true))));
}

export function ttext_value_n(temp: Ptr, n: number): string | null {
	return readAnswer(_out => call<number>('ttext_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => takeString(Number(_v.getBigUint64(0, true))));
}

export function ttext_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('ttext_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function ttext_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('ttext_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function float_degrees(value: number, normalize: boolean): number {
	const _r = call<number>('float_degrees_w', 'number', ['number', 'number'], [value, normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function float_round(d: number, maxdd: number): number {
	const _r = call<number>('float_round_w', 'number', ['number', 'number'], [d, maxdd]);
	checkMeosError();
	return _r;
}

export function temparr_round(temparr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('temparr_round_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temparr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function temporal_occurrence(temp: Ptr, reference: TimestampTz, origin: TimestampTz): Ptr {
	const _r = callPtr('temporal_occurrence_w', [ptrArgType(), 'bigint', 'bigint'], [ptrArgVal(temp), reference, origin]);
	checkMeosError();
	return _r;
}

export function temporal_occurrence_origins(temp: Ptr, reference: TimestampTz, origins: Ptr, s: Ptr): Ptr {
	const _r = callPtr('temporal_occurrence_origins_w', [ptrArgType(), 'bigint', ptrArgType(), ptrArgType()], [ptrArgVal(temp), reference, ptrArgVal(origins), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function temporal_occurrences(temp: Ptr, reference: TimestampTz, origins: Ptr, s: Ptr, occ_origins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_occurrences_w', [ptrArgType(), 'bigint', ptrArgType(), ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), reference, ptrArgVal(origins), ptrArgVal(s), ptrArgVal(occ_origins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_occurrences_rows(origins: number, origins_length: number, duration: number, s: Ptr): number {
	const _r = call<number>('temporal_occurrences_rows_w', 'number', ['number', 'number', 'number', ptrArgType()], [origins, origins_length, duration, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function temporal_round(temp: Ptr, maxdd: number): Ptr {
	const _r = callPtr('temporal_round_w', [ptrArgType(), 'number'], [ptrArgVal(temp), maxdd]);
	checkMeosError();
	return _r;
}

export function temporal_scale_time(temp: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('temporal_scale_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function temporal_set_interp(temp: Ptr, interp: number): Ptr {
	const _r = callPtr('temporal_set_interp_w', [ptrArgType(), 'number'], [ptrArgVal(temp), interp]);
	checkMeosError();
	return _r;
}

export function temporal_shift_scale_time(temp: Ptr, shift: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('temporal_shift_scale_time_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(shift), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function temporal_shift_time(temp: Ptr, shift: Ptr): Ptr {
	const _r = callPtr('temporal_shift_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(shift)]);
	checkMeosError();
	return _r;
}

export function temporal_as_tinstant(temp: Ptr): Ptr {
	const _r = callPtr('temporal_as_tinstant_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_as_tsequence(temp: Ptr, interp: number): Ptr {
	const _r = callPtr('temporal_as_tsequence_w', [ptrArgType(), 'number'], [ptrArgVal(temp), interp]);
	checkMeosError();
	return _r;
}

export function temporal_as_tsequenceset(temp: Ptr, interp: number): Ptr {
	const _r = callPtr('temporal_as_tsequenceset_w', [ptrArgType(), 'number'], [ptrArgVal(temp), interp]);
	checkMeosError();
	return _r;
}

export function tfloat_ceil(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_ceil_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_degrees(temp: Ptr, normalize: boolean): Ptr {
	const _r = callPtr('tfloat_degrees_w', [ptrArgType(), 'number'], [ptrArgVal(temp), normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tfloat_floor(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_floor_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_radians(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_radians_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_scale_value(temp: Ptr, width: number): Ptr {
	const _r = callPtr('tfloat_scale_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), width]);
	checkMeosError();
	return _r;
}

export function tfloat_shift_scale_value(temp: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('tfloat_shift_scale_value_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), shift, width]);
	checkMeosError();
	return _r;
}

export function tfloat_shift_value(temp: Ptr, shift: number): Ptr {
	const _r = callPtr('tfloat_shift_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), shift]);
	checkMeosError();
	return _r;
}

export function tint_scale_value(temp: Ptr, width: number): Ptr {
	const _r = callPtr('tint_scale_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), width]);
	checkMeosError();
	return _r;
}

export function tbigint_scale_value(temp: Ptr, width: bigint): Ptr {
	const _r = callPtr('tbigint_scale_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), width]);
	checkMeosError();
	return _r;
}

export function tint_shift_scale_value(temp: Ptr, shift: number, width: number): Ptr {
	const _r = callPtr('tint_shift_scale_value_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), shift, width]);
	checkMeosError();
	return _r;
}

export function tbigint_shift_scale_value(temp: Ptr, shift: bigint, width: bigint): Ptr {
	const _r = callPtr('tbigint_shift_scale_value_w', [ptrArgType(), 'bigint', 'bigint'], [ptrArgVal(temp), shift, width]);
	checkMeosError();
	return _r;
}

export function tint_shift_value(temp: Ptr, shift: number): Ptr {
	const _r = callPtr('tint_shift_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), shift]);
	checkMeosError();
	return _r;
}

export function tbigint_shift_value(temp: Ptr, shift: bigint): Ptr {
	const _r = callPtr('tbigint_shift_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), shift]);
	checkMeosError();
	return _r;
}

export function temporal_append_tinstant(temp: Ptr, inst: Ptr, interp: number, maxdist: number, maxt: Ptr, expand: boolean): Ptr {
	const _r = callPtr('temporal_append_tinstant_w', [ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(inst), interp, maxdist, ptrArgVal(maxt), expand ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_append_tsequence(temp: Ptr, seq: Ptr, expand: boolean): Ptr {
	const _r = callPtr('temporal_append_tsequence_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(seq), expand ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_delete_timestamptz(temp: Ptr, t: TimestampTz, connect: boolean): Ptr {
	const _r = callPtr('temporal_delete_timestamptz_w', [ptrArgType(), 'bigint', 'number'], [ptrArgVal(temp), t, connect ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_delete_tstzset(temp: Ptr, s: Ptr, connect: boolean): Ptr {
	const _r = callPtr('temporal_delete_tstzset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(s), connect ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_delete_tstzspan(temp: Ptr, s: Ptr, connect: boolean): Ptr {
	const _r = callPtr('temporal_delete_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(s), connect ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_delete_tstzspanset(temp: Ptr, ss: Ptr, connect: boolean): Ptr {
	const _r = callPtr('temporal_delete_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(ss), connect ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_insert(temp1: Ptr, temp2: Ptr, connect: boolean): Ptr {
	const _r = callPtr('temporal_insert_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), connect ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_merge(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('temporal_merge_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function temporal_merge_array(temparr: Ptr, count: number): Ptr {
	const _r = callPtr('temporal_merge_array_w', [ptrArgType(), 'number'], [ptrArgVal(temparr), count]);
	checkMeosError();
	return _r;
}

export function temporal_update(temp1: Ptr, temp2: Ptr, connect: boolean): Ptr {
	const _r = callPtr('temporal_update_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), connect ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tbigint_at_value(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tbigint_at_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tbigint_minus_value(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tbigint_minus_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tbool_at_value(temp: Ptr, b: boolean): Ptr {
	const _r = callPtr('tbool_at_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tbool_minus_value(temp: Ptr, b: boolean): Ptr {
	const _r = callPtr('tbool_minus_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_after_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr {
	const _r = callPtr('temporal_after_timestamptz_w', [ptrArgType(), 'bigint', 'number'], [ptrArgVal(temp), t, strict ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_at_max(temp: Ptr): Ptr {
	const _r = callPtr('temporal_at_max_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_at_min(temp: Ptr): Ptr {
	const _r = callPtr('temporal_at_min_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_at_timestamptz(temp: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('temporal_at_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), t]);
	checkMeosError();
	return _r;
}

export function temporal_at_tstzset(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('temporal_at_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function temporal_at_tstzspan(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('temporal_at_tstzspan_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function temporal_at_tstzspanset(temp: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('temporal_at_tstzspanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function temporal_at_values(temp: Ptr, set: Ptr): Ptr {
	const _r = callPtr('temporal_at_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function temporal_before_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr {
	const _r = callPtr('temporal_before_timestamptz_w', [ptrArgType(), 'bigint', 'number'], [ptrArgVal(temp), t, strict ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_minus_max(temp: Ptr): Ptr {
	const _r = callPtr('temporal_minus_max_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_minus_min(temp: Ptr): Ptr {
	const _r = callPtr('temporal_minus_min_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_minus_timestamptz(temp: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('temporal_minus_timestamptz_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), t]);
	checkMeosError();
	return _r;
}

export function temporal_minus_tstzset(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('temporal_minus_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function temporal_minus_tstzspan(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('temporal_minus_tstzspan_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function temporal_minus_tstzspanset(temp: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('temporal_minus_tstzspanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function temporal_minus_values(temp: Ptr, set: Ptr): Ptr {
	const _r = callPtr('temporal_minus_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function tfloat_at_value(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tfloat_at_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tfloat_minus_value(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tfloat_minus_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tint_at_value(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tint_at_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tint_minus_value(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tint_minus_value_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tnumber_at_span(temp: Ptr, span: Ptr): Ptr {
	const _r = callPtr('tnumber_at_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(span)]);
	checkMeosError();
	return _r;
}

export function tnumber_at_spanset(temp: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('tnumber_at_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tnumber_at_tbox(temp: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('tnumber_at_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tnumber_minus_span(temp: Ptr, span: Ptr): Ptr {
	const _r = callPtr('tnumber_minus_span_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(span)]);
	checkMeosError();
	return _r;
}

export function tnumber_minus_spanset(temp: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('tnumber_minus_spanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tnumber_minus_tbox(temp: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('tnumber_minus_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function ttext_at_value(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('ttext_at_value_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function ttext_minus_value(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('ttext_minus_value_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function temporal_cmp(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('temporal_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function temporal_eq(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('temporal_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_ge(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('temporal_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_gt(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('temporal_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_le(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('temporal_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_lt(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('temporal_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_ne(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('temporal_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_sortkey(temp: Ptr, size: Ptr): Ptr {
	const _r = callPtr('temporal_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function always_eq_bool_tbool(b: boolean, temp: Ptr): number {
	const _r = call<number>('always_eq_bool_tbool_w', 'number', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('always_eq_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('always_eq_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_tbool_bool(temp: Ptr, b: boolean): number {
	const _r = call<number>('always_eq_tbool_bool_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function always_eq_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('always_eq_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('always_eq_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function always_eq_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('always_eq_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_eq_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('always_eq_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('always_eq_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_eq_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('always_eq_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function always_ge_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('always_ge_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ge_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('always_ge_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ge_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ge_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ge_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('always_ge_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ge_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('always_ge_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function always_ge_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('always_ge_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_ge_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('always_ge_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ge_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('always_ge_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_ge_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('always_ge_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function always_gt_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('always_gt_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_gt_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('always_gt_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_gt_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_gt_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_gt_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('always_gt_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_gt_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('always_gt_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function always_gt_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('always_gt_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_gt_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('always_gt_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_gt_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('always_gt_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_gt_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('always_gt_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function always_le_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('always_le_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_le_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('always_le_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_le_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_le_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_le_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('always_le_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_le_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('always_le_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function always_le_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('always_le_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_le_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('always_le_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_le_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('always_le_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_le_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('always_le_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function always_lt_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('always_lt_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_lt_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('always_lt_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_lt_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_lt_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_lt_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('always_lt_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_lt_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('always_lt_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function always_lt_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('always_lt_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_lt_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('always_lt_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_lt_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('always_lt_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_lt_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('always_lt_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function always_ne_bool_tbool(b: boolean, temp: Ptr): number {
	const _r = call<number>('always_ne_bool_tbool_w', 'number', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('always_ne_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('always_ne_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_tbool_bool(temp: Ptr, b: boolean): number {
	const _r = call<number>('always_ne_tbool_bool_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function always_ne_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('always_ne_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('always_ne_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function always_ne_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('always_ne_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_ne_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('always_ne_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('always_ne_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function always_ne_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('always_ne_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function always_overlaps_tbox_tnumber(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_overlaps_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_temporal_tstzspan(temp: Ptr, s: Ptr): number | null {
	const _r = call<number>('always_overlaps_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_temporal_tstzspanset(temp: Ptr, ss: Ptr): number | null {
	const _r = call<number>('always_overlaps_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tnumber_tbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tstzspan_temporal(s: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tstzspanset_temporal(ss: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_bool_tbool(b: boolean, temp: Ptr): number {
	const _r = call<number>('ever_eq_bool_tbool_w', 'number', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('ever_eq_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('ever_eq_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_tbool_bool(temp: Ptr, b: boolean): number {
	const _r = call<number>('ever_eq_tbool_bool_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function ever_eq_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('ever_eq_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('ever_eq_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function ever_eq_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('ever_eq_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_eq_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('ever_eq_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('ever_eq_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_eq_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('ever_eq_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function ever_ge_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('ever_ge_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ge_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('ever_ge_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ge_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ge_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ge_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('ever_ge_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ge_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('ever_ge_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function ever_ge_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('ever_ge_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_ge_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('ever_ge_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ge_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('ever_ge_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_ge_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('ever_ge_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function ever_gt_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('ever_gt_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_gt_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('ever_gt_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_gt_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_gt_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_gt_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('ever_gt_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_gt_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('ever_gt_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function ever_gt_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('ever_gt_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_gt_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('ever_gt_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_gt_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('ever_gt_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_gt_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('ever_gt_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function ever_le_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('ever_le_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_le_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('ever_le_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_le_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_le_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_le_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('ever_le_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_le_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('ever_le_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function ever_le_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('ever_le_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_le_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('ever_le_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_le_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('ever_le_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_le_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('ever_le_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function ever_lt_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('ever_lt_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_lt_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('ever_lt_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_lt_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_lt_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_lt_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('ever_lt_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_lt_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('ever_lt_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function ever_lt_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('ever_lt_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_lt_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('ever_lt_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_lt_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('ever_lt_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_lt_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('ever_lt_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function ever_ne_bool_tbool(b: boolean, temp: Ptr): number {
	const _r = call<number>('ever_ne_bool_tbool_w', 'number', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_float_tfloat(d: number, temp: Ptr): number {
	const _r = call<number>('ever_ne_float_tfloat_w', 'number', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_int_tint(i: number, temp: Ptr): number {
	const _r = call<number>('ever_ne_int_tint_w', 'number', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_tbool_bool(temp: Ptr, b: boolean): number {
	const _r = call<number>('ever_ne_tbool_bool_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function ever_ne_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_text_ttext(txt: string, temp: Ptr): number {
	const _r = call<number>('ever_ne_text_ttext_w', 'number', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('ever_ne_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function ever_ne_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('ever_ne_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_ne_bigint_tbigint(i: bigint, temp: Ptr): number {
	const _r = call<number>('ever_ne_bigint_tbigint_w', 'number', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_tbigint_bigint(temp: Ptr, i: bigint): number {
	const _r = call<number>('ever_ne_tbigint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function ever_ne_ttext_text(temp: Ptr, txt: string): number {
	const _r = call<number>('ever_ne_ttext_text_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function ever_overlaps_tbox_tnumber(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_temporal_temporal(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_overlaps_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_temporal_tstzspan(temp: Ptr, s: Ptr): number | null {
	const _r = call<number>('ever_overlaps_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_temporal_tstzspanset(temp: Ptr, ss: Ptr): number | null {
	const _r = call<number>('ever_overlaps_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tnumber_tbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tstzspan_temporal(s: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tstzspanset_temporal(ss: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_bigint_tbigint(i: bigint, temp: Ptr): Ptr {
	const _r = callPtr('teq_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_bool_tbool(b: boolean, temp: Ptr): Ptr {
	const _r = callPtr('teq_bool_tbool_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_float_tfloat(d: number, temp: Ptr): Ptr {
	const _r = callPtr('teq_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_int_tint(i: number, temp: Ptr): Ptr {
	const _r = callPtr('teq_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tbigint_bigint(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('teq_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function teq_tbool_bool(temp: Ptr, b: boolean): Ptr {
	const _r = callPtr('teq_tbool_bool_w', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function teq_temporal_temporal(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('teq_temporal_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function teq_text_ttext(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('teq_text_ttext_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tfloat_float(temp: Ptr, d: number): Ptr {
	const _r = callPtr('teq_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function teq_tint_int(temp: Ptr, i: number): Ptr {
	const _r = callPtr('teq_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function teq_ttext_text(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('teq_ttext_text_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function tge_bigint_tbigint(i: bigint, temp: Ptr): Ptr {
	const _r = callPtr('tge_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tge_float_tfloat(d: number, temp: Ptr): Ptr {
	const _r = callPtr('tge_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tge_int_tint(i: number, temp: Ptr): Ptr {
	const _r = callPtr('tge_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tge_temporal_temporal(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tge_temporal_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tge_text_ttext(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('tge_text_ttext_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tge_tbigint_bigint(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tge_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tge_tfloat_float(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tge_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tge_tint_int(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tge_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tge_ttext_text(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('tge_ttext_text_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function tgt_bigint_tbigint(i: bigint, temp: Ptr): Ptr {
	const _r = callPtr('tgt_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgt_float_tfloat(d: number, temp: Ptr): Ptr {
	const _r = callPtr('tgt_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgt_int_tint(i: number, temp: Ptr): Ptr {
	const _r = callPtr('tgt_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgt_temporal_temporal(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tgt_temporal_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tgt_text_ttext(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('tgt_text_ttext_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgt_tbigint_bigint(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tgt_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tgt_tfloat_float(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tgt_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tgt_tint_int(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tgt_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tgt_ttext_text(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('tgt_ttext_text_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function tle_bigint_tbigint(i: bigint, temp: Ptr): Ptr {
	const _r = callPtr('tle_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tle_float_tfloat(d: number, temp: Ptr): Ptr {
	const _r = callPtr('tle_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tle_int_tint(i: number, temp: Ptr): Ptr {
	const _r = callPtr('tle_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tle_temporal_temporal(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tle_temporal_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tle_text_ttext(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('tle_text_ttext_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tle_tbigint_bigint(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tle_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tle_tfloat_float(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tle_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tle_tint_int(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tle_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tle_ttext_text(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('tle_ttext_text_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function tlt_bigint_tbigint(i: bigint, temp: Ptr): Ptr {
	const _r = callPtr('tlt_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tlt_float_tfloat(d: number, temp: Ptr): Ptr {
	const _r = callPtr('tlt_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tlt_int_tint(i: number, temp: Ptr): Ptr {
	const _r = callPtr('tlt_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tlt_temporal_temporal(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tlt_temporal_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tlt_text_ttext(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('tlt_text_ttext_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tlt_tbigint_bigint(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tlt_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tlt_tfloat_float(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tlt_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tlt_tint_int(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tlt_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tlt_ttext_text(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('tlt_ttext_text_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function tne_bigint_tbigint(i: bigint, temp: Ptr): Ptr {
	const _r = callPtr('tne_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_bool_tbool(b: boolean, temp: Ptr): Ptr {
	const _r = callPtr('tne_bool_tbool_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_float_tfloat(d: number, temp: Ptr): Ptr {
	const _r = callPtr('tne_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_int_tint(i: number, temp: Ptr): Ptr {
	const _r = callPtr('tne_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tbigint_bigint(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tne_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tne_tbool_bool(temp: Ptr, b: boolean): Ptr {
	const _r = callPtr('tne_tbool_bool_w', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tne_temporal_temporal(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tne_temporal_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tne_text_ttext(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('tne_text_ttext_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tfloat_float(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tne_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tne_tint_int(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tne_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tne_ttext_text(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('tne_ttext_text_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function temporal_spans(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_spans_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_merge_each_n_spans(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('temporal_merge_each_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_merge_n_spans(temp: Ptr, span_count: number, count: Ptr): Ptr {
	const _r = callPtr('temporal_merge_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), span_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_merge_query_spans(temp: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_merge_query_spans_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_split_each_n_spans(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('temporal_split_each_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_split_n_spans(temp: Ptr, span_count: number, count: Ptr): Ptr {
	const _r = callPtr('temporal_split_n_spans_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), span_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnumber_merge_each_n_tboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('tnumber_merge_each_n_tboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnumber_merge_n_tboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('tnumber_merge_n_tboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnumber_merge_query_tboxes(temp: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tnumber_merge_query_tboxes_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnumber_split_each_n_tboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('tnumber_split_each_n_tboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnumber_split_n_tboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('tnumber_split_n_tboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnumber_tboxes(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tnumber_tboxes_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function adjacent_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('adjacent_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('adjacent_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('adjacent_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('adjacent_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('adjacent_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('adjacent_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('adjacent_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('adjacent_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('adjacent_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contained_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contained_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contained_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contains_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contains_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('contains_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contains_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contains_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('contains_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contains_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contains_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contains_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overlaps_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overlaps_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overlaps_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function temporal_time_overlaps(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('temporal_time_overlaps_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('overlaps_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overlaps_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('overlaps_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overlaps_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overlaps_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overlaps_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('same_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('same_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('same_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('same_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('same_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('after_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('after_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('after_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('after_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('after_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('after_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('after_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('after_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('before_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('before_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('before_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('before_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('before_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('before_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('before_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('before_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('left_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('left_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('left_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('left_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('left_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overafter_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('overafter_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overafter_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overafter_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overafter_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overafter_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overafter_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overafter_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overbefore_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_temporal_tstzspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('overbefore_temporal_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_temporal_tstzspanset(temp: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overbefore_temporal_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_temporal_temporal(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overbefore_temporal_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbefore_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overbefore_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tstzspan_temporal(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overbefore_tstzspan_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tstzspanset_temporal(ss: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overbefore_tstzspanset_temporal_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overleft_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overleft_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('overleft_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overleft_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overleft_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overright_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overright_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('overright_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overright_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overright_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_numspan_tnumber(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('right_numspan_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tbox_tnumber(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('right_tbox_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tnumber_numspan(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('right_tnumber_numspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tnumber_tbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('right_tnumber_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tnumber_tnumber(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('right_tnumber_tnumber_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tand_bool_tbool(b: boolean, temp: Ptr): Ptr {
	const _r = callPtr('tand_bool_tbool_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tand_tbool_bool(temp: Ptr, b: boolean): Ptr {
	const _r = callPtr('tand_tbool_bool_w', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tand_tbool_tbool(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tand_tbool_tbool_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tbool_when_true(temp: Ptr): Ptr {
	const _r = callPtr('tbool_when_true_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnot_tbool(temp: Ptr): Ptr {
	const _r = callPtr('tnot_tbool_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tor_bool_tbool(b: boolean, temp: Ptr): Ptr {
	const _r = callPtr('tor_bool_tbool_w', ['number', ptrArgType()], [b ? 1 : 0, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tor_tbool_bool(temp: Ptr, b: boolean): Ptr {
	const _r = callPtr('tor_tbool_bool_w', [ptrArgType(), 'number'], [ptrArgVal(temp), b ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tor_tbool_tbool(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tor_tbool_tbool_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function add_float_tfloat(d: number, tnumber: Ptr): Ptr {
	const _r = callPtr('add_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function add_int_tint(i: number, tnumber: Ptr): Ptr {
	const _r = callPtr('add_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function add_tfloat_float(tnumber: Ptr, d: number): Ptr {
	const _r = callPtr('add_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), d]);
	checkMeosError();
	return _r;
}

export function add_tint_int(tnumber: Ptr, i: number): Ptr {
	const _r = callPtr('add_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function add_bigint_tbigint(i: bigint, tnumber: Ptr): Ptr {
	const _r = callPtr('add_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function add_tbigint_bigint(tnumber: Ptr, i: bigint): Ptr {
	const _r = callPtr('add_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function add_tnumber_tnumber(tnumber1: Ptr, tnumber2: Ptr): Ptr {
	const _r = callPtr('add_tnumber_tnumber_w', [ptrArgType(), ptrArgType()], [ptrArgVal(tnumber1), ptrArgVal(tnumber2)]);
	checkMeosError();
	return _r;
}

export function div_float_tfloat(d: number, tnumber: Ptr): Ptr {
	const _r = callPtr('div_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function div_int_tint(i: number, tnumber: Ptr): Ptr {
	const _r = callPtr('div_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function div_tfloat_float(tnumber: Ptr, d: number): Ptr {
	const _r = callPtr('div_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), d]);
	checkMeosError();
	return _r;
}

export function div_tint_int(tnumber: Ptr, i: number): Ptr {
	const _r = callPtr('div_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function div_bigint_tbigint(i: bigint, tnumber: Ptr): Ptr {
	const _r = callPtr('div_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function div_tbigint_bigint(tnumber: Ptr, i: bigint): Ptr {
	const _r = callPtr('div_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function div_tnumber_tnumber(tnumber1: Ptr, tnumber2: Ptr): Ptr {
	const _r = callPtr('div_tnumber_tnumber_w', [ptrArgType(), ptrArgType()], [ptrArgVal(tnumber1), ptrArgVal(tnumber2)]);
	checkMeosError();
	return _r;
}

export function mul_float_tfloat(d: number, tnumber: Ptr): Ptr {
	const _r = callPtr('mul_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function mul_int_tint(i: number, tnumber: Ptr): Ptr {
	const _r = callPtr('mul_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function mul_tfloat_float(tnumber: Ptr, d: number): Ptr {
	const _r = callPtr('mul_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), d]);
	checkMeosError();
	return _r;
}

export function mul_tint_int(tnumber: Ptr, i: number): Ptr {
	const _r = callPtr('mul_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function mul_bigint_tbigint(i: bigint, tnumber: Ptr): Ptr {
	const _r = callPtr('mul_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function mul_tbigint_bigint(tnumber: Ptr, i: bigint): Ptr {
	const _r = callPtr('mul_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function mul_tnumber_tnumber(tnumber1: Ptr, tnumber2: Ptr): Ptr {
	const _r = callPtr('mul_tnumber_tnumber_w', [ptrArgType(), ptrArgType()], [ptrArgVal(tnumber1), ptrArgVal(tnumber2)]);
	checkMeosError();
	return _r;
}

export function sub_float_tfloat(d: number, tnumber: Ptr): Ptr {
	const _r = callPtr('sub_float_tfloat_w', ['number', ptrArgType()], [d, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function sub_int_tint(i: number, tnumber: Ptr): Ptr {
	const _r = callPtr('sub_int_tint_w', ['number', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function sub_tfloat_float(tnumber: Ptr, d: number): Ptr {
	const _r = callPtr('sub_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), d]);
	checkMeosError();
	return _r;
}

export function sub_tint_int(tnumber: Ptr, i: number): Ptr {
	const _r = callPtr('sub_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function sub_bigint_tbigint(i: bigint, tnumber: Ptr): Ptr {
	const _r = callPtr('sub_bigint_tbigint_w', ['bigint', ptrArgType()], [i, ptrArgVal(tnumber)]);
	checkMeosError();
	return _r;
}

export function sub_tbigint_bigint(tnumber: Ptr, i: bigint): Ptr {
	const _r = callPtr('sub_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(tnumber), i]);
	checkMeosError();
	return _r;
}

export function sub_tnumber_tnumber(tnumber1: Ptr, tnumber2: Ptr): Ptr {
	const _r = callPtr('sub_tnumber_tnumber_w', [ptrArgType(), ptrArgType()], [ptrArgVal(tnumber1), ptrArgVal(tnumber2)]);
	checkMeosError();
	return _r;
}

export function temporal_derivative(temp: Ptr): Ptr {
	const _r = callPtr('temporal_derivative_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_exp(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_exp_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_ln(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_ln_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_log10(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_log10_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_sin(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_sin_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_cos(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_cos_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_tan(temp: Ptr): Ptr {
	const _r = callPtr('tfloat_tan_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_abs(temp: Ptr): Ptr {
	const _r = callPtr('tnumber_abs_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_trend(temp: Ptr): Ptr {
	const _r = callPtr('tnumber_trend_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function float_angular_difference(degrees1: number, degrees2: number): number {
	const _r = call<number>('float_angular_difference_w', 'number', ['number', 'number'], [degrees1, degrees2]);
	checkMeosError();
	return _r;
}

export function tnumber_angular_difference(temp: Ptr): Ptr {
	const _r = callPtr('tnumber_angular_difference_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_delta_value(temp: Ptr): Ptr {
	const _r = callPtr('tnumber_delta_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function textcat_text_ttext(txt: string, temp: Ptr): Ptr {
	const _r = callPtr('textcat_text_ttext_w', ['string', ptrArgType()], [txt, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function textcat_ttext_text(temp: Ptr, txt: string): Ptr {
	const _r = callPtr('textcat_ttext_text_w', [ptrArgType(), 'string'], [ptrArgVal(temp), txt]);
	checkMeosError();
	return _r;
}

export function textcat_ttext_ttext(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('textcat_ttext_ttext_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function ttext_initcap(temp: Ptr): Ptr {
	const _r = callPtr('ttext_initcap_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttext_upper(temp: Ptr): Ptr {
	const _r = callPtr('ttext_upper_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttext_lower(temp: Ptr): Ptr {
	const _r = callPtr('ttext_lower_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tdistance_tbigint_bigint(temp: Ptr, i: bigint): Ptr {
	const _r = callPtr('tdistance_tbigint_bigint_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tdistance_tfloat_float(temp: Ptr, d: number): Ptr {
	const _r = callPtr('tdistance_tfloat_float_w', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function tdistance_tint_int(temp: Ptr, i: number): Ptr {
	const _r = callPtr('tdistance_tint_int_w', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function tdistance_tnumber_tnumber(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdistance_tnumber_tnumber_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspan_temporal(s: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('distance_tstzspan_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspanset_temporal(ss: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('distance_tstzspanset_temporal_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspan_tbox(s: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('distance_tstzspan_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspanset_tbox(ss: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('distance_tstzspanset_tbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function nad_bigintspan_tbox(s: Ptr, bbox: Ptr): bigint {
	const _r = call<bigint>('nad_bigintspan_tbox_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function nad_tbox_tbox(box1: Ptr, box2: Ptr): number | null {
	const _r = call<number>('nad_tbox_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_floatspan_tbox(s: Ptr, bbox: Ptr): number {
	const _r = call<number>('nad_floatspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function nad_intspan_tbox(s: Ptr, bbox: Ptr): number {
	const _r = call<number>('nad_intspan_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function nad_tfloat_float(temp: Ptr, d: number): number {
	const _r = call<number>('nad_tfloat_float_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), d]);
	checkMeosError();
	return _r;
}

export function nad_tfloat_floatspan(temp: Ptr, s: Ptr): number {
	const _r = call<number>('nad_tfloat_floatspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function nad_tfloat_tfloat(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_tfloat_tfloat_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tfloat_tbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_tfloat_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tbigint_bigint(temp: Ptr, i: bigint): bigint {
	const _r = call<bigint>('nad_tbigint_bigint_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function nad_tbigint_bigintspan(temp: Ptr, s: Ptr): bigint {
	const _r = call<bigint>('nad_tbigint_bigintspan_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function nad_tbigint_tbox(temp: Ptr, bbox: Ptr): bigint | null {
	const _r = call<bigint>('nad_tbigint_tbox_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0n ? null : _r;
}

export function nad_tbigint_tbigint(temp1: Ptr, temp2: Ptr): bigint | null {
	const _r = call<bigint>('nad_tbigint_tbigint_w', 'bigint', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0n ? null : _r;
}

export function nad_tint_int(temp: Ptr, i: number): number {
	const _r = call<number>('nad_tint_int_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), i]);
	checkMeosError();
	return _r;
}

export function nad_tint_intspan(temp: Ptr, s: Ptr): number {
	const _r = call<number>('nad_tint_intspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function nad_tint_tbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_tint_tbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tint_tint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_tint_tint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function skiplist_free(list: Ptr): void {
	call<void>('skiplist_free_w', null, [ptrArgType()], [ptrArgVal(list)]);
	checkMeosError();
}

export function taggstate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('taggstate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function taggstate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('taggstate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function tbigint_tmax_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tbigint_tmax_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_tmin_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tbigint_tmin_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_tsum_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tbigint_tsum_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbigint_wmax_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tbigint_wmax_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tbigint_wmin_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tbigint_wmin_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tbigint_wsum_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tbigint_wsum_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tbool_tand_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tbool_tand_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbool_tand_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('tbool_tand_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function tbool_tor_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tbool_tor_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tbool_tor_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('tbool_tor_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function temporal_app_tinst_transfn(state: Ptr, inst: Ptr, interp: number, maxdist: number, maxt: Ptr): Ptr {
	const _r = callPtr('temporal_app_tinst_transfn_w', [ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(state), ptrArgVal(inst), interp, maxdist, ptrArgVal(maxt)]);
	checkMeosError();
	return _r;
}

export function temporal_app_tseq_transfn(state: Ptr, seq: Ptr): Ptr {
	const _r = callPtr('temporal_app_tseq_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(seq)]);
	checkMeosError();
	return _r;
}

export function temporal_append_finalfn(state: Ptr): Ptr {
	const _r = callPtr('temporal_append_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function temporal_extent_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('temporal_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_tagg_finalfn(state: Ptr): Ptr {
	const _r = callPtr('temporal_tagg_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function temporal_tcount_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('temporal_tcount_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_tcount_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('temporal_tcount_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function temporal_tmax_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('temporal_tmax_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function temporal_tmin_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('temporal_tmin_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function temporal_wcount_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('temporal_wcount_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function temporal_to_taggstate(temp: Ptr): Ptr {
	const _r = callPtr('temporal_to_taggstate_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_tmax_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tfloat_tmax_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_tmin_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tfloat_tmin_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_tsum_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tfloat_tsum_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tfloat_wmax_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tfloat_wmax_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tfloat_wmin_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tfloat_wmin_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tfloat_wsum_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tfloat_wsum_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function timestamptz_tcount_transfn(state: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_tcount_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), t]);
	checkMeosError();
	return _r;
}

export function tint_tmax_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tint_tmax_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_tmin_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tint_tmin_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_tsum_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tint_tsum_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tint_wmax_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tint_wmax_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tint_wmin_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tint_wmin_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tint_wsum_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tint_wsum_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tbox_extent_transfn(state: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('tbox_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tnumber_extent_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tnumber_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_tavg_finalfn(state: Ptr): Ptr {
	const _r = callPtr('tnumber_tavg_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function tnumber_tavg_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tnumber_tavg_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnumber_tavg_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('tnumber_tavg_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function tnumber_tsum_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('tnumber_tsum_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function tnumber_wavg_transfn(state: Ptr, temp: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('tnumber_wavg_transfn_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function tstzset_tcount_transfn(state: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tstzset_tcount_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspan_tcount_transfn(state: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tstzspan_tcount_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_tcount_transfn(state: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('tstzspanset_tcount_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function temporal_merge_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('temporal_merge_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_merge_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('temporal_merge_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function ttext_tmax_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('ttext_tmax_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttext_tmin_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('ttext_tmin_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function temporal_stats_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('temporal_stats_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function temporal_stats_finalfn(state: Ptr): Ptr {
	const _r = callPtr('temporal_stats_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function temporal_stats_free(stats: Ptr): void {
	call<void>('temporal_stats_free_w', null, [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
}

export function temporal_stats_joinsel(stats1: Ptr, oper: number, stats2: Ptr): number {
	const _r = call<number>('temporal_stats_joinsel_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(stats1), oper, ptrArgVal(stats2)]);
	checkMeosError();
	return _r;
}

export function temporal_stats_make(temparr: Ptr, count: number, nbins: number): Ptr {
	const _r = callPtr('temporal_stats_make_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temparr), count, nbins]);
	checkMeosError();
	return _r;
}

export function temporal_stats_sel(stats: Ptr, oper: number, bbox: Ptr): number {
	const _r = call<number>('temporal_stats_sel_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(stats), oper, ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function temporal_stats_serialize(stats: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('temporal_stats_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function temporal_stats_time(stats: Ptr): Ptr {
	const _r = callPtr('temporal_stats_time_w', [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
	return _r;
}

export function temporal_stats_transfn(state: Ptr, temp: Ptr, nbins: number): Ptr {
	const _r = callPtr('temporal_stats_transfn_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(state), ptrArgVal(temp), nbins]);
	checkMeosError();
	return _r;
}

export function temporal_stats_value(stats: Ptr): Ptr {
	const _r = callPtr('temporal_stats_value_w', [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
	return _r;
}

export function temporal_douglas_peucker_simplify(temp: Ptr, dist: number, syncdist: boolean): Ptr {
	const _r = callPtr('temporal_douglas_peucker_simplify_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), dist, syncdist ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_max_dist_simplify(temp: Ptr, dist: number, syncdist: boolean): Ptr {
	const _r = callPtr('temporal_max_dist_simplify_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), dist, syncdist ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_min_dist_simplify(temp: Ptr, dist: number): Ptr {
	const _r = callPtr('temporal_min_dist_simplify_w', [ptrArgType(), 'number'], [ptrArgVal(temp), dist]);
	checkMeosError();
	return _r;
}

export function temporal_min_time_delta_simplify(temp: Ptr, mint: Ptr): Ptr {
	const _r = callPtr('temporal_min_time_delta_simplify_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(mint)]);
	checkMeosError();
	return _r;
}

export function temporal_tprecision(temp: Ptr, duration: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('temporal_tprecision_w', [ptrArgType(), ptrArgType(), 'bigint', 'string'], [ptrArgVal(temp), ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function temporal_tsample(temp: Ptr, duration: Ptr, torigin: TimestampTz, interp: number, zone: string): Ptr {
	const _r = callPtr('temporal_tsample_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string'], [ptrArgVal(temp), ptrArgVal(duration), torigin, interp, zone]);
	checkMeosError();
	return _r;
}

export function temporal_dyn_time_warp_distance(temp1: Ptr, temp2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('temporal_dyn_time_warp_distance_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function temporal_dyn_time_warp_path(temp1: Ptr, temp2: Ptr, spheroid: boolean, count: Ptr): Ptr {
	const _r = callPtr('temporal_dyn_time_warp_path_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_frechet_distance(temp1: Ptr, temp2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('temporal_frechet_distance_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function temporal_frechet_distance_path(temp1: Ptr, temp2: Ptr, spheroid: boolean, count: Ptr): Ptr {
	const _r = callPtr('temporal_frechet_distance_path_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_hausdorff_distance(temp1: Ptr, temp2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('temporal_hausdorff_distance_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function temporal_average_hausdorff_distance(temp1: Ptr, temp2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('temporal_average_hausdorff_distance_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function temporal_lcss_distance(temp1: Ptr, temp2: Ptr, epsilon: number, spheroid: boolean): number | null {
	const _r = call<number>('temporal_lcss_distance_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), epsilon, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function temporal_extended_kalman_filter(temp: Ptr, gate: number, q: number, variance: number, to_drop: boolean): Ptr {
	const _r = callPtr('temporal_extended_kalman_filter_w', [ptrArgType(), 'number', 'number', 'number', 'number'], [ptrArgVal(temp), gate, q, variance, to_drop ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function temporal_reachability_filter(temp: Ptr, maxspeed: number): Ptr {
	const _r = callPtr('temporal_reachability_filter_w', [ptrArgType(), 'number'], [ptrArgVal(temp), maxspeed]);
	checkMeosError();
	return _r;
}

export function temporal_reachability_filter_transfn(state: Ptr, inst: Ptr, maxspeed: number): Ptr {
	const _r = callPtr('temporal_reachability_filter_transfn_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(state), ptrArgVal(inst), maxspeed]);
	checkMeosError();
	return _r;
}

export function temporal_reachability_filter_finalfn(state: Ptr): Ptr {
	const _r = callPtr('temporal_reachability_filter_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function reachabilitystate_instants(state: Ptr, count: Ptr): Ptr {
	const _r = callPtr('reachabilitystate_instants_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function reachabilitystate_close(state: Ptr, count: Ptr): Ptr {
	const _r = callPtr('reachabilitystate_close_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function reachabilitystate_free(state: Ptr): void {
	call<void>('reachabilitystate_free_w', null, [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
}

export function reachabilitystate_kept(state: Ptr): number {
	const _r = call<number>('reachabilitystate_kept_w', 'number', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function reachabilitystate_reports(state: Ptr): number {
	const _r = call<number>('reachabilitystate_reports_w', 'number', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function reachabilitystate_unreachable(state: Ptr): number {
	const _r = call<number>('reachabilitystate_unreachable_w', 'number', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function reachabilitystate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('reachabilitystate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function reachabilitystate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('reachabilitystate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function temporal_time_bins(temp: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('temporal_time_bins_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function temporal_time_split(temp: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('temporal_time_split_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_time_boxes(temp: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tbigint_time_boxes_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_value_bins(temp: Ptr, vsize: bigint, vorigin: bigint, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tbigint_value_bins_w', [ptrArgType(), 'bigint', 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_value_boxes(temp: Ptr, vsize: bigint, vorigin: bigint, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tbigint_value_boxes_w', [ptrArgType(), 'bigint', 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_value_split(temp: Ptr, vsize: bigint, vorigin: bigint, border_inc: boolean, bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tbigint_value_split_w', [ptrArgType(), 'bigint', 'bigint', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_value_time_boxes(temp: Ptr, vsize: bigint, duration: Ptr, vorigin: bigint, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tbigint_value_time_boxes_w', [ptrArgType(), 'bigint', ptrArgType(), 'bigint', 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(temp), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigint_value_time_split(temp: Ptr, vsize: bigint, duration: Ptr, vorigin: bigint, torigin: TimestampTz, border_inc: boolean, zone: string, value_bins: Ptr, time_bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tbigint_value_time_split_w', [ptrArgType(), 'bigint', ptrArgType(), 'bigint', 'bigint', 'number', 'string', ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(value_bins), ptrArgVal(time_bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigintbox_time_tiles(bbox: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tbigintbox_time_tiles_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bbox), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigintbox_value_tiles(bbox: Ptr, vsize: bigint, vorigin: bigint, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tbigintbox_value_tiles_w', [ptrArgType(), 'bigint', 'bigint', 'number', ptrArgType()], [ptrArgVal(bbox), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbigintbox_value_time_tiles(bbox: Ptr, vsize: bigint, duration: Ptr, vorigin: bigint, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tbigintbox_value_time_tiles_w', [ptrArgType(), 'bigint', ptrArgType(), 'bigint', 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bbox), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tbox_get_time_tile(t: TimestampTz, duration: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('tbox_get_time_tile_w', ['bigint', ptrArgType(), 'bigint', 'string'], [t, ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function tbox_get_value_tile(value: number, vsize: number, vorigin: number): Ptr {
	const _r = callPtr('tbox_get_value_tile_w', ['number', 'number', 'number'], [value, vsize, vorigin]);
	checkMeosError();
	return _r;
}

export function tbox_get_value_time_tile(value: number, t: TimestampTz, vsize: number, duration: Ptr, vorigin: number, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('tbox_get_value_time_tile_w', ['number', 'bigint', 'number', ptrArgType(), 'number', 'bigint', 'string'], [value, t, vsize, ptrArgVal(duration), vorigin, torigin, zone]);
	checkMeosError();
	return _r;
}

export function tbox_time_tiles(bbox: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tbox_time_tiles_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bbox), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloat_time_boxes(temp: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tfloat_time_boxes_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloat_value_bins(temp: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tfloat_value_bins_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloat_value_boxes(temp: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tfloat_value_boxes_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloat_value_split(temp: Ptr, vsize: number, vorigin: number, border_inc: boolean, bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tfloat_value_split_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloat_value_time_boxes(temp: Ptr, vsize: number, duration: Ptr, vorigin: number, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tfloat_value_time_boxes_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(temp), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloat_value_time_split(temp: Ptr, vsize: number, duration: Ptr, vorigin: number, torigin: TimestampTz, border_inc: boolean, zone: string, value_bins: Ptr, time_bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tfloat_value_time_split_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'bigint', 'number', 'string', ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(value_bins), ptrArgVal(time_bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloatbox_time_tiles(bbox: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tfloatbox_time_tiles_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bbox), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloatbox_value_tiles(bbox: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tfloatbox_value_tiles_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(bbox), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tfloatbox_value_time_tiles(bbox: Ptr, vsize: number, duration: Ptr, vorigin: number, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tfloatbox_value_time_tiles_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bbox), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tint_time_boxes(temp: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tint_time_boxes_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tint_value_bins(temp: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tint_value_bins_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tint_value_boxes(temp: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tint_value_boxes_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tint_value_split(temp: Ptr, vsize: number, vorigin: number, border_inc: boolean, bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tint_value_split_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tint_value_time_boxes(temp: Ptr, vsize: number, duration: Ptr, vorigin: number, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tint_value_time_boxes_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(temp), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tint_value_time_split(temp: Ptr, vsize: number, duration: Ptr, vorigin: number, torigin: TimestampTz, border_inc: boolean, zone: string, value_bins: Ptr, time_bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tint_value_time_split_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'bigint', 'number', 'string', ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(value_bins), ptrArgVal(time_bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tintbox_time_tiles(bbox: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tintbox_time_tiles_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bbox), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tintbox_value_tiles(bbox: Ptr, vsize: number, vorigin: number, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tintbox_value_tiles_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(bbox), vsize, vorigin, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tintbox_value_time_tiles(bbox: Ptr, vsize: number, duration: Ptr, vorigin: number, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tintbox_value_time_tiles_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bbox), vsize, ptrArgVal(duration), vorigin, torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}


// === meos_geo.h ===

export function box3d_make(xmin: number, xmax: number, ymin: number, ymax: number, zmin: number, zmax: number, srid: number): Ptr {
	const _r = callPtr('box3d_make_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number'], [xmin, xmax, ymin, ymax, zmin, zmax, srid]);
	checkMeosError();
	return _r;
}

export function box3d_in(str: string): Ptr {
	const _r = callPtr('box3d_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function box3d_out(bbox: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('box3d_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), maxdd, ptrArgVal(_sizeOut)]));
}

export function gbox_make(hasz: boolean, hasm: boolean, geodetic: boolean, xmin: number, xmax: number, ymin: number, ymax: number, zmin: number, zmax: number, mmin: number, mmax: number): Ptr {
	const _r = callPtr('gbox_make_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number'], [hasz ? 1 : 0, hasm ? 1 : 0, geodetic ? 1 : 0, xmin, xmax, ymin, ymax, zmin, zmax, mmin, mmax]);
	checkMeosError();
	return _r;
}

export function gbox_in(str: string): Ptr {
	const _r = callPtr('gbox_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function gbox_out(bbox: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('gbox_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), maxdd, ptrArgVal(_sizeOut)]));
}

export function geo_as_ewkb(gs: Ptr, variant: number, size: Ptr): Ptr {
	const _r = callPtr('geo_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), variant, ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function geoarr_as_ewkt(geoarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('geoarr_as_ewkt_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(geoarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function geoarr_as_text(geoarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('geoarr_as_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(geoarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function geo_as_ewkt(gs: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('geo_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), maxdd, ptrArgVal(_sizeOut)]));
}

export function geo_as_geojson(gs: Ptr, option: number, maxdd: number, srs: string | null): string {
	return readString(_sizeOut => callPtr('geo_as_geojson_w', [ptrArgType(), 'number', 'number', 'string', ptrArgType()], [ptrArgVal(gs), option, maxdd, srs, ptrArgVal(_sizeOut)]));
}

export function geo_as_hexewkb(gs: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('geo_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), variant, ptrArgVal(_sizeOut)]));
}

export function geo_as_hexwkb(gs: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('geo_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), variant, ptrArgVal(_sizeOut)]));
}

export function geo_as_svg(gs: Ptr, relative: boolean, maxdd: number): string {
	return readString(_sizeOut => callPtr('geo_as_svg_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(gs), relative ? 1 : 0, maxdd, ptrArgVal(_sizeOut)]));
}

export function geo_as_text(gs: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('geo_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), maxdd, ptrArgVal(_sizeOut)]));
}

export function geo_as_wkb(gs: Ptr, variant: number, size: Ptr): Ptr {
	const _r = callPtr('geo_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), variant, ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function geo_from_ewkb(wkb: Ptr, wkb_size: bigint, srid: number): Ptr {
	const _r = callPtr('geo_from_ewkb_w', [ptrArgType(), 'bigint', 'number'], [ptrArgVal(wkb), wkb_size, srid]);
	checkMeosError();
	return _r;
}

export function geo_from_geojson(geojson: string): Ptr {
	const _r = callPtr('geo_from_geojson_w', ['string'], [geojson]);
	checkMeosError();
	return _r;
}

export function geo_from_text(wkt: string, srid: number): Ptr {
	const _r = callPtr('geo_from_text_w', ['string', 'number'], [wkt, srid]);
	checkMeosError();
	return _r;
}

export function geo_out(gs: Ptr): string {
	return readString(_sizeOut => callPtr('geo_out_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(_sizeOut)]));
}

export function geog_from_ewkb(wkb: Ptr, wkb_size: bigint): Ptr {
	const _r = callPtr('geog_from_ewkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), wkb_size]);
	checkMeosError();
	return _r;
}

export function geog_from_ewkt(ewkt: string): Ptr {
	const _r = callPtr('geog_from_ewkt_w', ['string'], [ewkt]);
	checkMeosError();
	return _r;
}

export function geog_from_geojson(geojson: string): Ptr {
	const _r = callPtr('geog_from_geojson_w', ['string'], [geojson]);
	checkMeosError();
	return _r;
}

export function geog_from_hexewkb(hexwkb: string): Ptr {
	const _r = callPtr('geog_from_hexewkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function geog_in(str: string, typmod: number): Ptr {
	const _r = callPtr('geog_in_w', ['string', 'number'], [str, typmod]);
	checkMeosError();
	return _r;
}

export function geom_from_ewkt(ewkt: string): Ptr {
	const _r = callPtr('geom_from_ewkt_w', ['string'], [ewkt]);
	checkMeosError();
	return _r;
}

export function geom_from_hexewkb(hexwkb: string): Ptr {
	const _r = callPtr('geom_from_hexewkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function geom_in(str: string, typmod: number): Ptr {
	const _r = callPtr('geom_in_w', ['string', 'number'], [str, typmod]);
	checkMeosError();
	return _r;
}

export function geo_copy(gs: Ptr): Ptr {
	const _r = callPtr('geo_copy_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geogpoint_make2d(srid: number, x: number, y: number): Ptr {
	const _r = callPtr('geogpoint_make2d_w', ['number', 'number', 'number'], [srid, x, y]);
	checkMeosError();
	return _r;
}

export function geogpoint_make3dz(srid: number, x: number, y: number, z: number): Ptr {
	const _r = callPtr('geogpoint_make3dz_w', ['number', 'number', 'number', 'number'], [srid, x, y, z]);
	checkMeosError();
	return _r;
}

export function geompoint_make2d(srid: number, x: number, y: number): Ptr {
	const _r = callPtr('geompoint_make2d_w', ['number', 'number', 'number'], [srid, x, y]);
	checkMeosError();
	return _r;
}

export function geompoint_make3dz(srid: number, x: number, y: number, z: number): Ptr {
	const _r = callPtr('geompoint_make3dz_w', ['number', 'number', 'number', 'number'], [srid, x, y, z]);
	checkMeosError();
	return _r;
}

export function geom_to_geog(geom: Ptr): Ptr {
	const _r = callPtr('geom_to_geog_w', [ptrArgType()], [ptrArgVal(geom)]);
	checkMeosError();
	return _r;
}

export function geog_to_geom(geog: Ptr): Ptr {
	const _r = callPtr('geog_to_geom_w', [ptrArgType()], [ptrArgVal(geog)]);
	checkMeosError();
	return _r;
}

export function geo_is_empty(gs: Ptr): boolean {
	const _r = call<number>('geo_is_empty_w', 'number', [ptrArgType()], [ptrArgVal(gs)]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_is_unitary(gs: Ptr): boolean {
	const _r = call<number>('geo_is_unitary_w', 'number', [ptrArgType()], [ptrArgVal(gs)]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_mem_size(gs: Ptr): number {
	const _r = call<number>('geo_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geo_area(gs: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('geo_area_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function geo_centroid(gs: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('geo_centroid_w', [ptrArgType(), 'number'], [ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function geo_length(gs: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('geo_length_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function geo_perimeter(gs: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('geo_perimeter_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function geo_typename(geotype: number): string {
	const _r = call<string>('geo_typename_w', 'string', ['number'], [geotype]);
	checkMeosError();
	return _r;
}

export function geom_azimuth(gs1: Ptr, gs2: Ptr): number | null {
	return readAnswer(_out => call<number>('geom_azimuth_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function line_num_points(gs: Ptr): number {
	const _r = call<number>('line_num_points_w', 'number', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function line_point_n(geom: Ptr, n: number): Ptr {
	const _r = callPtr('line_point_n_w', [ptrArgType(), 'number'], [ptrArgVal(geom), n]);
	checkMeosError();
	return _r;
}

export function geo_affine(gs: Ptr, a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, xoff: number, yoff: number, zoff: number): Ptr {
	const _r = callPtr('geo_affine_w', [ptrArgType(), 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number'], [ptrArgVal(gs), a, b, c, d, e, f, g, h, i, xoff, yoff, zoff]);
	checkMeosError();
	return _r;
}

export function geo_reverse(gs: Ptr): Ptr {
	const _r = callPtr('geo_reverse_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geo_rotate(gs: Ptr, angle: number, x0: number, y0: number): Ptr {
	const _r = callPtr('geo_rotate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(gs), angle, x0, y0]);
	checkMeosError();
	return _r;
}

export function geo_rotate_origin(gs: Ptr, angle: number, origin: Ptr): Ptr {
	const _r = callPtr('geo_rotate_origin_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), angle, ptrArgVal(origin)]);
	checkMeosError();
	return _r;
}

export function geo_rotate_x(gs: Ptr, angle: number): Ptr {
	const _r = callPtr('geo_rotate_x_w', [ptrArgType(), 'number'], [ptrArgVal(gs), angle]);
	checkMeosError();
	return _r;
}

export function geo_rotate_y(gs: Ptr, angle: number): Ptr {
	const _r = callPtr('geo_rotate_y_w', [ptrArgType(), 'number'], [ptrArgVal(gs), angle]);
	checkMeosError();
	return _r;
}

export function geo_rotate_z(gs: Ptr, angle: number): Ptr {
	const _r = callPtr('geo_rotate_z_w', [ptrArgType(), 'number'], [ptrArgVal(gs), angle]);
	checkMeosError();
	return _r;
}

export function geo_round(gs: Ptr, maxdd: number): Ptr {
	const _r = callPtr('geo_round_w', [ptrArgType(), 'number'], [ptrArgVal(gs), maxdd]);
	checkMeosError();
	return _r;
}

export function geo_scale(gs: Ptr, xfactor: number, yfactor: number, zfactor: number): Ptr {
	const _r = callPtr('geo_scale_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(gs), xfactor, yfactor, zfactor]);
	checkMeosError();
	return _r;
}

export function geo_scale_geo(gs: Ptr, scale: Ptr): Ptr {
	const _r = callPtr('geo_scale_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(scale)]);
	checkMeosError();
	return _r;
}

export function geo_scale_geo_origin(gs: Ptr, scale: Ptr, sorigin: Ptr): Ptr {
	const _r = callPtr('geo_scale_geo_origin_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(scale), ptrArgVal(sorigin)]);
	checkMeosError();
	return _r;
}

export function geo_segmentize(gs: Ptr, max_seg_length: number): Ptr {
	const _r = callPtr('geo_segmentize_w', [ptrArgType(), 'number'], [ptrArgVal(gs), max_seg_length]);
	checkMeosError();
	return _r;
}

export function geo_translate(gs: Ptr, deltax: number, deltay: number, deltaz: number): Ptr {
	const _r = callPtr('geo_translate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(gs), deltax, deltay, deltaz]);
	checkMeosError();
	return _r;
}

export function geo_transscale(gs: Ptr, deltax: number, deltay: number, xfactor: number, yfactor: number): Ptr {
	const _r = callPtr('geo_transscale_w', [ptrArgType(), 'number', 'number', 'number', 'number'], [ptrArgVal(gs), deltax, deltay, xfactor, yfactor]);
	checkMeosError();
	return _r;
}

export function geo_set_srid(gs: Ptr, srid: number): Ptr {
	const _r = callPtr('geo_set_srid_w', [ptrArgType(), 'number'], [ptrArgVal(gs), srid]);
	checkMeosError();
	return _r;
}

export function geo_srid(gs: Ptr): number {
	const _r = call<number>('geo_srid_w', 'number', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function srid_srs(srid: number, short_crs: boolean): string {
	const _r = call<string>('srid_srs_w', 'string', ['number', 'number'], [srid, short_crs ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function srs_srid(srs: string): number {
	const _r = call<number>('srs_srid_w', 'number', ['string'], [srs]);
	checkMeosError();
	return _r;
}

export function geo_transform(geom: Ptr, srid_to: number): Ptr {
	const _r = callPtr('geo_transform_w', [ptrArgType(), 'number'], [ptrArgVal(geom), srid_to]);
	checkMeosError();
	return _r;
}

export function geo_transform_pipeline(gs: Ptr, pipelinestr: string, srid: number, is_forward: boolean): Ptr {
	const _r = callPtr('geo_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(gs), pipelinestr, srid, is_forward ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function geo_collect_garray(gsarr: Ptr, count: number): Ptr {
	const _r = callPtr('geo_collect_garray_w', [ptrArgType(), 'number'], [ptrArgVal(gsarr), count]);
	checkMeosError();
	return _r;
}

export function geo_makeline_garray(gsarr: Ptr, count: number): Ptr {
	const _r = callPtr('geo_makeline_garray_w', [ptrArgType(), 'number'], [ptrArgVal(gsarr), count]);
	checkMeosError();
	return _r;
}

export function geo_num_points(gs: Ptr): number {
	const _r = call<number>('geo_num_points_w', 'number', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geo_num_geometries(gs: Ptr): number {
	const _r = call<number>('geo_num_geometries_w', 'number', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geo_geometry_n(geom: Ptr, n: number): Ptr {
	const _r = callPtr('geo_geometry_n_w', [ptrArgType(), 'number'], [ptrArgVal(geom), n]);
	checkMeosError();
	return _r;
}

export function geo_pointarr(gs: Ptr, count: Ptr): Ptr {
	const _r = callPtr('geo_pointarr_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_points(gs: Ptr): Ptr {
	const _r = callPtr('geo_points_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geom_array_union(gsarr: Ptr, count: number): Ptr {
	const _r = callPtr('geom_array_union_w', [ptrArgType(), 'number'], [ptrArgVal(gsarr), count]);
	checkMeosError();
	return _r;
}

export function geog_array_union(gsarr: Ptr, count: number): Ptr {
	const _r = callPtr('geog_array_union_w', [ptrArgType(), 'number'], [ptrArgVal(gsarr), count]);
	checkMeosError();
	return _r;
}

export function geom_boundary(gs: Ptr): Ptr {
	const _r = callPtr('geom_boundary_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geom_buffer(gs: Ptr, size: number, options: string): Ptr {
	const _r = callPtr('geom_buffer_w', [ptrArgType(), 'number', 'string'], [ptrArgVal(gs), size, options]);
	checkMeosError();
	return _r;
}

export function geom_convex_hull(gs: Ptr): Ptr {
	const _r = callPtr('geom_convex_hull_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geom_difference2d(gs1: Ptr, gs2: Ptr): Ptr {
	const _r = callPtr('geom_difference2d_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]);
	checkMeosError();
	return _r;
}

export function geom_is_simple(gs: Ptr): boolean {
	const _r = call<number>('geom_is_simple_w', 'number', [ptrArgType()], [ptrArgVal(gs)]) !== 0;
	checkMeosError();
	return _r;
}

export function geom_intersection2d(gs1: Ptr, gs2: Ptr): Ptr {
	const _r = callPtr('geom_intersection2d_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]);
	checkMeosError();
	return _r;
}

export function geom_intersection2d_coll(gs1: Ptr, gs2: Ptr): Ptr {
	const _r = callPtr('geom_intersection2d_coll_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]);
	checkMeosError();
	return _r;
}

export function geom_minimum_bounding_radius(geom: Ptr, radius: Ptr): Ptr {
	const _r = callPtr('geom_minimum_bounding_radius_w', [ptrArgType(), ptrArgType()], [ptrArgVal(geom), ptrArgVal(radius)]);
	checkMeosError();
	return _r;
}

export function geom_oriented_envelope(gs: Ptr): Ptr {
	const _r = callPtr('geom_oriented_envelope_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geom_symdifference2d(gs1: Ptr, gs2: Ptr): Ptr {
	const _r = callPtr('geom_symdifference2d_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]);
	checkMeosError();
	return _r;
}

export function geom_unary_union(gs: Ptr): Ptr {
	const _r = callPtr('geom_unary_union_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geom_union2d(gs1: Ptr, gs2: Ptr): Ptr {
	const _r = callPtr('geom_union2d_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]);
	checkMeosError();
	return _r;
}

export function line_interpolate_point(gs: Ptr, distance_fraction: number, repeat: boolean, spheroid: boolean): Ptr {
	const _r = callPtr('line_interpolate_point_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(gs), distance_fraction, repeat ? 1 : 0, spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function line_locate_point(gs1: Ptr, gs2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('line_locate_point_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs1), ptrArgVal(gs2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function line_substring(gs: Ptr, origin: number, to: number, spheroid: boolean): Ptr {
	const _r = callPtr('line_substring_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(gs), origin, to, spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function geo_contains(gs1: Ptr, gs2: Ptr): boolean {
	const _r = call<number>('geo_contains_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_covers(gs1: Ptr, gs2: Ptr): boolean {
	const _r = call<number>('geo_covers_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_disjoint(gs1: Ptr, gs2: Ptr, spheroid: boolean): boolean {
	const _r = call<number>('geo_disjoint_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs1), ptrArgVal(gs2), spheroid ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_dwithin(gs1: Ptr, gs2: Ptr, dist: number, spheroid: boolean): boolean {
	const _r = call<number>('geo_dwithin_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(gs1), ptrArgVal(gs2), dist, spheroid ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_intersects(gs1: Ptr, gs2: Ptr, spheroid: boolean): boolean {
	const _r = call<number>('geo_intersects_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs1), ptrArgVal(gs2), spheroid ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_relate(gs1: Ptr, gs2: Ptr): string {
	return readString(_sizeOut => callPtr('geo_relate_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2), ptrArgVal(_sizeOut)]));
}

export function geo_relate_pattern(gs1: Ptr, gs2: Ptr, patt: string): boolean {
	const _r = call<number>('geo_relate_pattern_w', 'number', [ptrArgType(), ptrArgType(), 'string'], [ptrArgVal(gs1), ptrArgVal(gs2), patt]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_touches(gs1: Ptr, gs2: Ptr): boolean {
	const _r = call<number>('geo_touches_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_stboxes(gs: Ptr, count: Ptr): Ptr {
	const _r = callPtr('geo_stboxes_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_merge_each_n_stboxes(gs: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('geo_merge_each_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_merge_n_stboxes(gs: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('geo_merge_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_merge_query_stboxes(gs: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('geo_merge_query_stboxes_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_split_each_n_stboxes(gs: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('geo_split_each_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_split_n_stboxes(gs: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('geo_split_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(gs), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_distance(gs1: Ptr, gs2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('geo_distance_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs1), ptrArgVal(gs2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function geo_max_distance(gs1: Ptr, gs2: Ptr): number | null {
	const _r = call<number>('geo_max_distance_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function geo_shortestline(gs1: Ptr, gs2: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('geo_shortestline_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs1), ptrArgVal(gs2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function geo_equals(gs1: Ptr, gs2: Ptr): number {
	const _r = call<number>('geo_equals_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]);
	checkMeosError();
	return _r;
}

export function geo_same(gs1: Ptr, gs2: Ptr): boolean {
	const _r = call<number>('geo_same_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2)]) !== 0;
	checkMeosError();
	return _r;
}

export function geogset_in(str: string): Ptr {
	const _r = callPtr('geogset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function geomset_in(str: string): Ptr {
	const _r = callPtr('geomset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function spatialset_as_text(set: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('spatialset_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(set), maxdd, ptrArgVal(_sizeOut)]));
}

export function spatialset_as_ewkb(s: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('spatialset_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function spatialset_as_ewkt(set: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('spatialset_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(set), maxdd, ptrArgVal(_sizeOut)]));
}

export function spatialset_as_hexewkb(s: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('spatialset_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), variant, ptrArgVal(_sizeOut)]));
}

export function geoset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('geoset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function geo_to_set(gs: Ptr): Ptr {
	const _r = callPtr('geo_to_set_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geoset_to_geo(s: Ptr): Ptr {
	const _r = callPtr('geoset_to_geo_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function spatialset_to_geom(s: Ptr): Ptr {
	const _r = callPtr('spatialset_to_geom_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function spatialset_to_geog(s: Ptr): Ptr {
	const _r = callPtr('spatialset_to_geog_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function geomset_to_geogset(s: Ptr): Ptr {
	const _r = callPtr('geomset_to_geogset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function geogset_to_geomset(s: Ptr): Ptr {
	const _r = callPtr('geogset_to_geomset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function geoset_end_value(s: Ptr): Ptr {
	const _r = callPtr('geoset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function geoset_start_value(s: Ptr): Ptr {
	const _r = callPtr('geoset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function geoset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('geoset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function geoset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('geoset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contained_geo_set(gs: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_geo_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_geo(s: Ptr, gs: Ptr): boolean {
	const _r = call<number>('contains_set_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(gs)]) !== 0;
	checkMeosError();
	return _r;
}

export function geo_union_transfn(state: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('geo_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function intersection_geo_set(gs: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_geo_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_geo(s: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('intersection_set_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function minus_geo_set(gs: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_geo_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_geo(s: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('minus_set_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function union_geo_set(gs: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_geo_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_geo(s: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('union_set_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function distance_geoset_geoset(s1: Ptr, s2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('distance_geoset_geoset_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(s1), ptrArgVal(s2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function distance_set_geo(s: Ptr, gs: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('distance_set_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(s), ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function spatialset_set_srid(s: Ptr, srid: number): Ptr {
	const _r = callPtr('spatialset_set_srid_w', [ptrArgType(), 'number'], [ptrArgVal(s), srid]);
	checkMeosError();
	return _r;
}

export function spatialset_srid(s: Ptr): number {
	const _r = call<number>('spatialset_srid_w', 'number', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function spatialset_transform(s: Ptr, srid: number): Ptr {
	const _r = callPtr('spatialset_transform_w', [ptrArgType(), 'number'], [ptrArgVal(s), srid]);
	checkMeosError();
	return _r;
}

export function spatialset_transform_pipeline(s: Ptr, pipelinestr: string, srid: number, is_forward: boolean): Ptr {
	const _r = callPtr('spatialset_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(s), pipelinestr, srid, is_forward ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function stbox_as_ewkb(bbox: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('stbox_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function stbox_as_hexewkb(bbox: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('stbox_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(_sizeOut)]));
}

export function stbox_as_hexwkb(bbox: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('stbox_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(_sizeOut)]));
}

export function stbox_as_text(bbox: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('stbox_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), maxdd, ptrArgVal(_sizeOut)]));
}

export function stbox_as_wkb(bbox: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('stbox_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function stbox_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('stbox_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function stbox_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('stbox_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function stbox_in(str: string): Ptr {
	const _r = callPtr('stbox_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function stbox_out(bbox: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('stbox_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), maxdd, ptrArgVal(_sizeOut)]));
}

export function geo_timestamptz_to_stbox(gs: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('geo_timestamptz_to_stbox_w', [ptrArgType(), 'bigint'], [ptrArgVal(gs), t]);
	checkMeosError();
	return _r;
}

export function geo_tstzspan_to_stbox(gs: Ptr, s: Ptr): Ptr {
	const _r = callPtr('geo_tstzspan_to_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function stbox_copy(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_copy_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_make(hasx: boolean, hasz: boolean, geodetic: boolean, srid: number, xmin: number, xmax: number, ymin: number, ymax: number, zmin: number, zmax: number, s: Ptr): Ptr {
	const _r = callPtr('stbox_make_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', ptrArgType()], [hasx ? 1 : 0, hasz ? 1 : 0, geodetic ? 1 : 0, srid, xmin, xmax, ymin, ymax, zmin, zmax, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function geo_to_stbox(gs: Ptr): Ptr {
	const _r = callPtr('geo_to_stbox_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function spatialset_to_stbox(s: Ptr): Ptr {
	const _r = callPtr('spatialset_to_stbox_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function stbox_to_box3d(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_to_box3d_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_to_gbox(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_to_gbox_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_to_geo(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_to_geo_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_to_geom(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_to_geom_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_to_geog(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_to_geog_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_to_tstzspan(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_to_tstzspan_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_stbox(t: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_to_stbox_w', ['bigint'], [t]);
	checkMeosError();
	return _r;
}

export function tstzset_to_stbox(s: Ptr): Ptr {
	const _r = callPtr('tstzset_to_stbox_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspan_to_stbox(s: Ptr): Ptr {
	const _r = callPtr('tstzspan_to_stbox_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tstzspanset_to_stbox(ss: Ptr): Ptr {
	const _r = callPtr('tstzspanset_to_stbox_w', [ptrArgType()], [ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function stbox_area(bbox: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('stbox_area_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(bbox), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function stbox_hash(bbox: Ptr): number {
	const _r = (call<number>('stbox_hash_w', 'number', [ptrArgType()], [ptrArgVal(bbox)])) >>> 0;
	checkMeosError();
	return _r;
}

export function stbox_hash_extended(bbox: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('stbox_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(bbox), seed]));
	checkMeosError();
	return _r;
}

export function stbox_hast(bbox: Ptr): boolean {
	const _r = call<number>('stbox_hast_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_hasx(bbox: Ptr): boolean {
	const _r = call<number>('stbox_hasx_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_hasz(bbox: Ptr): boolean {
	const _r = call<number>('stbox_hasz_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_isgeodetic(bbox: Ptr): boolean {
	const _r = call<number>('stbox_isgeodetic_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_perimeter(bbox: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('stbox_perimeter_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(bbox), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function stbox_tmax(bbox: Ptr): TimestampTz | null {
	return readAnswer(_out => call<number>('stbox_tmax_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function stbox_tmax_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('stbox_tmax_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function stbox_tmin(bbox: Ptr): TimestampTz | null {
	return readAnswer(_out => call<number>('stbox_tmin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function stbox_tmin_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('stbox_tmin_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function stbox_volume(bbox: Ptr): number | null {
	const _r = call<number>('stbox_volume_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function stbox_xmax(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('stbox_xmax_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function stbox_xmin(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('stbox_xmin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function stbox_ymax(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('stbox_ymax_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function stbox_ymin(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('stbox_ymin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function stbox_zmax(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('stbox_zmax_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function stbox_zmin(bbox: Ptr): number | null {
	return readAnswer(_out => call<number>('stbox_zmin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function stbox_expand_space(bbox: Ptr, d: number): Ptr {
	const _r = callPtr('stbox_expand_space_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), d]);
	checkMeosError();
	return _r;
}

export function stbox_expand_time(bbox: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('stbox_expand_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function stbox_get_space(bbox: Ptr): Ptr {
	const _r = callPtr('stbox_get_space_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_quad_split(bbox: Ptr, count: Ptr): Ptr {
	const _r = callPtr('stbox_quad_split_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function stbox_round(bbox: Ptr, maxdd: number): Ptr {
	const _r = callPtr('stbox_round_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), maxdd]);
	checkMeosError();
	return _r;
}

export function stbox_scale_time(bbox: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('stbox_scale_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function stbox_shift_scale_time(bbox: Ptr, shift: Ptr, duration: Ptr): Ptr {
	const _r = callPtr('stbox_shift_scale_time_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(shift), ptrArgVal(duration)]);
	checkMeosError();
	return _r;
}

export function stbox_shift_time(bbox: Ptr, shift: Ptr): Ptr {
	const _r = callPtr('stbox_shift_time_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(shift)]);
	checkMeosError();
	return _r;
}

export function stboxarr_round(boxarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('stboxarr_round_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(boxarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function stbox_set_srid(bbox: Ptr, srid: number): Ptr {
	const _r = callPtr('stbox_set_srid_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), srid]);
	checkMeosError();
	return _r;
}

export function stbox_srid(bbox: Ptr): number {
	const _r = call<number>('stbox_srid_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function stbox_transform(bbox: Ptr, srid: number): Ptr {
	const _r = callPtr('stbox_transform_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), srid]);
	checkMeosError();
	return _r;
}

export function stbox_transform_pipeline(bbox: Ptr, pipelinestr: string, srid: number, is_forward: boolean): Ptr {
	const _r = callPtr('stbox_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(bbox), pipelinestr, srid, is_forward ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function adjacent_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('adjacent_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('contained_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('contains_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overlaps_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('same_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('above_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('after_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('back_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('before_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('below_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('front_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('left_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overabove_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overafter_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overback_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overbefore_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overbelow_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overfront_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overleft_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overright_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_stbox_stbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('right_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('adjacent_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('contains_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overlaps_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('same_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('after_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('after_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('before_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('before_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overafter_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overafter_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_stbox_tstzspan(bbox: Ptr, s: Ptr): boolean {
	const _r = call<number>('overbefore_stbox_tstzspan_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tstzspan_stbox(s: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbefore_tstzspan_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('adjacent_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contained_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('contains_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overlaps_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('same_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('after_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('after_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('before_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('before_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overafter_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overafter_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_stbox_tstzspanset(bbox: Ptr, ss: Ptr): boolean {
	const _r = call<number>('overbefore_stbox_tstzspanset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(ss)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tstzspanset_stbox(ss: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbefore_tstzspanset_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function union_stbox_stbox(box1: Ptr, box2: Ptr, strict: boolean): Ptr {
	const _r = callPtr('union_stbox_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(box1), ptrArgVal(box2), strict ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function intersection_stbox_stbox(box1: Ptr, box2: Ptr): Ptr {
	const _r = callPtr('intersection_stbox_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r;
}

export function stbox_cmp(box1: Ptr, box2: Ptr): number {
	const _r = call<number>('stbox_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r;
}

export function stbox_eq(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('stbox_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_ge(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('stbox_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_gt(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('stbox_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_le(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('stbox_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_lt(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('stbox_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_ne(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('stbox_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function stbox_sortkey(bbox: Ptr, size: Ptr): Ptr {
	const _r = callPtr('stbox_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_from_mfjson(str: string): Ptr {
	const _r = callPtr('tgeogpoint_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_in(str: string): Ptr {
	const _r = callPtr('tgeogpoint_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tgeography_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('tgeography_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function tgeography_in(str: string): Ptr {
	const _r = callPtr('tgeography_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tgeometry_from_mfjson(str: string): Ptr {
	const _r = callPtr('tgeometry_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tgeometry_in(str: string): Ptr {
	const _r = callPtr('tgeometry_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tgeompoint_from_mfjson(str: string): Ptr {
	const _r = callPtr('tgeompoint_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tgeompoint_in(str: string): Ptr {
	const _r = callPtr('tgeompoint_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tspatial_as_ewkb(temp: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('tspatial_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function tspatial_as_ewkt(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tspatial_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function tspatial_as_hexewkb(temp: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('tspatial_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), variant, ptrArgVal(_sizeOut)]));
}

export function tspatial_as_text(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tspatial_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function tspatialarr_as_ewkt(temparr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('tspatialarr_as_ewkt_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temparr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function tspatialarr_as_text(temparr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('tspatialarr_as_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temparr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function tgeo_from_base_temp(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tgeo_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeoinst_make(gs: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tgeoinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(gs), t]);
	checkMeosError();
	return _r;
}

export function tgeoseq_from_base_tstzset(gs: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tgeoseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tgeoseq_from_base_tstzspan(gs: Ptr, s: Ptr, interp: number): Ptr {
	const _r = callPtr('tgeoseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(s), interp]);
	checkMeosError();
	return _r;
}

export function tgeoseqset_from_base_tstzspanset(gs: Ptr, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tgeoseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function tpoint_from_base_temp(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpoint_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpointinst_make(gs: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tpointinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(gs), t]);
	checkMeosError();
	return _r;
}

export function tpointseq_from_base_tstzset(gs: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tpointseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tpointseq_from_base_tstzspan(gs: Ptr, s: Ptr, interp: number): Ptr {
	const _r = callPtr('tpointseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(s), interp]);
	checkMeosError();
	return _r;
}

export function tpointseq_make_coords(xcoords: Ptr, ycoords: Ptr, zcoords: Ptr, times: Ptr, count: number, srid: number, geodetic: boolean, lower_inc: boolean, upper_inc: boolean, interp: number, normalize: boolean): Ptr {
	const _r = callPtr('tpointseq_make_coords_w', [ptrArgType(), ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', 'number', 'number', 'number', 'number', 'number'], [ptrArgVal(xcoords), ptrArgVal(ycoords), ptrArgVal(zcoords), ptrArgVal(times), count, srid, geodetic ? 1 : 0, lower_inc ? 1 : 0, upper_inc ? 1 : 0, interp, normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpointseqset_from_base_tstzspanset(gs: Ptr, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tpointseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function box3d_to_stbox(bbox: Ptr): Ptr {
	const _r = callPtr('box3d_to_stbox_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function gbox_to_stbox(bbox: Ptr): Ptr {
	const _r = callPtr('gbox_to_stbox_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function geomeas_to_tpoint(gs: Ptr): Ptr {
	const _r = callPtr('geomeas_to_tpoint_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_to_tgeography(temp: Ptr): Ptr {
	const _r = callPtr('tgeogpoint_to_tgeography_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeography_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tgeography_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeography_to_tgeometry(temp: Ptr): Ptr {
	const _r = callPtr('tgeography_to_tgeometry_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeometry_to_tgeography(temp: Ptr): Ptr {
	const _r = callPtr('tgeometry_to_tgeography_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('tgeogpoint_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeompoint_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tgeompoint_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeometry_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('tgeometry_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeompoint_to_tgeometry(temp: Ptr): Ptr {
	const _r = callPtr('tgeompoint_to_tgeometry_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpoint_as_mvtgeom(temp: Ptr, bounds: Ptr, extent: number, buffer: number, clip_geom: boolean, syncdist: boolean, timesarr: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpoint_as_mvtgeom_w', [ptrArgType(), ptrArgType(), 'number', 'number', 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bounds), extent, buffer, clip_geom ? 1 : 0, syncdist ? 1 : 0, ptrArgVal(timesarr), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpoint_tfloat_to_geomeas(tpoint: Ptr, measure: Ptr, segmentize: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tpoint_tfloat_to_geomeas_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(tpoint), ptrArgVal(measure), segmentize ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tgeo_to_geomeas(temp: Ptr): Ptr {
	const _r = callPtr('tgeo_to_geomeas_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpoint_to_geomeas(tpoint: Ptr, segmentize: boolean): Ptr {
	const _r = callPtr('tpoint_to_geomeas_w', [ptrArgType(), 'number'], [ptrArgVal(tpoint), segmentize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tspatial_to_stbox(temp: Ptr): Ptr {
	const _r = callPtr('tspatial_to_stbox_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function bearing_point_point(gs1: Ptr, gs2: Ptr): number | null {
	return readAnswer(_out => call<number>('bearing_point_point_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(gs1), ptrArgVal(gs2), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function bearing_point_tpoint(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('bearing_point_tpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function bearing_tpoint_point(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('bearing_tpoint_point_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function bearing_tpoint_tpoint(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('bearing_tpoint_tpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tgeo_centroid(temp: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('tgeo_centroid_w', [ptrArgType(), 'number'], [ptrArgVal(temp), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeo_convex_hull(temp: Ptr): Ptr {
	const _r = callPtr('tgeo_convex_hull_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeo_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tgeo_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeo_space_time_volume(temp: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('tgeo_space_time_volume_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tgeo_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tgeo_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeo_traversed_area(temp: Ptr, unary_union: boolean): Ptr {
	const _r = callPtr('tgeo_traversed_area_w', [ptrArgType(), 'number'], [ptrArgVal(temp), unary_union ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeo_value(temp: Ptr): Ptr {
	const _r = callPtr('tgeo_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeo_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tgeo_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tgeo_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tgeo_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tgeo_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeo_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeo_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpoint_angular_difference(temp: Ptr): Ptr {
	const _r = callPtr('tpoint_angular_difference_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpoint_azimuth(temp: Ptr): Ptr {
	const _r = callPtr('tpoint_azimuth_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpoint_cumulative_length(temp: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('tpoint_cumulative_length_w', [ptrArgType(), 'number'], [ptrArgVal(temp), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpoint_direction(temp: Ptr): number | null {
	return readAnswer(_out => call<number>('tpoint_direction_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function tpoint_get_x(temp: Ptr): Ptr {
	const _r = callPtr('tpoint_get_x_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpoint_get_y(temp: Ptr): Ptr {
	const _r = callPtr('tpoint_get_y_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpoint_get_z(temp: Ptr): Ptr {
	const _r = callPtr('tpoint_get_z_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpoint_coords(temp: Ptr, ycoords: Ptr, zcoords: Ptr, times: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpoint_coords_w', [ptrArgType(), ptrArgType(), ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(ycoords), ptrArgVal(zcoords), ptrArgVal(times), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpoint_is_simple(temp: Ptr): boolean {
	const _r = call<number>('tpoint_is_simple_w', 'number', [ptrArgType()], [ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpoint_length(temp: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('tpoint_length_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(temp), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tpoint_speed(temp: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('tpoint_speed_w', [ptrArgType(), 'number'], [ptrArgVal(temp), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpoint_trajectory(temp: Ptr, unary_union: boolean): Ptr {
	const _r = callPtr('tpoint_trajectory_w', [ptrArgType(), 'number'], [ptrArgVal(temp), unary_union ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpoint_twcentroid(temp: Ptr): Ptr {
	const _r = callPtr('tpoint_twcentroid_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeo_affine(temp: Ptr, a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, xoff: number, yoff: number, zoff: number): Ptr {
	const _r = callPtr('tgeo_affine_w', [ptrArgType(), 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number'], [ptrArgVal(temp), a, b, c, d, e, f, g, h, i, xoff, yoff, zoff]);
	checkMeosError();
	return _r;
}

export function tgeo_force2d(temp: Ptr): Ptr {
	const _r = callPtr('tgeo_force2d_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeo_force3d(temp: Ptr, zvalue: number): Ptr {
	const _r = callPtr('tgeo_force3d_w', [ptrArgType(), 'number'], [ptrArgVal(temp), zvalue]);
	checkMeosError();
	return _r;
}

export function tgeo_rotate(temp: Ptr, angle: number, x0: number, y0: number): Ptr {
	const _r = callPtr('tgeo_rotate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), angle, x0, y0]);
	checkMeosError();
	return _r;
}

export function tgeo_rotate_origin(temp: Ptr, angle: number, origin: Ptr): Ptr {
	const _r = callPtr('tgeo_rotate_origin_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), angle, ptrArgVal(origin)]);
	checkMeosError();
	return _r;
}

export function tgeo_rotate_x(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tgeo_rotate_x_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tgeo_rotate_y(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tgeo_rotate_y_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tgeo_rotate_z(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tgeo_rotate_z_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tgeo_scale(temp: Ptr, xfactor: number, yfactor: number, zfactor: number): Ptr {
	const _r = callPtr('tgeo_scale_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), xfactor, yfactor, zfactor]);
	checkMeosError();
	return _r;
}

export function tgeo_scale_geo(temp: Ptr, scale: Ptr): Ptr {
	const _r = callPtr('tgeo_scale_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(scale)]);
	checkMeosError();
	return _r;
}

export function tgeo_scale_geo_origin(temp: Ptr, scale: Ptr, sorigin: Ptr): Ptr {
	const _r = callPtr('tgeo_scale_geo_origin_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(scale), ptrArgVal(sorigin)]);
	checkMeosError();
	return _r;
}

export function tgeo_translate(temp: Ptr, deltax: number, deltay: number, deltaz: number): Ptr {
	const _r = callPtr('tgeo_translate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), deltax, deltay, deltaz]);
	checkMeosError();
	return _r;
}

export function tgeo_transscale(temp: Ptr, deltax: number, deltay: number, xfactor: number, yfactor: number): Ptr {
	const _r = callPtr('tgeo_transscale_w', [ptrArgType(), 'number', 'number', 'number', 'number'], [ptrArgVal(temp), deltax, deltay, xfactor, yfactor]);
	checkMeosError();
	return _r;
}

export function tpoint_make_simple(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpoint_make_simple_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tspatial_srid(temp: Ptr): number {
	const _r = call<number>('tspatial_srid_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tspatial_set_srid(temp: Ptr, srid: number): Ptr {
	const _r = callPtr('tspatial_set_srid_w', [ptrArgType(), 'number'], [ptrArgVal(temp), srid]);
	checkMeosError();
	return _r;
}

export function tspatial_transform(temp: Ptr, srid: number): Ptr {
	const _r = callPtr('tspatial_transform_w', [ptrArgType(), 'number'], [ptrArgVal(temp), srid]);
	checkMeosError();
	return _r;
}

export function tspatial_transform_pipeline(temp: Ptr, pipelinestr: string, srid: number, is_forward: boolean): Ptr {
	const _r = callPtr('tspatial_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(temp), pipelinestr, srid, is_forward ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeo_at_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tgeo_at_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tgeo_at_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tgeo_at_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeo_at_value(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tgeo_at_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tgeo_minus_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tgeo_minus_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tgeo_minus_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tgeo_minus_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeo_minus_value(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tgeo_minus_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tpoint_at_elevation(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tpoint_at_elevation_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tpoint_minus_elevation(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tpoint_minus_elevation_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function always_eq_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('always_eq_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('always_ne_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_stbox_tgeo(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_stbox_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tgeo_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tgeo_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_overlaps_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('ever_eq_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('ever_ne_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_stbox_tgeo(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_stbox_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tgeo_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tgeo_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_geo_tgeo(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_geo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tgeo_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('teq_tgeo_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tne_geo_tgeo(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_geo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tgeo_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tne_tgeo_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tgeo_stboxes(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeo_stboxes_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_space_boxes(temp: Ptr, xsize: number, ysize: number, zsize: number, sorigin: Ptr, bitmatrix: boolean, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('tgeo_space_boxes_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(temp), xsize, ysize, zsize, ptrArgVal(sorigin), bitmatrix ? 1 : 0, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_time_boxes(temp: Ptr, duration: Ptr, torigin: TimestampTz, bitmatrix: boolean, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tgeo_time_boxes_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'number', 'string', ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration), torigin, bitmatrix ? 1 : 0, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_space_time_boxes(temp: Ptr, xsize: number, ysize: number, zsize: number, duration: Ptr, sorigin: Ptr, torigin: TimestampTz, bitmatrix: boolean, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('tgeo_space_time_boxes_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), ptrArgType(), 'bigint', 'number', 'number', 'string', ptrArgType()], [ptrArgVal(temp), xsize, ysize, zsize, ptrArgVal(duration), ptrArgVal(sorigin), torigin, bitmatrix ? 1 : 0, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_merge_each_n_stboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('tgeo_merge_each_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_merge_n_stboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('tgeo_merge_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_merge_query_stboxes(temp: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeo_merge_query_stboxes_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_split_each_n_stboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('tgeo_split_each_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_split_n_stboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('tgeo_split_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function adjacent_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('adjacent_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('adjacent_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contained_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contains_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contains_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overlaps_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overlaps_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('same_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('above_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('above_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('above_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('after_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('after_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('after_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('back_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('back_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('back_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('before_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('before_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('before_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('below_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('below_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('below_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('front_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('front_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('front_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('left_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('left_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('left_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overabove_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overabove_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overabove_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overafter_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overafter_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overafter_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overback_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overback_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overback_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overbefore_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbefore_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overbefore_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overbelow_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbelow_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overbelow_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overfront_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overfront_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overfront_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overleft_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overleft_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overleft_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overright_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overright_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overright_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_stbox_tspatial(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('right_stbox_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tspatial_stbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('right_tspatial_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tspatial_tspatial(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('right_tspatial_tspatial_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function acontains_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acontains_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acontains_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('acontains_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acontains_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('acontains_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acovers_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('acovers_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('acovers_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('adisjoint_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('adisjoint_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('adisjoint_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_geo_tgeo(gs: Ptr, temp: Ptr, dist: number, spheroid: boolean): number | null {
	const _r = call<number>('adwithin_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(gs), ptrArgVal(temp), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_tgeo_geo(temp: Ptr, gs: Ptr, dist: number, spheroid: boolean): number | null {
	const _r = call<number>('adwithin_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_tgeo_tgeo(temp1: Ptr, temp2: Ptr, dist: number, spheroid: boolean): number | null {
	const _r = call<number>('adwithin_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('aintersects_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('aintersects_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('aintersects_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('atouches_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('atouches_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('atouches_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_tpoint_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('atouches_tpoint_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_geo_tpoint(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('atouches_geo_tpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('econtains_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('econtains_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('econtains_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ecovers_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('ecovers_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ecovers_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('edisjoint_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('edisjoint_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('edisjoint_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_geo_tgeo(gs: Ptr, temp: Ptr, dist: number, spheroid: boolean): number | null {
	const _r = call<number>('edwithin_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(gs), ptrArgVal(temp), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_tgeo_geo(temp: Ptr, gs: Ptr, dist: number, spheroid: boolean): number | null {
	const _r = call<number>('edwithin_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_tgeo_tgeo(temp1: Ptr, temp2: Ptr, dist: number, spheroid: boolean): number | null {
	const _r = call<number>('edwithin_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('eintersects_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('eintersects_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('eintersects_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_geo_tgeo(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('etouches_geo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_tgeo_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('etouches_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_tgeo_tgeo(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('etouches_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_tpoint_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('etouches_tpoint_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_geo_tpoint(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('etouches_geo_tpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tcontains_geo_tgeo(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcontains_geo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcontains_tgeo_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcontains_tgeo_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcontains_tgeo_tgeo(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tcontains_tgeo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tcovers_geo_tgeo(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcovers_geo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcovers_tgeo_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcovers_tgeo_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcovers_tgeo_tgeo(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tcovers_tgeo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_geo_tgeo(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tdisjoint_geo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_tgeo_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdisjoint_tgeo_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_tgeo_tgeo(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdisjoint_tgeo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tdwithin_geo_tgeo(gs: Ptr, temp: Ptr, dist: number, spheroid: boolean): Ptr {
	const _r = callPtr('tdwithin_geo_tgeo_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(gs), ptrArgVal(temp), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tdwithin_tgeo_geo(temp: Ptr, gs: Ptr, dist: number, spheroid: boolean): Ptr {
	const _r = callPtr('tdwithin_tgeo_geo_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tdwithin_tgeo_tgeo(temp1: Ptr, temp2: Ptr, dist: number, spheroid: boolean): Ptr {
	const _r = callPtr('tdwithin_tgeo_tgeo_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist, spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tintersects_geo_tgeo(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tintersects_geo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tintersects_tgeo_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tintersects_tgeo_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tintersects_tgeo_tgeo(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tintersects_tgeo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function ttouches_geo_tgeo(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('ttouches_geo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttouches_tgeo_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('ttouches_tgeo_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function ttouches_tgeo_tgeo(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('ttouches_tgeo_tgeo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function edwithin_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, dist: number, spheroid: boolean, count: Ptr): Ptr {
	const _r = callPtr('edwithin_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, dist, spheroid ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function adwithin_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, dist: number, spheroid: boolean, count: Ptr): Ptr {
	const _r = callPtr('adwithin_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, dist, spheroid ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function eintersects_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('eintersects_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function aintersects_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('aintersects_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function etouches_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('etouches_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function atouches_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('atouches_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function econtains_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('econtains_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function acontains_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('acontains_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function ecovers_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('ecovers_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function acovers_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('acovers_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function edisjoint_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('edisjoint_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function adisjoint_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr): Ptr {
	const _r = callPtr('adisjoint_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tdwithin_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, dist: number, spheroid: boolean, count: Ptr, periods: Ptr): Ptr {
	const _r = callPtr('tdwithin_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, dist, spheroid ? 1 : 0, ptrArgVal(count), ptrArgVal(periods)]);
	checkMeosError();
	return _r;
}

export function tintersects_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr, periods: Ptr): Ptr {
	const _r = callPtr('tintersects_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count), ptrArgVal(periods)]);
	checkMeosError();
	return _r;
}

export function ttouches_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr, periods: Ptr): Ptr {
	const _r = callPtr('ttouches_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count), ptrArgVal(periods)]);
	checkMeosError();
	return _r;
}

export function tcontains_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr, periods: Ptr): Ptr {
	const _r = callPtr('tcontains_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count), ptrArgVal(periods)]);
	checkMeosError();
	return _r;
}

export function tcovers_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr, periods: Ptr): Ptr {
	const _r = callPtr('tcovers_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count), ptrArgVal(periods)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, count: Ptr, periods: Ptr): Ptr {
	const _r = callPtr('tdisjoint_tgeoarr_tgeoarr_w', [ptrArgType(), 'number', ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, ptrArgVal(count), ptrArgVal(periods)]);
	checkMeosError();
	return _r;
}

export function tdistance_tgeo_geo(temp: Ptr, gs: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('tdistance_tgeo_geo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tdistance_tgeo_tgeo(temp1: Ptr, temp2: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('tdistance_tgeo_tgeo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function distance_tstzspan_stbox(s: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('distance_tstzspan_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function distance_tstzspanset_stbox(ss: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('distance_tstzspanset_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ss), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function nad_stbox_geo(bbox: Ptr, gs: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('nad_stbox_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(bbox), ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_stbox_stbox(box1: Ptr, box2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('nad_stbox_stbox_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(box1), ptrArgVal(box2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function stbox_spatial_distance(box1: Ptr, box2: Ptr): number {
	const _r = call<number>('stbox_spatial_distance_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r;
}

export function nad_tgeo_geo(temp: Ptr, gs: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('nad_tgeo_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tgeo_stbox(temp: Ptr, bbox: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('nad_tgeo_stbox_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tgeo_tgeo(temp1: Ptr, temp2: Ptr, spheroid: boolean): number | null {
	const _r = call<number>('nad_tgeo_tgeo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nai_tgeo_geo(temp: Ptr, gs: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('nai_tgeo_geo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function nai_tgeo_tgeo(temp1: Ptr, temp2: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('nai_tgeo_tgeo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function shortestline_tgeo_geo(temp: Ptr, gs: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('shortestline_tgeo_geo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function shortestline_tgeo_tgeo(temp1: Ptr, temp2: Ptr, spheroid: boolean): Ptr {
	const _r = callPtr('shortestline_tgeo_tgeo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), spheroid ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function mindistance_tgeoarr_tgeoarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number, spheroid: boolean): number | null {
	const _r = call<number>('mindistance_tgeoarr_tgeoarr_w', 'number', [ptrArgType(), 'number', ptrArgType(), 'number', 'number'], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2, spheroid ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tpoint_tcentroid_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('tpoint_tcentroid_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function tpoint_tcentroid_finalfn(state: Ptr): Ptr {
	const _r = callPtr('tpoint_tcentroid_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function tpoint_tcentroid_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpoint_tcentroid_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function stbox_extent_transfn(state: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('stbox_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tspatial_extent_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tspatial_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function geo_stats_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('geo_stats_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function geo_stats_finalfn(state: Ptr): Ptr {
	const _r = callPtr('geo_stats_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function geo_stats_free(stats: Ptr): void {
	call<void>('geo_stats_free_w', null, [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
}

export function geo_stats_histogram(stats: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('geo_stats_histogram_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_stats_joinsel(stats1: Ptr, oper: number, stats2: Ptr): number {
	const _r = call<number>('geo_stats_joinsel_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(stats1), oper, ptrArgVal(stats2)]);
	checkMeosError();
	return _r;
}

export function geo_stats_make(geoarr: Ptr, count: number, nbins: number): Ptr {
	const _r = callPtr('geo_stats_make_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(geoarr), count, nbins]);
	checkMeosError();
	return _r;
}

export function geo_stats_sel(stats: Ptr, oper: number, bbox: Ptr): number {
	const _r = call<number>('geo_stats_sel_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(stats), oper, ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function geo_stats_serialize(stats: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('geo_stats_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function geo_stats_transfn(state: Ptr, gs: Ptr, nbins: number): Ptr {
	const _r = callPtr('geo_stats_transfn_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(state), ptrArgVal(gs), nbins]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('tspatial_stats_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_finalfn(state: Ptr): Ptr {
	const _r = callPtr('tspatial_stats_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_free(stats: Ptr): void {
	call<void>('tspatial_stats_free_w', null, [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
}

export function tspatial_stats_histogram(stats: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tspatial_stats_histogram_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_joinsel(space1: Ptr, time1: Ptr, oper: number, space2: Ptr, time2: Ptr): number {
	const _r = call<number>('tspatial_stats_joinsel_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(space1), ptrArgVal(time1), oper, ptrArgVal(space2), ptrArgVal(time2)]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_make(temparr: Ptr, count: number, nbins: number): Ptr {
	const _r = callPtr('tspatial_stats_make_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temparr), count, nbins]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_sel(space: Ptr, time: Ptr, oper: number, bbox: Ptr): number {
	const _r = call<number>('tspatial_stats_sel_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(space), ptrArgVal(time), oper, ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_serialize(stats: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('tspatial_stats_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function tspatial_stats_transfn(state: Ptr, temp: Ptr, nbins: number): Ptr {
	const _r = callPtr('tspatial_stats_transfn_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(state), ptrArgVal(temp), nbins]);
	checkMeosError();
	return _r;
}

export function stbox_get_space_tile(point: Ptr, xsize: number, ysize: number, zsize: number, sorigin: Ptr): Ptr {
	const _r = callPtr('stbox_get_space_tile_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(point), xsize, ysize, zsize, ptrArgVal(sorigin)]);
	checkMeosError();
	return _r;
}

export function stbox_get_space_time_tile(point: Ptr, t: TimestampTz, xsize: number, ysize: number, zsize: number, duration: Ptr, sorigin: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('stbox_get_space_time_tile_w', [ptrArgType(), 'bigint', 'number', 'number', 'number', ptrArgType(), ptrArgType(), 'bigint', 'string'], [ptrArgVal(point), t, xsize, ysize, zsize, ptrArgVal(duration), ptrArgVal(sorigin), torigin, zone]);
	checkMeosError();
	return _r;
}

export function stbox_get_time_tile(t: TimestampTz, duration: Ptr, torigin: TimestampTz, zone: string): Ptr {
	const _r = callPtr('stbox_get_time_tile_w', ['bigint', ptrArgType(), 'bigint', 'string'], [t, ptrArgVal(duration), torigin, zone]);
	checkMeosError();
	return _r;
}

export function stbox_space_tiles(bounds: Ptr, xsize: number, ysize: number, zsize: number, sorigin: Ptr, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('stbox_space_tiles_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bounds), xsize, ysize, zsize, ptrArgVal(sorigin), border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function stbox_space_time_tiles(bounds: Ptr, xsize: number, ysize: number, zsize: number, duration: Ptr, sorigin: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('stbox_space_time_tiles_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bounds), xsize, ysize, zsize, ptrArgVal(duration), ptrArgVal(sorigin), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function stbox_time_tiles(bounds: Ptr, duration: Ptr, torigin: TimestampTz, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('stbox_time_tiles_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'string', ptrArgType()], [ptrArgVal(bounds), ptrArgVal(duration), torigin, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_space_split(temp: Ptr, xsize: number, ysize: number, zsize: number, sorigin: Ptr, bitmatrix: boolean, border_inc: boolean, space_bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeo_space_split_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), xsize, ysize, zsize, ptrArgVal(sorigin), bitmatrix ? 1 : 0, border_inc ? 1 : 0, ptrArgVal(space_bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeo_space_time_split(temp: Ptr, xsize: number, ysize: number, zsize: number, duration: Ptr, sorigin: Ptr, torigin: TimestampTz, bitmatrix: boolean, border_inc: boolean, zone: string, space_bins: Ptr, time_bins: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeo_space_time_split_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), ptrArgType(), 'bigint', 'number', 'number', 'string', ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), xsize, ysize, zsize, ptrArgVal(duration), ptrArgVal(sorigin), torigin, bitmatrix ? 1 : 0, border_inc ? 1 : 0, zone, ptrArgVal(space_bins), ptrArgVal(time_bins), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_cluster_kmeans(geoms: Ptr, ngeoms: number, k: number, count: Ptr): Ptr {
	const _r = callPtr('geo_cluster_kmeans_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(geoms), ngeoms, k, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_cluster_dbscan(geoms: Ptr, ngeoms: number, tolerance: number, minpoints: number, count: Ptr): Ptr {
	const _r = callPtr('geo_cluster_dbscan_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType()], [ptrArgVal(geoms), ngeoms, tolerance, minpoints, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_cluster_intersecting(geoms: Ptr, ngeoms: number, count: Ptr): Ptr {
	const _r = callPtr('geo_cluster_intersecting_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(geoms), ngeoms, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geo_cluster_within(geoms: Ptr, ngeoms: number, tolerance: number, count: Ptr): Ptr {
	const _r = callPtr('geo_cluster_within_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(geoms), ngeoms, tolerance, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}


// === meos_cbuffer.h ===

export function cbuffer_as_ewkb(cb: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('cbuffer_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(cb), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function cbuffer_as_ewkt(cb: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('cbuffer_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(cb), maxdd, ptrArgVal(_sizeOut)]));
}

export function cbuffer_as_hexewkb(cb: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('cbuffer_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(cb), variant, ptrArgVal(_sizeOut)]));
}

export function cbuffer_as_hexwkb(cb: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('cbuffer_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(cb), variant, ptrArgVal(_sizeOut)]));
}

export function cbuffer_as_text(cb: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('cbuffer_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(cb), maxdd, ptrArgVal(_sizeOut)]));
}

export function cbufferarr_as_ewkt(cbarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('cbufferarr_as_ewkt_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(cbarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function cbufferarr_as_text(cbarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('cbufferarr_as_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(cbarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function cbuffer_as_wkb(cb: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('cbuffer_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(cb), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function cbuffer_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('cbuffer_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function cbuffer_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('cbuffer_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function cbuffer_in(str: string): Ptr {
	const _r = callPtr('cbuffer_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function cbuffer_out(cb: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('cbuffer_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(cb), maxdd, ptrArgVal(_sizeOut)]));
}

export function cbuffer_copy(cb: Ptr): Ptr {
	const _r = callPtr('cbuffer_copy_w', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbuffer_make(point: Ptr, radius: number): Ptr {
	const _r = callPtr('cbuffer_make_w', [ptrArgType(), 'number'], [ptrArgVal(point), radius]);
	checkMeosError();
	return _r;
}

export function cbuffer_to_geom(cb: Ptr): Ptr {
	const _r = callPtr('cbuffer_to_geom_w', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbuffer_to_geog(cb: Ptr): Ptr {
	const _r = callPtr('cbuffer_to_geog_w', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbuffer_to_stbox(cb: Ptr): Ptr {
	const _r = callPtr('cbuffer_to_stbox_w', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbufferarr_to_geom(cbarr: Ptr, count: number): Ptr {
	const _r = callPtr('cbufferarr_to_geom_w', [ptrArgType(), 'number'], [ptrArgVal(cbarr), count]);
	checkMeosError();
	return _r;
}

export function geom_to_cbuffer(gs: Ptr): Ptr {
	const _r = callPtr('geom_to_cbuffer_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function cbuffer_hash(cb: Ptr): number {
	const _r = (call<number>('cbuffer_hash_w', 'number', [ptrArgType()], [ptrArgVal(cb)])) >>> 0;
	checkMeosError();
	return _r;
}

export function cbuffer_hash_extended(cb: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('cbuffer_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(cb), seed]));
	checkMeosError();
	return _r;
}

export function cbuffer_mem_size(cb: Ptr): number {
	const _r = call<number>('cbuffer_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbuffer_point(cb: Ptr): Ptr {
	const _r = callPtr('cbuffer_point_w', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbuffer_radius(cb: Ptr): number | null {
	const _r = call<number>('cbuffer_radius_w', 'number', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function cbuffer_round(cb: Ptr, maxdd: number): Ptr {
	const _r = callPtr('cbuffer_round_w', [ptrArgType(), 'number'], [ptrArgVal(cb), maxdd]);
	checkMeosError();
	return _r;
}

export function cbufferarr_round(cbarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('cbufferarr_round_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(cbarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function cbuffer_set_srid(cb: Ptr, srid: number): Ptr {
	const _r = callPtr('cbuffer_set_srid_w', [ptrArgType(), 'number'], [ptrArgVal(cb), srid]);
	checkMeosError();
	return _r;
}

export function cbuffer_srid(cb: Ptr): number {
	const _r = call<number>('cbuffer_srid_w', 'number', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbuffer_transform(cb: Ptr, srid: number): Ptr {
	const _r = callPtr('cbuffer_transform_w', [ptrArgType(), 'number'], [ptrArgVal(cb), srid]);
	checkMeosError();
	return _r;
}

export function cbuffer_transform_pipeline(cb: Ptr, pipelinestr: string, srid: number, is_forward: boolean): Ptr {
	const _r = callPtr('cbuffer_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(cb), pipelinestr, srid, is_forward ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function contains_cbuffer_cbuffer(cb1: Ptr, cb2: Ptr): number | null {
	const _r = call<number>('contains_cbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function covers_cbuffer_cbuffer(cb1: Ptr, cb2: Ptr): number | null {
	const _r = call<number>('covers_cbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function disjoint_cbuffer_cbuffer(cb1: Ptr, cb2: Ptr): number | null {
	const _r = call<number>('disjoint_cbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function dwithin_cbuffer_cbuffer(cb1: Ptr, cb2: Ptr, dist: number): number | null {
	const _r = call<number>('dwithin_cbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(cb1), ptrArgVal(cb2), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function intersects_cbuffer_cbuffer(cb1: Ptr, cb2: Ptr): number | null {
	const _r = call<number>('intersects_cbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function touches_cbuffer_cbuffer(cb1: Ptr, cb2: Ptr): number | null {
	const _r = call<number>('touches_cbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function cbuffer_tstzspan_to_stbox(cb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('cbuffer_tstzspan_to_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function cbuffer_timestamptz_to_stbox(cb: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('cbuffer_timestamptz_to_stbox_w', [ptrArgType(), 'bigint'], [ptrArgVal(cb), t]);
	checkMeosError();
	return _r;
}

export function distance_cbuffer_cbuffer(cb1: Ptr, cb2: Ptr): number | null {
	const _r = call<number>('distance_cbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function distance_cbuffer_geo(cb: Ptr, gs: Ptr): number | null {
	const _r = call<number>('distance_cbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function distance_cbuffer_stbox(cb: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('distance_cbuffer_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function cbuffer_cmp(cb1: Ptr, cb2: Ptr): number {
	const _r = call<number>('cbuffer_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]);
	checkMeosError();
	return _r;
}

export function cbuffer_eq(cb1: Ptr, cb2: Ptr): boolean {
	const _r = call<number>('cbuffer_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function cbuffer_ge(cb1: Ptr, cb2: Ptr): boolean {
	const _r = call<number>('cbuffer_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function cbuffer_gt(cb1: Ptr, cb2: Ptr): boolean {
	const _r = call<number>('cbuffer_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function cbuffer_le(cb1: Ptr, cb2: Ptr): boolean {
	const _r = call<number>('cbuffer_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function cbuffer_lt(cb1: Ptr, cb2: Ptr): boolean {
	const _r = call<number>('cbuffer_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function cbuffer_ne(cb1: Ptr, cb2: Ptr): boolean {
	const _r = call<number>('cbuffer_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb1), ptrArgVal(cb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function cbufferset_in(str: string): Ptr {
	const _r = callPtr('cbufferset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function cbufferset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('cbufferset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function cbuffer_to_set(cb: Ptr): Ptr {
	const _r = callPtr('cbuffer_to_set_w', [ptrArgType()], [ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function cbufferset_end_value(s: Ptr): Ptr {
	const _r = callPtr('cbufferset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function cbufferset_start_value(s: Ptr): Ptr {
	const _r = callPtr('cbufferset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function cbufferset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('cbufferset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function cbufferset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('cbufferset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function cbuffer_union_transfn(state: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('cbuffer_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function contained_cbuffer_set(cb: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_cbuffer_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_cbuffer(s: Ptr, cb: Ptr): boolean {
	const _r = call<number>('contains_set_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(cb)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_cbuffer_set(cb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_cbuffer_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_cbuffer(s: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('intersection_set_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function minus_cbuffer_set(cb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_cbuffer_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_cbuffer(s: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('minus_set_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function union_cbuffer_set(cb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_cbuffer_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_cbuffer(s: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('union_set_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function distance_cbufferset_cbufferset(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_cbufferset_cbufferset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_in(str: string): Ptr {
	const _r = callPtr('tcbuffer_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tcbuffer_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('tcbuffer_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function tcbufferinst_make(cb: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tcbufferinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(cb), t]);
	checkMeosError();
	return _r;
}

export function tcbuffer_make(tpoint: Ptr, tfloat: Ptr): Ptr {
	const _r = callPtr('tcbuffer_make_w', [ptrArgType(), ptrArgType()], [ptrArgVal(tpoint), ptrArgVal(tfloat)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_from_base_temp(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbufferseq_from_base_tstzset(cb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tcbufferseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tcbufferseq_from_base_tstzspan(cb: Ptr, s: Ptr, interp: number): Ptr {
	const _r = callPtr('tcbufferseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(cb), ptrArgVal(s), interp]);
	checkMeosError();
	return _r;
}

export function tcbufferseqset_from_base_tstzspanset(cb: Ptr, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tcbufferseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(cb), ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function tcbuffer_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_points(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_points_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_radius(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_radius_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_space_time_volume(temp: Ptr): number | null {
	const _r = call<number>('tcbuffer_space_time_volume_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tcbuffer_traversed_area(temp: Ptr, unary_union: boolean): Ptr {
	const _r = callPtr('tcbuffer_traversed_area_w', [ptrArgType(), 'number'], [ptrArgVal(temp), unary_union ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tcbuffer_convex_hull(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_convex_hull_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_value(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tcbuffer_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tcbuffer_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tcbuffer_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tcbuffer_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tcbuffer_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tcbuffer_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_to_tfloat(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_to_tfloat_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_to_geomeas(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_to_geomeas_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tcbuffer_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeometry_to_tcbuffer(temp: Ptr): Ptr {
	const _r = callPtr('tgeometry_to_tcbuffer_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_expand(temp: Ptr, dist: number): Ptr {
	const _r = callPtr('tcbuffer_expand_w', [ptrArgType(), 'number'], [ptrArgVal(temp), dist]);
	checkMeosError();
	return _r;
}

export function tcbuffer_rotate(temp: Ptr, angle: number, x0: number, y0: number): Ptr {
	const _r = callPtr('tcbuffer_rotate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), angle, x0, y0]);
	checkMeosError();
	return _r;
}

export function tcbuffer_rotate_z(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tcbuffer_rotate_z_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tcbuffer_translate(temp: Ptr, deltax: number, deltay: number): Ptr {
	const _r = callPtr('tcbuffer_translate_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), deltax, deltay]);
	checkMeosError();
	return _r;
}

export function tcbuffer_at_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tcbuffer_at_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_at_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcbuffer_at_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_at_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tcbuffer_at_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tcbuffer_minus_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tcbuffer_minus_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_minus_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcbuffer_minus_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcbuffer_minus_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tcbuffer_minus_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tdistance_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tdistance_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tdistance_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdistance_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdistance_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdistance_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function nad_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('nad_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('nad_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tcbuffer_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_tcbuffer_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function mindistance_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr, threshold: number): number {
	const _r = call<number>('mindistance_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), threshold]);
	checkMeosError();
	return _r;
}

export function mindistance_tcbufferarr_tcbufferarr(arr1: Ptr, count1: number, arr2: Ptr, count2: number): number | null {
	const _r = call<number>('mindistance_tcbufferarr_tcbufferarr_w', 'number', [ptrArgType(), 'number', ptrArgType(), 'number'], [ptrArgVal(arr1), count1, ptrArgVal(arr2), count2]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nai_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('nai_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function nai_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('nai_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function nai_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('nai_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function shortestline_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('shortestline_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function shortestline_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('shortestline_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function shortestline_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('shortestline_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_eq_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('always_eq_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('always_ne_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_stbox_tcbuffer(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_stbox_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tcbuffer_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tcbuffer_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_overlaps_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('ever_eq_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('ever_ne_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_stbox_tcbuffer(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_stbox_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tcbuffer_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tcbuffer_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('teq_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tne_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tne_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function acontains_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acontains_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acontains_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acontains_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acontains_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('acontains_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acontains_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('acontains_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acontains_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('acontains_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acovers_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acovers_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('acovers_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('acovers_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('acovers_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('adisjoint_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('adisjoint_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('adisjoint_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('adisjoint_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('adisjoint_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_cbuffer_tcbuffer(cb: Ptr, temp: Ptr, dist: number): number | null {
	const _r = call<number>('adwithin_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(cb), ptrArgVal(temp), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_geo_tcbuffer(gs: Ptr, temp: Ptr, dist: number): number | null {
	const _r = call<number>('adwithin_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(temp), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_tcbuffer_geo(temp: Ptr, gs: Ptr, dist: number): number | null {
	const _r = call<number>('adwithin_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_tcbuffer_cbuffer(temp: Ptr, cb: Ptr, dist: number): number | null {
	const _r = call<number>('adwithin_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(cb), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr, dist: number): number | null {
	const _r = call<number>('adwithin_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('aintersects_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('aintersects_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('aintersects_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('aintersects_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('aintersects_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('atouches_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('atouches_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('atouches_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('atouches_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('atouches_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('econtains_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('econtains_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('econtains_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('econtains_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function econtains_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('econtains_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ecovers_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ecovers_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('ecovers_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('ecovers_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ecovers_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('edisjoint_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('edisjoint_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('edisjoint_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('edisjoint_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('edisjoint_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_cbuffer_tcbuffer(cb: Ptr, temp: Ptr, dist: number): number | null {
	const _r = call<number>('edwithin_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(cb), ptrArgVal(temp), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_geo_tcbuffer(gs: Ptr, temp: Ptr, dist: number): number | null {
	const _r = call<number>('edwithin_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(temp), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_tcbuffer_geo(temp: Ptr, gs: Ptr, dist: number): number | null {
	const _r = call<number>('edwithin_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_tcbuffer_cbuffer(temp: Ptr, cb: Ptr, dist: number): number | null {
	const _r = call<number>('edwithin_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(cb), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr, dist: number): number | null {
	const _r = call<number>('edwithin_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('eintersects_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('eintersects_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('eintersects_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('eintersects_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('eintersects_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('etouches_cbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_geo_tcbuffer(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('etouches_geo_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_tcbuffer_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('etouches_tcbuffer_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): number | null {
	const _r = call<number>('etouches_tcbuffer_cbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('etouches_tcbuffer_tcbuffer_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tcontains_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcontains_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcontains_geo_tcbuffer(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcontains_geo_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcontains_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcontains_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcontains_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tcontains_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tcontains_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tcontains_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tcovers_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcovers_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcovers_geo_tcbuffer(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcovers_geo_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcovers_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcovers_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcovers_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tcovers_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tcovers_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tcovers_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tdwithin_cbuffer_tcbuffer(cb: Ptr, temp: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(cb), ptrArgVal(temp), dist]);
	checkMeosError();
	return _r;
}

export function tdwithin_geo_tcbuffer(gs: Ptr, temp: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_geo_tcbuffer_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(temp), dist]);
	checkMeosError();
	return _r;
}

export function tdwithin_tcbuffer_geo(temp: Ptr, gs: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_tcbuffer_geo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist]);
	checkMeosError();
	return _r;
}

export function tdwithin_tcbuffer_cbuffer(temp: Ptr, cb: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(cb), dist]);
	checkMeosError();
	return _r;
}

export function tdwithin_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist]);
	checkMeosError();
	return _r;
}

export function tdisjoint_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tdisjoint_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_geo_tcbuffer(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tdisjoint_geo_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdisjoint_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tdisjoint_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdisjoint_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tintersects_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tintersects_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tintersects_geo_tcbuffer(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tintersects_geo_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tintersects_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tintersects_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tintersects_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('tintersects_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function tintersects_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tintersects_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function ttouches_geo_tcbuffer(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('ttouches_geo_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttouches_tcbuffer_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('ttouches_tcbuffer_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function ttouches_cbuffer_tcbuffer(cb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('ttouches_cbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(cb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttouches_tcbuffer_cbuffer(temp: Ptr, cb: Ptr): Ptr {
	const _r = callPtr('ttouches_tcbuffer_cbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cb)]);
	checkMeosError();
	return _r;
}

export function ttouches_tcbuffer_tcbuffer(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('ttouches_tcbuffer_tcbuffer_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}


// === meos_cellindex.h ===

export function tcellindex_get_resolution(temp: Ptr): Ptr {
	const _r = callPtr('tcellindex_get_resolution_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcellindex_is_valid_cell(temp: Ptr): Ptr {
	const _r = callPtr('tcellindex_is_valid_cell_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcellindex_cell_to_parent(temp: Ptr, resolution: number): Ptr {
	const _r = callPtr('tcellindex_cell_to_parent_w', [ptrArgType(), 'number'], [ptrArgVal(temp), resolution]);
	checkMeosError();
	return _r;
}

export function tcellindex_cell_to_point(temp: Ptr): Ptr {
	const _r = callPtr('tcellindex_cell_to_point_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcellindex_cell_to_boundary(temp: Ptr): Ptr {
	const _r = callPtr('tcellindex_cell_to_boundary_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcellindex_cell_area(temp: Ptr): Ptr {
	const _r = callPtr('tcellindex_cell_area_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcellindex_at_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tcellindex_at_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tcellindex_minus_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tcellindex_minus_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function ever_overlaps_tcellindex_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tcellindex_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tcellindex_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tcellindex_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_stbox_tcellindex(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_stbox_tcellindex_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_stbox_tcellindex(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_stbox_tcellindex_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}


// === meos_h3.h ===

export function h3index_in(str: string): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('h3index_in_w', 'bigint', ['string'], [str]));
	checkMeosError();
	return _r;
}

export function bigint_to_h3index(i: bigint): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('bigint_to_h3index_w', 'bigint', ['bigint'], [i]));
	checkMeosError();
	return _r;
}

export function h3index_out(cell: H3Index): string {
	return readString(_sizeOut => callPtr('h3index_out_w', ['bigint', ptrArgType()], [cell, ptrArgVal(_sizeOut)]));
}

export function h3_is_valid_cell(cell: H3Index): boolean {
	const _r = call<number>('h3_is_valid_cell_w', 'number', ['bigint'], [cell]) !== 0;
	checkMeosError();
	return _r;
}

export function h3_is_valid_directed_edge(edge: H3Index): boolean {
	const _r = call<number>('h3_is_valid_directed_edge_w', 'number', ['bigint'], [edge]) !== 0;
	checkMeosError();
	return _r;
}

export function h3_is_valid_vertex(vertex: H3Index): boolean {
	const _r = call<number>('h3_is_valid_vertex_w', 'number', ['bigint'], [vertex]) !== 0;
	checkMeosError();
	return _r;
}

export function h3index_eq(a: H3Index, b: H3Index): boolean {
	const _r = call<number>('h3index_eq_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function h3index_ne(a: H3Index, b: H3Index): boolean {
	const _r = call<number>('h3index_ne_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function h3index_lt(a: H3Index, b: H3Index): boolean {
	const _r = call<number>('h3index_lt_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function h3index_le(a: H3Index, b: H3Index): boolean {
	const _r = call<number>('h3index_le_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function h3index_gt(a: H3Index, b: H3Index): boolean {
	const _r = call<number>('h3index_gt_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function h3index_ge(a: H3Index, b: H3Index): boolean {
	const _r = call<number>('h3index_ge_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function h3index_cmp(a: H3Index, b: H3Index): number {
	const _r = call<number>('h3index_cmp_w', 'number', ['bigint', 'bigint'], [a, b]);
	checkMeosError();
	return _r;
}

export function h3index_hash(cell: H3Index): number {
	const _r = (call<number>('h3index_hash_w', 'number', ['bigint'], [cell])) >>> 0;
	checkMeosError();
	return _r;
}

export function h3index_hash_extended(cell: H3Index, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('h3index_hash_extended_w', 'bigint', ['bigint', 'bigint'], [cell, seed]));
	checkMeosError();
	return _r;
}

export function h3_grid_disk(origin: H3Index, k: number): Ptr {
	const _r = callPtr('h3_grid_disk_w', ['bigint', 'number'], [origin, k]);
	checkMeosError();
	return _r;
}

export function h3_cell_to_children(origin: H3Index, resolution: number): Ptr {
	const _r = callPtr('h3_cell_to_children_w', ['bigint', 'number'], [origin, resolution]);
	checkMeosError();
	return _r;
}

export function h3_compact_cells(cells: Ptr): Ptr {
	const _r = callPtr('h3_compact_cells_w', [ptrArgType()], [ptrArgVal(cells)]);
	checkMeosError();
	return _r;
}

export function h3_uncompact_cells(cells: Ptr, resolution: number): Ptr {
	const _r = callPtr('h3_uncompact_cells_w', [ptrArgType(), 'number'], [ptrArgVal(cells), resolution]);
	checkMeosError();
	return _r;
}

export function h3_grid_ring(origin: H3Index, k: number): Ptr {
	const _r = callPtr('h3_grid_ring_w', ['bigint', 'number'], [origin, k]);
	checkMeosError();
	return _r;
}

export function h3_grid_path_cells(start: H3Index, end: H3Index): Ptr {
	const _r = callPtr('h3_grid_path_cells_w', ['bigint', 'bigint'], [start, end]);
	checkMeosError();
	return _r;
}

export function h3_origin_to_directed_edges(origin: H3Index): Ptr {
	const _r = callPtr('h3_origin_to_directed_edges_w', ['bigint'], [origin]);
	checkMeosError();
	return _r;
}

export function h3_cell_to_vertexes(cell: H3Index): Ptr {
	const _r = callPtr('h3_cell_to_vertexes_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function h3_get_icosahedron_faces(cell: H3Index): Ptr {
	const _r = callPtr('h3_get_icosahedron_faces_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function h3index_from_wkb(wkb: Ptr, size: bigint): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('h3index_from_wkb_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]));
	checkMeosError();
	return _r;
}

export function h3index_from_hexwkb(hexwkb: string): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('h3index_from_hexwkb_w', 'bigint', ['string'], [hexwkb]));
	checkMeosError();
	return _r;
}

export function h3index_as_wkb(cell: H3Index, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('h3index_as_wkb_w', ['bigint', 'number', ptrArgType()], [cell, variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function h3index_as_hexwkb(cell: H3Index, variant: number): string {
	return readString(_sizeOut => callPtr('h3index_as_hexwkb_w', ['bigint', 'number', ptrArgType()], [cell, variant, ptrArgVal(_sizeOut)]));
}

export function h3index_get_resolution(cell: H3Index): number {
	const _r = (call<number>('h3index_get_resolution_w', 'number', ['bigint'], [cell])) >>> 0;
	checkMeosError();
	return _r;
}

export function h3index_cell_to_parent(cell: H3Index, resolution: number): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('h3index_cell_to_parent_w', 'bigint', ['bigint', 'number'], [cell, resolution]));
	checkMeosError();
	return _r;
}

export function h3index_cell_to_point(cell: H3Index): Ptr {
	const _r = callPtr('h3index_cell_to_point_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function h3index_cell_to_boundary(cell: H3Index): Ptr {
	const _r = callPtr('h3index_cell_to_boundary_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function h3index_cell_area(cell: H3Index): number {
	const _r = call<number>('h3index_cell_area_w', 'number', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function th3index_in(str: string): Ptr {
	const _r = callPtr('th3index_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function th3index_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('th3index_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function th3indexinst_make(value: H3Index, t: TimestampTz): Ptr {
	const _r = callPtr('th3indexinst_make_w', ['bigint', 'bigint'], [value, t]);
	checkMeosError();
	return _r;
}

export function th3index_from_base_temp(value: H3Index, temp: Ptr): Ptr {
	const _r = callPtr('th3index_from_base_temp_w', ['bigint', ptrArgType()], [value, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3indexseq_from_base_tstzset(value: H3Index, s: Ptr): Ptr {
	const _r = callPtr('th3indexseq_from_base_tstzset_w', ['bigint', ptrArgType()], [value, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function th3indexseq_from_base_tstzspan(value: H3Index, s: Ptr): Ptr {
	const _r = callPtr('th3indexseq_from_base_tstzspan_w', ['bigint', ptrArgType()], [value, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function th3indexseqset_from_base_tstzspanset(value: H3Index, ss: Ptr): Ptr {
	const _r = callPtr('th3indexseqset_from_base_tstzspanset_w', ['bigint', ptrArgType()], [value, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function th3indexseq_make(values: Ptr, times: Ptr, count: number, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('th3indexseq_make_w', [ptrArgType(), ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(values), ptrArgVal(times), count, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function th3indexseqset_make(sequences: Ptr, count: number): Ptr {
	const _r = callPtr('th3indexseqset_make_w', [ptrArgType(), 'number'], [ptrArgVal(sequences), count]);
	checkMeosError();
	return _r;
}

export function th3index_start_value(temp: Ptr): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('th3index_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function th3index_end_value(temp: Ptr): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('th3index_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function th3index_value(temp: Ptr): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('th3index_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function th3index_value_n(temp: Ptr, n: number): H3Index | null {
	return readAnswer(_out => call<number>('th3index_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function th3index_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('th3index_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function th3index_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('th3index_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function th3index_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): H3Index | null {
	return readAnswer(_out => call<number>('th3index_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function tbigint_to_th3index(temp: Ptr): Ptr {
	const _r = callPtr('tbigint_to_th3index_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_to_tbigint(temp: Ptr): Ptr {
	const _r = callPtr('th3index_to_tbigint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_at_value(temp: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('th3index_at_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function th3index_minus_value(temp: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('th3index_minus_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_h3index_th3index(cell: H3Index, temp: Ptr): number {
	const _r = call<number>('ever_eq_h3index_th3index_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_th3index_h3index(temp: Ptr, cell: H3Index): number {
	const _r = call<number>('ever_eq_th3index_h3index_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_ne_h3index_th3index(cell: H3Index, temp: Ptr): number {
	const _r = call<number>('ever_ne_h3index_th3index_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_th3index_h3index(temp: Ptr, cell: H3Index): number {
	const _r = call<number>('ever_ne_th3index_h3index_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function always_eq_h3index_th3index(cell: H3Index, temp: Ptr): number {
	const _r = call<number>('always_eq_h3index_th3index_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_th3index_h3index(temp: Ptr, cell: H3Index): number {
	const _r = call<number>('always_eq_th3index_h3index_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function always_ne_h3index_th3index(cell: H3Index, temp: Ptr): number {
	const _r = call<number>('always_ne_h3index_th3index_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_th3index_h3index(temp: Ptr, cell: H3Index): number {
	const _r = call<number>('always_ne_th3index_h3index_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_th3index_th3index(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('ever_eq_th3index_th3index_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function ever_ne_th3index_th3index(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('ever_ne_th3index_th3index_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_eq_th3index_th3index(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('always_eq_th3index_th3index_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_ne_th3index_th3index(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('always_ne_th3index_th3index_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function teq_h3index_th3index(cell: H3Index, temp: Ptr): Ptr {
	const _r = callPtr('teq_h3index_th3index_w', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_th3index_h3index(temp: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('teq_th3index_h3index_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function tne_h3index_th3index(cell: H3Index, temp: Ptr): Ptr {
	const _r = callPtr('tne_h3index_th3index_w', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_th3index_h3index(temp: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('tne_th3index_h3index_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function th3index_get_base_cell_number(temp: Ptr): Ptr {
	const _r = callPtr('th3index_get_base_cell_number_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_is_res_class_iii(temp: Ptr): Ptr {
	const _r = callPtr('th3index_is_res_class_iii_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_is_pentagon(temp: Ptr): Ptr {
	const _r = callPtr('th3index_is_pentagon_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_cell_to_parent_next(temp: Ptr): Ptr {
	const _r = callPtr('th3index_cell_to_parent_next_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_cell_to_center_child(temp: Ptr, resolution: number): Ptr {
	const _r = callPtr('th3index_cell_to_center_child_w', [ptrArgType(), 'number'], [ptrArgVal(temp), resolution]);
	checkMeosError();
	return _r;
}

export function th3index_cell_to_center_child_next(temp: Ptr): Ptr {
	const _r = callPtr('th3index_cell_to_center_child_next_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_cell_to_child_pos(temp: Ptr, resolution: number): Ptr {
	const _r = callPtr('th3index_cell_to_child_pos_w', [ptrArgType(), 'number'], [ptrArgVal(temp), resolution]);
	checkMeosError();
	return _r;
}

export function th3index_child_pos_to_cell(child_pos: Ptr, parent: Ptr, resolution: number): Ptr {
	const _r = callPtr('th3index_child_pos_to_cell_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(child_pos), ptrArgVal(parent), resolution]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_to_th3index(temp: Ptr, resolution: number, border_inc: boolean): Ptr {
	const _r = callPtr('tgeogpoint_to_th3index_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), resolution, border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeompoint_to_th3index(temp: Ptr, resolution: number, border_inc: boolean): Ptr {
	const _r = callPtr('tgeompoint_to_th3index_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), resolution, border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_h3index_split(temp: Ptr, resolution: number, border_inc: boolean, cells: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeogpoint_h3index_split_w', [ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), resolution, border_inc ? 1 : 0, ptrArgVal(cells), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeompoint_h3index_split(temp: Ptr, resolution: number, border_inc: boolean, cells: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeompoint_h3index_split_w', [ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), resolution, border_inc ? 1 : 0, ptrArgVal(cells), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function th3index_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('th3index_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('th3index_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_to_tgeometry(temp: Ptr): Ptr {
	const _r = callPtr('th3index_to_tgeometry_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function h3index_to_set(cell: H3Index): Ptr {
	const _r = callPtr('h3index_to_set_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function h3indexset_in(str: string): Ptr {
	const _r = callPtr('h3indexset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function h3indexset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('h3indexset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function h3indexset_end_value(s: Ptr): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('h3indexset_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]));
	checkMeosError();
	return _r;
}

export function h3indexset_start_value(s: Ptr): H3Index {
	const _r = BigInt.asUintN(64, call<bigint>('h3indexset_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]));
	checkMeosError();
	return _r;
}

export function h3indexset_value_n(s: Ptr, n: number): H3Index | null {
	return readAnswer(_out => call<number>('h3indexset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function h3indexset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('h3indexset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contained_h3index_set(cell: H3Index, s: Ptr): boolean {
	const _r = call<number>('contained_h3index_set_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_h3index(s: Ptr, cell: H3Index): boolean {
	const _r = call<number>('contains_set_h3index_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_h3index_set(cell: H3Index, s: Ptr): Ptr {
	const _r = callPtr('intersection_h3index_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_h3index(s: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('intersection_set_h3index_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function minus_h3index_set(cell: H3Index, s: Ptr): Ptr {
	const _r = callPtr('minus_h3index_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_h3index(s: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('minus_set_h3index_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function union_h3index_set(cell: H3Index, s: Ptr): Ptr {
	const _r = callPtr('union_h3index_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_h3index(s: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('union_set_h3index_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function h3index_union_transfn(state: Ptr, cell: H3Index): Ptr {
	const _r = callPtr('h3index_union_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), cell]);
	checkMeosError();
	return _r;
}

export function h3indexset_grid_disk(cells: Ptr, k: number): Ptr {
	const _r = callPtr('h3indexset_grid_disk_w', [ptrArgType(), 'number'], [ptrArgVal(cells), k]);
	checkMeosError();
	return _r;
}

export function h3indexset_cover_cells(cells: Ptr, resolution: number): Ptr {
	const _r = callPtr('h3indexset_cover_cells_w', [ptrArgType(), 'number'], [ptrArgVal(cells), resolution]);
	checkMeosError();
	return _r;
}

export function geo_to_h3index_cell(point: Ptr, resolution: number): H3Index | null {
	const _r = BigInt.asUintN(64, call<bigint>('geo_to_h3index_cell_w', 'bigint', [ptrArgType(), 'number'], [ptrArgVal(point), resolution]));
	checkMeosError();
	return _r === 0n ? null : _r;
}

export function geo_to_h3index_set(gs: Ptr, resolution: number): Ptr {
	const _r = callPtr('geo_to_h3index_set_w', [ptrArgType(), 'number'], [ptrArgVal(gs), resolution]);
	checkMeosError();
	return _r;
}

export function h3index_cell_to_cover(cell: H3Index, resolution: number): Ptr {
	const _r = callPtr('h3index_cell_to_cover_w', ['bigint', 'number'], [cell, resolution]);
	checkMeosError();
	return _r;
}

export function h3index_to_stbox(cell: H3Index): Ptr {
	const _r = callPtr('h3index_to_stbox_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function h3index_timestamptz_to_stbox(cell: H3Index, t: TimestampTz): Ptr {
	const _r = callPtr('h3index_timestamptz_to_stbox_w', ['bigint', 'bigint'], [cell, t]);
	checkMeosError();
	return _r;
}

export function h3index_tstzspan_to_stbox(cell: H3Index, s: Ptr): Ptr {
	const _r = callPtr('h3index_tstzspan_to_stbox_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function ever_eq_h3indexset_th3index(cells: Ptr, th3idx: Ptr): number | null {
	const _r = call<number>('ever_eq_h3indexset_th3index_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cells), ptrArgVal(th3idx)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_h3indexset_th3index(cells: Ptr, th3idx: Ptr): number | null {
	const _r = call<number>('always_eq_h3indexset_th3index_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cells), ptrArgVal(th3idx)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_th3index_h3indexset(th3idx: Ptr, cells: Ptr): number | null {
	const _r = call<number>('ever_eq_th3index_h3indexset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(th3idx), ptrArgVal(cells)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_th3index_h3indexset(th3idx: Ptr, cells: Ptr): number | null {
	const _r = call<number>('always_eq_th3index_h3indexset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(th3idx), ptrArgVal(cells)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function th3index_are_neighbor_cells(origin: Ptr, dest: Ptr): Ptr {
	const _r = callPtr('th3index_are_neighbor_cells_w', [ptrArgType(), ptrArgType()], [ptrArgVal(origin), ptrArgVal(dest)]);
	checkMeosError();
	return _r;
}

export function th3index_cells_to_directed_edge(origin: Ptr, dest: Ptr): Ptr {
	const _r = callPtr('th3index_cells_to_directed_edge_w', [ptrArgType(), ptrArgType()], [ptrArgVal(origin), ptrArgVal(dest)]);
	checkMeosError();
	return _r;
}

export function th3index_is_valid_directed_edge(edge: Ptr): Ptr {
	const _r = callPtr('th3index_is_valid_directed_edge_w', [ptrArgType()], [ptrArgVal(edge)]);
	checkMeosError();
	return _r;
}

export function th3index_get_directed_edge_origin(edge: Ptr): Ptr {
	const _r = callPtr('th3index_get_directed_edge_origin_w', [ptrArgType()], [ptrArgVal(edge)]);
	checkMeosError();
	return _r;
}

export function th3index_get_directed_edge_destination(edge: Ptr): Ptr {
	const _r = callPtr('th3index_get_directed_edge_destination_w', [ptrArgType()], [ptrArgVal(edge)]);
	checkMeosError();
	return _r;
}

export function th3index_directed_edge_to_boundary(edge: Ptr): Ptr {
	const _r = callPtr('th3index_directed_edge_to_boundary_w', [ptrArgType()], [ptrArgVal(edge)]);
	checkMeosError();
	return _r;
}

export function th3index_cell_to_vertex(temp: Ptr, vertex_num: number): Ptr {
	const _r = callPtr('th3index_cell_to_vertex_w', [ptrArgType(), 'number'], [ptrArgVal(temp), vertex_num]);
	checkMeosError();
	return _r;
}

export function th3index_vertex_to_latlng(temp: Ptr): Ptr {
	const _r = callPtr('th3index_vertex_to_latlng_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_is_valid_vertex(temp: Ptr): Ptr {
	const _r = callPtr('th3index_is_valid_vertex_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function th3index_grid_distance(origin: Ptr, dest: Ptr): Ptr {
	const _r = callPtr('th3index_grid_distance_w', [ptrArgType(), ptrArgType()], [ptrArgVal(origin), ptrArgVal(dest)]);
	checkMeosError();
	return _r;
}

export function th3index_cell_to_local_ij(origin: Ptr, cell: Ptr): Ptr {
	const _r = callPtr('th3index_cell_to_local_ij_w', [ptrArgType(), ptrArgType()], [ptrArgVal(origin), ptrArgVal(cell)]);
	checkMeosError();
	return _r;
}

export function th3index_local_ij_to_cell(origin: Ptr, coord: Ptr): Ptr {
	const _r = callPtr('th3index_local_ij_to_cell_w', [ptrArgType(), ptrArgType()], [ptrArgVal(origin), ptrArgVal(coord)]);
	checkMeosError();
	return _r;
}

export function th3index_edge_length(temp: Ptr): Ptr {
	const _r = callPtr('th3index_edge_length_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_great_circle_distance(a: Ptr, b: Ptr): Ptr {
	const _r = callPtr('tgeogpoint_great_circle_distance_w', [ptrArgType(), ptrArgType()], [ptrArgVal(a), ptrArgVal(b)]);
	checkMeosError();
	return _r;
}


// === meos_json.h ===

export function json_in(str: string): string {
	const _p = callPtr('json_in_w', ['string'], [str]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_out(js: string): string {
	return readString(_sizeOut => callPtr('json_out_w', ['string', ptrArgType()], [js, ptrArgVal(_sizeOut)]));
}

export function jsonb_from_text(txt: string, unique_keys: boolean): Ptr {
	const _r = callPtr('jsonb_from_text_w', ['string', 'number'], [txt, unique_keys ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonb_in(str: string): Ptr {
	const _r = callPtr('jsonb_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function jsonb_out(jb: Ptr): string {
	return readString(_sizeOut => callPtr('jsonb_out_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(_sizeOut)]));
}

export function json_make(keys_vals: Ptr, count: number): string {
	const _p = callPtr('json_make_w', [ptrArgType(), 'number'], [ptrArgVal(keys_vals), count]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_make_two_arg(keys: Ptr, values: Ptr, count: number): string {
	const _p = callPtr('json_make_two_arg_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(keys), ptrArgVal(values), count]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function jsonb_copy(jb: Ptr): Ptr {
	const _r = callPtr('jsonb_copy_w', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_make(keys_vals: Ptr, count: number): Ptr {
	const _r = callPtr('jsonb_make_w', [ptrArgType(), 'number'], [ptrArgVal(keys_vals), count]);
	checkMeosError();
	return _r;
}

export function jsonb_make_two_arg(keys: Ptr, values: Ptr, count: number): Ptr {
	const _r = callPtr('jsonb_make_two_arg_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(keys), ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function jsonb_to_bool(jb: Ptr): boolean {
	const _r = call<number>('jsonb_to_bool_w', 'number', [ptrArgType()], [ptrArgVal(jb)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_to_cstring(jb: Ptr): string {
	return readString(_sizeOut => callPtr('jsonb_to_cstring_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(_sizeOut)]));
}

export function jsonb_to_float4(jb: Ptr): number {
	const _r = call<number>('jsonb_to_float4_w', 'number', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_to_float8(jb: Ptr): number {
	const _r = call<number>('jsonb_to_float8_w', 'number', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_to_int16(jb: Ptr): number {
	const _r = call<number>('jsonb_to_int16_w', 'number', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_to_int32(jb: Ptr): number {
	const _r = call<number>('jsonb_to_int32_w', 'number', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_to_int64(jb: Ptr): bigint {
	const _r = call<bigint>('jsonb_to_int64_w', 'bigint', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_to_text(jb: Ptr): string {
	const _p = callPtr('jsonb_to_text_w', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_array_element(js: string, element: number): string {
	const _p = callPtr('json_array_element_w', ['string', 'number'], [js, element]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_array_element_text(js: string, element: number): string {
	const _p = callPtr('json_array_element_text_w', ['string', 'number'], [js, element]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_array_elements(js: string, count: Ptr): Ptr {
	const _r = callPtr('json_array_elements_w', ['string', ptrArgType()], [js, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function json_array_elements_text(js: string, count: Ptr): Ptr {
	const _r = callPtr('json_array_elements_text_w', ['string', ptrArgType()], [js, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function json_array_length(js: string): number {
	const _r = call<number>('json_array_length_w', 'number', ['string'], [js]);
	checkMeosError();
	return _r;
}

export function json_each(js: string, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('json_each_w', ['string', ptrArgType(), ptrArgType()], [js, ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function json_each_text(js: string, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('json_each_text_w', ['string', ptrArgType(), ptrArgType()], [js, ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function json_extract_path(js: string, path_elems: Ptr, path_len: number): string {
	const _p = callPtr('json_extract_path_w', ['string', ptrArgType(), 'number'], [js, ptrArgVal(path_elems), path_len]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_extract_path_text(js: string, path_elems: Ptr, path_len: number): string {
	const _p = callPtr('json_extract_path_text_w', ['string', ptrArgType(), 'number'], [js, ptrArgVal(path_elems), path_len]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_object_field(js: string, key: string): string {
	const _p = callPtr('json_object_field_w', ['string', 'string'], [js, key]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_object_field_text(js: string, key: string): string {
	const _p = callPtr('json_object_field_text_w', ['string', 'string'], [js, key]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function json_object_keys(js: string, count: Ptr): Ptr {
	const _r = callPtr('json_object_keys_w', ['string', ptrArgType()], [js, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function json_typeof(js: string): string {
	const _p = callPtr('json_typeof_w', ['string'], [js]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function contained_jsonb_jsonb(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('contained_jsonb_jsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_jsonb_jsonb(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('contains_jsonb_jsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_array_element(jb: Ptr, element: number): Ptr {
	const _r = callPtr('jsonb_array_element_w', [ptrArgType(), 'number'], [ptrArgVal(jb), element]);
	checkMeosError();
	return _r;
}

export function jsonb_array_element_text(jb: Ptr, element: number): string {
	const _p = callPtr('jsonb_array_element_text_w', [ptrArgType(), 'number'], [ptrArgVal(jb), element]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function jsonb_array_elements(jb: Ptr, count: Ptr): Ptr {
	const _r = callPtr('jsonb_array_elements_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonb_array_elements_text(jb: Ptr, count: Ptr): Ptr {
	const _r = callPtr('jsonb_array_elements_text_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonb_array_length(jb: Ptr): number {
	const _r = call<number>('jsonb_array_length_w', 'number', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_each(jb: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('jsonb_each_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonb_each_text(jb: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('jsonb_each_text_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonb_exists(jb: Ptr, key: string): boolean {
	const _r = call<number>('jsonb_exists_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(jb), key]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_exists_array(jb: Ptr, keys_elems: Ptr, keys_len: number, any: boolean): boolean {
	const _r = call<number>('jsonb_exists_array_w', 'number', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(jb), ptrArgVal(keys_elems), keys_len, any ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_extract_path(jb: Ptr, path_elems: Ptr, path_len: number): Ptr {
	const _r = callPtr('jsonb_extract_path_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(jb), ptrArgVal(path_elems), path_len]);
	checkMeosError();
	return _r;
}

export function jsonb_extract_path_text(jb: Ptr, path_elems: Ptr, path_len: number): string {
	const _p = callPtr('jsonb_extract_path_text_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(jb), ptrArgVal(path_elems), path_len]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function jsonb_hash(jb: Ptr): number {
	const _r = (call<number>('jsonb_hash_w', 'number', [ptrArgType()], [ptrArgVal(jb)])) >>> 0;
	checkMeosError();
	return _r;
}

export function jsonb_hash_extended(jb: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('jsonb_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(jb), seed]));
	checkMeosError();
	return _r;
}

export function jsonb_mem_size(jb: Ptr): number {
	const _r = call<number>('jsonb_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_object_field(jb: Ptr, key: string): Ptr {
	const _r = callPtr('jsonb_object_field_w', [ptrArgType(), 'string'], [ptrArgVal(jb), key]);
	checkMeosError();
	return _r;
}

export function jsonb_object_field_text(jb: Ptr, key: string): string {
	const _p = callPtr('jsonb_object_field_text_w', [ptrArgType(), 'string'], [ptrArgVal(jb), key]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function jsonb_object_keys(jb: Ptr, count: Ptr): Ptr {
	const _r = callPtr('jsonb_object_keys_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function json_strip_nulls(js: string, strip_in_arrays: boolean): string {
	const _p = callPtr('json_strip_nulls_w', ['string', 'number'], [js, strip_in_arrays ? 1 : 0]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function jsonb_concat(jb1: Ptr, jb2: Ptr): Ptr {
	const _r = callPtr('jsonb_concat_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]);
	checkMeosError();
	return _r;
}

export function jsonb_delete(jb: Ptr, key: string): Ptr {
	const _r = callPtr('jsonb_delete_w', [ptrArgType(), 'string'], [ptrArgVal(jb), key]);
	checkMeosError();
	return _r;
}

export function jsonb_delete_array(jb: Ptr, keys_elems: Ptr, keys_len: number): Ptr {
	const _r = callPtr('jsonb_delete_array_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(jb), ptrArgVal(keys_elems), keys_len]);
	checkMeosError();
	return _r;
}

export function jsonb_delete_index(jb: Ptr, idx: number): Ptr {
	const _r = callPtr('jsonb_delete_index_w', [ptrArgType(), 'number'], [ptrArgVal(jb), idx]);
	checkMeosError();
	return _r;
}

export function jsonb_delete_path(jb: Ptr, path_elems: Ptr, path_len: number): Ptr {
	const _r = callPtr('jsonb_delete_path_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(jb), ptrArgVal(path_elems), path_len]);
	checkMeosError();
	return _r;
}

export function jsonb_insert(jb: Ptr, path_elems: Ptr, path_len: number, newjb: Ptr, after: boolean): Ptr {
	const _r = callPtr('jsonb_insert_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number'], [ptrArgVal(jb), ptrArgVal(path_elems), path_len, ptrArgVal(newjb), after ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonb_pretty(jb: Ptr): string {
	const _p = callPtr('jsonb_pretty_w', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function jsonb_set(jb: Ptr, path_elems: Ptr, path_len: number, newjb: Ptr, create: boolean): Ptr {
	const _r = callPtr('jsonb_set_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number'], [ptrArgVal(jb), ptrArgVal(path_elems), path_len, ptrArgVal(newjb), create ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonb_set_lax(jb: Ptr, path_elems: Ptr, path_len: number, newjb: Ptr, create: boolean, handle_null: string): Ptr {
	const _r = callPtr('jsonb_set_lax_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number', 'string'], [ptrArgVal(jb), ptrArgVal(path_elems), path_len, ptrArgVal(newjb), create ? 1 : 0, handle_null]);
	checkMeosError();
	return _r;
}

export function jsonb_strip_nulls(jb: Ptr, strip_in_arrays: boolean): Ptr {
	const _r = callPtr('jsonb_strip_nulls_w', [ptrArgType(), 'number'], [ptrArgVal(jb), strip_in_arrays ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonb_cmp(jb1: Ptr, jb2: Ptr): number {
	const _r = call<number>('jsonb_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]);
	checkMeosError();
	return _r;
}

export function jsonb_eq(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('jsonb_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_ge(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('jsonb_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_gt(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('jsonb_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_le(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('jsonb_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_lt(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('jsonb_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_ne(jb1: Ptr, jb2: Ptr): boolean {
	const _r = call<number>('jsonb_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb1), ptrArgVal(jb2)]) !== 0;
	checkMeosError();
	return _r;
}

export function jsonb_path_exists(jb: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): number | null {
	const _r = call<number>('jsonb_path_exists_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(jb), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function jsonb_path_match(jb: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): number | null {
	const _r = call<number>('jsonb_path_match_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(jb), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function jsonb_path_query_all(jb: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean, count: Ptr): Ptr {
	const _r = callPtr('jsonb_path_query_all_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(jb), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonb_path_query_array(jb: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('jsonb_path_query_array_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(jb), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonb_path_query_first(jb: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('jsonb_path_query_first_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(jb), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonpath_in(str: string): Ptr {
	const _r = callPtr('jsonpath_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function jsonpath_copy(jp: Ptr): Ptr {
	const _r = callPtr('jsonpath_copy_w', [ptrArgType()], [ptrArgVal(jp)]);
	checkMeosError();
	return _r;
}

export function jsonpath_mem_size(jp: Ptr): number {
	const _r = call<number>('jsonpath_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(jp)]);
	checkMeosError();
	return _r;
}

export function jsonpath_out(jp: Ptr): string {
	return readString(_sizeOut => callPtr('jsonpath_out_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jp), ptrArgVal(_sizeOut)]));
}

export function jsonbset_in(str: string): Ptr {
	const _r = callPtr('jsonbset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function jsonbset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('jsonbset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function jsonb_to_set(jb: Ptr): Ptr {
	const _r = callPtr('jsonb_to_set_w', [ptrArgType()], [ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonbset_to_textset(s: Ptr): Ptr {
	const _r = callPtr('jsonbset_to_textset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function textset_to_jsonbset(s: Ptr): Ptr {
	const _r = callPtr('textset_to_jsonbset_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function jsonbset_end_value(s: Ptr): Ptr {
	const _r = callPtr('jsonbset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function jsonbset_start_value(s: Ptr): Ptr {
	const _r = callPtr('jsonbset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function jsonbset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('jsonbset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function jsonbset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('jsonbset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function concat_jsonb_jsonbset(jb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('concat_jsonb_jsonbset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function concat_jsonbset_jsonb(s: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('concat_jsonbset_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonbset_array_length(set: Ptr): Ptr {
	const _r = callPtr('jsonbset_array_length_w', [ptrArgType()], [ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function jsonbset_object_field(set: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_object_field_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(set), key, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_object_field_text(set: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_object_field_text_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(set), key, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_array_element(set: Ptr, idx: number, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_array_element_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(set), idx, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_array_element_text(set: Ptr, idx: number, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_array_element_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(set), idx, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_delete_index(set: Ptr, idx: number): Ptr {
	const _r = callPtr('jsonbset_delete_index_w', [ptrArgType(), 'number'], [ptrArgVal(set), idx]);
	checkMeosError();
	return _r;
}

export function jsonbset_delete(set: Ptr, key: string): Ptr {
	const _r = callPtr('jsonbset_delete_w', [ptrArgType(), 'string'], [ptrArgVal(set), key]);
	checkMeosError();
	return _r;
}

export function jsonbset_delete_array(set: Ptr, keys: Ptr, count: number): Ptr {
	const _r = callPtr('jsonbset_delete_array_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(set), ptrArgVal(keys), count]);
	checkMeosError();
	return _r;
}

export function jsonbset_exists(set: Ptr, key: string, count: Ptr): Ptr {
	const _r = callPtr('jsonbset_exists_w', [ptrArgType(), 'string', ptrArgType()], [ptrArgVal(set), key, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonbset_exists_array(set: Ptr, keys: Ptr, count: number, any: boolean, rescount: Ptr): Ptr {
	const _r = callPtr('jsonbset_exists_array_w', [ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(set), ptrArgVal(keys), count, any ? 1 : 0, ptrArgVal(rescount)]);
	checkMeosError();
	return _r;
}

export function jsonbset_set(set: Ptr, keys: Ptr, count: number, newjb: Ptr, create: boolean): Ptr {
	const _r = callPtr('jsonbset_set_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number'], [ptrArgVal(set), ptrArgVal(keys), count, ptrArgVal(newjb), create ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonbset_set_lax(set: Ptr, keys: Ptr, count: number, newjb: Ptr, create: boolean, null_handle: string): Ptr {
	const _r = callPtr('jsonbset_set_lax_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number', 'string'], [ptrArgVal(set), ptrArgVal(keys), count, ptrArgVal(newjb), create ? 1 : 0, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_to_alphanumset(set: Ptr, key: string, settype: number, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_to_alphanumset_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(set), key, settype, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_to_intset(set: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_to_intset_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(set), key, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_to_bigintset(set: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_to_bigintset_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(set), key, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_to_floatset(set: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_to_floatset_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(set), key, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_to_textset_key(set: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_to_textset_key_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(set), key, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_strip_nulls(set: Ptr, strip_in_arrays: boolean): Ptr {
	const _r = callPtr('jsonbset_strip_nulls_w', [ptrArgType(), 'number'], [ptrArgVal(set), strip_in_arrays ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonbset_pretty(set: Ptr): Ptr {
	const _r = callPtr('jsonbset_pretty_w', [ptrArgType()], [ptrArgVal(set)]);
	checkMeosError();
	return _r;
}

export function jsonbset_delete_path(set: Ptr, path_elems: Ptr, path_len: number): Ptr {
	const _r = callPtr('jsonbset_delete_path_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(set), ptrArgVal(path_elems), path_len]);
	checkMeosError();
	return _r;
}

export function jsonbset_extract_path(set: Ptr, path_elems: Ptr, path_len: number, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_extract_path_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(set), ptrArgVal(path_elems), path_len, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_extract_path_text(set: Ptr, path_elems: Ptr, path_len: number, null_handle: number): Ptr {
	const _r = callPtr('jsonbset_extract_path_text_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(set), ptrArgVal(path_elems), path_len, null_handle]);
	checkMeosError();
	return _r;
}

export function jsonbset_insert(set: Ptr, path_elems: Ptr, path_len: number, newjb: Ptr, after: boolean): Ptr {
	const _r = callPtr('jsonbset_insert_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number'], [ptrArgVal(set), ptrArgVal(path_elems), path_len, ptrArgVal(newjb), after ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonbset_path_exists(set: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean, count: Ptr): Ptr {
	const _r = callPtr('jsonbset_path_exists_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(set), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonbset_path_match(set: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean, count: Ptr): Ptr {
	const _r = callPtr('jsonbset_path_match_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(set), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function jsonbset_path_query_array(set: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('jsonbset_path_query_array_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(set), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function jsonbset_path_query_first(set: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('jsonbset_path_query_first_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(set), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function contained_jsonb_set(jb: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_jsonb_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_jsonb(s: Ptr, jb: Ptr): boolean {
	const _r = call<number>('contains_set_jsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(jb)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_jsonb_set(jb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_jsonb_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_jsonb(s: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('intersection_set_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function jsonb_union_transfn(state: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('jsonb_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function minus_jsonb_set(jb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_jsonb_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_jsonb(s: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('minus_set_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function union_jsonb_set(jb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_jsonb_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_jsonb(s: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('union_set_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function tjsonb_from_mfjson(str: string): Ptr {
	const _r = callPtr('tjsonb_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tjsonb_in(str: string): Ptr {
	const _r = callPtr('tjsonb_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tjsonb_from_base_temp(jsonb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tjsonb_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jsonb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjsonbinst_make(jsonb: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tjsonbinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(jsonb), t]);
	checkMeosError();
	return _r;
}

export function tjsonbseq_from_base_tstzset(jsonb: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tjsonbseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jsonb), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tjsonbseq_from_base_tstzspan(jsonb: Ptr, sp: Ptr): Ptr {
	const _r = callPtr('tjsonbseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jsonb), ptrArgVal(sp)]);
	checkMeosError();
	return _r;
}

export function tjsonbseqset_from_base_tstzspanset(jsonb: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('tjsonbseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jsonb), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_ttext(temp: Ptr): Ptr {
	const _r = callPtr('tjsonb_to_ttext_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttext_to_tjsonb(temp: Ptr): Ptr {
	const _r = callPtr('ttext_to_tjsonb_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjsonb_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tjsonb_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjsonb_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tjsonb_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjsonb_value(temp: Ptr): Ptr {
	const _r = callPtr('tjsonb_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjsonb_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tjsonb_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tjsonb_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tjsonb_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tjsonb_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tjsonb_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tjsonb_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tjsonb_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function concat_jsonb_tjsonb(jb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('concat_jsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function concat_tjsonb_jsonb(temp: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('concat_tjsonb_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function concat_tjsonb_tjsonb(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('concat_tjsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function contained_jsonb_tjsonb(jb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('contained_jsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function contained_tjsonb_jsonb(temp: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('contained_tjsonb_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function contained_tjsonb_tjsonb(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('contained_tjsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function contains_jsonb_tjsonb(jb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('contains_jsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function contains_tjsonb_jsonb(temp: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('contains_tjsonb_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function contains_tjsonb_tjsonb(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('contains_tjsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function nullhandletype_name(handletype: number): string {
	const _r = call<string>('nullhandletype_name_w', 'string', ['number'], [handletype]);
	checkMeosError();
	return _r;
}

export function nullhandletype_from_string(str: string): number {
	const _r = call<number>('nullhandletype_from_string_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tjson_array_element(temp: Ptr, idx: number, null_handle: number): Ptr {
	const _r = callPtr('tjson_array_element_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), idx, null_handle]);
	checkMeosError();
	return _r;
}

export function tjson_array_length(temp: Ptr): Ptr {
	const _r = callPtr('tjson_array_length_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjson_extract_path(temp: Ptr, path_elems: Ptr, path_len: number, null_handle: number): Ptr {
	const _r = callPtr('tjson_extract_path_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(path_elems), path_len, null_handle]);
	checkMeosError();
	return _r;
}

export function tjson_object_field(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjson_object_field_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjson_strip_nulls(temp: Ptr, strip_in_arrays: boolean): Ptr {
	const _r = callPtr('tjson_strip_nulls_w', [ptrArgType(), 'number'], [ptrArgVal(temp), strip_in_arrays ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_array_element(temp: Ptr, idx: number, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_array_element_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), idx, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_array_element_text(temp: Ptr, idx: number, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_array_element_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), idx, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_array_length(temp: Ptr): Ptr {
	const _r = callPtr('tjsonb_array_length_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjsonb_delete(temp: Ptr, key: string): Ptr {
	const _r = callPtr('tjsonb_delete_w', [ptrArgType(), 'string'], [ptrArgVal(temp), key]);
	checkMeosError();
	return _r;
}

export function tjsonb_delete_array(temp: Ptr, keys: Ptr, count: number): Ptr {
	const _r = callPtr('tjsonb_delete_array_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(keys), count]);
	checkMeosError();
	return _r;
}

export function tjsonb_delete_index(temp: Ptr, idx: number): Ptr {
	const _r = callPtr('tjsonb_delete_index_w', [ptrArgType(), 'number'], [ptrArgVal(temp), idx]);
	checkMeosError();
	return _r;
}

export function tjsonb_delete_path(temp: Ptr, path_elems: Ptr, path_len: number): Ptr {
	const _r = callPtr('tjsonb_delete_path_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(path_elems), path_len]);
	checkMeosError();
	return _r;
}

export function tjsonb_exists(temp: Ptr, key: string): Ptr {
	const _r = callPtr('tjsonb_exists_w', [ptrArgType(), 'string'], [ptrArgVal(temp), key]);
	checkMeosError();
	return _r;
}

export function tjsonb_exists_all(temp: Ptr, keys: Ptr, count: number): Ptr {
	const _r = callPtr('tjsonb_exists_all_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(keys), count]);
	checkMeosError();
	return _r;
}

export function tjsonb_exists_any(temp: Ptr, keys: Ptr, count: number): Ptr {
	const _r = callPtr('tjsonb_exists_any_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(keys), count]);
	checkMeosError();
	return _r;
}

export function tjsonb_exists_array(temp: Ptr, keys: Ptr, count: number, any: boolean): Ptr {
	const _r = callPtr('tjsonb_exists_array_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(keys), count, any ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_extract_path(temp: Ptr, path_elems: Ptr, path_len: number, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_extract_path_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(path_elems), path_len, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_extract_path_text(temp: Ptr, path_elems: Ptr, path_len: number, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_extract_path_text_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(path_elems), path_len, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_insert(temp: Ptr, keys: Ptr, count: number, newjb: Ptr, after: boolean): Ptr {
	const _r = callPtr('tjsonb_insert_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(keys), count, ptrArgVal(newjb), after ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_object_field(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_object_field_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_object_field_text(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_object_field_text_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_path_exists(temp: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('tjsonb_path_exists_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_path_match(temp: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('tjsonb_path_match_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_path_query_array(temp: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('tjsonb_path_query_array_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_path_query_first(temp: Ptr, jp: Ptr, vars: Ptr, silent: boolean, tz: boolean): Ptr {
	const _r = callPtr('tjsonb_path_query_first_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(temp), ptrArgVal(jp), ptrArgVal(vars), silent ? 1 : 0, tz ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_pretty(temp: Ptr): Ptr {
	const _r = callPtr('tjsonb_pretty_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tjsonb_set(temp: Ptr, keys: Ptr, count: number, newjb: Ptr, create: boolean): Ptr {
	const _r = callPtr('tjsonb_set_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(keys), count, ptrArgVal(newjb), create ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_set_lax(temp: Ptr, keys: Ptr, count: number, newjb: Ptr, create: boolean, null_handle: string): Ptr {
	const _r = callPtr('tjsonb_set_lax_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), 'number', 'string'], [ptrArgVal(temp), ptrArgVal(keys), count, ptrArgVal(newjb), create ? 1 : 0, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_strip_nulls(temp: Ptr, strip_in_arrays: boolean): Ptr {
	const _r = callPtr('tjsonb_strip_nulls_w', [ptrArgType(), 'number'], [ptrArgVal(temp), strip_in_arrays ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tbigint(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tbigint_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tbool(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tbool_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tfloat(temp: Ptr, key: string, interp: number, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tfloat_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(temp), key, interp, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tgeogpoint(temp: Ptr, key: string, interp: number, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tgeogpoint_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(temp), key, interp, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tgeography(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tgeography_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tgeometry(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tgeometry_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tgeompoint(temp: Ptr, key: string, interp: number, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tgeompoint_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(temp), key, interp, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_tint(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_tint_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_to_ttext_key(temp: Ptr, key: string, null_handle: number): Ptr {
	const _r = callPtr('tjsonb_to_ttext_key_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(temp), key, null_handle]);
	checkMeosError();
	return _r;
}

export function tjsonb_at_value(temp: Ptr, jsb: Ptr): Ptr {
	const _r = callPtr('tjsonb_at_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jsb)]);
	checkMeosError();
	return _r;
}

export function tjsonb_minus_value(temp: Ptr, jsb: Ptr): Ptr {
	const _r = callPtr('tjsonb_minus_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jsb)]);
	checkMeosError();
	return _r;
}

export function always_eq_jsonb_tjsonb(jb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_jsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tjsonb_jsonb(temp: Ptr, jb: Ptr): number | null {
	const _r = call<number>('always_eq_tjsonb_jsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tjsonb_tjsonb(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tjsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_jsonb_tjsonb(jb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_jsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tjsonb_jsonb(temp: Ptr, jb: Ptr): number | null {
	const _r = call<number>('always_ne_tjsonb_jsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tjsonb_tjsonb(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tjsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_jsonb_tjsonb(jb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_jsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tjsonb_jsonb(temp: Ptr, jb: Ptr): number | null {
	const _r = call<number>('ever_eq_tjsonb_jsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tjsonb_tjsonb(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tjsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_jsonb_tjsonb(jb: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_jsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tjsonb_jsonb(temp: Ptr, jb: Ptr): number | null {
	const _r = call<number>('ever_ne_tjsonb_jsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tjsonb_tjsonb(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tjsonb_tjsonb_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_jsonb_tjsonb(jb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_jsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tjsonb_jsonb(temp: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('teq_tjsonb_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}

export function tne_jsonb_tjsonb(jb: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_jsonb_tjsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(jb), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tjsonb_jsonb(temp: Ptr, jb: Ptr): Ptr {
	const _r = callPtr('tne_tjsonb_jsonb_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(jb)]);
	checkMeosError();
	return _r;
}


// === meos_npoint.h ===

export function npoint_as_ewkb(np: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('npoint_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(np), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function npoint_as_ewkt(np: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('npoint_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(np), maxdd, ptrArgVal(_sizeOut)]));
}

export function npoint_as_hexewkb(np: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('npoint_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(np), variant, ptrArgVal(_sizeOut)]));
}

export function npoint_as_hexwkb(np: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('npoint_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(np), variant, ptrArgVal(_sizeOut)]));
}

export function npoint_as_text(np: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('npoint_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(np), maxdd, ptrArgVal(_sizeOut)]));
}

export function npointarr_as_ewkt(nparr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('npointarr_as_ewkt_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(nparr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function npointarr_as_text(nparr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('npointarr_as_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(nparr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function npoint_as_wkb(np: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('npoint_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(np), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function npoint_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('npoint_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function npoint_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('npoint_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function npoint_in(str: string): Ptr {
	const _r = callPtr('npoint_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function npoint_out(np: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('npoint_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(np), maxdd, ptrArgVal(_sizeOut)]));
}

export function nsegment_as_hexewkb(ns: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('nsegment_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ns), variant, ptrArgVal(_sizeOut)]));
}

export function nsegment_as_hexwkb(ns: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('nsegment_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ns), variant, ptrArgVal(_sizeOut)]));
}

export function nsegment_as_wkb(ns: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('nsegment_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ns), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function nsegment_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('nsegment_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function nsegment_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('nsegment_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function nsegment_in(str: string): Ptr {
	const _r = callPtr('nsegment_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function nsegment_out(ns: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('nsegment_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ns), maxdd, ptrArgVal(_sizeOut)]));
}

export function nsegment_as_ewkb(ns: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('nsegment_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ns), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function nsegment_as_ewkt(ns: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('nsegment_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ns), maxdd, ptrArgVal(_sizeOut)]));
}

export function nsegment_as_text(ns: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('nsegment_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(ns), maxdd, ptrArgVal(_sizeOut)]));
}

export function npoint_copy(np: Ptr): Ptr {
	const _r = callPtr('npoint_copy_w', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function npoint_make(rid: bigint, pos: number): Ptr {
	const _r = callPtr('npoint_make_w', ['bigint', 'number'], [rid, pos]);
	checkMeosError();
	return _r;
}

export function nsegment_copy(ns: Ptr): Ptr {
	const _r = callPtr('nsegment_copy_w', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function nsegment_make(rid: bigint, pos1: number, pos2: number): Ptr {
	const _r = callPtr('nsegment_make_w', ['bigint', 'number', 'number'], [rid, pos1, pos2]);
	checkMeosError();
	return _r;
}

export function geompoint_to_npoint(gs: Ptr): Ptr {
	const _r = callPtr('geompoint_to_npoint_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function geompoint_to_npoint_tolerance(gs: Ptr, tolerance: number): Ptr {
	const _r = callPtr('geompoint_to_npoint_tolerance_w', [ptrArgType(), 'number'], [ptrArgVal(gs), tolerance]);
	checkMeosError();
	return _r;
}

export function geom_to_nsegment(gs: Ptr): Ptr {
	const _r = callPtr('geom_to_nsegment_w', [ptrArgType()], [ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function npoint_to_geompoint(np: Ptr): Ptr {
	const _r = callPtr('npoint_to_geompoint_w', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function npoint_to_geog(np: Ptr): Ptr {
	const _r = callPtr('npoint_to_geog_w', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function npoint_to_nsegment(np: Ptr): Ptr {
	const _r = callPtr('npoint_to_nsegment_w', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function npoint_to_stbox(np: Ptr): Ptr {
	const _r = callPtr('npoint_to_stbox_w', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function nsegment_to_geom(ns: Ptr): Ptr {
	const _r = callPtr('nsegment_to_geom_w', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function nsegment_to_geog(ns: Ptr): Ptr {
	const _r = callPtr('nsegment_to_geog_w', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function nsegment_to_stbox(ns: Ptr): Ptr {
	const _r = callPtr('nsegment_to_stbox_w', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function npoint_hash(np: Ptr): number {
	const _r = (call<number>('npoint_hash_w', 'number', [ptrArgType()], [ptrArgVal(np)])) >>> 0;
	checkMeosError();
	return _r;
}

export function npoint_hash_extended(np: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('npoint_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(np), seed]));
	checkMeosError();
	return _r;
}

export function npoint_position(np: Ptr): number {
	const _r = call<number>('npoint_position_w', 'number', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function npoint_route(np: Ptr): bigint {
	const _r = call<bigint>('npoint_route_w', 'bigint', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function nsegment_end_position(ns: Ptr): number {
	const _r = call<number>('nsegment_end_position_w', 'number', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function nsegment_route(ns: Ptr): bigint {
	const _r = call<bigint>('nsegment_route_w', 'bigint', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function nsegment_start_position(ns: Ptr): number {
	const _r = call<number>('nsegment_start_position_w', 'number', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function route_exists(rid: bigint): boolean {
	const _r = call<number>('route_exists_w', 'number', ['bigint'], [rid]) !== 0;
	checkMeosError();
	return _r;
}

export function route_geom(rid: bigint): Ptr {
	const _r = callPtr('route_geom_w', ['bigint'], [rid]);
	checkMeosError();
	return _r;
}

export function route_length(rid: bigint): number {
	const _r = call<number>('route_length_w', 'number', ['bigint'], [rid]);
	checkMeosError();
	return _r;
}

export function npoint_round(np: Ptr, maxdd: number): Ptr {
	const _r = callPtr('npoint_round_w', [ptrArgType(), 'number'], [ptrArgVal(np), maxdd]);
	checkMeosError();
	return _r;
}

export function nsegment_round(ns: Ptr, maxdd: number): Ptr {
	const _r = callPtr('nsegment_round_w', [ptrArgType(), 'number'], [ptrArgVal(ns), maxdd]);
	checkMeosError();
	return _r;
}

export function get_srid_ways(): number {
	const _r = call<number>('get_srid_ways_w', 'number', [], []);
	checkMeosError();
	return _r;
}

export function npoint_srid(np: Ptr): number {
	const _r = call<number>('npoint_srid_w', 'number', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function nsegment_srid(ns: Ptr): number {
	const _r = call<number>('nsegment_srid_w', 'number', [ptrArgType()], [ptrArgVal(ns)]);
	checkMeosError();
	return _r;
}

export function npoint_timestamptz_to_stbox(np: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('npoint_timestamptz_to_stbox_w', [ptrArgType(), 'bigint'], [ptrArgVal(np), t]);
	checkMeosError();
	return _r;
}

export function npoint_tstzspan_to_stbox(np: Ptr, s: Ptr): Ptr {
	const _r = callPtr('npoint_tstzspan_to_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function npoint_cmp(np1: Ptr, np2: Ptr): number {
	const _r = call<number>('npoint_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np1), ptrArgVal(np2)]);
	checkMeosError();
	return _r;
}

export function npoint_eq(np1: Ptr, np2: Ptr): boolean {
	const _r = call<number>('npoint_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np1), ptrArgVal(np2)]) !== 0;
	checkMeosError();
	return _r;
}

export function npoint_ge(np1: Ptr, np2: Ptr): boolean {
	const _r = call<number>('npoint_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np1), ptrArgVal(np2)]) !== 0;
	checkMeosError();
	return _r;
}

export function npoint_gt(np1: Ptr, np2: Ptr): boolean {
	const _r = call<number>('npoint_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np1), ptrArgVal(np2)]) !== 0;
	checkMeosError();
	return _r;
}

export function npoint_le(np1: Ptr, np2: Ptr): boolean {
	const _r = call<number>('npoint_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np1), ptrArgVal(np2)]) !== 0;
	checkMeosError();
	return _r;
}

export function npoint_lt(np1: Ptr, np2: Ptr): boolean {
	const _r = call<number>('npoint_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np1), ptrArgVal(np2)]) !== 0;
	checkMeosError();
	return _r;
}

export function npoint_ne(np1: Ptr, np2: Ptr): boolean {
	const _r = call<number>('npoint_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np1), ptrArgVal(np2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nsegment_cmp(ns1: Ptr, ns2: Ptr): number {
	const _r = call<number>('nsegment_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ns1), ptrArgVal(ns2)]);
	checkMeosError();
	return _r;
}

export function nsegment_eq(ns1: Ptr, ns2: Ptr): boolean {
	const _r = call<number>('nsegment_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ns1), ptrArgVal(ns2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nsegment_ge(ns1: Ptr, ns2: Ptr): boolean {
	const _r = call<number>('nsegment_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ns1), ptrArgVal(ns2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nsegment_gt(ns1: Ptr, ns2: Ptr): boolean {
	const _r = call<number>('nsegment_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ns1), ptrArgVal(ns2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nsegment_hash(ns: Ptr): number {
	const _r = (call<number>('nsegment_hash_w', 'number', [ptrArgType()], [ptrArgVal(ns)])) >>> 0;
	checkMeosError();
	return _r;
}

export function nsegment_hash_extended(ns: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('nsegment_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(ns), seed]));
	checkMeosError();
	return _r;
}

export function nsegment_le(ns1: Ptr, ns2: Ptr): boolean {
	const _r = call<number>('nsegment_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ns1), ptrArgVal(ns2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nsegment_lt(ns1: Ptr, ns2: Ptr): boolean {
	const _r = call<number>('nsegment_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ns1), ptrArgVal(ns2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nsegment_ne(ns1: Ptr, ns2: Ptr): boolean {
	const _r = call<number>('nsegment_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(ns1), ptrArgVal(ns2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nsegment_sortkey(ns: Ptr, size: Ptr): Ptr {
	const _r = callPtr('nsegment_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(ns), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function npointset_in(str: string): Ptr {
	const _r = callPtr('npointset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function npointset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('npointset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function npoint_to_set(np: Ptr): Ptr {
	const _r = callPtr('npoint_to_set_w', [ptrArgType()], [ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function npointset_end_value(s: Ptr): Ptr {
	const _r = callPtr('npointset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function npointset_routes(s: Ptr): Ptr {
	const _r = callPtr('npointset_routes_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function npointset_start_value(s: Ptr): Ptr {
	const _r = callPtr('npointset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function npointset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('npointset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function npointset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('npointset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contained_npoint_set(np: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_npoint_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_npoint(s: Ptr, np: Ptr): boolean {
	const _r = call<number>('contains_set_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(np)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_npoint_set(np: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_npoint_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_npoint(s: Ptr, np: Ptr): Ptr {
	const _r = callPtr('intersection_set_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function minus_npoint_set(np: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_npoint_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_npoint(s: Ptr, np: Ptr): Ptr {
	const _r = callPtr('minus_set_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function npoint_union_transfn(state: Ptr, np: Ptr): Ptr {
	const _r = callPtr('npoint_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function union_npoint_set(np: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_npoint_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_npoint(s: Ptr, np: Ptr): Ptr {
	const _r = callPtr('union_set_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function distance_npointset_npointset(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_npointset_npointset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function tnpoint_in(str: string): Ptr {
	const _r = callPtr('tnpoint_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tnpoint_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('tnpoint_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function tnpointinst_make(np: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tnpointinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(np), t]);
	checkMeosError();
	return _r;
}

export function tnpoint_from_base_temp(np: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpointseq_from_base_tstzset(np: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tnpointseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tnpointseq_from_base_tstzspan(np: Ptr, s: Ptr, interp: number): Ptr {
	const _r = callPtr('tnpointseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(np), ptrArgVal(s), interp]);
	checkMeosError();
	return _r;
}

export function tnpointseqset_from_base_tstzspanset(np: Ptr, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tnpointseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(np), ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function tgeompoint_to_tnpoint(temp: Ptr): Ptr {
	const _r = callPtr('tgeompoint_to_tnpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_cumulative_length(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_cumulative_length_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_length(temp: Ptr): number | null {
	const _r = call<number>('tnpoint_length_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tnpoint_positions(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tnpoint_positions_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnpoint_route(temp: Ptr): bigint {
	const _r = call<bigint>('tnpoint_route_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_routes(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_routes_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_speed(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_speed_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_trajectory(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_trajectory_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_value(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tnpoint_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tnpoint_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tnpoint_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tnpoint_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tnpoint_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnpoint_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tnpoint_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tnpoint_twcentroid(temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_twcentroid_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tnpoint_at_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tnpoint_at_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tnpoint_at_npoint(temp: Ptr, np: Ptr): Ptr {
	const _r = callPtr('tnpoint_at_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function tnpoint_at_npointset(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tnpoint_at_npointset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tnpoint_at_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tnpoint_at_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tnpoint_minus_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tnpoint_minus_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tnpoint_minus_npoint(temp: Ptr, np: Ptr): Ptr {
	const _r = callPtr('tnpoint_minus_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function tnpoint_minus_npointset(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tnpoint_minus_npointset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tnpoint_minus_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tnpoint_minus_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tdistance_tnpoint_npoint(temp: Ptr, np: Ptr): Ptr {
	const _r = callPtr('tdistance_tnpoint_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function tdistance_tnpoint_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdistance_tnpoint_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdistance_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdistance_tnpoint_tnpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function nad_tnpoint_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('nad_tnpoint_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tnpoint_npoint(temp: Ptr, np: Ptr): number | null {
	const _r = call<number>('nad_tnpoint_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tnpoint_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_tnpoint_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nai_tnpoint_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('nai_tnpoint_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function nai_tnpoint_npoint(temp: Ptr, np: Ptr): Ptr {
	const _r = callPtr('nai_tnpoint_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function nai_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('nai_tnpoint_tnpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function shortestline_tnpoint_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('shortestline_tnpoint_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function shortestline_tnpoint_npoint(temp: Ptr, np: Ptr): Ptr {
	const _r = callPtr('shortestline_tnpoint_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function shortestline_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('shortestline_tnpoint_tnpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tnpoint_tcentroid_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tnpoint_tcentroid_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_npoint_tnpoint(np: Ptr, temp: Ptr): number {
	const _r = call<number>('always_eq_npoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_tnpoint_npoint(temp: Ptr, np: Ptr): number {
	const _r = call<number>('always_eq_tnpoint_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function always_eq_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_npoint_tnpoint(np: Ptr, temp: Ptr): number {
	const _r = call<number>('always_ne_npoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_tnpoint_npoint(temp: Ptr, np: Ptr): number {
	const _r = call<number>('always_ne_tnpoint_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function always_ne_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_stbox_tnpoint(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_stbox_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tnpoint_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tnpoint_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_overlaps_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_npoint_tnpoint(np: Ptr, temp: Ptr): number {
	const _r = call<number>('ever_eq_npoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_tnpoint_npoint(temp: Ptr, np: Ptr): number {
	const _r = call<number>('ever_eq_tnpoint_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function ever_eq_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_npoint_tnpoint(np: Ptr, temp: Ptr): number {
	const _r = call<number>('ever_ne_npoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_tnpoint_npoint(temp: Ptr, np: Ptr): number {
	const _r = call<number>('ever_ne_tnpoint_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function ever_ne_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_stbox_tnpoint(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_stbox_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tnpoint_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tnpoint_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_tnpoint_npoint(temp: Ptr, np: Ptr): Ptr {
	const _r = callPtr('teq_tnpoint_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function tne_tnpoint_npoint(temp: Ptr, np: Ptr): Ptr {
	const _r = callPtr('tne_tnpoint_npoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]);
	checkMeosError();
	return _r;
}

export function contained_rid_bigint_tnpoint(rid: bigint, temp: Ptr): boolean {
	const _r = call<number>('contained_rid_bigint_tnpoint_w', 'number', ['bigint', ptrArgType()], [rid, ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_rid_bigintset_tnpoint(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_rid_bigintset_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_rid_npoint_tnpoint(np: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_rid_npoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_rid_tnpoint_bigintset(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_rid_tnpoint_bigintset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_rid_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contained_rid_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_rid_bigintset_tnpoint(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contains_rid_bigintset_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_rid_tnpoint_bigint(temp: Ptr, rid: bigint): boolean {
	const _r = call<number>('contains_rid_tnpoint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), rid]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_rid_tnpoint_bigintset(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('contains_rid_tnpoint_bigintset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_rid_tnpoint_npoint(temp: Ptr, np: Ptr): boolean {
	const _r = call<number>('contains_rid_tnpoint_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_rid_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contains_rid_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_rid_bigintset_tnpoint(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overlaps_rid_bigintset_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_rid_tnpoint_bigintset(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('overlaps_rid_tnpoint_bigintset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_rid_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overlaps_rid_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_rid_bigint_tnpoint(rid: bigint, temp: Ptr): boolean {
	const _r = call<number>('same_rid_bigint_tnpoint_w', 'number', ['bigint', ptrArgType()], [rid, ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_rid_bigintset_tnpoint(s: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_rid_bigintset_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_rid_npoint_tnpoint(np: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_rid_npoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(np), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_rid_tnpoint_bigint(temp: Ptr, rid: bigint): boolean {
	const _r = call<number>('same_rid_tnpoint_bigint_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), rid]) !== 0;
	checkMeosError();
	return _r;
}

export function same_rid_tnpoint_bigintset(temp: Ptr, s: Ptr): boolean {
	const _r = call<number>('same_rid_tnpoint_bigintset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_rid_tnpoint_npoint(temp: Ptr, np: Ptr): boolean {
	const _r = call<number>('same_rid_tnpoint_npoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(np)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_rid_tnpoint_tnpoint(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('same_rid_tnpoint_tnpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}


// === meos_pointcloud.h ===

export function pcpoint_hex_in(str: string): Ptr {
	const _r = callPtr('pcpoint_hex_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function pcpoint_hex_out(pt: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('pcpoint_hex_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pt), maxdd, ptrArgVal(_sizeOut)]));
}

export function pcpoint_as_hexwkb(pt: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('pcpoint_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pt), variant, ptrArgVal(_sizeOut)]));
}

export function pcpoint_as_wkb(pt: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('pcpoint_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pt), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function pcpoint_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('pcpoint_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function pcpoint_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('pcpoint_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function pcpoint_make(pcid: number, values: Ptr, count: number): Ptr {
	const _r = callPtr('pcpoint_make_w', ['number', ptrArgType(), 'number'], [pcid, ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function pcpoint_copy(pt: Ptr): Ptr {
	const _r = callPtr('pcpoint_copy_w', [ptrArgType()], [ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function pcpoint_get_pcid(pt: Ptr): number {
	const _r = (call<number>('pcpoint_get_pcid_w', 'number', [ptrArgType()], [ptrArgVal(pt)])) >>> 0;
	checkMeosError();
	return _r;
}

export function pcpoint_hash(pt: Ptr): number {
	const _r = (call<number>('pcpoint_hash_w', 'number', [ptrArgType()], [ptrArgVal(pt)])) >>> 0;
	checkMeosError();
	return _r;
}

export function pcpoint_hash_extended(pt: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('pcpoint_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(pt), seed]));
	checkMeosError();
	return _r;
}

export function pcpoint_mem_size(pt: Ptr): number {
	const _r = call<number>('pcpoint_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function pcpoint_get_x(pt: Ptr): number | null {
	return readAnswer(_out => call<number>('pcpoint_get_x_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function pcpoint_get_y(pt: Ptr): number | null {
	return readAnswer(_out => call<number>('pcpoint_get_y_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function pcpoint_get_z(pt: Ptr): number | null {
	return readAnswer(_out => call<number>('pcpoint_get_z_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function pcpoint_get_dim(pt: Ptr, name: string): number | null {
	return readAnswer(_out => call<number>('pcpoint_get_dim_w', 'number', [ptrArgType(), 'string', ptrArgType()], [ptrArgVal(pt), name, ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function pcpoint_to_tpcbox(pt: Ptr): Ptr {
	const _r = callPtr('pcpoint_to_tpcbox_w', [ptrArgType()], [ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function pcpoint_transform(pt: Ptr, pcid: number): Ptr {
	const _r = callPtr('pcpoint_transform_w', [ptrArgType(), 'number'], [ptrArgVal(pt), pcid]);
	checkMeosError();
	return _r;
}

export function meos_pc_schema(pcid: number): Ptr {
	const _r = callPtr('meos_pc_schema_w', ['number'], [pcid]);
	checkMeosError();
	return _r;
}

export function meos_pc_schema_register(pcid: number, schema: Ptr): void {
	call<void>('meos_pc_schema_register_w', null, ['number', ptrArgType()], [pcid, ptrArgVal(schema)]);
	checkMeosError();
}

export function meos_pc_schema_from_dims(pcid: number, srid: number, compression: string | null, dims: Ptr, ndims: number): Ptr {
	const _r = callPtr('meos_pc_schema_from_dims_w', ['number', 'number', 'string', ptrArgType(), 'number'], [pcid, srid, compression, ptrArgVal(dims), ndims]);
	checkMeosError();
	return _r;
}

export function meos_pc_schema_register_dims(pcid: number, srid: number, compression: string, dims: Ptr, ndims: number): boolean {
	const _r = call<number>('meos_pc_schema_register_dims_w', 'number', ['number', 'number', 'string', ptrArgType(), 'number'], [pcid, srid, compression, ptrArgVal(dims), ndims]) !== 0;
	checkMeosError();
	return _r;
}

export function meos_pc_schema_register_xml(pcid: number, schema: Ptr, xml_text: string): void {
	call<void>('meos_pc_schema_register_xml_w', null, ['number', ptrArgType(), 'string'], [pcid, ptrArgVal(schema), xml_text]);
	checkMeosError();
}

export function meos_pc_schema_xml(pcid: number): string {
	const _r = call<string>('meos_pc_schema_xml_w', 'string', ['number'], [pcid]);
	checkMeosError();
	return _r;
}

export function meos_pc_schema_clear(): void {
	call<void>('meos_pc_schema_clear_w', null, [], []);
	checkMeosError();
}

export function meos_pc_schema_srid(pcid: number): number | null {
	const _r = call<number>('meos_pc_schema_srid_w', 'number', ['number'], [pcid]);
	checkMeosError();
	return _r === 1000001 ? null : _r;
}

export function meos_pc_schema_compression(pcid: number): string {
	const _r = call<string>('meos_pc_schema_compression_w', 'string', ['number'], [pcid]);
	checkMeosError();
	return _r;
}

export function meos_pc_schema_ndims(pcid: number): number | null {
	const _r = call<number>('meos_pc_schema_ndims_w', 'number', ['number'], [pcid]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function meos_set_pointcloud_schemas_xml(path: string | null): void {
	call<void>('meos_set_pointcloud_schemas_xml_w', null, ['string'], [path]);
	checkMeosError();
}

export function meos_initialize_pointcloud(): void {
	call<void>('meos_initialize_pointcloud_w', null, [], []);
	checkMeosError();
}

export function rtree_create_tpcbox(): Ptr {
	const _r = callPtr('rtree_create_tpcbox_w', [], []);
	checkMeosError();
	return _r;
}

export function sptree_create_tpcbox(kind: number): Ptr {
	const _r = callPtr('sptree_create_tpcbox_w', ['number'], [kind]);
	checkMeosError();
	return _r;
}

export function rtree_insert_tpcbox(rtree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('rtree_insert_tpcbox_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(rtree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_load_tpcbox(rtree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('rtree_load_tpcbox_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(rtree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function rtree_search_tpcbox(rtree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('rtree_search_tpcbox_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(rtree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function rtree_nn_cursor_open_tpcbox(rtree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('rtree_nn_cursor_open_tpcbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rtree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function sptree_insert_tpcbox(sptree: Ptr, bbox: Ptr, id: bigint): boolean {
	const _r = call<number>('sptree_insert_tpcbox_w', 'number', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(sptree), ptrArgVal(bbox), id]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_load_tpcbox(sptree: Ptr, boxes: Ptr, ids: Ptr, count: number): boolean {
	const _r = call<number>('sptree_load_tpcbox_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(sptree), ptrArgVal(boxes), ptrArgVal(ids), count]) !== 0;
	checkMeosError();
	return _r;
}

export function sptree_search_tpcbox(sptree: Ptr, op: number, query: Ptr, result: Ptr): number {
	const _r = call<number>('sptree_search_tpcbox_w', 'number', [ptrArgType(), 'number', ptrArgType(), ptrArgType()], [ptrArgVal(sptree), op, ptrArgVal(query), ptrArgVal(result)]);
	checkMeosError();
	return _r;
}

export function sptree_nn_cursor_open_tpcbox(sptree: Ptr, query: Ptr): Ptr {
	const _r = callPtr('sptree_nn_cursor_open_tpcbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(sptree), ptrArgVal(query)]);
	checkMeosError();
	return _r;
}

export function pcpoint_cmp(pt1: Ptr, pt2: Ptr): number {
	const _r = call<number>('pcpoint_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt1), ptrArgVal(pt2)]);
	checkMeosError();
	return _r;
}

export function pcpoint_eq(pt1: Ptr, pt2: Ptr): boolean {
	const _r = call<number>('pcpoint_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt1), ptrArgVal(pt2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpoint_ne(pt1: Ptr, pt2: Ptr): boolean {
	const _r = call<number>('pcpoint_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt1), ptrArgVal(pt2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpoint_lt(pt1: Ptr, pt2: Ptr): boolean {
	const _r = call<number>('pcpoint_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt1), ptrArgVal(pt2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpoint_le(pt1: Ptr, pt2: Ptr): boolean {
	const _r = call<number>('pcpoint_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt1), ptrArgVal(pt2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpoint_gt(pt1: Ptr, pt2: Ptr): boolean {
	const _r = call<number>('pcpoint_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt1), ptrArgVal(pt2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpoint_ge(pt1: Ptr, pt2: Ptr): boolean {
	const _r = call<number>('pcpoint_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt1), ptrArgVal(pt2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpatch_hex_in(str: string): Ptr {
	const _r = callPtr('pcpatch_hex_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function pcpatch_hex_out(pa: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('pcpatch_hex_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pa), maxdd, ptrArgVal(_sizeOut)]));
}

export function pcpatch_as_hexwkb(pa: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('pcpatch_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pa), variant, ptrArgVal(_sizeOut)]));
}

export function pcpatch_as_wkb(pa: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('pcpatch_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pa), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function pcpatch_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('pcpatch_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function pcpatch_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('pcpatch_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function pcpatch_make(points: Ptr, count: number): Ptr {
	const _r = callPtr('pcpatch_make_w', [ptrArgType(), 'number'], [ptrArgVal(points), count]);
	checkMeosError();
	return _r;
}

export function pcpatch_make_coords(pcid: number, values: Ptr, count: number): Ptr {
	const _r = callPtr('pcpatch_make_coords_w', ['number', ptrArgType(), 'number'], [pcid, ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function pcpatch_copy(pa: Ptr): Ptr {
	const _r = callPtr('pcpatch_copy_w', [ptrArgType()], [ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function pcpatch_get_pcid(pa: Ptr): number {
	const _r = (call<number>('pcpatch_get_pcid_w', 'number', [ptrArgType()], [ptrArgVal(pa)])) >>> 0;
	checkMeosError();
	return _r;
}

export function pcpatch_num_points(pa: Ptr): number {
	const _r = (call<number>('pcpatch_num_points_w', 'number', [ptrArgType()], [ptrArgVal(pa)])) >>> 0;
	checkMeosError();
	return _r;
}

export function pcpatch_point_n(pa: Ptr, n: number): Ptr {
	const _r = callPtr('pcpatch_point_n_w', [ptrArgType(), 'number'], [ptrArgVal(pa), n]);
	checkMeosError();
	return _r;
}

export function pcpatch_points(pa: Ptr, count: Ptr): Ptr {
	const _r = callPtr('pcpatch_points_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function pcpatch_hash(pa: Ptr): number {
	const _r = (call<number>('pcpatch_hash_w', 'number', [ptrArgType()], [ptrArgVal(pa)])) >>> 0;
	checkMeosError();
	return _r;
}

export function pcpatch_hash_extended(pa: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('pcpatch_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(pa), seed]));
	checkMeosError();
	return _r;
}

export function pcpatch_mem_size(pa: Ptr): number {
	const _r = call<number>('pcpatch_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function pcpatch_to_geom(pa: Ptr): Ptr {
	const _r = callPtr('pcpatch_to_geom_w', [ptrArgType()], [ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function pcpatch_to_geog(pa: Ptr): Ptr {
	const _r = callPtr('pcpatch_to_geog_w', [ptrArgType()], [ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function pcpatch_transform(pa: Ptr, pcid: number): Ptr {
	const _r = callPtr('pcpatch_transform_w', [ptrArgType(), 'number'], [ptrArgVal(pa), pcid]);
	checkMeosError();
	return _r;
}

export function pcpatch_cmp(pa1: Ptr, pa2: Ptr): number {
	const _r = call<number>('pcpatch_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa1), ptrArgVal(pa2)]);
	checkMeosError();
	return _r;
}

export function pcpatch_eq(pa1: Ptr, pa2: Ptr): boolean {
	const _r = call<number>('pcpatch_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa1), ptrArgVal(pa2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpatch_ne(pa1: Ptr, pa2: Ptr): boolean {
	const _r = call<number>('pcpatch_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa1), ptrArgVal(pa2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpatch_lt(pa1: Ptr, pa2: Ptr): boolean {
	const _r = call<number>('pcpatch_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa1), ptrArgVal(pa2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpatch_le(pa1: Ptr, pa2: Ptr): boolean {
	const _r = call<number>('pcpatch_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa1), ptrArgVal(pa2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpatch_gt(pa1: Ptr, pa2: Ptr): boolean {
	const _r = call<number>('pcpatch_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa1), ptrArgVal(pa2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpatch_ge(pa1: Ptr, pa2: Ptr): boolean {
	const _r = call<number>('pcpatch_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa1), ptrArgVal(pa2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pcpointset_in(str: string): Ptr {
	const _r = callPtr('pcpointset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function pcpointset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('pcpointset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function pcpoint_to_set(pt: Ptr): Ptr {
	const _r = callPtr('pcpoint_to_set_w', [ptrArgType()], [ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function pcpointset_start_value(s: Ptr): Ptr {
	const _r = callPtr('pcpointset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function pcpointset_end_value(s: Ptr): Ptr {
	const _r = callPtr('pcpointset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function pcpointset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('pcpointset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function pcpointset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('pcpointset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contains_set_pcpoint(s: Ptr, pt: Ptr): boolean {
	const _r = call<number>('contains_set_pcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pt)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_pcpoint_set(pt: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_pcpoint_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_pcpoint_set(pt: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_pcpoint_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_pcpoint(s: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('intersection_set_pcpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function minus_pcpoint_set(pt: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_pcpoint_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_pcpoint(s: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('minus_set_pcpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function union_pcpoint_set(pt: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_pcpoint_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_pcpoint(s: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('union_set_pcpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function pcpoint_union_transfn(state: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('pcpoint_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function pcpatchset_in(str: string): Ptr {
	const _r = callPtr('pcpatchset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function pcpatchset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('pcpatchset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function pcpatch_to_set(pa: Ptr): Ptr {
	const _r = callPtr('pcpatch_to_set_w', [ptrArgType()], [ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function pcpatchset_start_value(s: Ptr): Ptr {
	const _r = callPtr('pcpatchset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function pcpatchset_end_value(s: Ptr): Ptr {
	const _r = callPtr('pcpatchset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function pcpatchset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('pcpatchset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function pcpatchset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('pcpatchset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contains_set_pcpatch(s: Ptr, pa: Ptr): boolean {
	const _r = call<number>('contains_set_pcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pa)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_pcpatch_set(pa: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_pcpatch_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_pcpatch_set(pa: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_pcpatch_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_pcpatch(s: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('intersection_set_pcpatch_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function minus_pcpatch_set(pa: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_pcpatch_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_pcpatch(s: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('minus_set_pcpatch_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function union_pcpatch_set(pa: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_pcpatch_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_pcpatch(s: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('union_set_pcpatch_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function pcpatch_union_transfn(state: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('pcpatch_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function pointcloudset_transform(s: Ptr, pcid: number): Ptr {
	const _r = callPtr('pointcloudset_transform_w', [ptrArgType(), 'number'], [ptrArgVal(s), pcid]);
	checkMeosError();
	return _r;
}

export function tpcbox_as_ewkb(bbox: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('tpcbox_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function tpcbox_as_hexewkb(bbox: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('tpcbox_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(_sizeOut)]));
}

export function tpcbox_as_hexwkb(bbox: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('tpcbox_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(_sizeOut)]));
}

export function tpcbox_as_wkb(bbox: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('tpcbox_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function tpcbox_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('tpcbox_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function tpcbox_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('tpcbox_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function tpcbox_as_text(bbox: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tpcbox_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), maxdd, ptrArgVal(_sizeOut)]));
}

export function tpcbox_in(str: string): Ptr {
	const _r = callPtr('tpcbox_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tpcbox_out(bbox: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tpcbox_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(bbox), maxdd, ptrArgVal(_sizeOut)]));
}

export function tpcbox_make(hasx: boolean, hasz: boolean, geodetic: boolean, pcid: number, xmin: number, xmax: number, ymin: number, ymax: number, zmin: number, zmax: number, period: Ptr): Ptr {
	const _r = callPtr('tpcbox_make_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', ptrArgType()], [hasx ? 1 : 0, hasz ? 1 : 0, geodetic ? 1 : 0, pcid, xmin, xmax, ymin, ymax, zmin, zmax, ptrArgVal(period)]);
	checkMeosError();
	return _r;
}

export function tpcbox_copy(bbox: Ptr): Ptr {
	const _r = callPtr('tpcbox_copy_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function pcpatch_to_tpcbox(pa: Ptr): Ptr {
	const _r = callPtr('pcpatch_to_tpcbox_w', [ptrArgType()], [ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function tpointcloud_to_tpcbox(temp: Ptr): Ptr {
	const _r = callPtr('tpointcloud_to_tpcbox_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpointcloud_transform(temp: Ptr, pcid: number): Ptr {
	const _r = callPtr('tpointcloud_transform_w', [ptrArgType(), 'number'], [ptrArgVal(temp), pcid]);
	checkMeosError();
	return _r;
}

export function tpointcloud_tpcboxes(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpointcloud_tpcboxes_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpointcloud_split_n_tpcboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('tpointcloud_split_n_tpcboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpointcloud_split_each_n_tpcboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('tpointcloud_split_each_n_tpcboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpointcloud_merge_n_tpcboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('tpointcloud_merge_n_tpcboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpointcloud_merge_query_tpcboxes(temp: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpointcloud_merge_query_tpcboxes_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpointcloud_merge_each_n_tpcboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('tpointcloud_merge_each_n_tpcboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpcbox_hasx(bbox: Ptr): boolean {
	const _r = call<number>('tpcbox_hasx_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_hasz(bbox: Ptr): boolean {
	const _r = call<number>('tpcbox_hasz_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_hast(bbox: Ptr): boolean {
	const _r = call<number>('tpcbox_hast_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_geodetic(bbox: Ptr): boolean {
	const _r = call<number>('tpcbox_geodetic_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_xmin(bbox: Ptr): number {
	const _r = call<number>('tpcbox_xmin_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_xmax(bbox: Ptr): number {
	const _r = call<number>('tpcbox_xmax_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_ymin(bbox: Ptr): number {
	const _r = call<number>('tpcbox_ymin_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_ymax(bbox: Ptr): number {
	const _r = call<number>('tpcbox_ymax_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_zmin(bbox: Ptr): number {
	const _r = call<number>('tpcbox_zmin_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_zmax(bbox: Ptr): number {
	const _r = call<number>('tpcbox_zmax_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_tmin(bbox: Ptr): TimestampTz | null {
	return readAnswer(_out => call<number>('tpcbox_tmin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tpcbox_tmin_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('tpcbox_tmin_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tpcbox_tmax(bbox: Ptr): TimestampTz | null {
	return readAnswer(_out => call<number>('tpcbox_tmax_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getBigInt64(0, true));
}

export function tpcbox_tmax_inc(bbox: Ptr): boolean | null {
	return readAnswer(_out => call<number>('tpcbox_tmax_inc_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(_out)]), _v => _v.getInt32(0, true) !== 0);
}

export function tpcbox_srid(bbox: Ptr): number {
	const _r = call<number>('tpcbox_srid_w', 'number', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_pcid(bbox: Ptr): number {
	const _r = (call<number>('tpcbox_pcid_w', 'number', [ptrArgType()], [ptrArgVal(bbox)])) >>> 0;
	checkMeosError();
	return _r;
}

export function tpcbox_to_stbox(bbox: Ptr): Ptr {
	const _r = callPtr('tpcbox_to_stbox_w', [ptrArgType()], [ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcbox_round(bbox: Ptr, maxdd: number): Ptr {
	const _r = callPtr('tpcbox_round_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), maxdd]);
	checkMeosError();
	return _r;
}

export function tpcbox_transform(bbox: Ptr, pcid: number): Ptr {
	const _r = callPtr('tpcbox_transform_w', [ptrArgType(), 'number'], [ptrArgVal(bbox), pcid]);
	checkMeosError();
	return _r;
}

export function union_tpcbox_tpcbox(box1: Ptr, box2: Ptr, strict: boolean): Ptr {
	const _r = callPtr('union_tpcbox_tpcbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(box1), ptrArgVal(box2), strict ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function intersection_tpcbox_tpcbox(box1: Ptr, box2: Ptr): Ptr {
	const _r = callPtr('intersection_tpcbox_tpcbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r;
}

export function contains_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('contains_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('contained_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overlaps_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('same_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('adjacent_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_cmp(box1: Ptr, box2: Ptr): number {
	const _r = call<number>('tpcbox_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r;
}

export function tpcbox_eq(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tpcbox_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_ne(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tpcbox_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_sortkey(bbox: Ptr, size: Ptr): Ptr {
	const _r = callPtr('tpcbox_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function tpcbox_lt(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tpcbox_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_le(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tpcbox_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_gt(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tpcbox_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcbox_ge(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('tpcbox_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('left_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overleft_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('right_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overright_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('below_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overbelow_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('above_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overabove_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('front_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overfront_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('back_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overback_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('before_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overbefore_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('after_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tpcbox_tpcbox(box1: Ptr, box2: Ptr): boolean {
	const _r = call<number>('overafter_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]) !== 0;
	checkMeosError();
	return _r;
}

export function tpcpoint_in(str: string): Ptr {
	const _r = callPtr('tpcpoint_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tpcpoint_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('tpcpoint_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function tpcpatch_in(str: string): Ptr {
	const _r = callPtr('tpcpatch_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tpcpatch_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('tpcpatch_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function tpcpoint_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_to_tgeometry(temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_to_tgeometry_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_to_tgeography(temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_to_tgeography_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpointinst_make(pt: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tpcpointinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(pt), t]);
	checkMeosError();
	return _r;
}

export function tpcpointseq_from_base_tstzset(pt: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tpcpointseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tpcpointseq_from_base_tstzspan(pt: Ptr, sp: Ptr, interp: number): Ptr {
	const _r = callPtr('tpcpointseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(pt), ptrArgVal(sp), interp]);
	checkMeosError();
	return _r;
}

export function tpcpointseqset_from_base_tstzspanset(pt: Ptr, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tpcpointseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(pt), ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function tpcpoint_from_base_temp(pt: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_value(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_get_x(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_get_x_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_get_y(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_get_y_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_get_z(temp: Ptr): Ptr {
	const _r = callPtr('tpcpoint_get_z_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_get_dim(temp: Ptr, name: string): Ptr {
	const _r = callPtr('tpcpoint_get_dim_w', [ptrArgType(), 'string'], [ptrArgVal(temp), name]);
	checkMeosError();
	return _r;
}

export function tpcpoint_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tpcpoint_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tpcpoint_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpcpoint_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpcpoint_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tpcpoint_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tpcpoint_at_value(temp: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('tpcpoint_at_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_minus_value(temp: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('tpcpoint_minus_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function tpcpoint_at_tpcbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpcpoint_at_tpcbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpcpoint_minus_tpcbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpcpoint_minus_tpcbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpcpoint_pcid(temp: Ptr): number {
	const _r = (call<number>('tpcpoint_pcid_w', 'number', [ptrArgType()], [ptrArgVal(temp)])) >>> 0;
	checkMeosError();
	return _r;
}

export function tpcpatchinst_make(pa: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tpcpatchinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(pa), t]);
	checkMeosError();
	return _r;
}

export function tpcpatchseq_from_base_tstzset(pa: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tpcpatchseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tpcpatchseq_from_base_tstzspan(pa: Ptr, sp: Ptr): Ptr {
	const _r = callPtr('tpcpatchseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(sp)]);
	checkMeosError();
	return _r;
}

export function tpcpatchseqset_from_base_tstzspanset(pa: Ptr, ss: Ptr): Ptr {
	const _r = callPtr('tpcpatchseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_from_base_temp(pa: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_value(temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tpcpatch_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tpcpatch_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpcpatch_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpcpatch_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tpcpatch_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tpcpatch_at_value(temp: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('tpcpatch_at_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_minus_value(temp: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('tpcpatch_minus_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_at_tpcbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpcpatch_at_tpcbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpcpatch_minus_tpcbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpcpatch_minus_tpcbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpcpatch_at_tpcbox_fine(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpcpatch_at_tpcbox_fine_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpcpatch_minus_tpcbox_fine(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpcpatch_minus_tpcbox_fine_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpcpatch_pcid(temp: Ptr): number {
	const _r = (call<number>('tpcpatch_pcid_w', 'number', [ptrArgType()], [ptrArgVal(temp)])) >>> 0;
	checkMeosError();
	return _r;
}

export function tpcpatch_start_num_points(temp: Ptr): number {
	const _r = (call<number>('tpcpatch_start_num_points_w', 'number', [ptrArgType()], [ptrArgVal(temp)])) >>> 0;
	checkMeosError();
	return _r;
}

export function tpcpatch_end_num_points(temp: Ptr): number {
	const _r = (call<number>('tpcpatch_end_num_points_w', 'number', [ptrArgType()], [ptrArgVal(temp)])) >>> 0;
	checkMeosError();
	return _r;
}

export function tpcpatch_num_points(temp: Ptr): bigint {
	const _r = call<bigint>('tpcpatch_num_points_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_swath(temp: Ptr, maxt: Ptr): Ptr {
	const _r = callPtr('tpcpatch_swath_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(maxt)]);
	checkMeosError();
	return _r;
}

export function ever_eq_pcpoint_tpcpoint(pt: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_pcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tpcpoint_pcpoint(temp: Ptr, pt: Ptr): number | null {
	const _r = call<number>('ever_eq_tpcpoint_pcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tpcpoint_tpcpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tpcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_pcpoint_tpcpoint(pt: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_pcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tpcpoint_pcpoint(temp: Ptr, pt: Ptr): number | null {
	const _r = call<number>('ever_ne_tpcpoint_pcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tpcpoint_tpcpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tpcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_pcpoint_tpcpoint(pt: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_pcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tpcpoint_pcpoint(temp: Ptr, pt: Ptr): number | null {
	const _r = call<number>('always_eq_tpcpoint_pcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tpcpoint_tpcpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tpcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_pcpoint_tpcpoint(pt: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_pcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tpcpoint_pcpoint(temp: Ptr, pt: Ptr): number | null {
	const _r = call<number>('always_ne_tpcpoint_pcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tpcpoint_tpcpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tpcpoint_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tpcbox_tpcpoint(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tpcbox_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tpcpoint_tpcbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tpcpoint_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tpcbox_tpcpoint(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_tpcbox_tpcpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tpcpoint_tpcbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tpcpoint_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_pcpatch_tpcpatch(pa: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_pcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tpcpatch_pcpatch(temp: Ptr, pa: Ptr): number | null {
	const _r = call<number>('ever_eq_tpcpatch_pcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tpcpatch_tpcpatch(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tpcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_pcpatch_tpcpatch(pa: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_pcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tpcpatch_pcpatch(temp: Ptr, pa: Ptr): number | null {
	const _r = call<number>('ever_ne_tpcpatch_pcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tpcpatch_tpcpatch(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tpcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_pcpatch_tpcpatch(pa: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_pcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tpcpatch_pcpatch(temp: Ptr, pa: Ptr): number | null {
	const _r = call<number>('always_eq_tpcpatch_pcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tpcpatch_tpcpatch(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tpcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_pcpatch_tpcpatch(pa: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_pcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tpcpatch_pcpatch(temp: Ptr, pa: Ptr): number | null {
	const _r = call<number>('always_ne_tpcpatch_pcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tpcpatch_tpcpatch(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tpcpatch_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tpcbox_tpcpatch(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tpcbox_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tpcpatch_tpcbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tpcpatch_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tpcbox_tpcpatch(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_tpcbox_tpcpatch_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tpcpatch_tpcbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tpcpatch_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_pcpoint_tpcpoint(pt: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_pcpoint_tpcpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tpcpoint_pcpoint(temp: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('teq_tpcpoint_pcpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function tne_pcpoint_tpcpoint(pt: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_pcpoint_tpcpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pt), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tpcpoint_pcpoint(temp: Ptr, pt: Ptr): Ptr {
	const _r = callPtr('tne_tpcpoint_pcpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pt)]);
	checkMeosError();
	return _r;
}

export function teq_pcpatch_tpcpatch(pa: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_pcpatch_tpcpatch_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tpcpatch_pcpatch(temp: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('teq_tpcpatch_pcpatch_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function tne_pcpatch_tpcpatch(pa: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_pcpatch_tpcpatch_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pa), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tpcpatch_pcpatch(temp: Ptr, pa: Ptr): Ptr {
	const _r = callPtr('tne_tpcpatch_pcpatch_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pa)]);
	checkMeosError();
	return _r;
}

export function adjacent_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('adjacent_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('adjacent_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function adjacent_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('adjacent_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contained_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contained_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contained_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contained_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('contains_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('contains_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('contains_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overlaps_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overlaps_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overlaps_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overlaps_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('same_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('same_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function same_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('same_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('left_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('left_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function left_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('left_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overleft_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overleft_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overleft_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overleft_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('right_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('right_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function right_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('right_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overright_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overright_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overright_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overright_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('below_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('below_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function below_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('below_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overbelow_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbelow_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbelow_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overbelow_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('above_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('above_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function above_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('above_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overabove_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overabove_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overabove_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overabove_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('front_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('front_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function front_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('front_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overfront_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overfront_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overfront_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overfront_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('back_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('back_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function back_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('back_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overback_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overback_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overback_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overback_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('before_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('before_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function before_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('before_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overbefore_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overbefore_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overbefore_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overbefore_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('after_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('after_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function after_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('after_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tpcbox_tpointcloud(bbox: Ptr, temp: Ptr): boolean {
	const _r = call<number>('overafter_tpcbox_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): boolean {
	const _r = call<number>('overafter_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]) !== 0;
	checkMeosError();
	return _r;
}

export function overafter_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): boolean {
	const _r = call<number>('overafter_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]) !== 0;
	checkMeosError();
	return _r;
}

export function nad_tpcbox_tpcbox(box1: Ptr, box2: Ptr): number | null {
	const _r = call<number>('nad_tpcbox_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(box1), ptrArgVal(box2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tpointcloud_tpcbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_tpointcloud_tpcbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tpointcloud_tpointcloud(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_tpointcloud_tpointcloud_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function tpc_extent_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpc_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcbox_extent_transfn(state: Ptr, bbox: Ptr): Ptr {
	const _r = callPtr('tpcbox_extent_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(bbox)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_tdensity_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_tdensity_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpcpatch_tnum_points_transfn(state: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpcpatch_tnum_points_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function eintersects_tpcpoint_geo(temp: Ptr, gs: Ptr): boolean {
	const _r = call<number>('eintersects_tpcpoint_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]) !== 0;
	checkMeosError();
	return _r;
}

export function nad_tpcpoint_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('nad_tpcpoint_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}


// === meos_pose.h ===

export function pose_as_ewkb(pose: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('pose_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pose), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function pose_as_ewkt(pose: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('pose_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pose), maxdd, ptrArgVal(_sizeOut)]));
}

export function pose_as_hexewkb(pose: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('pose_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pose), variant, ptrArgVal(_sizeOut)]));
}

export function pose_as_hexwkb(pose: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('pose_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pose), variant, ptrArgVal(_sizeOut)]));
}

export function pose_as_text(pose: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('pose_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pose), maxdd, ptrArgVal(_sizeOut)]));
}

export function posearr_as_ewkt(posearr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('posearr_as_ewkt_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(posearr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function posearr_as_text(posearr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('posearr_as_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(posearr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function pose_as_wkb(pose: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('pose_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pose), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function pose_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('pose_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function pose_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('pose_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function pose_from_text(str: string): Ptr {
	const _r = callPtr('pose_from_text_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function pose_in(str: string): Ptr {
	const _r = callPtr('pose_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function pose_out(pose: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('pose_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pose), maxdd, ptrArgVal(_sizeOut)]));
}

export function pose_from_geopose(json: string): Ptr {
	const _r = callPtr('pose_from_geopose_w', ['string'], [json]);
	checkMeosError();
	return _r;
}

export function pose_as_geopose(pose: Ptr, conformance: number, maxdd: number): string {
	return readString(_sizeOut => callPtr('pose_as_geopose_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(pose), conformance, maxdd, ptrArgVal(_sizeOut)]));
}

export function tpose_from_geopose(json: string): Ptr {
	const _r = callPtr('tpose_from_geopose_w', ['string'], [json]);
	checkMeosError();
	return _r;
}

export function tpose_as_geopose(temp: Ptr, conformance: number, maxdd: number): string {
	return readString(_sizeOut => callPtr('tpose_as_geopose_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(temp), conformance, maxdd, ptrArgVal(_sizeOut)]));
}

export function tpose_as_geopose_stream_header(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tpose_as_geopose_stream_header_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function tpose_as_geopose_stream_element(temp: Ptr, inst: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tpose_as_geopose_stream_element_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), ptrArgVal(inst), maxdd, ptrArgVal(_sizeOut)]));
}

export function tpose_as_geopose_stream(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tpose_as_geopose_stream_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function geopose_frames(count: Ptr): Ptr {
	const _r = callPtr('geopose_frames_w', [ptrArgType()], [ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function geopose_frame(frame_id: number): Ptr {
	const _r = callPtr('geopose_frame_w', ['number'], [frame_id]);
	checkMeosError();
	return _r;
}

export function geopose_frame_name(frame_id: number): string {
	return readString(_sizeOut => callPtr('geopose_frame_name_w', ['number', ptrArgType()], [frame_id, ptrArgVal(_sizeOut)]));
}

export function geopose_frame_srid(frame_id: number): number {
	const _r = call<number>('geopose_frame_srid_w', 'number', ['number'], [frame_id]);
	checkMeosError();
	return _r;
}

export function geopose_frame_is_geographic(frame_id: number): boolean {
	const _r = call<number>('geopose_frame_is_geographic_w', 'number', ['number'], [frame_id]) !== 0;
	checkMeosError();
	return _r;
}

export function pose_apply_geo(pose: Ptr, body: Ptr): Ptr {
	const _r = callPtr('pose_apply_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(body)]);
	checkMeosError();
	return _r;
}

export function tpose_apply_geo(temp: Ptr, body: Ptr): Ptr {
	const _r = callPtr('tpose_apply_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(body)]);
	checkMeosError();
	return _r;
}

export function tpose_compose_pose(body: Ptr, frame: Ptr): Ptr {
	const _r = callPtr('tpose_compose_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(body), ptrArgVal(frame)]);
	checkMeosError();
	return _r;
}

export function pose_compose_tpose(body: Ptr, frame: Ptr): Ptr {
	const _r = callPtr('pose_compose_tpose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(body), ptrArgVal(frame)]);
	checkMeosError();
	return _r;
}

export function tpose_compose_tpose(body: Ptr, frame: Ptr): Ptr {
	const _r = callPtr('tpose_compose_tpose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(body), ptrArgVal(frame)]);
	checkMeosError();
	return _r;
}

export function tpose_inverse(temp: Ptr): Ptr {
	const _r = callPtr('tpose_inverse_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_rotate(temp: Ptr, angle: number, x0: number, y0: number): Ptr {
	const _r = callPtr('tpose_rotate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), angle, x0, y0]);
	checkMeosError();
	return _r;
}

export function tpose_rotate_x(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tpose_rotate_x_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tpose_rotate_y(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tpose_rotate_y_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tpose_force2d(temp: Ptr): Ptr {
	const _r = callPtr('tpose_force2d_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_rotate_z(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tpose_rotate_z_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tpose_translate(temp: Ptr, deltax: number, deltay: number, deltaz: number): Ptr {
	const _r = callPtr('tpose_translate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), deltax, deltay, deltaz]);
	checkMeosError();
	return _r;
}

export function pose_copy(pose: Ptr): Ptr {
	const _r = callPtr('pose_copy_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_make_2d(x: number, y: number, theta: number, geodetic: boolean, srid: number): Ptr {
	const _r = callPtr('pose_make_2d_w', ['number', 'number', 'number', 'number', 'number'], [x, y, theta, geodetic ? 1 : 0, srid]);
	checkMeosError();
	return _r;
}

export function pose_make_3d(x: number, y: number, z: number, W: number, X: number, Y: number, Z: number, geodetic: boolean, srid: number): Ptr {
	const _r = callPtr('pose_make_3d_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number'], [x, y, z, W, X, Y, Z, geodetic ? 1 : 0, srid]);
	checkMeosError();
	return _r;
}

export function pose_make_point2d(gs: Ptr, theta: number): Ptr {
	const _r = callPtr('pose_make_point2d_w', [ptrArgType(), 'number'], [ptrArgVal(gs), theta]);
	checkMeosError();
	return _r;
}

export function pose_make_point3d(gs: Ptr, W: number, X: number, Y: number, Z: number): Ptr {
	const _r = callPtr('pose_make_point3d_w', [ptrArgType(), 'number', 'number', 'number', 'number'], [ptrArgVal(gs), W, X, Y, Z]);
	checkMeosError();
	return _r;
}

export function pose_make_point3d_ypr(gs: Ptr, yaw: number, pitch: number, roll: number): Ptr {
	const _r = callPtr('pose_make_point3d_ypr_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(gs), yaw, pitch, roll]);
	checkMeosError();
	return _r;
}

export function pose_to_geog(pose: Ptr): Ptr {
	const _r = callPtr('pose_to_geog_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_to_point(pose: Ptr): Ptr {
	const _r = callPtr('pose_to_point_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_to_stbox(pose: Ptr): Ptr {
	const _r = callPtr('pose_to_stbox_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function posearr_points(posearr: Ptr, count: number): Ptr {
	const _r = callPtr('posearr_points_w', [ptrArgType(), 'number'], [ptrArgVal(posearr), count]);
	checkMeosError();
	return _r;
}

export function pose_hash(pose: Ptr): number {
	const _r = (call<number>('pose_hash_w', 'number', [ptrArgType()], [ptrArgVal(pose)])) >>> 0;
	checkMeosError();
	return _r;
}

export function pose_hash_extended(pose: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('pose_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(pose), seed]));
	checkMeosError();
	return _r;
}

export function pose_mem_size(pose: Ptr): number {
	const _r = call<number>('pose_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_quaternion(pose: Ptr, count: Ptr): Ptr {
	const _r = callPtr('pose_quaternion_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function pose_ypr(pose: Ptr, count: Ptr): Ptr {
	const _r = callPtr('pose_ypr_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function pose_yaw(pose: Ptr): number {
	const _r = call<number>('pose_yaw_w', 'number', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_pitch(pose: Ptr): number {
	const _r = call<number>('pose_pitch_w', 'number', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_roll(pose: Ptr): number {
	const _r = call<number>('pose_roll_w', 'number', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_angular_distance(pose1: Ptr, pose2: Ptr): number {
	const _r = call<number>('pose_angular_distance_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]);
	checkMeosError();
	return _r;
}

export function pose_compose(body: Ptr, frame: Ptr): Ptr {
	const _r = callPtr('pose_compose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(body), ptrArgVal(frame)]);
	checkMeosError();
	return _r;
}

export function pose_inverse(pose: Ptr): Ptr {
	const _r = callPtr('pose_inverse_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_normalize(pose: Ptr): Ptr {
	const _r = callPtr('pose_normalize_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_round(pose: Ptr, maxdd: number): Ptr {
	const _r = callPtr('pose_round_w', [ptrArgType(), 'number'], [ptrArgVal(pose), maxdd]);
	checkMeosError();
	return _r;
}

export function posearr_round(posearr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('posearr_round_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(posearr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function pose_set_srid(pose: Ptr, srid: number): Ptr {
	const _r = callPtr('pose_set_srid_w', [ptrArgType(), 'number'], [ptrArgVal(pose), srid]);
	checkMeosError();
	return _r;
}

export function pose_srid(pose: Ptr): number {
	const _r = call<number>('pose_srid_w', 'number', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_transform(pose: Ptr, srid: number): Ptr {
	const _r = callPtr('pose_transform_w', [ptrArgType(), 'number'], [ptrArgVal(pose), srid]);
	checkMeosError();
	return _r;
}

export function pose_transform_pipeline(pose: Ptr, pipelinestr: string, srid: number, is_forward: boolean): Ptr {
	const _r = callPtr('pose_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(pose), pipelinestr, srid, is_forward ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function pose_tstzspan_to_stbox(pose: Ptr, s: Ptr): Ptr {
	const _r = callPtr('pose_tstzspan_to_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function pose_timestamptz_to_stbox(pose: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('pose_timestamptz_to_stbox_w', [ptrArgType(), 'bigint'], [ptrArgVal(pose), t]);
	checkMeosError();
	return _r;
}

export function distance_pose_geo(pose: Ptr, gs: Ptr): number | null {
	const _r = call<number>('distance_pose_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function distance_pose_pose(pose1: Ptr, pose2: Ptr): number | null {
	const _r = call<number>('distance_pose_pose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function distance_pose_stbox(pose: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('distance_pose_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function pose_cmp(pose1: Ptr, pose2: Ptr): number {
	const _r = call<number>('pose_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]);
	checkMeosError();
	return _r;
}

export function pose_eq(pose1: Ptr, pose2: Ptr): boolean {
	const _r = call<number>('pose_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pose_ge(pose1: Ptr, pose2: Ptr): boolean {
	const _r = call<number>('pose_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pose_gt(pose1: Ptr, pose2: Ptr): boolean {
	const _r = call<number>('pose_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pose_le(pose1: Ptr, pose2: Ptr): boolean {
	const _r = call<number>('pose_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pose_lt(pose1: Ptr, pose2: Ptr): boolean {
	const _r = call<number>('pose_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]) !== 0;
	checkMeosError();
	return _r;
}

export function pose_ne(pose1: Ptr, pose2: Ptr): boolean {
	const _r = call<number>('pose_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose1), ptrArgVal(pose2)]) !== 0;
	checkMeosError();
	return _r;
}

export function poseset_in(str: string): Ptr {
	const _r = callPtr('poseset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function poseset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('poseset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function pose_to_set(pose: Ptr): Ptr {
	const _r = callPtr('pose_to_set_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function poseset_end_value(s: Ptr): Ptr {
	const _r = callPtr('poseset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function poseset_start_value(s: Ptr): Ptr {
	const _r = callPtr('poseset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function poseset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('poseset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function poseset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('poseset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contained_pose_set(pose: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_pose_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_pose(s: Ptr, pose: Ptr): boolean {
	const _r = call<number>('contains_set_pose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pose)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_pose_set(pose: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_pose_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_pose(s: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('intersection_set_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function minus_pose_set(pose: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_pose_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_pose(s: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('minus_set_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_union_transfn(state: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('pose_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function union_pose_set(pose: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_pose_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_pose(s: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('union_set_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function distance_poseset_poseset(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_poseset_poseset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function tpose_from_mfjson(str: string): Ptr {
	const _r = callPtr('tpose_from_mfjson_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tpose_in(str: string): Ptr {
	const _r = callPtr('tpose_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tposeinst_make(pose: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tposeinst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(pose), t]);
	checkMeosError();
	return _r;
}

export function tpose_from_base_temp(pose: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tpose_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposeseq_from_base_tstzset(pose: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tposeseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tposeseq_from_base_tstzspan(pose: Ptr, s: Ptr, interp: number): Ptr {
	const _r = callPtr('tposeseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(pose), ptrArgVal(s), interp]);
	checkMeosError();
	return _r;
}

export function tposeseqset_from_base_tstzspanset(pose: Ptr, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tposeseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(pose), ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function tpose_make(tpoint: Ptr, ttheta: Ptr): Ptr {
	const _r = callPtr('tpose_make_w', [ptrArgType(), ptrArgType()], [ptrArgVal(tpoint), ptrArgVal(ttheta)]);
	checkMeosError();
	return _r;
}

export function tpose_to_tpoint(temp: Ptr): Ptr {
	const _r = callPtr('tpose_to_tpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('tpose_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tpose_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tpose_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_points(temp: Ptr): Ptr {
	const _r = callPtr('tpose_points_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_yaw(temp: Ptr): Ptr {
	const _r = callPtr('tpose_yaw_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_pitch(temp: Ptr): Ptr {
	const _r = callPtr('tpose_pitch_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_roll(temp: Ptr): Ptr {
	const _r = callPtr('tpose_roll_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_speed(temp: Ptr): Ptr {
	const _r = callPtr('tpose_speed_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_angular_speed(temp: Ptr): Ptr {
	const _r = callPtr('tpose_angular_speed_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tpose_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_trajectory(temp: Ptr): Ptr {
	const _r = callPtr('tpose_trajectory_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_value(temp: Ptr): Ptr {
	const _r = callPtr('tpose_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tpose_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tpose_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tpose_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tpose_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tpose_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpose_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpose_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tpose_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tpose_at_elevation(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tpose_at_elevation_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tpose_at_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tpose_at_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tpose_at_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpose_at_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tpose_at_pose(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('tpose_at_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function tpose_minus_elevation(temp: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tpose_minus_elevation_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tpose_minus_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tpose_minus_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tpose_minus_pose(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('tpose_minus_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function tpose_minus_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tpose_minus_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tdistance_tpose_pose(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('tdistance_tpose_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function tdistance_tpose_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdistance_tpose_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdistance_tpose_tpose(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdistance_tpose_tpose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function nad_tpose_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('nad_tpose_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tpose_pose(temp: Ptr, pose: Ptr): number | null {
	const _r = call<number>('nad_tpose_pose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tpose_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_tpose_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tpose_tpose(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_tpose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nai_tpose_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('nai_tpose_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function nai_tpose_pose(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('nai_tpose_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function nai_tpose_tpose(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('nai_tpose_tpose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function shortestline_tpose_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('shortestline_tpose_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function shortestline_tpose_pose(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('shortestline_tpose_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function shortestline_tpose_tpose(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('shortestline_tpose_tpose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_eq_pose_tpose(pose: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_pose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tpose_pose(temp: Ptr, pose: Ptr): number | null {
	const _r = call<number>('always_eq_tpose_pose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tpose_tpose(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tpose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_pose_tpose(pose: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_pose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tpose_pose(temp: Ptr, pose: Ptr): number | null {
	const _r = call<number>('always_ne_tpose_pose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tpose_tpose(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tpose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_stbox_tpose(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_stbox_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tpose_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tpose_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tpose_tpose(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_overlaps_tpose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_pose_tpose(pose: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_pose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tpose_pose(temp: Ptr, pose: Ptr): number | null {
	const _r = call<number>('ever_eq_tpose_pose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tpose_tpose(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tpose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_pose_tpose(pose: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_pose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tpose_pose(temp: Ptr, pose: Ptr): number | null {
	const _r = call<number>('ever_ne_tpose_pose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tpose_tpose(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tpose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_stbox_tpose(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_stbox_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tpose_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tpose_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tpose_tpose(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tpose_tpose_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_pose_tpose(pose: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_pose_tpose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tpose_pose(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('teq_tpose_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function tne_pose_tpose(pose: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_pose_tpose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pose), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tpose_pose(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('tne_tpose_pose_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function posechain_in(str: string): Ptr {
	const _r = callPtr('posechain_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function posechain_out(pc: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('posechain_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pc), maxdd, ptrArgVal(_sizeOut)]));
}

export function posechain_as_text(pc: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('posechain_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pc), maxdd, ptrArgVal(_sizeOut)]));
}

export function posechainarr_as_ewkt(posechainarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('posechainarr_as_ewkt_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(posechainarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function posechainarr_as_text(posechainarr: Ptr, count: number, maxdd: number): Ptr {
	const _r = callPtr('posechainarr_as_text_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(posechainarr), count, maxdd]);
	checkMeosError();
	return _r;
}

export function posechain_as_ewkb(pc: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('posechain_as_ewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pc), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function posechain_as_ewkt(pc: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('posechain_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pc), maxdd, ptrArgVal(_sizeOut)]));
}

export function posechain_as_wkb(pc: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('posechain_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pc), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function posechain_as_hexewkb(pc: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('posechain_as_hexewkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pc), variant, ptrArgVal(_sizeOut)]));
}

export function posechain_as_hexwkb(pc: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('posechain_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(pc), variant, ptrArgVal(_sizeOut)]));
}

export function posechain_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('posechain_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function posechain_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('posechain_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function posechain_make(poses: Ptr, count: number): Ptr {
	const _r = callPtr('posechain_make_w', [ptrArgType(), 'number'], [ptrArgVal(poses), count]);
	checkMeosError();
	return _r;
}

export function posechain_copy(pc: Ptr): Ptr {
	const _r = callPtr('posechain_copy_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_append(pc: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('posechain_append_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function pose_to_posechain(pose: Ptr): Ptr {
	const _r = callPtr('pose_to_posechain_w', [ptrArgType()], [ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function posechain_to_pose(pc: Ptr): Ptr {
	const _r = callPtr('posechain_to_pose_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_prefix_pose(pc: Ptr, n: number): Ptr {
	const _r = callPtr('posechain_prefix_pose_w', [ptrArgType(), 'number'], [ptrArgVal(pc), n]);
	checkMeosError();
	return _r;
}

export function posechain_to_point(pc: Ptr): Ptr {
	const _r = callPtr('posechain_to_point_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_to_geog(pc: Ptr): Ptr {
	const _r = callPtr('posechain_to_geog_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_to_stbox(pc: Ptr): Ptr {
	const _r = callPtr('posechain_to_stbox_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_timestamptz_to_stbox(pc: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('posechain_timestamptz_to_stbox_w', [ptrArgType(), 'bigint'], [ptrArgVal(pc), t]);
	checkMeosError();
	return _r;
}

export function posechain_tstzspan_to_stbox(pc: Ptr, s: Ptr): Ptr {
	const _r = callPtr('posechain_tstzspan_to_stbox_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function posechain_num_poses(pc: Ptr): number {
	const _r = call<number>('posechain_num_poses_w', 'number', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_start_pose(pc: Ptr): Ptr {
	const _r = callPtr('posechain_start_pose_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_end_pose(pc: Ptr): Ptr {
	const _r = callPtr('posechain_end_pose_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_pose_n(pc: Ptr, n: number): Ptr {
	const _r = callPtr('posechain_pose_n_w', [ptrArgType(), 'number'], [ptrArgVal(pc), n]);
	checkMeosError();
	return _r;
}

export function posechain_poses(pc: Ptr, count: Ptr): Ptr {
	const _r = callPtr('posechain_poses_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function posechain_hash(pc: Ptr): number {
	const _r = (call<number>('posechain_hash_w', 'number', [ptrArgType()], [ptrArgVal(pc)])) >>> 0;
	checkMeosError();
	return _r;
}

export function posechain_hash_extended(pc: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('posechain_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(pc), seed]));
	checkMeosError();
	return _r;
}

export function posechain_mem_size(pc: Ptr): number {
	const _r = call<number>('posechain_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_round(pc: Ptr, maxdd: number): Ptr {
	const _r = callPtr('posechain_round_w', [ptrArgType(), 'number'], [ptrArgVal(pc), maxdd]);
	checkMeosError();
	return _r;
}

export function posechain_srid(pc: Ptr): number {
	const _r = call<number>('posechain_srid_w', 'number', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_set_srid(pc: Ptr, srid: number): Ptr {
	const _r = callPtr('posechain_set_srid_w', [ptrArgType(), 'number'], [ptrArgVal(pc), srid]);
	checkMeosError();
	return _r;
}

export function posechain_transform(pc: Ptr, srid_to: number): Ptr {
	const _r = callPtr('posechain_transform_w', [ptrArgType(), 'number'], [ptrArgVal(pc), srid_to]);
	checkMeosError();
	return _r;
}

export function posechain_transform_pipeline(pc: Ptr, pipelinestr: string, srid: number, is_forward: boolean): Ptr {
	const _r = callPtr('posechain_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number'], [ptrArgVal(pc), pipelinestr, srid, is_forward ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tposechain_from_geopose(json: string): Ptr {
	const _r = callPtr('tposechain_from_geopose_w', ['string'], [json]);
	checkMeosError();
	return _r;
}

export function tposechain_as_geopose(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('tposechain_as_geopose_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function tposechainarr_as_geopose(temparr: Ptr, count: number, maxdd: number): string {
	return readString(_sizeOut => callPtr('tposechainarr_as_geopose_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(temparr), count, maxdd, ptrArgVal(_sizeOut)]));
}

export function posechain_eq(pc1: Ptr, pc2: Ptr): boolean {
	const _r = call<number>('posechain_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]) !== 0;
	checkMeosError();
	return _r;
}

export function posechain_ne(pc1: Ptr, pc2: Ptr): boolean {
	const _r = call<number>('posechain_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]) !== 0;
	checkMeosError();
	return _r;
}

export function posechain_cmp(pc1: Ptr, pc2: Ptr): number {
	const _r = call<number>('posechain_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]);
	checkMeosError();
	return _r;
}

export function posechain_lt(pc1: Ptr, pc2: Ptr): boolean {
	const _r = call<number>('posechain_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]) !== 0;
	checkMeosError();
	return _r;
}

export function posechain_le(pc1: Ptr, pc2: Ptr): boolean {
	const _r = call<number>('posechain_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]) !== 0;
	checkMeosError();
	return _r;
}

export function posechain_gt(pc1: Ptr, pc2: Ptr): boolean {
	const _r = call<number>('posechain_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]) !== 0;
	checkMeosError();
	return _r;
}

export function posechain_ge(pc1: Ptr, pc2: Ptr): boolean {
	const _r = call<number>('posechain_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]) !== 0;
	checkMeosError();
	return _r;
}

export function distance_posechain_geo(pc: Ptr, gs: Ptr): number | null {
	const _r = call<number>('distance_posechain_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function distance_posechain_posechain(pc1: Ptr, pc2: Ptr): number | null {
	const _r = call<number>('distance_posechain_posechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc1), ptrArgVal(pc2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function distance_posechain_stbox(pc: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('distance_posechain_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function posechainset_in(str: string): Ptr {
	const _r = callPtr('posechainset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function posechainset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('posechainset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function posechain_to_set(pc: Ptr): Ptr {
	const _r = callPtr('posechain_to_set_w', [ptrArgType()], [ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechainset_end_value(s: Ptr): Ptr {
	const _r = callPtr('posechainset_end_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function posechainset_start_value(s: Ptr): Ptr {
	const _r = callPtr('posechainset_start_value_w', [ptrArgType()], [ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function posechainset_value_n(s: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('posechainset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function posechainset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('posechainset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contained_posechain_set(pc: Ptr, s: Ptr): boolean {
	const _r = call<number>('contained_posechain_set_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_posechain(s: Ptr, pc: Ptr): boolean {
	const _r = call<number>('contains_set_posechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pc)]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_posechain_set(pc: Ptr, s: Ptr): Ptr {
	const _r = callPtr('intersection_posechain_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_posechain(s: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('intersection_set_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function minus_posechain_set(pc: Ptr, s: Ptr): Ptr {
	const _r = callPtr('minus_posechain_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_posechain(s: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('minus_set_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function posechain_union_transfn(state: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('posechain_union_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function union_posechain_set(pc: Ptr, s: Ptr): Ptr {
	const _r = callPtr('union_posechain_set_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_posechain(s: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('union_set_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function distance_posechainset_posechainset(s1: Ptr, s2: Ptr): number {
	const _r = call<number>('distance_posechainset_posechainset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(s1), ptrArgVal(s2)]);
	checkMeosError();
	return _r;
}

export function tposechain_in(str: string): Ptr {
	const _r = callPtr('tposechain_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tposechain_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('tposechain_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function tposechaininst_make(pc: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('tposechaininst_make_w', [ptrArgType(), 'bigint'], [ptrArgVal(pc), t]);
	checkMeosError();
	return _r;
}

export function tposechain_from_base_temp(pc: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tposechain_from_base_temp_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechainseq_from_base_tstzset(pc: Ptr, s: Ptr): Ptr {
	const _r = callPtr('tposechainseq_from_base_tstzset_w', [ptrArgType(), ptrArgType()], [ptrArgVal(pc), ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tposechainseq_from_base_tstzspan(pc: Ptr, s: Ptr, interp: number): Ptr {
	const _r = callPtr('tposechainseq_from_base_tstzspan_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(pc), ptrArgVal(s), interp]);
	checkMeosError();
	return _r;
}

export function tposechainseqset_from_base_tstzspanset(pc: Ptr, ss: Ptr, interp: number): Ptr {
	const _r = callPtr('tposechainseqset_from_base_tstzspanset_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(pc), ptrArgVal(ss), interp]);
	checkMeosError();
	return _r;
}

export function tposechain_to_tpose(temp: Ptr): Ptr {
	const _r = callPtr('tposechain_to_tpose_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechain_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('tposechain_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechain_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tposechain_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechain_end_value(temp: Ptr): Ptr {
	const _r = callPtr('tposechain_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechain_num_poses(temp: Ptr): number {
	const _r = call<number>('tposechain_num_poses_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechain_start_value(temp: Ptr): Ptr {
	const _r = callPtr('tposechain_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechain_value(temp: Ptr): Ptr {
	const _r = callPtr('tposechain_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tposechain_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('tposechain_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tposechain_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('tposechain_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function tposechain_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tposechain_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tposechain_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tposechain_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tposechain_rotate(temp: Ptr, angle: number, x0: number, y0: number): Ptr {
	const _r = callPtr('tposechain_rotate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), angle, x0, y0]);
	checkMeosError();
	return _r;
}

export function tposechain_rotate_x(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tposechain_rotate_x_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tposechain_rotate_y(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tposechain_rotate_y_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tposechain_rotate_z(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('tposechain_rotate_z_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function tposechain_translate(temp: Ptr, deltax: number, deltay: number, deltaz: number): Ptr {
	const _r = callPtr('tposechain_translate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), deltax, deltay, deltaz]);
	checkMeosError();
	return _r;
}

export function tposechain_at_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tposechain_at_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tposechain_at_value(temp: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('tposechain_at_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function tposechain_minus_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('tposechain_minus_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tposechain_minus_value(temp: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('tposechain_minus_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function tdistance_tposechain_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdistance_tposechain_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdistance_tposechain_posechain(temp: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('tdistance_tposechain_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function tdistance_tposechain_tposechain(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdistance_tposechain_tposechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function nad_tposechain_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('nad_tposechain_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tposechain_posechain(temp: Ptr, pc: Ptr): number | null {
	const _r = call<number>('nad_tposechain_posechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pc)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tposechain_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_tposechain_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_tposechain_tposechain(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_tposechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nai_tposechain_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('nai_tposechain_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function nai_tposechain_posechain(temp: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('nai_tposechain_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function nai_tposechain_tposechain(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('nai_tposechain_tposechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function shortestline_tposechain_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('shortestline_tposechain_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function shortestline_tposechain_posechain(temp: Ptr, pc: Ptr): Ptr {
	const _r = callPtr('shortestline_tposechain_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pc)]);
	checkMeosError();
	return _r;
}

export function shortestline_tposechain_tposechain(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('shortestline_tposechain_tposechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_eq_posechain_tposechain(posechain: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_posechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(posechain), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tposechain_posechain(temp: Ptr, posechain: Ptr): number | null {
	const _r = call<number>('always_eq_tposechain_posechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(posechain)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tposechain_tposechain(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_tposechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_posechain_tposechain(posechain: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_posechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(posechain), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tposechain_posechain(temp: Ptr, posechain: Ptr): number | null {
	const _r = call<number>('always_ne_tposechain_posechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(posechain)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_tposechain_tposechain(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_tposechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_stbox_tposechain(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_stbox_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_tposechain_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_tposechain_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_posechain_tposechain(posechain: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_posechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(posechain), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tposechain_posechain(temp: Ptr, posechain: Ptr): number | null {
	const _r = call<number>('ever_eq_tposechain_posechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(posechain)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tposechain_tposechain(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_tposechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_posechain_tposechain(posechain: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_posechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(posechain), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tposechain_posechain(temp: Ptr, posechain: Ptr): number | null {
	const _r = call<number>('ever_ne_tposechain_posechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(posechain)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_tposechain_tposechain(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_tposechain_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_stbox_tposechain(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_stbox_tposechain_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_tposechain_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_tposechain_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_posechain_tposechain(posechain: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_posechain_tposechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(posechain), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tposechain_posechain(temp: Ptr, posechain: Ptr): Ptr {
	const _r = callPtr('teq_tposechain_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(posechain)]);
	checkMeosError();
	return _r;
}

export function tne_posechain_tposechain(posechain: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_posechain_tposechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(posechain), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tposechain_posechain(temp: Ptr, posechain: Ptr): Ptr {
	const _r = callPtr('tne_tposechain_posechain_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(posechain)]);
	checkMeosError();
	return _r;
}


// === meos_quadbin.h ===

export function quadbin_as_hexwkb(cell: Quadbin, variant: number): string {
	return readString(_sizeOut => callPtr('quadbin_as_hexwkb_w', ['bigint', 'number', ptrArgType()], [cell, variant, ptrArgVal(_sizeOut)]));
}

export function quadbin_as_wkb(cell: Quadbin, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('quadbin_as_wkb_w', ['bigint', 'number', ptrArgType()], [cell, variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function quadbin_from_hexwkb(hexwkb: string): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_from_hexwkb_w', 'bigint', ['string'], [hexwkb]));
	checkMeosError();
	return _r;
}

export function quadbin_from_wkb(wkb: Ptr, size: bigint): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_from_wkb_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]));
	checkMeosError();
	return _r;
}

export function quadbin_in(str: string): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_in_w', 'bigint', ['string'], [str]));
	checkMeosError();
	return _r;
}

export function bigint_to_quadbin(i: bigint): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('bigint_to_quadbin_w', 'bigint', ['bigint'], [i]));
	checkMeosError();
	return _r;
}

export function quadbin_out(cell: Quadbin): string {
	return readString(_sizeOut => callPtr('quadbin_out_w', ['bigint', ptrArgType()], [cell, ptrArgVal(_sizeOut)]));
}

export function quadbin_eq(a: Quadbin, b: Quadbin): boolean {
	const _r = call<number>('quadbin_eq_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_ne(a: Quadbin, b: Quadbin): boolean {
	const _r = call<number>('quadbin_ne_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_lt(a: Quadbin, b: Quadbin): boolean {
	const _r = call<number>('quadbin_lt_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_le(a: Quadbin, b: Quadbin): boolean {
	const _r = call<number>('quadbin_le_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_gt(a: Quadbin, b: Quadbin): boolean {
	const _r = call<number>('quadbin_gt_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_ge(a: Quadbin, b: Quadbin): boolean {
	const _r = call<number>('quadbin_ge_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_cmp(a: Quadbin, b: Quadbin): number {
	const _r = call<number>('quadbin_cmp_w', 'number', ['bigint', 'bigint'], [a, b]);
	checkMeosError();
	return _r;
}

export function quadbin_hash(cell: Quadbin): number {
	const _r = (call<number>('quadbin_hash_w', 'number', ['bigint'], [cell])) >>> 0;
	checkMeosError();
	return _r;
}

export function quadbin_hash_extended(cell: Quadbin, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_hash_extended_w', 'bigint', ['bigint', 'bigint'], [cell, seed]));
	checkMeosError();
	return _r;
}

export function quadbin_is_valid_index(index: Quadbin): boolean {
	const _r = call<number>('quadbin_is_valid_index_w', 'number', ['bigint'], [index]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_is_valid_cell(cell: Quadbin): boolean {
	const _r = call<number>('quadbin_is_valid_cell_w', 'number', ['bigint'], [cell]) !== 0;
	checkMeosError();
	return _r;
}

export function quadbin_tile_to_cell(x: number, y: number, z: number): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_tile_to_cell_w', 'bigint', ['number', 'number', 'number'], [x, y, z]));
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_tile(cell: Quadbin, count: Ptr): Ptr {
	const _r = callPtr('quadbin_cell_to_tile_w', ['bigint', ptrArgType()], [cell, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function quadbin_get_resolution(cell: Quadbin): number {
	const _r = (call<number>('quadbin_get_resolution_w', 'number', ['bigint'], [cell])) >>> 0;
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_parent(cell: Quadbin, resolution: number): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_cell_to_parent_w', 'bigint', ['bigint', 'number'], [cell, resolution]));
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_children(cell: Quadbin, resolution: number, count: Ptr): Ptr {
	const _r = callPtr('quadbin_cell_to_children_w', ['bigint', 'number', ptrArgType()], [cell, resolution, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function quadbin_cell_sibling(cell: Quadbin, direction: string): Quadbin | null {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_cell_sibling_w', 'bigint', ['bigint', 'string'], [cell, direction]));
	checkMeosError();
	return _r === 0n ? null : _r;
}

export function quadbin_k_ring(cell: Quadbin, k: number, count: Ptr): Ptr {
	const _r = callPtr('quadbin_k_ring_w', ['bigint', 'number', ptrArgType()], [cell, k, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function quadbin_point_to_cell(longitude: number, latitude: number, resolution: number): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_point_to_cell_w', 'bigint', ['number', 'number', 'number'], [longitude, latitude, resolution]));
	checkMeosError();
	return _r;
}

export function geo_to_quadbin_cell(point: Ptr, resolution: number): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('geo_to_quadbin_cell_w', 'bigint', [ptrArgType(), 'number'], [ptrArgVal(point), resolution]));
	checkMeosError();
	return _r;
}

export function geo_to_quadbin_set(gs: Ptr, resolution: number): Ptr {
	const _r = callPtr('geo_to_quadbin_set_w', [ptrArgType(), 'number'], [ptrArgVal(gs), resolution]);
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_geompoint(cell: Quadbin): Ptr {
	const _r = callPtr('quadbin_cell_to_geompoint_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_geom(cell: Quadbin): Ptr {
	const _r = callPtr('quadbin_cell_to_geom_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_quadbinset_tquadbin(cells: Ptr, tqb: Ptr): number | null {
	const _r = call<number>('ever_eq_quadbinset_tquadbin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cells), ptrArgVal(tqb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_quadbinset_tquadbin(cells: Ptr, tqb: Ptr): number | null {
	const _r = call<number>('always_eq_quadbinset_tquadbin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cells), ptrArgVal(tqb)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_tquadbin_quadbinset(tqb: Ptr, cells: Ptr): number | null {
	const _r = call<number>('ever_eq_tquadbin_quadbinset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(tqb), ptrArgVal(cells)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_tquadbin_quadbinset(tqb: Ptr, cells: Ptr): number | null {
	const _r = call<number>('always_eq_tquadbin_quadbinset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(tqb), ptrArgVal(cells)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function quadbin_to_stbox(cell: Quadbin): Ptr {
	const _r = callPtr('quadbin_to_stbox_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function quadbin_timestamptz_to_stbox(cell: Quadbin, t: TimestampTz): Ptr {
	const _r = callPtr('quadbin_timestamptz_to_stbox_w', ['bigint', 'bigint'], [cell, t]);
	checkMeosError();
	return _r;
}

export function quadbin_tstzspan_to_stbox(cell: Quadbin, s: Ptr): Ptr {
	const _r = callPtr('quadbin_tstzspan_to_stbox_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function quadbin_cell_area(cell: Quadbin): number {
	const _r = call<number>('quadbin_cell_area_w', 'number', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function quadbin_index_to_string(index: Quadbin): string {
	return readString(_sizeOut => callPtr('quadbin_index_to_string_w', ['bigint', ptrArgType()], [index, ptrArgVal(_sizeOut)]));
}

export function quadbin_string_to_index(str: string): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbin_string_to_index_w', 'bigint', ['string'], [str]));
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_quadkey(cell: Quadbin): string {
	return readString(_sizeOut => callPtr('quadbin_cell_to_quadkey_w', ['bigint', ptrArgType()], [cell, ptrArgVal(_sizeOut)]));
}

export function quadbin_grid_disk(origin: Quadbin, k: number): Ptr {
	const _r = callPtr('quadbin_grid_disk_w', ['bigint', 'number'], [origin, k]);
	checkMeosError();
	return _r;
}

export function quadbinset_grid_disk(cells: Ptr, k: number): Ptr {
	const _r = callPtr('quadbinset_grid_disk_w', [ptrArgType(), 'number'], [ptrArgVal(cells), k]);
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_children_set(origin: Quadbin, resolution: number): Ptr {
	const _r = callPtr('quadbin_cell_to_children_set_w', ['bigint', 'number'], [origin, resolution]);
	checkMeosError();
	return _r;
}

export function quadbinset_compact_cells(cells: Ptr): Ptr {
	const _r = callPtr('quadbinset_compact_cells_w', [ptrArgType()], [ptrArgVal(cells)]);
	checkMeosError();
	return _r;
}

export function quadbinset_uncompact_cells(cells: Ptr, resolution: number): Ptr {
	const _r = callPtr('quadbinset_uncompact_cells_w', [ptrArgType(), 'number'], [ptrArgVal(cells), resolution]);
	checkMeosError();
	return _r;
}

export function quadbin_cell_to_cover(cell: Quadbin, resolution: number): Ptr {
	const _r = callPtr('quadbin_cell_to_cover_w', ['bigint', 'number'], [cell, resolution]);
	checkMeosError();
	return _r;
}

export function quadbinset_cover_cells(cells: Ptr, resolution: number): Ptr {
	const _r = callPtr('quadbinset_cover_cells_w', [ptrArgType(), 'number'], [ptrArgVal(cells), resolution]);
	checkMeosError();
	return _r;
}

export function quadbinset_in(str: string): Ptr {
	const _r = callPtr('quadbinset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function quadbinset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('quadbinset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function quadbinset_end_value(s: Ptr): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbinset_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]));
	checkMeosError();
	return _r;
}

export function quadbinset_start_value(s: Ptr): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('quadbinset_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]));
	checkMeosError();
	return _r;
}

export function quadbinset_value_n(s: Ptr, n: number): Quadbin | null {
	return readAnswer(_out => call<number>('quadbinset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function quadbinset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('quadbinset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contained_quadbin_set(cell: Quadbin, s: Ptr): boolean {
	const _r = call<number>('contained_quadbin_set_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_quadbin(s: Ptr, cell: Quadbin): boolean {
	const _r = call<number>('contains_set_quadbin_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_quadbin_set(cell: Quadbin, s: Ptr): Ptr {
	const _r = callPtr('intersection_quadbin_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_quadbin(s: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('intersection_set_quadbin_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function minus_quadbin_set(cell: Quadbin, s: Ptr): Ptr {
	const _r = callPtr('minus_quadbin_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_quadbin(s: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('minus_set_quadbin_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function union_quadbin_set(cell: Quadbin, s: Ptr): Ptr {
	const _r = callPtr('union_quadbin_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_quadbin(s: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('union_set_quadbin_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function quadbin_union_transfn(state: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('quadbin_union_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), cell]);
	checkMeosError();
	return _r;
}

export function tquadbin_in(str: string): Ptr {
	const _r = callPtr('tquadbin_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function tquadbin_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('tquadbin_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function tquadbininst_make(value: Quadbin, t: TimestampTz): Ptr {
	const _r = callPtr('tquadbininst_make_w', ['bigint', 'bigint'], [value, t]);
	checkMeosError();
	return _r;
}

export function tquadbin_from_base_temp(value: Quadbin, temp: Ptr): Ptr {
	const _r = callPtr('tquadbin_from_base_temp_w', ['bigint', ptrArgType()], [value, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tquadbinseq_from_base_tstzset(value: Quadbin, s: Ptr): Ptr {
	const _r = callPtr('tquadbinseq_from_base_tstzset_w', ['bigint', ptrArgType()], [value, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tquadbinseq_from_base_tstzspan(value: Quadbin, s: Ptr): Ptr {
	const _r = callPtr('tquadbinseq_from_base_tstzspan_w', ['bigint', ptrArgType()], [value, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function tquadbinseqset_from_base_tstzspanset(value: Quadbin, ss: Ptr): Ptr {
	const _r = callPtr('tquadbinseqset_from_base_tstzspanset_w', ['bigint', ptrArgType()], [value, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function tquadbinseq_make(values: Ptr, times: Ptr, count: number, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('tquadbinseq_make_w', [ptrArgType(), ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(values), ptrArgVal(times), count, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tquadbinseqset_make(sequences: Ptr, count: number): Ptr {
	const _r = callPtr('tquadbinseqset_make_w', [ptrArgType(), 'number'], [ptrArgVal(sequences), count]);
	checkMeosError();
	return _r;
}

export function tquadbin_start_value(temp: Ptr): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('tquadbin_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function tquadbin_end_value(temp: Ptr): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('tquadbin_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function tquadbin_value(temp: Ptr): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('tquadbin_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function tquadbin_value_n(temp: Ptr, n: number): Quadbin | null {
	return readAnswer(_out => call<number>('tquadbin_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function tquadbin_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tquadbin_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tquadbin_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tquadbin_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tquadbin_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Quadbin | null {
	return readAnswer(_out => call<number>('tquadbin_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function quadbin_to_set(cell: Quadbin): Ptr {
	const _r = callPtr('quadbin_to_set_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function tbigint_to_tquadbin(temp: Ptr): Ptr {
	const _r = callPtr('tbigint_to_tquadbin_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tquadbin_to_tbigint(temp: Ptr): Ptr {
	const _r = callPtr('tquadbin_to_tbigint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tquadbin_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('tquadbin_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tquadbin_to_tgeography(temp: Ptr): Ptr {
	const _r = callPtr('tquadbin_to_tgeography_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tquadbin_at_value(temp: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('tquadbin_at_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function tquadbin_minus_value(temp: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('tquadbin_minus_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_quadbin_tquadbin(cell: Quadbin, temp: Ptr): number {
	const _r = call<number>('ever_eq_quadbin_tquadbin_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_tquadbin_quadbin(temp: Ptr, cell: Quadbin): number {
	const _r = call<number>('ever_eq_tquadbin_quadbin_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_ne_quadbin_tquadbin(cell: Quadbin, temp: Ptr): number {
	const _r = call<number>('ever_ne_quadbin_tquadbin_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_tquadbin_quadbin(temp: Ptr, cell: Quadbin): number {
	const _r = call<number>('ever_ne_tquadbin_quadbin_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function always_eq_quadbin_tquadbin(cell: Quadbin, temp: Ptr): number {
	const _r = call<number>('always_eq_quadbin_tquadbin_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_tquadbin_quadbin(temp: Ptr, cell: Quadbin): number {
	const _r = call<number>('always_eq_tquadbin_quadbin_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function always_ne_quadbin_tquadbin(cell: Quadbin, temp: Ptr): number {
	const _r = call<number>('always_ne_quadbin_tquadbin_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_tquadbin_quadbin(temp: Ptr, cell: Quadbin): number {
	const _r = call<number>('always_ne_tquadbin_quadbin_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_tquadbin_tquadbin(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('ever_eq_tquadbin_tquadbin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function ever_ne_tquadbin_tquadbin(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('ever_ne_tquadbin_tquadbin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_eq_tquadbin_tquadbin(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('always_eq_tquadbin_tquadbin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_ne_tquadbin_tquadbin(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('always_ne_tquadbin_tquadbin_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function teq_quadbin_tquadbin(cell: Quadbin, temp: Ptr): Ptr {
	const _r = callPtr('teq_quadbin_tquadbin_w', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_tquadbin_quadbin(temp: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('teq_tquadbin_quadbin_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function tne_quadbin_tquadbin(cell: Quadbin, temp: Ptr): Ptr {
	const _r = callPtr('tne_quadbin_tquadbin_w', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_tquadbin_quadbin(temp: Ptr, cell: Quadbin): Ptr {
	const _r = callPtr('tne_tquadbin_quadbin_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_to_tquadbin(temp: Ptr, resolution: number, border_inc: boolean): Ptr {
	const _r = callPtr('tgeogpoint_to_tquadbin_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), resolution, border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeompoint_to_tquadbin(temp: Ptr, resolution: number, border_inc: boolean): Ptr {
	const _r = callPtr('tgeompoint_to_tquadbin_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), resolution, border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_quadbin_split(temp: Ptr, resolution: number, border_inc: boolean, cells: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeogpoint_quadbin_split_w', [ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), resolution, border_inc ? 1 : 0, ptrArgVal(cells), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeompoint_quadbin_split(temp: Ptr, resolution: number, border_inc: boolean, cells: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeompoint_quadbin_split_w', [ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), resolution, border_inc ? 1 : 0, ptrArgVal(cells), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tquadbin_cell_to_quadkey(temp: Ptr): Ptr {
	const _r = callPtr('tquadbin_cell_to_quadkey_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tquadbin_grid_distance(origin: Ptr, dest: Ptr): Ptr {
	const _r = callPtr('tquadbin_grid_distance_w', [ptrArgType(), ptrArgType()], [ptrArgVal(origin), ptrArgVal(dest)]);
	checkMeosError();
	return _r;
}


// === meos_raster.h ===

export function raquet_pixtype_size(pixtype: number): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('raquet_pixtype_size_w', 'bigint', ['number'], [pixtype]));
	checkMeosError();
	return _r;
}

export function meospixtype_name(pixtype: number): string {
	const _r = call<string>('meospixtype_name_w', 'string', ['number'], [pixtype]);
	checkMeosError();
	return _r;
}

export function meospixtype_from_string(str: string): number {
	const _r = call<number>('meospixtype_from_string_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function raquet_in(str: string): Ptr {
	const _r = callPtr('raquet_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function raquet_out(rq: Ptr): string {
	return readString(_sizeOut => callPtr('raquet_out_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rq), ptrArgVal(_sizeOut)]));
}

export function raquet_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('raquet_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function raquet_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('raquet_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function raquet_as_wkb(rq: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('raquet_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rq), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raquet_as_hexwkb(rq: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('raquet_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rq), variant, ptrArgVal(_sizeOut)]));
}

export function raquet_as_coveragejson(rq: Ptr): string {
	return readString(_sizeOut => callPtr('raquet_as_coveragejson_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rq), ptrArgVal(_sizeOut)]));
}

export function raquet_make(quadbin: Quadbin, width: number, height: number, pixtype: number, nodata: number, has_nodata: boolean, pixels: Ptr, pixels_size: bigint): Ptr {
	const _r = callPtr('raquet_make_w', ['bigint', 'number', 'number', 'number', 'number', 'number', ptrArgType(), 'bigint'], [quadbin, width, height, pixtype, nodata, has_nodata ? 1 : 0, ptrArgVal(pixels), pixels_size]);
	checkMeosError();
	return _r;
}

export function raquet_copy(rq: Ptr): Ptr {
	const _r = callPtr('raquet_copy_w', [ptrArgType()], [ptrArgVal(rq)]);
	checkMeosError();
	return _r;
}

export function raquet_read(path: string, quadbin: Quadbin): Ptr {
	const _r = callPtr('raquet_read_w', ['string', 'bigint'], [path, quadbin]);
	checkMeosError();
	return _r;
}

export function raquet_read_bytes(data: Ptr, size: bigint, quadbin: Quadbin): Ptr {
	const _r = callPtr('raquet_read_bytes_w', [ptrArgType(), 'bigint', 'bigint'], [ptrArgVal(data), size, quadbin]);
	checkMeosError();
	return _r;
}

export function raquet_from_row(block: Quadbin, data: Ptr, size: bigint, metadata: string, band: number): Ptr {
	const _r = callPtr('raquet_from_row_w', ['bigint', ptrArgType(), 'bigint', 'string', 'number'], [block, ptrArgVal(data), size, metadata, band]);
	checkMeosError();
	return _r;
}

export function raquet_quadbin(rq: Ptr): Quadbin {
	const _r = BigInt.asUintN(64, call<bigint>('raquet_quadbin_w', 'bigint', [ptrArgType()], [ptrArgVal(rq)]));
	checkMeosError();
	return _r;
}

export function raquet_width(rq: Ptr): number {
	const _r = call<number>('raquet_width_w', 'number', [ptrArgType()], [ptrArgVal(rq)]);
	checkMeosError();
	return _r;
}

export function raquet_height(rq: Ptr): number {
	const _r = call<number>('raquet_height_w', 'number', [ptrArgType()], [ptrArgVal(rq)]);
	checkMeosError();
	return _r;
}

export function raquet_band_pixel_type(rq: Ptr): string {
	return readString(_sizeOut => callPtr('raquet_band_pixel_type_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rq), ptrArgVal(_sizeOut)]));
}

export function raquet_band_has_nodata_value(rq: Ptr): boolean {
	const _r = call<number>('raquet_band_has_nodata_value_w', 'number', [ptrArgType()], [ptrArgVal(rq)]) !== 0;
	checkMeosError();
	return _r;
}

export function raquet_band_nodata_value(rq: Ptr): number | null {
	return readAnswer(_out => call<number>('raquet_band_nodata_value_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function raquet_pixels(rq: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('raquet_pixels_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rq), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raquet_hash(rq: Ptr): number {
	const _r = (call<number>('raquet_hash_w', 'number', [ptrArgType()], [ptrArgVal(rq)])) >>> 0;
	checkMeosError();
	return _r;
}

export function raquet_hash_extended(rq: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('raquet_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(rq), seed]));
	checkMeosError();
	return _r;
}

export function raquet_mem_size(rq: Ptr): number {
	const _r = call<number>('raquet_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(rq)]);
	checkMeosError();
	return _r;
}

export function raster_from_wkb(wkb: Ptr, size: bigint): Ptr {
	const _r = callPtr('raster_from_wkb_w', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]);
	checkMeosError();
	return _r;
}

export function raster_as_coveragejson(rast: Ptr): string {
	return readString(_sizeOut => callPtr('raster_as_coveragejson_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rast), ptrArgVal(_sizeOut)]));
}

export function raster_as_gdal(rast: Ptr, format: string, options: Ptr, count: number, srid: number, size_out: Ptr): Ptr {
	const _r = callPtr('raster_as_gdal_w', [ptrArgType(), 'string', ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(rast), format, ptrArgVal(options), count, srid, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raster_as_tiff(rast: Ptr, options: Ptr, count: number, srid: number, size_out: Ptr): Ptr {
	const _r = callPtr('raster_as_tiff_w', [ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(rast), ptrArgVal(options), count, srid, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raster_as_png(rast: Ptr, options: Ptr, count: number, size_out: Ptr): Ptr {
	const _r = callPtr('raster_as_png_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rast), ptrArgVal(options), count, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raster_as_jpeg(rast: Ptr, options: Ptr, count: number, size_out: Ptr): Ptr {
	const _r = callPtr('raster_as_jpeg_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rast), ptrArgVal(options), count, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raster_from_gdal(data: Ptr, size: bigint, srid: number): Ptr {
	const _r = callPtr('raster_from_gdal_w', [ptrArgType(), 'bigint', 'number'], [ptrArgVal(data), size, srid]);
	checkMeosError();
	return _r;
}

export function raster_from_hexwkb(hexwkb: string): Ptr {
	const _r = callPtr('raster_from_hexwkb_w', ['string'], [hexwkb]);
	checkMeosError();
	return _r;
}

export function raster_as_wkb(rast: Ptr, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('raster_as_wkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rast), variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raster_as_hexwkb(rast: Ptr, variant: number): string {
	return readString(_sizeOut => callPtr('raster_as_hexwkb_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rast), variant, ptrArgVal(_sizeOut)]));
}

export function raster_copy(rast: Ptr): Ptr {
	const _r = callPtr('raster_copy_w', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_make(width: number, height: number, upperleftx: number, upperlefty: number, scalex: number, scaley: number, skewx: number, skewy: number, srid: number, pixeltype: string, nodataval: number, has_nodata: boolean, pixels: Ptr, size: bigint): Ptr {
	const _r = callPtr('raster_make_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'string', 'number', 'number', ptrArgType(), 'bigint'], [width, height, upperleftx, upperlefty, scalex, scaley, skewx, skewy, srid, pixeltype, nodataval, has_nodata ? 1 : 0, ptrArgVal(pixels), size]);
	checkMeosError();
	return _r;
}

export function raster_make_empty(width: number, height: number, upperleftx: number, upperlefty: number, scalex: number, scaley: number, skewx: number, skewy: number, srid: number): Ptr {
	const _r = callPtr('raster_make_empty_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number', 'number', 'number'], [width, height, upperleftx, upperlefty, scalex, scaley, skewx, skewy, srid]);
	checkMeosError();
	return _r;
}

export function raster_add_band(rast: Ptr, index: number, pixeltype: string, initialvalue: number, nodataval: number, has_nodata: boolean): Ptr {
	const _r = callPtr('raster_add_band_w', [ptrArgType(), 'number', 'string', 'number', 'number', 'number'], [ptrArgVal(rast), index, pixeltype, initialvalue, nodataval, has_nodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_add_band_raster(torast: Ptr, fromrast: Ptr, fromband: number, toindex: number): Ptr {
	const _r = callPtr('raster_add_band_raster_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(torast), ptrArgVal(fromrast), fromband, toindex]);
	checkMeosError();
	return _r;
}

export function raster_mem_size(rast: Ptr): number {
	const _r = call<number>('raster_mem_size_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_num_bands(rast: Ptr): number {
	const _r = call<number>('raster_num_bands_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_width(rast: Ptr): number {
	const _r = call<number>('raster_width_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_height(rast: Ptr): number {
	const _r = call<number>('raster_height_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_srid(rast: Ptr): number {
	const _r = call<number>('raster_srid_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_upper_left_x(rast: Ptr): number {
	const _r = call<number>('raster_upper_left_x_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_upper_left_y(rast: Ptr): number {
	const _r = call<number>('raster_upper_left_y_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_scale_x(rast: Ptr): number {
	const _r = call<number>('raster_scale_x_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_scale_y(rast: Ptr): number {
	const _r = call<number>('raster_scale_y_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_skew_x(rast: Ptr): number {
	const _r = call<number>('raster_skew_x_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_skew_y(rast: Ptr): number {
	const _r = call<number>('raster_skew_y_w', 'number', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_band_pixel_type(rast: Ptr, band: number): string {
	return readString(_sizeOut => callPtr('raster_band_pixel_type_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rast), band, ptrArgVal(_sizeOut)]));
}

export function raster_band_has_nodata_value(rast: Ptr, band: number): boolean {
	const _r = call<number>('raster_band_has_nodata_value_w', 'number', [ptrArgType(), 'number'], [ptrArgVal(rast), band]) !== 0;
	checkMeosError();
	return _r;
}

export function raster_band_nodata_value(rast: Ptr, band: number): number | null {
	return readAnswer(_out => call<number>('raster_band_nodata_value_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rast), band, ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function raster_band_pixels(rast: Ptr, band: number, size_out: Ptr): Ptr {
	const _r = callPtr('raster_band_pixels_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(rast), band, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function bandstats_count(stats: Ptr): bigint {
	const _r = call<bigint>('bandstats_count_w', 'bigint', [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
	return _r;
}

export function bandstats_sum(stats: Ptr): number | null {
	return readAnswer(_out => call<number>('bandstats_sum_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function bandstats_mean(stats: Ptr): number | null {
	return readAnswer(_out => call<number>('bandstats_mean_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function bandstats_stddev(stats: Ptr): number | null {
	return readAnswer(_out => call<number>('bandstats_stddev_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function bandstats_min(stats: Ptr): number | null {
	return readAnswer(_out => call<number>('bandstats_min_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function bandstats_max(stats: Ptr): number | null {
	return readAnswer(_out => call<number>('bandstats_max_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(_out)]), _v => _v.getFloat64(0, true));
}

export function bandstats_in(str: string): Ptr {
	const _r = callPtr('bandstats_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function bandstats_out(stats: Ptr): string {
	return readString(_sizeOut => callPtr('bandstats_out_w', [ptrArgType(), ptrArgType()], [ptrArgVal(stats), ptrArgVal(_sizeOut)]));
}

export function bandstats_copy(stats: Ptr): Ptr {
	const _r = callPtr('bandstats_copy_w', [ptrArgType()], [ptrArgVal(stats)]);
	checkMeosError();
	return _r;
}

export function raster_clip(rast: Ptr, bands: Ptr, nbands: number, gs: Ptr, nodata: Ptr, nnodata: number, crop: boolean, touched: boolean): Ptr {
	const _r = callPtr('raster_clip_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType(), ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(rast), ptrArgVal(bands), nbands, ptrArgVal(gs), ptrArgVal(nodata), nnodata, crop ? 1 : 0, touched ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_transform(rast: Ptr, srid: number, algorithm: string, max_err: number, scale_x: number, scale_y: number): Ptr {
	const _r = callPtr('raster_transform_w', [ptrArgType(), 'number', 'string', 'number', 'number', 'number'], [ptrArgVal(rast), srid, algorithm, max_err, scale_x, scale_y]);
	checkMeosError();
	return _r;
}

export function raster_transform_pipeline(rast: Ptr, pipelinestr: string, srid: number, is_forward: boolean, algorithm: string, max_err: number, scale_x: number, scale_y: number): Ptr {
	const _r = callPtr('raster_transform_pipeline_w', [ptrArgType(), 'string', 'number', 'number', 'string', 'number', 'number', 'number'], [ptrArgVal(rast), pipelinestr, srid, is_forward ? 1 : 0, algorithm, max_err, scale_x, scale_y]);
	checkMeosError();
	return _r;
}

export function raster_transform_raster(rast: Ptr, alignto: Ptr, algorithm: string, max_err: number): Ptr {
	const _r = callPtr('raster_transform_raster_w', [ptrArgType(), ptrArgType(), 'string', 'number'], [ptrArgVal(rast), ptrArgVal(alignto), algorithm, max_err]);
	checkMeosError();
	return _r;
}

export function raster_rescale(rast: Ptr, scale_x: number, scale_y: number, algorithm: string, max_err: number): Ptr {
	const _r = callPtr('raster_rescale_w', [ptrArgType(), 'number', 'number', 'string', 'number'], [ptrArgVal(rast), scale_x, scale_y, algorithm, max_err]);
	checkMeosError();
	return _r;
}

export function raster_dump_as_polygons(rast: Ptr, band: number, exclude_nodata: boolean, count: Ptr): Ptr {
	const _r = callPtr('raster_dump_as_polygons_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(rast), band, exclude_nodata ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function raster_dump_values(rast: Ptr, band: number, exclude_nodata: boolean, nodata: Ptr, count: Ptr): Ptr {
	const _r = callPtr('raster_dump_values_w', [ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(rast), band, exclude_nodata ? 1 : 0, ptrArgVal(nodata), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function raster_pixel_as_points(rast: Ptr, band: number, exclude_nodata: boolean, count: Ptr): Ptr {
	const _r = callPtr('raster_pixel_as_points_w', [ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(rast), band, exclude_nodata ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function raster_summary_stats(rast: Ptr, band: number, exclude_nodata: boolean): Ptr {
	const _r = callPtr('raster_summary_stats_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(rast), band, exclude_nodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_value_count(rast: Ptr, band: number, exclude_nodata: boolean, searchvalues: Ptr, nsearch: number, roundto: number, count: Ptr): Ptr {
	const _r = callPtr('raster_value_count_w', [ptrArgType(), 'number', 'number', ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(rast), band, exclude_nodata ? 1 : 0, ptrArgVal(searchvalues), nsearch, roundto, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function raster_set_values(rast: Ptr, band: number, x: number, y: number, width: number, height: number, values: Ptr, nodata: Ptr, noset: Ptr, nosetwidth: number, nosetheight: number, count: number, keepnodata: boolean): Ptr {
	const _r = callPtr('raster_set_values_w', [ptrArgType(), 'number', 'number', 'number', 'number', 'number', ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', 'number', 'number'], [ptrArgVal(rast), band, x, y, width, height, ptrArgVal(values), ptrArgVal(nodata), ptrArgVal(noset), nosetwidth, nosetheight, count, keepnodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_reclass(rast: Ptr, band: number, expr: string, pixeltype: string, has_nodata: boolean, nodataval: number): Ptr {
	const _r = callPtr('raster_reclass_w', [ptrArgType(), 'number', 'string', 'string', 'number', 'number'], [ptrArgVal(rast), band, expr, pixeltype, has_nodata ? 1 : 0, nodataval]);
	checkMeosError();
	return _r;
}

export function raster_slope(rast: Ptr, band: number, customextent: Ptr, pixeltype: string, units: string, scale: number, interpolate_nodata: boolean): Ptr {
	const _r = callPtr('raster_slope_w', [ptrArgType(), 'number', ptrArgType(), 'string', 'string', 'number', 'number'], [ptrArgVal(rast), band, ptrArgVal(customextent), pixeltype, units, scale, interpolate_nodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_tpi(rast: Ptr, band: number, customextent: Ptr, pixeltype: string, interpolate_nodata: boolean): Ptr {
	const _r = callPtr('raster_tpi_w', [ptrArgType(), 'number', ptrArgType(), 'string', 'number'], [ptrArgVal(rast), band, ptrArgVal(customextent), pixeltype, interpolate_nodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_tri(rast: Ptr, band: number, customextent: Ptr, pixeltype: string, interpolate_nodata: boolean): Ptr {
	const _r = callPtr('raster_tri_w', [ptrArgType(), 'number', ptrArgType(), 'string', 'number'], [ptrArgVal(rast), band, ptrArgVal(customextent), pixeltype, interpolate_nodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_map_algebra(rast: Ptr, band: number, stat: string, pixeltype: string | null, extenttype: string | null, customextent: Ptr, distancex: number, distancey: number): Ptr {
	const _r = callPtr('raster_map_algebra_w', [ptrArgType(), 'number', 'string', 'string', 'string', ptrArgType(), 'number', 'number'], [ptrArgVal(rast), band, stat, pixeltype, extenttype, ptrArgVal(customextent), distancex, distancey]);
	checkMeosError();
	return _r;
}

export function geomval_arr_free(gvarr: Ptr, count: number): void {
	call<void>('geomval_arr_free_w', null, [ptrArgType(), 'number'], [ptrArgVal(gvarr), count]);
	checkMeosError();
}

export function pixel_arr_free(pixarr: Ptr, count: number): void {
	call<void>('pixel_arr_free_w', null, [ptrArgType(), 'number'], [ptrArgVal(pixarr), count]);
	checkMeosError();
}

export function add_float_raster(d: number, rast: Ptr): Ptr {
	const _r = callPtr('add_float_raster_w', ['number', ptrArgType()], [d, ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function add_raster_float(rast: Ptr, d: number): Ptr {
	const _r = callPtr('add_raster_float_w', [ptrArgType(), 'number'], [ptrArgVal(rast), d]);
	checkMeosError();
	return _r;
}

export function add_raster_raster(rast1: Ptr, rast2: Ptr): Ptr {
	const _r = callPtr('add_raster_raster_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2)]);
	checkMeosError();
	return _r;
}

export function div_float_raster(d: number, rast: Ptr): Ptr {
	const _r = callPtr('div_float_raster_w', ['number', ptrArgType()], [d, ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function div_raster_float(rast: Ptr, d: number): Ptr {
	const _r = callPtr('div_raster_float_w', [ptrArgType(), 'number'], [ptrArgVal(rast), d]);
	checkMeosError();
	return _r;
}

export function div_raster_raster(rast1: Ptr, rast2: Ptr): Ptr {
	const _r = callPtr('div_raster_raster_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2)]);
	checkMeosError();
	return _r;
}

export function mul_float_raster(d: number, rast: Ptr): Ptr {
	const _r = callPtr('mul_float_raster_w', ['number', ptrArgType()], [d, ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function mul_raster_float(rast: Ptr, d: number): Ptr {
	const _r = callPtr('mul_raster_float_w', [ptrArgType(), 'number'], [ptrArgVal(rast), d]);
	checkMeosError();
	return _r;
}

export function mul_raster_raster(rast1: Ptr, rast2: Ptr): Ptr {
	const _r = callPtr('mul_raster_raster_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2)]);
	checkMeosError();
	return _r;
}

export function sub_float_raster(d: number, rast: Ptr): Ptr {
	const _r = callPtr('sub_float_raster_w', ['number', ptrArgType()], [d, ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function sub_raster_float(rast: Ptr, d: number): Ptr {
	const _r = callPtr('sub_raster_float_w', [ptrArgType(), 'number'], [ptrArgVal(rast), d]);
	checkMeosError();
	return _r;
}

export function sub_raster_raster(rast1: Ptr, rast2: Ptr): Ptr {
	const _r = callPtr('sub_raster_raster_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2)]);
	checkMeosError();
	return _r;
}

export function raster_same_alignment(rast1: Ptr, rast2: Ptr): boolean {
	const _r = call<number>('raster_same_alignment_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raster_not_same_alignment_reason(rast1: Ptr, rast2: Ptr): string {
	return readString(_sizeOut => callPtr('raster_not_same_alignment_reason_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2), ptrArgVal(_sizeOut)]));
}

export function raster_same_alignment_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('raster_same_alignment_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function raster_same_alignment_finalfn(state: Ptr): boolean {
	const _r = call<number>('raster_same_alignment_finalfn_w', 'number', [ptrArgType()], [ptrArgVal(state)]) !== 0;
	checkMeosError();
	return _r;
}

export function raster_same_alignment_transfn(state: Ptr, rast: Ptr): Ptr {
	const _r = callPtr('raster_same_alignment_transfn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_summary_stats_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('raster_summary_stats_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function raster_summary_stats_finalfn(state: Ptr): Ptr {
	const _r = callPtr('raster_summary_stats_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function raster_summary_stats_transfn(state: Ptr, rast: Ptr, band: number, exclude_nodata: boolean): Ptr {
	const _r = callPtr('raster_summary_stats_transfn_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(state), ptrArgVal(rast), band, exclude_nodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function raster_union_combinefn(state1: Ptr, state2: Ptr): Ptr {
	const _r = callPtr('raster_union_combinefn_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state1), ptrArgVal(state2)]);
	checkMeosError();
	return _r;
}

export function raster_union_finalfn(state: Ptr): Ptr {
	const _r = callPtr('raster_union_finalfn_w', [ptrArgType()], [ptrArgVal(state)]);
	checkMeosError();
	return _r;
}

export function raster_union_transfn(state: Ptr, rast: Ptr, band: number, uniontype: string | null): Ptr {
	const _r = callPtr('raster_union_transfn_w', [ptrArgType(), ptrArgType(), 'number', 'string'], [ptrArgVal(state), ptrArgVal(rast), band, uniontype]);
	checkMeosError();
	return _r;
}

export function rasteralignstate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('rasteralignstate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function rasteralignstate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('rasteralignstate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function rasterstatsstate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('rasterstatsstate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function rasterstatsstate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('rasterstatsstate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function rasterunionstate_deserialize(bytes: Ptr, size: bigint): Ptr {
	const _r = callPtr('rasterunionstate_deserialize_w', [ptrArgType(), 'bigint'], [ptrArgVal(bytes), size]);
	checkMeosError();
	return _r;
}

export function rasterunionstate_serialize(state: Ptr, size_out: Ptr): Ptr {
	const _r = callPtr('rasterunionstate_serialize_w', [ptrArgType(), ptrArgType()], [ptrArgVal(state), ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function raquet_to_stbox(rq: Ptr): Ptr {
	const _r = callPtr('raquet_to_stbox_w', [ptrArgType()], [ptrArgVal(rq)]);
	checkMeosError();
	return _r;
}

export function raster_to_stbox(rast: Ptr): Ptr {
	const _r = callPtr('raster_to_stbox_w', [ptrArgType()], [ptrArgVal(rast)]);
	checkMeosError();
	return _r;
}

export function raster_eq(rast1: Ptr, rast2: Ptr): boolean {
	const _r = call<number>('raster_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raster_ne(rast1: Ptr, rast2: Ptr): boolean {
	const _r = call<number>('raster_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rast1), ptrArgVal(rast2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raster_hash(rast: Ptr): number {
	const _r = (call<number>('raster_hash_w', 'number', [ptrArgType()], [ptrArgVal(rast)])) >>> 0;
	checkMeosError();
	return _r;
}

export function raster_hash_extended(rast: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('raster_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(rast), seed]));
	checkMeosError();
	return _r;
}

export function raquet_cmp(rq1: Ptr, rq2: Ptr): number {
	const _r = call<number>('raquet_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq1), ptrArgVal(rq2)]);
	checkMeosError();
	return _r;
}

export function raquet_eq(rq1: Ptr, rq2: Ptr): boolean {
	const _r = call<number>('raquet_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq1), ptrArgVal(rq2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raquet_ne(rq1: Ptr, rq2: Ptr): boolean {
	const _r = call<number>('raquet_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq1), ptrArgVal(rq2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raquet_lt(rq1: Ptr, rq2: Ptr): boolean {
	const _r = call<number>('raquet_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq1), ptrArgVal(rq2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raquet_le(rq1: Ptr, rq2: Ptr): boolean {
	const _r = call<number>('raquet_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq1), ptrArgVal(rq2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raquet_ge(rq1: Ptr, rq2: Ptr): boolean {
	const _r = call<number>('raquet_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq1), ptrArgVal(rq2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raquet_gt(rq1: Ptr, rq2: Ptr): boolean {
	const _r = call<number>('raquet_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(rq1), ptrArgVal(rq2)]) !== 0;
	checkMeosError();
	return _r;
}

export function raquet_sortkey(rq: Ptr, size: Ptr): Ptr {
	const _r = callPtr('raquet_sortkey_w', [ptrArgType(), ptrArgType()], [ptrArgVal(rq), ptrArgVal(size)]);
	checkMeosError();
	return _r;
}

export function raster_value(traj: Ptr, rast: Ptr, band: number, exclude_nodata: boolean, resample: string): Ptr {
	const _r = callPtr('raster_value_w', [ptrArgType(), ptrArgType(), 'number', 'number', 'string'], [ptrArgVal(traj), ptrArgVal(rast), band, exclude_nodata ? 1 : 0, resample]);
	checkMeosError();
	return _r;
}

export function raster_at_value(traj: Ptr, rast: Ptr, band: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_at_value_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rast), band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function raster_minus_value(traj: Ptr, rast: Ptr, band: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_minus_value_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rast), band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function eraster_value(traj: Ptr, rast: Ptr, band: number, vspan: Ptr): number | null {
	const _r = call<number>('eraster_value_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rast), band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function araster_value(traj: Ptr, rast: Ptr, band: number, vspan: Ptr): number | null {
	const _r = call<number>('araster_value_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rast), band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function raster_value_gdal(traj: Ptr, path: string, band: number): Ptr {
	const _r = callPtr('raster_value_gdal_w', [ptrArgType(), 'string', 'number'], [ptrArgVal(traj), path, band]);
	checkMeosError();
	return _r;
}

export function raster_at_value_gdal(traj: Ptr, path: string, band: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_at_value_gdal_w', [ptrArgType(), 'string', 'number', ptrArgType()], [ptrArgVal(traj), path, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function raster_minus_value_gdal(traj: Ptr, path: string, band: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_minus_value_gdal_w', [ptrArgType(), 'string', 'number', ptrArgType()], [ptrArgVal(traj), path, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function eraster_value_gdal(traj: Ptr, path: string, band: number, vspan: Ptr): number | null {
	const _r = call<number>('eraster_value_gdal_w', 'number', [ptrArgType(), 'string', 'number', ptrArgType()], [ptrArgVal(traj), path, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function araster_value_gdal(traj: Ptr, path: string, band: number, vspan: Ptr): number | null {
	const _r = call<number>('araster_value_gdal_w', 'number', [ptrArgType(), 'string', 'number', ptrArgType()], [ptrArgVal(traj), path, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function raster_tile_value_quadbin(traj: Ptr, pixels: Ptr, pixels_size: bigint, width: number, height: number, quadbin: Quadbin, pixtype: number, nodata: number, has_nodata: boolean): Ptr {
	const _r = callPtr('raster_tile_value_quadbin_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'number', 'bigint', 'number', 'number', 'number'], [ptrArgVal(traj), ptrArgVal(pixels), pixels_size, width, height, quadbin, pixtype, nodata, has_nodata ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tfloat_as_coveragejson(temp: Ptr, traj: Ptr): string {
	return readString(_sizeOut => callPtr('tfloat_as_coveragejson_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(traj), ptrArgVal(_sizeOut)]));
}

export function raster_tile_value(traj: Ptr, rq: Ptr): Ptr {
	const _r = callPtr('raster_tile_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(traj), ptrArgVal(rq)]);
	checkMeosError();
	return _r;
}

export function raster_tile_value_array(traj: Ptr, rqarr: Ptr, count: number): Ptr {
	const _r = callPtr('raster_tile_value_array_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(traj), ptrArgVal(rqarr), count]);
	checkMeosError();
	return _r;
}

export function raster_tile_at_value(traj: Ptr, rq: Ptr, vspan: Ptr): Ptr {
	const _r = callPtr('raster_tile_at_value_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(traj), ptrArgVal(rq), ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function raster_tile_minus_value(traj: Ptr, rq: Ptr, vspan: Ptr): Ptr {
	const _r = callPtr('raster_tile_minus_value_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(traj), ptrArgVal(rq), ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function eraster_tile_value(traj: Ptr, rq: Ptr, vspan: Ptr): number | null {
	const _r = call<number>('eraster_tile_value_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(traj), ptrArgVal(rq), ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function araster_tile_value(traj: Ptr, rq: Ptr, vspan: Ptr): number | null {
	const _r = call<number>('araster_tile_value_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(traj), ptrArgVal(rq), ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function raster_tile_at_value_array(traj: Ptr, rqarr: Ptr, count: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_tile_at_value_array_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function raster_tile_minus_value_array(traj: Ptr, rqarr: Ptr, count: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_tile_minus_value_array_w', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function eraster_tile_value_array(traj: Ptr, rqarr: Ptr, count: number, vspan: Ptr): number | null {
	const _r = call<number>('eraster_tile_value_array_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function araster_tile_value_array(traj: Ptr, rqarr: Ptr, count: number, vspan: Ptr): number | null {
	const _r = call<number>('araster_tile_value_array_w', 'number', [ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function raster_value_series(traj: Ptr, rasts: Ptr, spans: Ptr, count: number, band: number): Ptr {
	const _r = callPtr('raster_value_series_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(traj), ptrArgVal(rasts), ptrArgVal(spans), count, band]);
	checkMeosError();
	return _r;
}

export function raster_at_value_series(traj: Ptr, rasts: Ptr, spans: Ptr, count: number, band: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_at_value_series_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rasts), ptrArgVal(spans), count, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function raster_minus_value_series(traj: Ptr, rasts: Ptr, spans: Ptr, count: number, band: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_minus_value_series_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rasts), ptrArgVal(spans), count, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function eraster_value_series(traj: Ptr, rasts: Ptr, spans: Ptr, count: number, band: number, vspan: Ptr): number | null {
	const _r = call<number>('eraster_value_series_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rasts), ptrArgVal(spans), count, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function araster_value_series(traj: Ptr, rasts: Ptr, spans: Ptr, count: number, band: number, vspan: Ptr): number | null {
	const _r = call<number>('araster_value_series_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rasts), ptrArgVal(spans), count, band, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function raster_tile_value_series(traj: Ptr, rqarr: Ptr, spans: Ptr, count: number): Ptr {
	const _r = callPtr('raster_tile_value_series_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(traj), ptrArgVal(rqarr), ptrArgVal(spans), count]);
	checkMeosError();
	return _r;
}

export function raster_tile_at_value_series(traj: Ptr, rqarr: Ptr, spans: Ptr, count: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_tile_at_value_series_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), ptrArgVal(spans), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function raster_tile_minus_value_series(traj: Ptr, rqarr: Ptr, spans: Ptr, count: number, vspan: Ptr): Ptr {
	const _r = callPtr('raster_tile_minus_value_series_w', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), ptrArgVal(spans), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r;
}

export function eraster_tile_value_series(traj: Ptr, rqarr: Ptr, spans: Ptr, count: number, vspan: Ptr): number | null {
	const _r = call<number>('eraster_tile_value_series_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), ptrArgVal(spans), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function araster_tile_value_series(traj: Ptr, rqarr: Ptr, spans: Ptr, count: number, vspan: Ptr): number | null {
	const _r = call<number>('araster_tile_value_series_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), 'number', ptrArgType()], [ptrArgVal(traj), ptrArgVal(rqarr), ptrArgVal(spans), count, ptrArgVal(vspan)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}


// === meos_rgeo.h ===

export function trgeometry_in(str: string): Ptr {
	const _r = callPtr('trgeometry_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function trgeometry_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('trgeometry_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function trgeometry_out(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('trgeometry_out_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function trgeometry_as_text(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('trgeometry_as_text_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function trgeometry_as_ewkt(temp: Ptr, maxdd: number): string {
	return readString(_sizeOut => callPtr('trgeometry_as_ewkt_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), maxdd, ptrArgVal(_sizeOut)]));
}

export function trgeometryinst_make(geom: Ptr, pose: Ptr, t: TimestampTz): Ptr {
	const _r = callPtr('trgeometryinst_make_w', [ptrArgType(), ptrArgType(), 'bigint'], [ptrArgVal(geom), ptrArgVal(pose), t]);
	checkMeosError();
	return _r;
}

export function trgeometryseq_make(geom: Ptr, instants: Ptr, count: number, lower_inc: boolean, upper_inc: boolean, interp: number, normalize: boolean): Ptr {
	const _r = callPtr('trgeometryseq_make_w', [ptrArgType(), ptrArgType(), 'number', 'number', 'number', 'number', 'number'], [ptrArgVal(geom), ptrArgVal(instants), count, lower_inc ? 1 : 0, upper_inc ? 1 : 0, interp, normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function trgeometryseqset_make(geom: Ptr, sequences: Ptr, count: number, normalize: boolean): Ptr {
	const _r = callPtr('trgeometryseqset_make_w', [ptrArgType(), ptrArgType(), 'number', 'number'], [ptrArgVal(geom), ptrArgVal(sequences), count, normalize ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function trgeometryseqset_make_gaps(geom: Ptr, instants: Ptr, count: number, interp: number, maxt: Ptr, maxdist: number): Ptr {
	const _r = callPtr('trgeometryseqset_make_gaps_w', [ptrArgType(), ptrArgType(), 'number', 'number', ptrArgType(), 'number'], [ptrArgVal(geom), ptrArgVal(instants), count, interp, ptrArgVal(maxt), maxdist]);
	checkMeosError();
	return _r;
}

export function geometry_tpose_to_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('geometry_tpose_to_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_to_tpose(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_to_tpose_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_to_tgeogpoint(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_to_tgeogpoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_to_tgeometry(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_to_tgeometry_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_to_tgeography(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_to_tgeography_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_end_value(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_end_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_geom(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_geom_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_points(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_points_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_yaw(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_yaw_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_pitch(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_pitch_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_roll(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_roll_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_space_time_volume(temp: Ptr): number | null {
	const _r = call<number>('trgeometry_space_time_volume_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function trgeometry_start_value(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_start_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_value(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_value_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_value_n(temp: Ptr, n: number): Ptr | null {
	return readAnswer(_out => call<number>('trgeometry_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function trgeometry_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): Ptr | null {
	return readAnswer(_out => call<number>('trgeometry_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => Number(_v.getBigUint64(0, true)));
}

export function trgeometry_traversed_area(temp: Ptr, unary_union: boolean): Ptr {
	const _r = callPtr('trgeometry_traversed_area_w', [ptrArgType(), 'number'], [ptrArgVal(temp), unary_union ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function trgeometry_centroid(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_centroid_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_convex_hull(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_convex_hull_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_body_point_trajectory(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('trgeometry_body_point_trajectory_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function trgeometry_space_boxes(temp: Ptr, xsize: number, ysize: number, zsize: number, sorigin: Ptr, bitmatrix: boolean, border_inc: boolean, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_space_boxes_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), 'number', 'number', ptrArgType()], [ptrArgVal(temp), xsize, ysize, zsize, ptrArgVal(sorigin), bitmatrix ? 1 : 0, border_inc ? 1 : 0, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_time_boxes(temp: Ptr, duration: Ptr, torigin: TimestampTz, bitmatrix: boolean, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_time_boxes_w', [ptrArgType(), ptrArgType(), 'bigint', 'number', 'number', 'string', ptrArgType()], [ptrArgVal(temp), ptrArgVal(duration), torigin, bitmatrix ? 1 : 0, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_space_time_boxes(temp: Ptr, xsize: number, ysize: number, zsize: number, duration: Ptr, sorigin: Ptr, torigin: TimestampTz, bitmatrix: boolean, border_inc: boolean, zone: string, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_space_time_boxes_w', [ptrArgType(), 'number', 'number', 'number', ptrArgType(), ptrArgType(), 'bigint', 'number', 'number', 'string', ptrArgType()], [ptrArgVal(temp), xsize, ysize, zsize, ptrArgVal(duration), ptrArgVal(sorigin), torigin, bitmatrix ? 1 : 0, border_inc ? 1 : 0, zone, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_stboxes(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_stboxes_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_split_n_stboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_split_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_merge_each_n_stboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_merge_each_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_merge_n_stboxes(temp: Ptr, box_count: number, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_merge_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), box_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_merge_query_stboxes(temp: Ptr, query: Ptr, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_merge_query_stboxes_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(query), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_split_each_n_stboxes(temp: Ptr, elem_count: number, count: Ptr): Ptr {
	const _r = callPtr('trgeometry_split_each_n_stboxes_w', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), elem_count, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function trgeometry_length(temp: Ptr): number | null {
	const _r = call<number>('trgeometry_length_w', 'number', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function trgeometry_cumulative_length(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_cumulative_length_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_angular_speed(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_angular_speed_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_speed(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_speed_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_twcentroid(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_twcentroid_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_force2d(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_force2d_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_rotate(temp: Ptr, angle: number, x0: number, y0: number): Ptr {
	const _r = callPtr('trgeometry_rotate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), angle, x0, y0]);
	checkMeosError();
	return _r;
}

export function trgeometry_rotate_x(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('trgeometry_rotate_x_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function trgeometry_rotate_y(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('trgeometry_rotate_y_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function trgeometry_rotate_z(temp: Ptr, angle: number): Ptr {
	const _r = callPtr('trgeometry_rotate_z_w', [ptrArgType(), 'number'], [ptrArgVal(temp), angle]);
	checkMeosError();
	return _r;
}

export function trgeometry_translate(temp: Ptr, deltax: number, deltay: number, deltaz: number): Ptr {
	const _r = callPtr('trgeometry_translate_w', [ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(temp), deltax, deltay, deltaz]);
	checkMeosError();
	return _r;
}

export function trgeometry_as_tinstant(temp: Ptr): Ptr {
	const _r = callPtr('trgeometry_as_tinstant_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function trgeometry_as_tsequence(temp: Ptr, interp: number): Ptr {
	const _r = callPtr('trgeometry_as_tsequence_w', [ptrArgType(), 'number'], [ptrArgVal(temp), interp]);
	checkMeosError();
	return _r;
}

export function trgeometry_as_tsequenceset(temp: Ptr, interp: number): Ptr {
	const _r = callPtr('trgeometry_as_tsequenceset_w', [ptrArgType(), 'number'], [ptrArgVal(temp), interp]);
	checkMeosError();
	return _r;
}

export function trgeometry_at_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('trgeometry_at_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function trgeometry_minus_geom(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('trgeometry_minus_geom_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function trgeometry_at_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('trgeometry_at_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function trgeometry_minus_stbox(temp: Ptr, bbox: Ptr, border_inc: boolean): Ptr {
	const _r = callPtr('trgeometry_minus_stbox_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(bbox), border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function trgeometry_at_value(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('trgeometry_at_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function trgeometry_minus_value(temp: Ptr, pose: Ptr): Ptr {
	const _r = callPtr('trgeometry_minus_value_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(pose)]);
	checkMeosError();
	return _r;
}

export function tdistance_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdistance_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdistance_trgeometry_tpoint(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdistance_trgeometry_tpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tdistance_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdistance_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function nad_stbox_trgeometry(bbox: Ptr, temp: Ptr): number {
	const _r = call<number>('nad_stbox_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function nad_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('nad_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_trgeometry_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('nad_trgeometry_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_trgeometry_tpoint(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_trgeometry_tpoint_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nad_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('nad_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function nai_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('nai_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function nai_trgeometry_tpoint(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('nai_trgeometry_tpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function nai_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('nai_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function shortestline_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('shortestline_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function shortestline_trgeometry_tpoint(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('shortestline_trgeometry_tpoint_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function shortestline_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('shortestline_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tcontains_geo_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcontains_geo_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcontains_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcontains_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcontains_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tcontains_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tcovers_geo_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tcovers_geo_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tcovers_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tcovers_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tcovers_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tcovers_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_geo_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tdisjoint_geo_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tdisjoint_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tdisjoint_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tdisjoint_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tintersects_geo_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tintersects_geo_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tintersects_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tintersects_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tintersects_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('tintersects_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function ttouches_geo_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('ttouches_geo_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ttouches_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('ttouches_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function ttouches_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): Ptr {
	const _r = callPtr('ttouches_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function tdwithin_geo_trgeometry(gs: Ptr, temp: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_geo_trgeometry_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(gs), ptrArgVal(temp), dist]);
	checkMeosError();
	return _r;
}

export function tdwithin_trgeometry_geo(temp: Ptr, gs: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_trgeometry_geo_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist]);
	checkMeosError();
	return _r;
}

export function tdwithin_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr, dist: number): Ptr {
	const _r = callPtr('tdwithin_trgeometry_trgeometry_w', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist]);
	checkMeosError();
	return _r;
}

export function always_eq_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('always_eq_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_eq_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_ne_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('always_ne_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_ne_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('always_ne_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_stbox_trgeometry(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_overlaps_stbox_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_overlaps_trgeometry_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('always_overlaps_trgeometry_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('ever_eq_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_eq_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_ne_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('ever_ne_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_ne_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('ever_ne_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_stbox_trgeometry(bbox: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_overlaps_stbox_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(bbox), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_overlaps_trgeometry_stbox(temp: Ptr, bbox: Ptr): number | null {
	const _r = call<number>('ever_overlaps_trgeometry_stbox_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(bbox)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function teq_geo_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('teq_geo_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('teq_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function tne_geo_trgeometry(gs: Ptr, temp: Ptr): Ptr {
	const _r = callPtr('tne_geo_trgeometry_w', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_trgeometry_geo(temp: Ptr, gs: Ptr): Ptr {
	const _r = callPtr('tne_trgeometry_geo_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r;
}

export function econtains_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('econtains_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acontains_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acontains_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ecovers_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_geo_trgeometry(gs: Ptr, temp: Ptr): number | null {
	const _r = call<number>('acovers_geo_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(gs), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ecovers_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('ecovers_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function acovers_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('acovers_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('edisjoint_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('adisjoint_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('eintersects_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('aintersects_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function etouches_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('etouches_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function atouches_trgeometry_geo(temp: Ptr, gs: Ptr): number | null {
	const _r = call<number>('atouches_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(gs)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_trgeometry_geo(temp: Ptr, gs: Ptr, dist: number): number | null {
	const _r = call<number>('edwithin_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_trgeometry_geo(temp: Ptr, gs: Ptr, dist: number): number | null {
	const _r = call<number>('adwithin_trgeometry_geo_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp), ptrArgVal(gs), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edisjoint_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('edisjoint_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adisjoint_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('adisjoint_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function eintersects_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('eintersects_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function aintersects_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr): number | null {
	const _r = call<number>('aintersects_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function edwithin_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr, dist: number): number | null {
	const _r = call<number>('edwithin_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function adwithin_trgeometry_trgeometry(temp1: Ptr, temp2: Ptr, dist: number): number | null {
	const _r = call<number>('adwithin_trgeometry_trgeometry_w', 'number', [ptrArgType(), ptrArgType(), 'number'], [ptrArgVal(temp1), ptrArgVal(temp2), dist]);
	checkMeosError();
	return _r < 0 ? null : _r;
}


// === meos_s2cell.h ===

export function s2cell_as_hexwkb(cell: S2CellId, variant: number): string {
	return readString(_sizeOut => callPtr('s2cell_as_hexwkb_w', ['bigint', 'number', ptrArgType()], [cell, variant, ptrArgVal(_sizeOut)]));
}

export function s2cell_as_wkb(cell: S2CellId, variant: number, size_out: Ptr): Ptr {
	const _r = callPtr('s2cell_as_wkb_w', ['bigint', 'number', ptrArgType()], [cell, variant, ptrArgVal(size_out)]);
	checkMeosError();
	return _r;
}

export function s2cell_from_hexwkb(hexwkb: string): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_from_hexwkb_w', 'bigint', ['string'], [hexwkb]));
	checkMeosError();
	return _r;
}

export function s2cell_from_wkb(wkb: Ptr, size: bigint): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_from_wkb_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(wkb), size]));
	checkMeosError();
	return _r;
}

export function s2cell_in(str: string): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_in_w', 'bigint', ['string'], [str]));
	checkMeosError();
	return _r;
}

export function bigint_to_s2cell(i: bigint): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('bigint_to_s2cell_w', 'bigint', ['bigint'], [i]));
	checkMeosError();
	return _r;
}

export function s2cell_out(cell: S2CellId): string {
	return readString(_sizeOut => callPtr('s2cell_out_w', ['bigint', ptrArgType()], [cell, ptrArgVal(_sizeOut)]));
}

export function s2cell_eq(a: S2CellId, b: S2CellId): boolean {
	const _r = call<number>('s2cell_eq_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_ne(a: S2CellId, b: S2CellId): boolean {
	const _r = call<number>('s2cell_ne_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_lt(a: S2CellId, b: S2CellId): boolean {
	const _r = call<number>('s2cell_lt_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_le(a: S2CellId, b: S2CellId): boolean {
	const _r = call<number>('s2cell_le_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_gt(a: S2CellId, b: S2CellId): boolean {
	const _r = call<number>('s2cell_gt_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_ge(a: S2CellId, b: S2CellId): boolean {
	const _r = call<number>('s2cell_ge_w', 'number', ['bigint', 'bigint'], [a, b]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_cmp(a: S2CellId, b: S2CellId): number {
	const _r = call<number>('s2cell_cmp_w', 'number', ['bigint', 'bigint'], [a, b]);
	checkMeosError();
	return _r;
}

export function s2cell_hash(cell: S2CellId): number {
	const _r = (call<number>('s2cell_hash_w', 'number', ['bigint'], [cell])) >>> 0;
	checkMeosError();
	return _r;
}

export function s2cell_hash_extended(cell: S2CellId, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_hash_extended_w', 'bigint', ['bigint', 'bigint'], [cell, seed]));
	checkMeosError();
	return _r;
}

export function s2cell_is_valid_cell(cell: S2CellId): boolean {
	const _r = call<number>('s2cell_is_valid_cell_w', 'number', ['bigint'], [cell]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_token(cell: S2CellId): string {
	return readString(_sizeOut => callPtr('s2cell_cell_to_token_w', ['bigint', ptrArgType()], [cell, ptrArgVal(_sizeOut)]));
}

export function s2cell_token_to_cell(token: string): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_token_to_cell_w', 'bigint', ['string'], [token]));
	checkMeosError();
	return _r;
}

export function s2cell_get_resolution(cell: S2CellId): number {
	const _r = (call<number>('s2cell_get_resolution_w', 'number', ['bigint'], [cell])) >>> 0;
	checkMeosError();
	return _r;
}

export function s2cell_get_face(cell: S2CellId): number {
	const _r = (call<number>('s2cell_get_face_w', 'number', ['bigint'], [cell])) >>> 0;
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_parent(cell: S2CellId, resolution: number): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_cell_to_parent_w', 'bigint', ['bigint', 'number'], [cell, resolution]));
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_child(cell: S2CellId, resolution: number, position: number): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_cell_to_child_w', 'bigint', ['bigint', 'number', 'number'], [cell, resolution, position]));
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_children(cell: S2CellId, resolution: number, count: Ptr): Ptr {
	const _r = callPtr('s2cell_cell_to_children_w', ['bigint', 'number', ptrArgType()], [cell, resolution, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function s2cell_cell_contains(cell: S2CellId, other: S2CellId): boolean {
	const _r = call<number>('s2cell_cell_contains_w', 'number', ['bigint', 'bigint'], [cell, other]) !== 0;
	checkMeosError();
	return _r;
}

export function s2cell_common_ancestor_level(a: S2CellId, b: S2CellId): number {
	const _r = call<number>('s2cell_common_ancestor_level_w', 'number', ['bigint', 'bigint'], [a, b]);
	checkMeosError();
	return _r;
}

export function s2cell_range_min(cell: S2CellId): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_range_min_w', 'bigint', ['bigint'], [cell]));
	checkMeosError();
	return _r;
}

export function s2cell_range_max(cell: S2CellId): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_range_max_w', 'bigint', ['bigint'], [cell]));
	checkMeosError();
	return _r;
}

export function s2cell_edge_neighbors(cell: S2CellId, count: Ptr): Ptr {
	const _r = callPtr('s2cell_edge_neighbors_w', ['bigint', ptrArgType()], [cell, ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function s2cell_point_to_cell(longitude: number, latitude: number, resolution: number): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cell_point_to_cell_w', 'bigint', ['number', 'number', 'number'], [longitude, latitude, resolution]));
	checkMeosError();
	return _r;
}

export function s2cell_cell_area(cell: S2CellId): number {
	const _r = call<number>('s2cell_cell_area_w', 'number', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function s2cell_edge_length(cell: S2CellId, edge: number): number {
	const _r = call<number>('s2cell_edge_length_w', 'number', ['bigint', 'number'], [cell, edge]);
	checkMeosError();
	return _r;
}

export function geo_to_s2cell_cell(point: Ptr, resolution: number): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('geo_to_s2cell_cell_w', 'bigint', [ptrArgType(), 'number'], [ptrArgVal(point), resolution]));
	checkMeosError();
	return _r;
}

export function geo_to_s2cell_set(gs: Ptr, resolution: number): Ptr {
	const _r = callPtr('geo_to_s2cell_set_w', [ptrArgType(), 'number'], [ptrArgVal(gs), resolution]);
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_geogpoint(cell: S2CellId): Ptr {
	const _r = callPtr('s2cell_cell_to_geogpoint_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_geog(cell: S2CellId): Ptr {
	const _r = callPtr('s2cell_cell_to_geog_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_s2cellset_ts2cell(cells: Ptr, temp: Ptr): number | null {
	const _r = call<number>('ever_eq_s2cellset_ts2cell_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cells), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_s2cellset_ts2cell(cells: Ptr, temp: Ptr): number | null {
	const _r = call<number>('always_eq_s2cellset_ts2cell_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(cells), ptrArgVal(temp)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function ever_eq_ts2cell_s2cellset(temp: Ptr, cells: Ptr): number | null {
	const _r = call<number>('ever_eq_ts2cell_s2cellset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cells)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function always_eq_ts2cell_s2cellset(temp: Ptr, cells: Ptr): number | null {
	const _r = call<number>('always_eq_ts2cell_s2cellset_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(cells)]);
	checkMeosError();
	return _r < 0 ? null : _r;
}

export function s2cell_to_stbox(cell: S2CellId): Ptr {
	const _r = callPtr('s2cell_to_stbox_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function s2cell_timestamptz_to_stbox(cell: S2CellId, t: TimestampTz): Ptr {
	const _r = callPtr('s2cell_timestamptz_to_stbox_w', ['bigint', 'bigint'], [cell, t]);
	checkMeosError();
	return _r;
}

export function s2cell_tstzspan_to_stbox(cell: S2CellId, s: Ptr): Ptr {
	const _r = callPtr('s2cell_tstzspan_to_stbox_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function s2cell_edge_neighbors_set(cell: S2CellId): Ptr {
	const _r = callPtr('s2cell_edge_neighbors_set_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_children_set(cell: S2CellId, resolution: number): Ptr {
	const _r = callPtr('s2cell_cell_to_children_set_w', ['bigint', 'number'], [cell, resolution]);
	checkMeosError();
	return _r;
}

export function s2cellset_compact_cells(cells: Ptr): Ptr {
	const _r = callPtr('s2cellset_compact_cells_w', [ptrArgType()], [ptrArgVal(cells)]);
	checkMeosError();
	return _r;
}

export function s2cellset_uncompact_cells(cells: Ptr, resolution: number): Ptr {
	const _r = callPtr('s2cellset_uncompact_cells_w', [ptrArgType(), 'number'], [ptrArgVal(cells), resolution]);
	checkMeosError();
	return _r;
}

export function s2cell_cell_to_cover(cell: S2CellId, resolution: number): Ptr {
	const _r = callPtr('s2cell_cell_to_cover_w', ['bigint', 'number'], [cell, resolution]);
	checkMeosError();
	return _r;
}

export function s2cellset_cover_cells(cells: Ptr, resolution: number): Ptr {
	const _r = callPtr('s2cellset_cover_cells_w', [ptrArgType(), 'number'], [ptrArgVal(cells), resolution]);
	checkMeosError();
	return _r;
}

export function s2cellset_in(str: string): Ptr {
	const _r = callPtr('s2cellset_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function s2cellset_make(values: Ptr, count: number): Ptr {
	const _r = callPtr('s2cellset_make_w', [ptrArgType(), 'number'], [ptrArgVal(values), count]);
	checkMeosError();
	return _r;
}

export function s2cellset_end_value(s: Ptr): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cellset_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]));
	checkMeosError();
	return _r;
}

export function s2cellset_start_value(s: Ptr): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('s2cellset_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(s)]));
	checkMeosError();
	return _r;
}

export function s2cellset_value_n(s: Ptr, n: number): S2CellId | null {
	return readAnswer(_out => call<number>('s2cellset_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(s), n, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function s2cellset_values(s: Ptr, count: Ptr): Ptr {
	const _r = callPtr('s2cellset_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(s), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function contained_s2cell_set(cell: S2CellId, s: Ptr): boolean {
	const _r = call<number>('contained_s2cell_set_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]) !== 0;
	checkMeosError();
	return _r;
}

export function contains_set_s2cell(s: Ptr, cell: S2CellId): boolean {
	const _r = call<number>('contains_set_s2cell_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]) !== 0;
	checkMeosError();
	return _r;
}

export function intersection_s2cell_set(cell: S2CellId, s: Ptr): Ptr {
	const _r = callPtr('intersection_s2cell_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function intersection_set_s2cell(s: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('intersection_set_s2cell_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function minus_s2cell_set(cell: S2CellId, s: Ptr): Ptr {
	const _r = callPtr('minus_s2cell_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function minus_set_s2cell(s: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('minus_set_s2cell_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function union_s2cell_set(cell: S2CellId, s: Ptr): Ptr {
	const _r = callPtr('union_s2cell_set_w', ['bigint', ptrArgType()], [cell, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function union_set_s2cell(s: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('union_set_s2cell_w', [ptrArgType(), 'bigint'], [ptrArgVal(s), cell]);
	checkMeosError();
	return _r;
}

export function s2cell_union_transfn(state: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('s2cell_union_transfn_w', [ptrArgType(), 'bigint'], [ptrArgVal(state), cell]);
	checkMeosError();
	return _r;
}

export function ts2cell_in(str: string): Ptr {
	const _r = callPtr('ts2cell_in_w', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function ts2cell_from_mfjson(mfjson: string): Ptr {
	const _r = callPtr('ts2cell_from_mfjson_w', ['string'], [mfjson]);
	checkMeosError();
	return _r;
}

export function ts2cellinst_make(value: S2CellId, t: TimestampTz): Ptr {
	const _r = callPtr('ts2cellinst_make_w', ['bigint', 'bigint'], [value, t]);
	checkMeosError();
	return _r;
}

export function ts2cell_from_base_temp(value: S2CellId, temp: Ptr): Ptr {
	const _r = callPtr('ts2cell_from_base_temp_w', ['bigint', ptrArgType()], [value, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ts2cellseq_from_base_tstzset(value: S2CellId, s: Ptr): Ptr {
	const _r = callPtr('ts2cellseq_from_base_tstzset_w', ['bigint', ptrArgType()], [value, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function ts2cellseq_from_base_tstzspan(value: S2CellId, s: Ptr): Ptr {
	const _r = callPtr('ts2cellseq_from_base_tstzspan_w', ['bigint', ptrArgType()], [value, ptrArgVal(s)]);
	checkMeosError();
	return _r;
}

export function ts2cellseqset_from_base_tstzspanset(value: S2CellId, ss: Ptr): Ptr {
	const _r = callPtr('ts2cellseqset_from_base_tstzspanset_w', ['bigint', ptrArgType()], [value, ptrArgVal(ss)]);
	checkMeosError();
	return _r;
}

export function ts2cellseq_make(values: Ptr, times: Ptr, count: number, lower_inc: boolean, upper_inc: boolean): Ptr {
	const _r = callPtr('ts2cellseq_make_w', [ptrArgType(), ptrArgType(), 'number', 'number', 'number'], [ptrArgVal(values), ptrArgVal(times), count, lower_inc ? 1 : 0, upper_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function ts2cellseqset_make(sequences: Ptr, count: number): Ptr {
	const _r = callPtr('ts2cellseqset_make_w', [ptrArgType(), 'number'], [ptrArgVal(sequences), count]);
	checkMeosError();
	return _r;
}

export function ts2cell_start_value(temp: Ptr): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('ts2cell_start_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function ts2cell_end_value(temp: Ptr): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('ts2cell_end_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function ts2cell_value(temp: Ptr): S2CellId {
	const _r = BigInt.asUintN(64, call<bigint>('ts2cell_value_w', 'bigint', [ptrArgType()], [ptrArgVal(temp)]));
	checkMeosError();
	return _r;
}

export function ts2cell_value_n(temp: Ptr, n: number): S2CellId | null {
	return readAnswer(_out => call<number>('ts2cell_value_n_w', 'number', [ptrArgType(), 'number', ptrArgType()], [ptrArgVal(temp), n, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function ts2cell_values(temp: Ptr, count: Ptr): Ptr {
	const _r = callPtr('ts2cell_values_w', [ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function ts2cell_unnest(temp: Ptr, values: Ptr, count: Ptr): Ptr {
	const _r = callPtr('ts2cell_unnest_w', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(temp), ptrArgVal(values), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function ts2cell_value_at_timestamptz(temp: Ptr, t: TimestampTz, strict: boolean): S2CellId | null {
	return readAnswer(_out => call<number>('ts2cell_value_at_timestamptz_w', 'number', [ptrArgType(), 'bigint', 'number', ptrArgType()], [ptrArgVal(temp), t, strict ? 1 : 0, ptrArgVal(_out)]), _v => _v.getBigUint64(0, true));
}

export function s2cell_to_set(cell: S2CellId): Ptr {
	const _r = callPtr('s2cell_to_set_w', ['bigint'], [cell]);
	checkMeosError();
	return _r;
}

export function tbigint_to_ts2cell(temp: Ptr): Ptr {
	const _r = callPtr('tbigint_to_ts2cell_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ts2cell_to_tbigint(temp: Ptr): Ptr {
	const _r = callPtr('ts2cell_to_tbigint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ts2cell_to_tgeompoint(temp: Ptr): Ptr {
	const _r = callPtr('ts2cell_to_tgeompoint_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ts2cell_to_tgeometry(temp: Ptr): Ptr {
	const _r = callPtr('ts2cell_to_tgeometry_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_to_ts2cell(temp: Ptr, resolution: number, border_inc: boolean): Ptr {
	const _r = callPtr('tgeogpoint_to_ts2cell_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), resolution, border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeompoint_to_ts2cell(temp: Ptr, resolution: number, border_inc: boolean): Ptr {
	const _r = callPtr('tgeompoint_to_ts2cell_w', [ptrArgType(), 'number', 'number'], [ptrArgVal(temp), resolution, border_inc ? 1 : 0]);
	checkMeosError();
	return _r;
}

export function tgeogpoint_s2cell_split(temp: Ptr, resolution: number, border_inc: boolean, cells: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeogpoint_s2cell_split_w', [ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), resolution, border_inc ? 1 : 0, ptrArgVal(cells), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function tgeompoint_s2cell_split(temp: Ptr, resolution: number, border_inc: boolean, cells: Ptr, count: Ptr): Ptr {
	const _r = callPtr('tgeompoint_s2cell_split_w', [ptrArgType(), 'number', 'number', ptrArgType(), ptrArgType()], [ptrArgVal(temp), resolution, border_inc ? 1 : 0, ptrArgVal(cells), ptrArgVal(count)]);
	checkMeosError();
	return _r;
}

export function ts2cell_at_value(temp: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('ts2cell_at_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ts2cell_minus_value(temp: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('ts2cell_minus_value_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_s2cell_ts2cell(cell: S2CellId, temp: Ptr): number {
	const _r = call<number>('ever_eq_s2cell_ts2cell_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_eq_ts2cell_s2cell(temp: Ptr, cell: S2CellId): number {
	const _r = call<number>('ever_eq_ts2cell_s2cell_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_ne_s2cell_ts2cell(cell: S2CellId, temp: Ptr): number {
	const _r = call<number>('ever_ne_s2cell_ts2cell_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ever_ne_ts2cell_s2cell(temp: Ptr, cell: S2CellId): number {
	const _r = call<number>('ever_ne_ts2cell_s2cell_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function always_eq_s2cell_ts2cell(cell: S2CellId, temp: Ptr): number {
	const _r = call<number>('always_eq_s2cell_ts2cell_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_eq_ts2cell_s2cell(temp: Ptr, cell: S2CellId): number {
	const _r = call<number>('always_eq_ts2cell_s2cell_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function always_ne_s2cell_ts2cell(cell: S2CellId, temp: Ptr): number {
	const _r = call<number>('always_ne_s2cell_ts2cell_w', 'number', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function always_ne_ts2cell_s2cell(temp: Ptr, cell: S2CellId): number {
	const _r = call<number>('always_ne_ts2cell_s2cell_w', 'number', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ever_eq_ts2cell_ts2cell(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('ever_eq_ts2cell_ts2cell_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function ever_ne_ts2cell_ts2cell(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('ever_ne_ts2cell_ts2cell_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_eq_ts2cell_ts2cell(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('always_eq_ts2cell_ts2cell_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function always_ne_ts2cell_ts2cell(temp1: Ptr, temp2: Ptr): number {
	const _r = call<number>('always_ne_ts2cell_ts2cell_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(temp1), ptrArgVal(temp2)]);
	checkMeosError();
	return _r;
}

export function teq_s2cell_ts2cell(cell: S2CellId, temp: Ptr): Ptr {
	const _r = callPtr('teq_s2cell_ts2cell_w', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function teq_ts2cell_s2cell(temp: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('teq_ts2cell_s2cell_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function tne_s2cell_ts2cell(cell: S2CellId, temp: Ptr): Ptr {
	const _r = callPtr('tne_s2cell_ts2cell_w', ['bigint', ptrArgType()], [cell, ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function tne_ts2cell_s2cell(temp: Ptr, cell: S2CellId): Ptr {
	const _r = callPtr('tne_ts2cell_s2cell_w', [ptrArgType(), 'bigint'], [ptrArgVal(temp), cell]);
	checkMeosError();
	return _r;
}

export function ts2cell_cell_to_token(temp: Ptr): Ptr {
	const _r = callPtr('ts2cell_cell_to_token_w', [ptrArgType()], [ptrArgVal(temp)]);
	checkMeosError();
	return _r;
}

export function ts2cell_grid_distance(origin: Ptr, dest: Ptr): Ptr {
	const _r = callPtr('ts2cell_grid_distance_w', [ptrArgType(), ptrArgType()], [ptrArgVal(origin), ptrArgVal(dest)]);
	checkMeosError();
	return _r;
}


// === pg_bool.h ===

export function bool_eq(arg1: boolean, arg2: boolean): boolean {
	const _r = call<number>('bool_eq_w', 'number', ['number', 'number'], [arg1 ? 1 : 0, arg2 ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function bool_ge(arg1: boolean, arg2: boolean): boolean {
	const _r = call<number>('bool_ge_w', 'number', ['number', 'number'], [arg1 ? 1 : 0, arg2 ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function bool_gt(arg1: boolean, arg2: boolean): boolean {
	const _r = call<number>('bool_gt_w', 'number', ['number', 'number'], [arg1 ? 1 : 0, arg2 ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function bool_hash(arg: boolean): number {
	const _r = (call<number>('bool_hash_w', 'number', ['number'], [arg ? 1 : 0])) >>> 0;
	checkMeosError();
	return _r;
}

export function bool_hash_extended(arg: boolean, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('bool_hash_extended_w', 'bigint', ['number', 'bigint'], [arg ? 1 : 0, seed]));
	checkMeosError();
	return _r;
}

export function bool_le(arg1: boolean, arg2: boolean): boolean {
	const _r = call<number>('bool_le_w', 'number', ['number', 'number'], [arg1 ? 1 : 0, arg2 ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function bool_lt(arg1: boolean, arg2: boolean): boolean {
	const _r = call<number>('bool_lt_w', 'number', ['number', 'number'], [arg1 ? 1 : 0, arg2 ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function bool_ne(arg1: boolean, arg2: boolean): boolean {
	const _r = call<number>('bool_ne_w', 'number', ['number', 'number'], [arg1 ? 1 : 0, arg2 ? 1 : 0]) !== 0;
	checkMeosError();
	return _r;
}

export function bool_to_text(b: boolean): string {
	const _p = callPtr('bool_to_text_w', ['number'], [b ? 1 : 0]);
	checkMeosError();
	return takeString(_p) ?? '';
}


// === pg_date.h ===

export function add_date_int(date: DateADT, days: number): DateADT {
	const _r = call<DateADT>('add_date_int_w', 'number', ['number', 'number'], [date, days]);
	checkMeosError();
	return _r;
}

export function add_date_interval(date: DateADT, interv: Ptr): bigint {
	const _r = call<bigint>('add_date_interval_w', 'bigint', ['number', ptrArgType()], [date, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function cmp_date_timestamp(date: DateADT, ts: bigint): number {
	const _r = call<number>('cmp_date_timestamp_w', 'number', ['number', 'bigint'], [date, ts]);
	checkMeosError();
	return _r;
}

export function cmp_date_date(date1: DateADT, date2: DateADT): number {
	const _r = call<number>('cmp_date_date_w', 'number', ['number', 'number'], [date1, date2]);
	checkMeosError();
	return _r;
}

export function cmp_date_timestamptz(date: DateADT, tstz: TimestampTz): number {
	const _r = call<number>('cmp_date_timestamptz_w', 'number', ['number', 'bigint'], [date, tstz]);
	checkMeosError();
	return _r;
}

export function cmp_timestamp_date(ts: bigint, date: DateADT): number {
	const _r = call<number>('cmp_timestamp_date_w', 'number', ['bigint', 'number'], [ts, date]);
	checkMeosError();
	return _r;
}

export function cmp_timestamptz_date(tstz: TimestampTz, date: DateADT): number {
	const _r = call<number>('cmp_timestamptz_date_w', 'number', ['bigint', 'number'], [tstz, date]);
	checkMeosError();
	return _r;
}

export function date_hash(date: DateADT): number {
	const _r = (call<number>('date_hash_w', 'number', ['number'], [date])) >>> 0;
	checkMeosError();
	return _r;
}

export function date_hash_extended(date: DateADT, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('date_hash_extended_w', 'bigint', ['number', 'bigint'], [date, seed]));
	checkMeosError();
	return _r;
}

export function date_is_finite(date: DateADT): boolean {
	const _r = call<number>('date_is_finite_w', 'number', ['number'], [date]) !== 0;
	checkMeosError();
	return _r;
}

export function date_larger(date1: DateADT, date2: DateADT): DateADT {
	const _r = call<DateADT>('date_larger_w', 'number', ['number', 'number'], [date1, date2]);
	checkMeosError();
	return _r;
}

export function date_make(year: number, mon: number, mday: number): DateADT {
	const _r = call<DateADT>('date_make_w', 'number', ['number', 'number', 'number'], [year, mon, mday]);
	checkMeosError();
	return _r;
}

export function date_smaller(date1: DateADT, date2: DateADT): DateADT {
	const _r = call<DateADT>('date_smaller_w', 'number', ['number', 'number'], [date1, date2]);
	checkMeosError();
	return _r;
}

export function date_time_to_timestamp(date: DateADT, time: bigint): bigint {
	const _r = call<bigint>('date_time_to_timestamp_w', 'bigint', ['number', 'bigint'], [date, time]);
	checkMeosError();
	return _r;
}

export function date_to_timestamp(date: DateADT): bigint {
	const _r = call<bigint>('date_to_timestamp_w', 'bigint', ['number'], [date]);
	checkMeosError();
	return _r;
}

export function date_to_timestamptz(date: DateADT): TimestampTz {
	const _r = call<bigint>('date_to_timestamptz_w', 'bigint', ['number'], [date]);
	checkMeosError();
	return _r;
}

export function eq_date_date(date1: DateADT, date2: DateADT): boolean {
	const _r = call<number>('eq_date_date_w', 'number', ['number', 'number'], [date1, date2]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_date_timestamp(date: DateADT, ts: bigint): boolean {
	const _r = call<number>('eq_date_timestamp_w', 'number', ['number', 'bigint'], [date, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_date_timestamptz(date: DateADT, tstz: TimestampTz): boolean {
	const _r = call<number>('eq_date_timestamptz_w', 'number', ['number', 'bigint'], [date, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_timestamp_date(ts: bigint, date: DateADT): boolean {
	const _r = call<number>('eq_timestamp_date_w', 'number', ['bigint', 'number'], [ts, date]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_timestamptz_date(tstz: TimestampTz, date: DateADT): boolean {
	const _r = call<number>('eq_timestamptz_date_w', 'number', ['bigint', 'number'], [tstz, date]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_date_date(date1: DateADT, date2: DateADT): boolean {
	const _r = call<number>('ge_date_date_w', 'number', ['number', 'number'], [date1, date2]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_date_timestamp(date: DateADT, ts: bigint): boolean {
	const _r = call<number>('ge_date_timestamp_w', 'number', ['number', 'bigint'], [date, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_date_timestamptz(date: DateADT, tstz: TimestampTz): boolean {
	const _r = call<number>('ge_date_timestamptz_w', 'number', ['number', 'bigint'], [date, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_timestamp_date(ts: bigint, date: DateADT): boolean {
	const _r = call<number>('ge_timestamp_date_w', 'number', ['bigint', 'number'], [ts, date]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_timestamptz_date(tstz: TimestampTz, date: DateADT): boolean {
	const _r = call<number>('ge_timestamptz_date_w', 'number', ['bigint', 'number'], [tstz, date]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_date_date(date1: DateADT, date2: DateADT): boolean {
	const _r = call<number>('gt_date_date_w', 'number', ['number', 'number'], [date1, date2]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_date_timestamp(date: DateADT, ts: bigint): boolean {
	const _r = call<number>('gt_date_timestamp_w', 'number', ['number', 'bigint'], [date, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_date_timestamptz(date: DateADT, tstz: TimestampTz): boolean {
	const _r = call<number>('gt_date_timestamptz_w', 'number', ['number', 'bigint'], [date, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_timestamp_date(ts: bigint, date: DateADT): boolean {
	const _r = call<number>('gt_timestamp_date_w', 'number', ['bigint', 'number'], [ts, date]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_timestamptz_date(tstz: TimestampTz, date: DateADT): boolean {
	const _r = call<number>('gt_timestamptz_date_w', 'number', ['bigint', 'number'], [tstz, date]) !== 0;
	checkMeosError();
	return _r;
}

export function le_date_date(date1: DateADT, date2: DateADT): boolean {
	const _r = call<number>('le_date_date_w', 'number', ['number', 'number'], [date1, date2]) !== 0;
	checkMeosError();
	return _r;
}

export function le_date_timestamp(date: DateADT, ts: bigint): boolean {
	const _r = call<number>('le_date_timestamp_w', 'number', ['number', 'bigint'], [date, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function le_date_timestamptz(date: DateADT, tstz: TimestampTz): boolean {
	const _r = call<number>('le_date_timestamptz_w', 'number', ['number', 'bigint'], [date, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function le_timestamp_date(ts: bigint, date: DateADT): boolean {
	const _r = call<number>('le_timestamp_date_w', 'number', ['bigint', 'number'], [ts, date]) !== 0;
	checkMeosError();
	return _r;
}

export function le_timestamptz_date(tstz: TimestampTz, date: DateADT): boolean {
	const _r = call<number>('le_timestamptz_date_w', 'number', ['bigint', 'number'], [tstz, date]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_date_date(date1: DateADT, date2: DateADT): boolean {
	const _r = call<number>('lt_date_date_w', 'number', ['number', 'number'], [date1, date2]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_date_timestamp(date: DateADT, ts: bigint): boolean {
	const _r = call<number>('lt_date_timestamp_w', 'number', ['number', 'bigint'], [date, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_date_timestamptz(date: DateADT, tstz: TimestampTz): boolean {
	const _r = call<number>('lt_date_timestamptz_w', 'number', ['number', 'bigint'], [date, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_timestamp_date(ts: bigint, date: DateADT): boolean {
	const _r = call<number>('lt_timestamp_date_w', 'number', ['bigint', 'number'], [ts, date]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_timestamptz_date(tstz: TimestampTz, date: DateADT): boolean {
	const _r = call<number>('lt_timestamptz_date_w', 'number', ['bigint', 'number'], [tstz, date]) !== 0;
	checkMeosError();
	return _r;
}

export function minus_date_date(date1: DateADT, date2: DateADT): number {
	const _r = call<number>('minus_date_date_w', 'number', ['number', 'number'], [date1, date2]);
	checkMeosError();
	return _r;
}

export function minus_date_int(date: DateADT, days: number): DateADT {
	const _r = call<DateADT>('minus_date_int_w', 'number', ['number', 'number'], [date, days]);
	checkMeosError();
	return _r;
}

export function minus_date_interval(date: DateADT, span: Ptr): bigint {
	const _r = call<bigint>('minus_date_interval_w', 'bigint', ['number', ptrArgType()], [date, ptrArgVal(span)]);
	checkMeosError();
	return _r;
}

export function ne_date_date(date1: DateADT, date2: DateADT): boolean {
	const _r = call<number>('ne_date_date_w', 'number', ['number', 'number'], [date1, date2]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_date_timestamp(date: DateADT, ts: bigint): boolean {
	const _r = call<number>('ne_date_timestamp_w', 'number', ['number', 'bigint'], [date, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_date_timestamptz(date: DateADT, tstz: TimestampTz): boolean {
	const _r = call<number>('ne_date_timestamptz_w', 'number', ['number', 'bigint'], [date, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_timestamp_date(ts: bigint, date: DateADT): boolean {
	const _r = call<number>('ne_timestamp_date_w', 'number', ['bigint', 'number'], [ts, date]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_timestamptz_date(tstz: TimestampTz, date: DateADT): boolean {
	const _r = call<number>('ne_timestamptz_date_w', 'number', ['bigint', 'number'], [tstz, date]) !== 0;
	checkMeosError();
	return _r;
}

export function timestamp_to_date(ts: bigint): DateADT {
	const _r = call<DateADT>('timestamp_to_date_w', 'number', ['bigint'], [ts]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_date(tstz: TimestampTz): DateADT {
	const _r = call<DateADT>('timestamptz_to_date_w', 'number', ['bigint'], [tstz]);
	checkMeosError();
	return _r;
}


// === pg_float.h ===

export function add_float8_float8(num1: number, num2: number): number {
	const _r = call<number>('add_float8_float8_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function div_float8_float8(num1: number, num2: number): number {
	const _r = call<number>('div_float8_float8_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function eq_float8_float8(num1: number, num2: number): boolean {
	const _r = call<number>('eq_float8_float8_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function float8_abs(num: number): number {
	const _r = call<number>('float8_abs_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_ceil(num: number): number {
	const _r = call<number>('float8_ceil_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_cmp(num1: number, num2: number): number {
	const _r = call<number>('float8_cmp_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function float8_cos(num: number): number {
	const _r = call<number>('float8_cos_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_degrees(num: number): number {
	const _r = call<number>('float8_degrees_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_exp(num: number): number {
	const _r = call<number>('float8_exp_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_floor(num: number): number {
	const _r = call<number>('float8_floor_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_hash(num: number): number {
	const _r = (call<number>('float8_hash_w', 'number', ['number'], [num])) >>> 0;
	checkMeosError();
	return _r;
}

export function float8_hash_extended(num: number, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('float8_hash_extended_w', 'bigint', ['number', 'bigint'], [num, seed]));
	checkMeosError();
	return _r;
}

export function float8_in(str: string): number {
	const _r = call<number>('float8_in_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function float8_ln(num: number): number {
	const _r = call<number>('float8_ln_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_log10(num: number): number {
	const _r = call<number>('float8_log10_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_radians(num: number): number {
	const _r = call<number>('float8_radians_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_sin(num: number): number {
	const _r = call<number>('float8_sin_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function float8_tan(num: number): number {
	const _r = call<number>('float8_tan_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function ge_float8_float8(num1: number, num2: number): boolean {
	const _r = call<number>('ge_float8_float8_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_float8_float8(num1: number, num2: number): boolean {
	const _r = call<number>('gt_float8_float8_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function le_float8_float8(num1: number, num2: number): boolean {
	const _r = call<number>('le_float8_float8_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_float8_float8(num1: number, num2: number): boolean {
	const _r = call<number>('lt_float8_float8_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function minus_float8_float8(num1: number, num2: number): number {
	const _r = call<number>('minus_float8_float8_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function mul_float8_float8(num1: number, num2: number): number {
	const _r = call<number>('mul_float8_float8_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function ne_float8_float8(num1: number, num2: number): boolean {
	const _r = call<number>('ne_float8_float8_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}


// === pg_int.h ===

export function add_int32_int32(num1: number, num2: number): number {
	const _r = call<number>('add_int32_int32_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function add_int64_int64(num1: bigint, num2: bigint): bigint {
	const _r = call<bigint>('add_int64_int64_w', 'bigint', ['bigint', 'bigint'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function div_int32_int32(num1: number, num2: number): number {
	const _r = call<number>('div_int32_int32_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function div_int64_int64(num1: bigint, num2: bigint): bigint {
	const _r = call<bigint>('div_int64_int64_w', 'bigint', ['bigint', 'bigint'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function eq_int32_int32(num1: number, num2: number): boolean {
	const _r = call<number>('eq_int32_int32_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_int32_int64(num1: number, num2: bigint): boolean {
	const _r = call<number>('eq_int32_int64_w', 'number', ['number', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_int64_int32(num1: bigint, num2: number): boolean {
	const _r = call<number>('eq_int64_int32_w', 'number', ['bigint', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_int64_int64(num1: bigint, num2: bigint): boolean {
	const _r = call<number>('eq_int64_int64_w', 'number', ['bigint', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_int32_int32(num1: number, num2: number): boolean {
	const _r = call<number>('ge_int32_int32_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_int32_int64(num1: number, num2: bigint): boolean {
	const _r = call<number>('ge_int32_int64_w', 'number', ['number', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_int64_int32(num1: bigint, num2: number): boolean {
	const _r = call<number>('ge_int64_int32_w', 'number', ['bigint', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_int64_int64(num1: bigint, num2: bigint): boolean {
	const _r = call<number>('ge_int64_int64_w', 'number', ['bigint', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_int32_int32(num1: number, num2: number): boolean {
	const _r = call<number>('gt_int32_int32_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_int32_int64(num1: number, num2: bigint): boolean {
	const _r = call<number>('gt_int32_int64_w', 'number', ['number', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_int64_int32(num1: bigint, num2: number): boolean {
	const _r = call<number>('gt_int64_int32_w', 'number', ['bigint', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_int64_int64(num1: bigint, num2: bigint): boolean {
	const _r = call<number>('gt_int64_int64_w', 'number', ['bigint', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function int32_abs(num: number): number {
	const _r = call<number>('int32_abs_w', 'number', ['number'], [num]);
	checkMeosError();
	return _r;
}

export function int32_cmp(l: number, r: number): number {
	const _r = call<number>('int32_cmp_w', 'number', ['number', 'number'], [l, r]);
	checkMeosError();
	return _r;
}

export function int32_hash(val: number): number {
	const _r = (call<number>('int32_hash_w', 'number', ['number'], [val])) >>> 0;
	checkMeosError();
	return _r;
}

export function int32_hash_extended(val: number, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('int32_hash_extended_w', 'bigint', ['number', 'bigint'], [val, seed]));
	checkMeosError();
	return _r;
}

export function int32_in(str: string): number {
	const _r = call<number>('int32_in_w', 'number', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function int32_out(num: number): string {
	return readString(_sizeOut => callPtr('int32_out_w', ['number', ptrArgType()], [num, ptrArgVal(_sizeOut)]));
}

export function int64_abs(num: bigint): bigint {
	const _r = call<bigint>('int64_abs_w', 'bigint', ['bigint'], [num]);
	checkMeosError();
	return _r;
}

export function int64_cmp(l: bigint, r: bigint): number {
	const _r = call<number>('int64_cmp_w', 'number', ['bigint', 'bigint'], [l, r]);
	checkMeosError();
	return _r;
}

export function int64_hash(num: bigint): number {
	const _r = (call<number>('int64_hash_w', 'number', ['bigint'], [num])) >>> 0;
	checkMeosError();
	return _r;
}

export function int64_hash_extended(num: bigint, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('int64_hash_extended_w', 'bigint', ['bigint', 'bigint'], [num, seed]));
	checkMeosError();
	return _r;
}

export function int64_in(str: string): bigint {
	const _r = call<bigint>('int64_in_w', 'bigint', ['string'], [str]);
	checkMeosError();
	return _r;
}

export function int64_out(num: bigint): string {
	return readString(_sizeOut => callPtr('int64_out_w', ['bigint', ptrArgType()], [num, ptrArgVal(_sizeOut)]));
}

export function le_int32_int32(num1: number, num2: number): boolean {
	const _r = call<number>('le_int32_int32_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function le_int32_int64(num1: number, num2: bigint): boolean {
	const _r = call<number>('le_int32_int64_w', 'number', ['number', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function le_int64_int32(num1: bigint, num2: number): boolean {
	const _r = call<number>('le_int64_int32_w', 'number', ['bigint', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function le_int64_int64(num1: bigint, num2: bigint): boolean {
	const _r = call<number>('le_int64_int64_w', 'number', ['bigint', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_int32_int32(num1: number, num2: number): boolean {
	const _r = call<number>('lt_int32_int32_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_int32_int64(num1: number, num2: bigint): boolean {
	const _r = call<number>('lt_int32_int64_w', 'number', ['number', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_int64_int32(num1: bigint, num2: number): boolean {
	const _r = call<number>('lt_int64_int32_w', 'number', ['bigint', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_int64_int64(num1: bigint, num2: bigint): boolean {
	const _r = call<number>('lt_int64_int64_w', 'number', ['bigint', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function minus_int32_int32(num1: number, num2: number): number {
	const _r = call<number>('minus_int32_int32_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function minus_int64_int64(num1: bigint, num2: bigint): bigint {
	const _r = call<bigint>('minus_int64_int64_w', 'bigint', ['bigint', 'bigint'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function mul_int32_int32(num1: number, num2: number): number {
	const _r = call<number>('mul_int32_int32_w', 'number', ['number', 'number'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function mul_int64_int64(num1: bigint, num2: bigint): bigint {
	const _r = call<bigint>('mul_int64_int64_w', 'bigint', ['bigint', 'bigint'], [num1, num2]);
	checkMeosError();
	return _r;
}

export function ne_int32_int32(num1: number, num2: number): boolean {
	const _r = call<number>('ne_int32_int32_w', 'number', ['number', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_int32_int64(num1: number, num2: bigint): boolean {
	const _r = call<number>('ne_int32_int64_w', 'number', ['number', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_int64_int32(num1: bigint, num2: number): boolean {
	const _r = call<number>('ne_int64_int32_w', 'number', ['bigint', 'number'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_int64_int64(num1: bigint, num2: bigint): boolean {
	const _r = call<number>('ne_int64_int64_w', 'number', ['bigint', 'bigint'], [num1, num2]) !== 0;
	checkMeosError();
	return _r;
}


// === pg_interval.h ===

export function add_interval_interval(interv1: Ptr, interv2: Ptr): Ptr {
	const _r = callPtr('add_interval_interval_w', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]);
	checkMeosError();
	return _r;
}

export function div_interval_float8(interv: Ptr, factor: number): Ptr {
	const _r = callPtr('div_interval_float8_w', [ptrArgType(), 'number'], [ptrArgVal(interv), factor]);
	checkMeosError();
	return _r;
}

export function interval_copy(interv: Ptr): Ptr {
	const _r = callPtr('interval_copy_w', [ptrArgType()], [ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function interval_eq(interv1: Ptr, interv2: Ptr): boolean {
	const _r = call<number>('interval_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]) !== 0;
	checkMeosError();
	return _r;
}

export function interval_ge(interv1: Ptr, interv2: Ptr): boolean {
	const _r = call<number>('interval_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]) !== 0;
	checkMeosError();
	return _r;
}

export function interval_gt(interv1: Ptr, interv2: Ptr): boolean {
	const _r = call<number>('interval_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]) !== 0;
	checkMeosError();
	return _r;
}

export function interval_hash(interv: Ptr): number {
	const _r = (call<number>('interval_hash_w', 'number', [ptrArgType()], [ptrArgVal(interv)])) >>> 0;
	checkMeosError();
	return _r;
}

export function interval_hash_extended(interv: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('interval_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(interv), seed]));
	checkMeosError();
	return _r;
}

export function interval_is_finite(interv: Ptr): boolean {
	const _r = call<number>('interval_is_finite_w', 'number', [ptrArgType()], [ptrArgVal(interv)]) !== 0;
	checkMeosError();
	return _r;
}

export function interval_justify_days(interv: Ptr): Ptr {
	const _r = callPtr('interval_justify_days_w', [ptrArgType()], [ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function interval_justify_hours(interv: Ptr): Ptr {
	const _r = callPtr('interval_justify_hours_w', [ptrArgType()], [ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function interval_justify_interval(interv: Ptr): Ptr {
	const _r = callPtr('interval_justify_interval_w', [ptrArgType()], [ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function interval_larger(interv1: Ptr, interv2: Ptr): Ptr {
	const _r = callPtr('interval_larger_w', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]);
	checkMeosError();
	return _r;
}

export function interval_le(interv1: Ptr, interv2: Ptr): boolean {
	const _r = call<number>('interval_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]) !== 0;
	checkMeosError();
	return _r;
}

export function interval_lt(interv1: Ptr, interv2: Ptr): boolean {
	const _r = call<number>('interval_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]) !== 0;
	checkMeosError();
	return _r;
}

export function interval_make(years: number, months: number, weeks: number, days: number, hours: number, mins: number, secs: number): Ptr {
	const _r = callPtr('interval_make_w', ['number', 'number', 'number', 'number', 'number', 'number', 'number'], [years, months, weeks, days, hours, mins, secs]);
	checkMeosError();
	return _r;
}

export function interval_ne(interv1: Ptr, interv2: Ptr): boolean {
	const _r = call<number>('interval_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]) !== 0;
	checkMeosError();
	return _r;
}

export function interval_negate(interv: Ptr): Ptr {
	const _r = callPtr('interval_negate_w', [ptrArgType()], [ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function interval_part(interv: Ptr, units: string): number {
	const _r = call<number>('interval_part_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(interv), units]);
	checkMeosError();
	return _r;
}

export function interval_scale(interv: Ptr, typmod: number): Ptr {
	const _r = callPtr('interval_scale_w', [ptrArgType(), 'number'], [ptrArgVal(interv), typmod]);
	checkMeosError();
	return _r;
}

export function interval_smaller(interv1: Ptr, interv2: Ptr): Ptr {
	const _r = callPtr('interval_smaller_w', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]);
	checkMeosError();
	return _r;
}

export function interval_trunc(interv: Ptr, units: string): Ptr {
	const _r = callPtr('interval_trunc_w', [ptrArgType(), 'string'], [ptrArgVal(interv), units]);
	checkMeosError();
	return _r;
}

export function minus_interval_interval(interv1: Ptr, interv2: Ptr): Ptr {
	const _r = callPtr('minus_interval_interval_w', [ptrArgType(), ptrArgType()], [ptrArgVal(interv1), ptrArgVal(interv2)]);
	checkMeosError();
	return _r;
}

export function mul_float8_interval(factor: number, interv: Ptr): Ptr {
	const _r = callPtr('mul_float8_interval_w', ['number', ptrArgType()], [factor, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function mul_interval_float8(interv: Ptr, factor: number): Ptr {
	const _r = callPtr('mul_interval_float8_w', [ptrArgType(), 'number'], [ptrArgVal(interv), factor]);
	checkMeosError();
	return _r;
}


// === pg_text.h ===

export function text_eq(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_eq_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_ge(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_ge_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_gt(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_gt_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_hash(txt: string, collid: number): number {
	const _r = (call<number>('text_hash_w', 'number', ['string', 'number'], [txt, collid])) >>> 0;
	checkMeosError();
	return _r;
}

export function text_hash_extended(txt: string, seed: bigint, collid: number): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('text_hash_extended_w', 'bigint', ['string', 'bigint', 'number'], [txt, seed, collid]));
	checkMeosError();
	return _r;
}

export function text_le(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_le_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_lt(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_lt_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_ne(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_ne_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_pattern_ge(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_pattern_ge_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_pattern_gt(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_pattern_gt_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_pattern_le(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_pattern_le_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}

export function text_pattern_lt(txt1: string, txt2: string): boolean {
	const _r = call<number>('text_pattern_lt_w', 'number', ['string', 'string'], [txt1, txt2]) !== 0;
	checkMeosError();
	return _r;
}


// === pg_time.h ===

export function date_timetz_to_timestamptz(date: DateADT, timetz: Ptr): TimestampTz {
	const _r = call<bigint>('date_timetz_to_timestamptz_w', 'bigint', ['number', ptrArgType()], [date, ptrArgVal(timetz)]);
	checkMeosError();
	return _r;
}

export function interval_to_time(interv: Ptr): bigint {
	const _r = call<bigint>('interval_to_time_w', 'bigint', [ptrArgType()], [ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function minus_time_interval(time: bigint, interv: Ptr): bigint {
	const _r = call<bigint>('minus_time_interval_w', 'bigint', ['bigint', ptrArgType()], [time, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function minus_time_time(time1: bigint, time2: bigint): Ptr {
	const _r = callPtr('minus_time_time_w', ['bigint', 'bigint'], [time1, time2]);
	checkMeosError();
	return _r;
}

export function minus_timetz_interval(timetz: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('minus_timetz_interval_w', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function plus_time_interval(time: bigint, interv: Ptr): bigint {
	const _r = call<bigint>('plus_time_interval_w', 'bigint', ['bigint', ptrArgType()], [time, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function plus_timetz_interval(timetz: Ptr, interv: Ptr): Ptr {
	const _r = callPtr('plus_timetz_interval_w', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz), ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function time_cmp(time1: bigint, time2: bigint): number {
	const _r = call<number>('time_cmp_w', 'number', ['bigint', 'bigint'], [time1, time2]);
	checkMeosError();
	return _r;
}

export function time_eq(time1: bigint, time2: bigint): boolean {
	const _r = call<number>('time_eq_w', 'number', ['bigint', 'bigint'], [time1, time2]) !== 0;
	checkMeosError();
	return _r;
}

export function time_from_parts(us: bigint): bigint {
	const _r = call<bigint>('time_from_parts_w', 'bigint', ['bigint'], [us]);
	checkMeosError();
	return _r;
}

export function time_ge(time1: bigint, time2: bigint): boolean {
	const _r = call<number>('time_ge_w', 'number', ['bigint', 'bigint'], [time1, time2]) !== 0;
	checkMeosError();
	return _r;
}

export function time_gt(time1: bigint, time2: bigint): boolean {
	const _r = call<number>('time_gt_w', 'number', ['bigint', 'bigint'], [time1, time2]) !== 0;
	checkMeosError();
	return _r;
}

export function time_hash(time: bigint): number {
	const _r = (call<number>('time_hash_w', 'number', ['bigint'], [time])) >>> 0;
	checkMeosError();
	return _r;
}

export function time_hash_extended(time: bigint, seed: number): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('time_hash_extended_w', 'bigint', ['bigint', 'number'], [time, seed]));
	checkMeosError();
	return _r;
}

export function time_larger(time1: bigint, time2: bigint): bigint {
	const _r = call<bigint>('time_larger_w', 'bigint', ['bigint', 'bigint'], [time1, time2]);
	checkMeosError();
	return _r;
}

export function time_le(time1: bigint, time2: bigint): boolean {
	const _r = call<number>('time_le_w', 'number', ['bigint', 'bigint'], [time1, time2]) !== 0;
	checkMeosError();
	return _r;
}

export function time_lt(time1: bigint, time2: bigint): boolean {
	const _r = call<number>('time_lt_w', 'number', ['bigint', 'bigint'], [time1, time2]) !== 0;
	checkMeosError();
	return _r;
}

export function time_make(tm_hour: number, tm_min: number, sec: number): bigint {
	const _r = call<bigint>('time_make_w', 'bigint', ['number', 'number', 'number'], [tm_hour, tm_min, sec]);
	checkMeosError();
	return _r;
}

export function time_ne(time1: bigint, time2: bigint): boolean {
	const _r = call<number>('time_ne_w', 'number', ['bigint', 'bigint'], [time1, time2]) !== 0;
	checkMeosError();
	return _r;
}

export function time_overlaps(ts1: bigint, te1: bigint, ts2: bigint, te2: bigint): boolean {
	const _r = call<number>('time_overlaps_w', 'number', ['bigint', 'bigint', 'bigint', 'bigint'], [ts1, te1, ts2, te2]) !== 0;
	checkMeosError();
	return _r;
}

export function time_part(time: bigint, units: string): number {
	const _r = call<number>('time_part_w', 'number', ['bigint', 'string'], [time, units]);
	checkMeosError();
	return _r;
}

export function time_scale(date: bigint, typmod: number): bigint {
	const _r = call<bigint>('time_scale_w', 'bigint', ['bigint', 'number'], [date, typmod]);
	checkMeosError();
	return _r;
}

export function time_smaller(time1: bigint, time2: bigint): bigint {
	const _r = call<bigint>('time_smaller_w', 'bigint', ['bigint', 'bigint'], [time1, time2]);
	checkMeosError();
	return _r;
}

export function time_to_interval(time: bigint): Ptr {
	const _r = callPtr('time_to_interval_w', ['bigint'], [time]);
	checkMeosError();
	return _r;
}

export function time_to_parts(time: bigint, us: Ptr): boolean {
	const _r = call<number>('time_to_parts_w', 'number', ['bigint', ptrArgType()], [time, ptrArgVal(us)]) !== 0;
	checkMeosError();
	return _r;
}

export function time_to_timetz(time: bigint): Ptr {
	const _r = callPtr('time_to_timetz_w', ['bigint'], [time]);
	checkMeosError();
	return _r;
}

export function timestamp_to_time(ts: bigint): bigint {
	const _r = call<bigint>('timestamp_to_time_w', 'bigint', ['bigint'], [ts]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_time(tztz: TimestampTz): bigint {
	const _r = call<bigint>('timestamptz_to_time_w', 'bigint', ['bigint'], [tztz]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_timetz(tztz: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_to_timetz_w', ['bigint'], [tztz]);
	checkMeosError();
	return _r;
}

export function timetz_at_local(timetz: Ptr): Ptr {
	const _r = callPtr('timetz_at_local_w', [ptrArgType()], [ptrArgVal(timetz)]);
	checkMeosError();
	return _r;
}

export function timetz_cmp(timetz1: Ptr, timetz2: Ptr): number {
	const _r = call<number>('timetz_cmp_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]);
	checkMeosError();
	return _r;
}

export function timetz_eq(timetz1: Ptr, timetz2: Ptr): boolean {
	const _r = call<number>('timetz_eq_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_ge(timetz1: Ptr, timetz2: Ptr): boolean {
	const _r = call<number>('timetz_ge_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_gt(timetz1: Ptr, timetz2: Ptr): boolean {
	const _r = call<number>('timetz_gt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_hash(timetz: Ptr): number {
	const _r = (call<number>('timetz_hash_w', 'number', [ptrArgType()], [ptrArgVal(timetz)])) >>> 0;
	checkMeosError();
	return _r;
}

export function timetz_hash_extended(timetz: Ptr, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('timetz_hash_extended_w', 'bigint', [ptrArgType(), 'bigint'], [ptrArgVal(timetz), seed]));
	checkMeosError();
	return _r;
}

export function timetz_in(str: string, typmod: number): Ptr {
	const _r = callPtr('timetz_in_w', ['string', 'number'], [str, typmod]);
	checkMeosError();
	return _r;
}

export function timetz_izone(timetz: Ptr, zone: Ptr): Ptr {
	const _r = callPtr('timetz_izone_w', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz), ptrArgVal(zone)]);
	checkMeosError();
	return _r;
}

export function timetz_larger(timetz1: Ptr, timetz2: Ptr): Ptr {
	const _r = callPtr('timetz_larger_w', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]);
	checkMeosError();
	return _r;
}

export function timetz_le(timetz1: Ptr, timetz2: Ptr): boolean {
	const _r = call<number>('timetz_le_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_lt(timetz1: Ptr, timetz2: Ptr): boolean {
	const _r = call<number>('timetz_lt_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_ne(timetz1: Ptr, timetz2: Ptr): boolean {
	const _r = call<number>('timetz_ne_w', 'number', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_copy(timetz: Ptr): Ptr {
	const _r = callPtr('timetz_copy_w', [ptrArgType()], [ptrArgVal(timetz)]);
	checkMeosError();
	return _r;
}

export function timetz_from_parts(us: bigint, offset: number): Ptr {
	const _r = callPtr('timetz_from_parts_w', ['bigint', 'number'], [us, offset]);
	checkMeosError();
	return _r;
}

export function timetz_out(timetz: Ptr): string {
	return readString(_sizeOut => callPtr('timetz_out_w', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz), ptrArgVal(_sizeOut)]));
}

export function timetz_overlaps(ts1: Ptr, te1: Ptr, ts2: Ptr, te2: Ptr): boolean {
	const _r = call<number>('timetz_overlaps_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(ts1), ptrArgVal(te1), ptrArgVal(ts2), ptrArgVal(te2)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_part(timetz: Ptr, units: string): number {
	const _r = call<number>('timetz_part_w', 'number', [ptrArgType(), 'string'], [ptrArgVal(timetz), units]);
	checkMeosError();
	return _r;
}

export function timetz_scale(timetz: Ptr, typmod: number): Ptr {
	const _r = callPtr('timetz_scale_w', [ptrArgType(), 'number'], [ptrArgVal(timetz), typmod]);
	checkMeosError();
	return _r;
}

export function timetz_smaller(timetz1: Ptr, timetz2: Ptr): Ptr {
	const _r = callPtr('timetz_smaller_w', [ptrArgType(), ptrArgType()], [ptrArgVal(timetz1), ptrArgVal(timetz2)]);
	checkMeosError();
	return _r;
}

export function timetz_to_parts(timetz: Ptr, us: Ptr, offset: Ptr): boolean {
	const _r = call<number>('timetz_to_parts_w', 'number', [ptrArgType(), ptrArgType(), ptrArgType()], [ptrArgVal(timetz), ptrArgVal(us), ptrArgVal(offset)]) !== 0;
	checkMeosError();
	return _r;
}

export function timetz_to_time(timetz: Ptr): bigint {
	const _r = call<bigint>('timetz_to_time_w', 'bigint', [ptrArgType()], [ptrArgVal(timetz)]);
	checkMeosError();
	return _r;
}

export function timetz_zone(timetz: Ptr, zone: string): Ptr {
	const _r = callPtr('timetz_zone_w', [ptrArgType(), 'string'], [ptrArgVal(timetz), zone]);
	checkMeosError();
	return _r;
}


// === pg_timestamp.h ===

export function add_timestamp_interval(ts: bigint, interv: Ptr): bigint {
	const _r = call<bigint>('add_timestamp_interval_w', 'bigint', ['bigint', ptrArgType()], [ts, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function add_timestamptz_interval(tstz: TimestampTz, interv: Ptr): TimestampTz {
	const _r = call<bigint>('add_timestamptz_interval_w', 'bigint', ['bigint', ptrArgType()], [tstz, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function add_timestamptz_interval_at_zone(tstz: TimestampTz, interv: Ptr, zone: string): TimestampTz {
	const _r = call<bigint>('add_timestamptz_interval_at_zone_w', 'bigint', ['bigint', ptrArgType(), 'string'], [tstz, ptrArgVal(interv), zone]);
	checkMeosError();
	return _r;
}

export function cmp_timestamp_timestamp(ts1: bigint, ts2: bigint): number {
	const _r = call<number>('cmp_timestamp_timestamp_w', 'number', ['bigint', 'bigint'], [ts1, ts2]);
	checkMeosError();
	return _r;
}

export function cmp_timestamp_timestamptz(ts: bigint, tstz: TimestampTz): number {
	const _r = call<number>('cmp_timestamp_timestamptz_w', 'number', ['bigint', 'bigint'], [ts, tstz]);
	checkMeosError();
	return _r;
}

export function cmp_timestamptz_timestamp(tstz: TimestampTz, ts: bigint): number {
	const _r = call<number>('cmp_timestamptz_timestamp_w', 'number', ['bigint', 'bigint'], [tstz, ts]);
	checkMeosError();
	return _r;
}

export function eq_timestamp_timestamp(ts1: bigint, ts2: bigint): boolean {
	const _r = call<number>('eq_timestamp_timestamp_w', 'number', ['bigint', 'bigint'], [ts1, ts2]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_timestamp_timestamptz(ts: bigint, tstz: TimestampTz): boolean {
	const _r = call<number>('eq_timestamp_timestamptz_w', 'number', ['bigint', 'bigint'], [ts, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_timestamptz_timestamp(tstz: TimestampTz, ts: bigint): boolean {
	const _r = call<number>('eq_timestamptz_timestamp_w', 'number', ['bigint', 'bigint'], [tstz, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function eq_timestamptz_timestamptz(tstz1: TimestampTz, tstz2: TimestampTz): boolean {
	const _r = call<number>('eq_timestamptz_timestamptz_w', 'number', ['bigint', 'bigint'], [tstz1, tstz2]) !== 0;
	checkMeosError();
	return _r;
}

export function float8_to_timestamptz(seconds: number): TimestampTz {
	const _r = call<bigint>('float8_to_timestamptz_w', 'bigint', ['number'], [seconds]);
	checkMeosError();
	return _r;
}

export function gt_timestamp_timestamp(ts1: bigint, ts2: bigint): boolean {
	const _r = call<number>('gt_timestamp_timestamp_w', 'number', ['bigint', 'bigint'], [ts1, ts2]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_timestamp_timestamptz(ts: bigint, tstz: TimestampTz): boolean {
	const _r = call<number>('gt_timestamp_timestamptz_w', 'number', ['bigint', 'bigint'], [ts, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function gt_timestamptz_timestamp(tstz: TimestampTz, ts: bigint): boolean {
	const _r = call<number>('gt_timestamptz_timestamp_w', 'number', ['bigint', 'bigint'], [tstz, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_timestamp_timestamp(ts1: bigint, ts2: bigint): boolean {
	const _r = call<number>('ge_timestamp_timestamp_w', 'number', ['bigint', 'bigint'], [ts1, ts2]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_timestamp_timestamptz(ts: bigint, tstz: TimestampTz): boolean {
	const _r = call<number>('ge_timestamp_timestamptz_w', 'number', ['bigint', 'bigint'], [ts, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function ge_timestamptz_timestamp(tstz: TimestampTz, ts: bigint): boolean {
	const _r = call<number>('ge_timestamptz_timestamp_w', 'number', ['bigint', 'bigint'], [tstz, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function le_timestamp_timestamp(ts1: bigint, ts2: bigint): boolean {
	const _r = call<number>('le_timestamp_timestamp_w', 'number', ['bigint', 'bigint'], [ts1, ts2]) !== 0;
	checkMeosError();
	return _r;
}

export function le_timestamp_timestamptz(ts: bigint, tstz: TimestampTz): boolean {
	const _r = call<number>('le_timestamp_timestamptz_w', 'number', ['bigint', 'bigint'], [ts, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function le_timestamptz_timestamp(tstz: TimestampTz, ts: bigint): boolean {
	const _r = call<number>('le_timestamptz_timestamp_w', 'number', ['bigint', 'bigint'], [tstz, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_timestamp_timestamp(ts1: bigint, ts2: bigint): boolean {
	const _r = call<number>('lt_timestamp_timestamp_w', 'number', ['bigint', 'bigint'], [ts1, ts2]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_timestamp_timestamptz(ts: bigint, tstz: TimestampTz): boolean {
	const _r = call<number>('lt_timestamp_timestamptz_w', 'number', ['bigint', 'bigint'], [ts, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function lt_timestamptz_timestamp(tstz: TimestampTz, ts: bigint): boolean {
	const _r = call<number>('lt_timestamptz_timestamp_w', 'number', ['bigint', 'bigint'], [tstz, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function minus_timestamp_interval(ts: bigint, interv: Ptr): bigint {
	const _r = call<bigint>('minus_timestamp_interval_w', 'bigint', ['bigint', ptrArgType()], [ts, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function minus_timestamp_timestamp(ts1: bigint, ts2: bigint): Ptr {
	const _r = callPtr('minus_timestamp_timestamp_w', ['bigint', 'bigint'], [ts1, ts2]);
	checkMeosError();
	return _r;
}

export function minus_timestamptz_interval(tstz: TimestampTz, interv: Ptr): TimestampTz {
	const _r = call<bigint>('minus_timestamptz_interval_w', 'bigint', ['bigint', ptrArgType()], [tstz, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function minus_timestamptz_interval_at_zone(tstz: TimestampTz, interv: Ptr, zone: string): TimestampTz {
	const _r = call<bigint>('minus_timestamptz_interval_at_zone_w', 'bigint', ['bigint', ptrArgType(), 'string'], [tstz, ptrArgVal(interv), zone]);
	checkMeosError();
	return _r;
}

export function minus_timestamptz_timestamptz(tstz1: TimestampTz, tstz2: TimestampTz): Ptr {
	const _r = callPtr('minus_timestamptz_timestamptz_w', ['bigint', 'bigint'], [tstz1, tstz2]);
	checkMeosError();
	return _r;
}

export function ne_timestamp_timestamp(ts1: bigint, ts2: bigint): boolean {
	const _r = call<number>('ne_timestamp_timestamp_w', 'number', ['bigint', 'bigint'], [ts1, ts2]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_timestamp_timestamptz(ts: bigint, tstz: TimestampTz): boolean {
	const _r = call<number>('ne_timestamp_timestamptz_w', 'number', ['bigint', 'bigint'], [ts, tstz]) !== 0;
	checkMeosError();
	return _r;
}

export function ne_timestamptz_timestamp(tstz: TimestampTz, ts: bigint): boolean {
	const _r = call<number>('ne_timestamptz_timestamp_w', 'number', ['bigint', 'bigint'], [tstz, ts]) !== 0;
	checkMeosError();
	return _r;
}

export function timestamp_age(ts1: bigint, ts2: bigint): Ptr {
	const _r = callPtr('timestamp_age_w', ['bigint', 'bigint'], [ts1, ts2]);
	checkMeosError();
	return _r;
}

export function timestamp_at_local(ts: bigint): TimestampTz {
	const _r = call<bigint>('timestamp_at_local_w', 'bigint', ['bigint'], [ts]);
	checkMeosError();
	return _r;
}

export function timestamp_bin(ts: bigint, stride: Ptr, origin: bigint): bigint {
	const _r = call<bigint>('timestamp_bin_w', 'bigint', ['bigint', ptrArgType(), 'bigint'], [ts, ptrArgVal(stride), origin]);
	checkMeosError();
	return _r;
}

export function timestamp_hash(ts: bigint): number {
	const _r = (call<number>('timestamp_hash_w', 'number', ['bigint'], [ts])) >>> 0;
	checkMeosError();
	return _r;
}

export function timestamp_hash_extended(tstz: TimestampTz, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('timestamp_hash_extended_w', 'bigint', ['bigint', 'bigint'], [tstz, seed]));
	checkMeosError();
	return _r;
}

export function timestamp_is_finite(ts: bigint): boolean {
	const _r = call<number>('timestamp_is_finite_w', 'number', ['bigint'], [ts]) !== 0;
	checkMeosError();
	return _r;
}

export function timestamp_izone(ts: bigint, zone: Ptr): TimestampTz {
	const _r = call<bigint>('timestamp_izone_w', 'bigint', ['bigint', ptrArgType()], [ts, ptrArgVal(zone)]);
	checkMeosError();
	return _r;
}

export function time_of_day(): string {
	const _p = callPtr('time_of_day_w', [], []);
	checkMeosError();
	return takeString(_p) ?? '';
}

export function timestamp_larger(ts1: bigint, ts2: bigint): bigint {
	const _r = call<bigint>('timestamp_larger_w', 'bigint', ['bigint', 'bigint'], [ts1, ts2]);
	checkMeosError();
	return _r;
}

export function timestamp_make(year: number, month: number, mday: number, hour: number, min: number, sec: number): bigint {
	const _r = call<bigint>('timestamp_make_w', 'bigint', ['number', 'number', 'number', 'number', 'number', 'number'], [year, month, mday, hour, min, sec]);
	checkMeosError();
	return _r;
}

export function timestamp_overlaps(ts1: bigint, te1: bigint, ts2: bigint, te2: bigint): boolean {
	const _r = call<number>('timestamp_overlaps_w', 'number', ['bigint', 'bigint', 'bigint', 'bigint'], [ts1, te1, ts2, te2]) !== 0;
	checkMeosError();
	return _r;
}

export function timestamp_part(ts: bigint, units: string): number {
	const _r = call<number>('timestamp_part_w', 'number', ['bigint', 'string'], [ts, units]);
	checkMeosError();
	return _r;
}

export function timestamp_scale(ts: bigint, typmod: number): bigint {
	const _r = call<bigint>('timestamp_scale_w', 'bigint', ['bigint', 'number'], [ts, typmod]);
	checkMeosError();
	return _r;
}

export function timestamp_smaller(ts1: bigint, ts2: bigint): bigint {
	const _r = call<bigint>('timestamp_smaller_w', 'bigint', ['bigint', 'bigint'], [ts1, ts2]);
	checkMeosError();
	return _r;
}

export function timestamp_to_timestamptz(ts: bigint): TimestampTz {
	const _r = call<bigint>('timestamp_to_timestamptz_w', 'bigint', ['bigint'], [ts]);
	checkMeosError();
	return _r;
}

export function timestamp_trunc(ts: bigint, units: string): bigint {
	const _r = call<bigint>('timestamp_trunc_w', 'bigint', ['bigint', 'string'], [ts, units]);
	checkMeosError();
	return _r;
}

export function timestamp_zone(ts: bigint, zone: string): TimestampTz {
	const _r = call<bigint>('timestamp_zone_w', 'bigint', ['bigint', 'string'], [ts, zone]);
	checkMeosError();
	return _r;
}

export function timestamptz_age(tstz1: TimestampTz, tstz2: TimestampTz): Ptr {
	const _r = callPtr('timestamptz_age_w', ['bigint', 'bigint'], [tstz1, tstz2]);
	checkMeosError();
	return _r;
}

export function timestamptz_at_local(tstz: TimestampTz): TimestampTz {
	const _r = call<bigint>('timestamptz_at_local_w', 'bigint', ['bigint'], [tstz]);
	checkMeosError();
	return _r;
}

export function timestamptz_bin(tstz: TimestampTz, stride: Ptr, origin: TimestampTz): TimestampTz {
	const _r = call<bigint>('timestamptz_bin_w', 'bigint', ['bigint', ptrArgType(), 'bigint'], [tstz, ptrArgVal(stride), origin]);
	checkMeosError();
	return _r;
}

export function timestamptz_hash(tstz: TimestampTz): number {
	const _r = (call<number>('timestamptz_hash_w', 'number', ['bigint'], [tstz])) >>> 0;
	checkMeosError();
	return _r;
}

export function timestamptz_hash_extended(tstz: TimestampTz, seed: bigint): bigint {
	const _r = BigInt.asUintN(64, call<bigint>('timestamptz_hash_extended_w', 'bigint', ['bigint', 'bigint'], [tstz, seed]));
	checkMeosError();
	return _r;
}

export function timestamptz_izone(tstz: TimestampTz, zone: Ptr): bigint {
	const _r = call<bigint>('timestamptz_izone_w', 'bigint', ['bigint', ptrArgType()], [tstz, ptrArgVal(zone)]);
	checkMeosError();
	return _r;
}

export function timestamptz_make(year: number, month: number, day: number, hour: number, min: number, sec: number): TimestampTz {
	const _r = call<bigint>('timestamptz_make_w', 'bigint', ['number', 'number', 'number', 'number', 'number', 'number'], [year, month, day, hour, min, sec]);
	checkMeosError();
	return _r;
}

export function timestamptz_make_at_timezone(year: number, month: number, day: number, hour: number, min: number, sec: number, zone: string): TimestampTz {
	const _r = call<bigint>('timestamptz_make_at_timezone_w', 'bigint', ['number', 'number', 'number', 'number', 'number', 'number', 'string'], [year, month, day, hour, min, sec, zone]);
	checkMeosError();
	return _r;
}

export function timestamptz_overlaps(ts1: TimestampTz, te1: TimestampTz, ts2: TimestampTz, te2: TimestampTz): boolean {
	const _r = call<number>('timestamptz_overlaps_w', 'number', ['bigint', 'bigint', 'bigint', 'bigint'], [ts1, te1, ts2, te2]) !== 0;
	checkMeosError();
	return _r;
}

export function timestamptz_part(tstz: TimestampTz, units: string): number {
	const _r = call<number>('timestamptz_part_w', 'number', ['bigint', 'string'], [tstz, units]);
	checkMeosError();
	return _r;
}

export function timestamptz_scale(tstz: TimestampTz, typmod: number): TimestampTz {
	const _r = call<bigint>('timestamptz_scale_w', 'bigint', ['bigint', 'number'], [tstz, typmod]);
	checkMeosError();
	return _r;
}

export function timestamptz_shift(tstz: TimestampTz, interv: Ptr): TimestampTz {
	const _r = call<bigint>('timestamptz_shift_w', 'bigint', ['bigint', ptrArgType()], [tstz, ptrArgVal(interv)]);
	checkMeosError();
	return _r;
}

export function timestamptz_to_timestamp(tstz: TimestampTz): bigint {
	const _r = call<bigint>('timestamptz_to_timestamp_w', 'bigint', ['bigint'], [tstz]);
	checkMeosError();
	return _r;
}

export function timestamptz_trunc(tstz: TimestampTz, units: string): TimestampTz {
	const _r = call<bigint>('timestamptz_trunc_w', 'bigint', ['bigint', 'string'], [tstz, units]);
	checkMeosError();
	return _r;
}

export function timestamptz_trunc_zone(tstz: TimestampTz, units: string, zone: string): TimestampTz {
	const _r = call<bigint>('timestamptz_trunc_zone_w', 'bigint', ['bigint', 'string', 'string'], [tstz, units, zone]);
	checkMeosError();
	return _r;
}

export function timestamptz_zone(tstz: TimestampTz, zone: string): bigint {
	const _r = call<bigint>('timestamptz_zone_w', 'bigint', ['bigint', 'string'], [tstz, zone]);
	checkMeosError();
	return _r;
}

