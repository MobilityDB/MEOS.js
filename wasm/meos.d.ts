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

export interface MeosModule {
	ccall(
		ident: string,
		returnType: 'number' | 'string' | 'boolean' | null,
		argTypes: ('number' | 'string' | 'boolean' | 'bigint')[],
		args: unknown[]
	): unknown;

	cwrap(
		ident: string,
		returnType: 'number' | 'string' | 'boolean' | null,
		argTypes: ('number' | 'string' | 'boolean' | 'bigint')[]
	): (...args: unknown[]) => unknown;

	/** Raw wasm64 export of libc malloc (freeable with _meos_free). Takes and returns a BigInt. */
	_malloc(size: bigint): bigint;

	/** Raw wasm64 export of meos_free (calls libc free). Takes a BigInt address. */
	_meos_free(ptr: bigint): void;

	/** The WASM linear memory as bytes; the module replaces the view when the memory grows. */
	HEAPU8: Uint8Array;

	/** The NUL-terminated UTF-8 string at `ptr`, exported as EXPORTED_RUNTIME_METHODS lists it. */
	UTF8ToString(ptr: number): string;
}

declare function createMeosModule(moduleArg?: object): Promise<MeosModule>;

export default createMeosModule;
