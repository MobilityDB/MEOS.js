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
import v8 from 'node:v8';
import vm from 'node:vm';
import { initMeos } from '../../core/runtime/meos.js';
import {
	IntSpan, MeosArray, RTree, RTreeNNCursor, TGeogPoint, TGeomPoint, TInt, TIntSeq, Temporal, releaseCount,
	wrapTemporal,
} from '../../core/objects/objects.generated.js';

// Every MEOS value the object layer answers has one owner per pointer, which
// releases it on free() or `using`, else once no object over it is reachable
// (MeosObject). These tests read the layer's release count (releaseCount): a
// value dropped is released by the collector, a value freed twice is released
// once, and a value re-wrapped by the factory or re-typed by a reader shares
// its owner and is released once. The collector is reached through the V8
// flag --expose-gc, set here, so the suite needs no flag of its own.

v8.setFlagsFromString('--expose-gc');
const gc = (globalThis as { gc?: () => void }).gc ?? (vm.runInNewContext('gc') as () => void);

/**
 * Collects, and lets the finalization callbacks the collection queued run,
 * until three rounds in a row release nothing more; answers the count
 * released since `from`, so a value released twice is counted twice.
 */
async function released(from: number): Promise<number> {
	for (let quiet = 0, last = -1; quiet < 3; quiet = releaseCount() === last ? quiet + 1 : 0) {
		last = releaseCount();
		gc();
		await new Promise(resolve => setImmediate(resolve));
	}
	return releaseCount() - from;
}

/** The release count once every value dropped before the call is released. */
async function settled(): Promise<number> {
	return released(0);
}

const N = 1000;

/** Makes `n` values of TInt and drops them. */
function makeAndDrop(n: number): void {
	for (let i = 0; i < n; i++) TInt.fromText(`${i}@2001-01-01`);
}

before(async () => {
	await initMeos();
});

describe('generated object layer: who releases a value', () => {
	it('releases every value the program drops', async () => {
		const from = await settled();
		makeAndDrop(N);
		assert.equal(await released(from), N);
	});

	it('releases a value freed twice once, and not again when it is collected', async () => {
		const from = await settled();
		(() => {
			const v = TInt.fromText('1@2001-01-01');
			assert.notEqual(v.ptr, 0);
			v.free();
			assert.equal(v.ptr, 0);
			v.free();
			v[Symbol.dispose]();
		})();
		assert.equal(releaseCount() - from, 1);
		assert.equal(await released(from), 1);
	});

	it('releases a value the factory wraps a second time once', async () => {
		const from = await settled();
		(() => {
			for (let i = 0; i < N; i++) {
				const v = TInt.fromText(`[${i}@2001-01-01, ${i + 1}@2001-01-02]`);
				const again = wrapTemporal(v.ptr);
				assert.notEqual(again, v);
				assert.ok(again instanceof TIntSeq);
				assert.equal(again.ptr, v.ptr);
			}
		})();
		assert.equal(await released(from), N);
	});

	it('releases a value freed through one of its objects for every object over it', async () => {
		const from = await settled();
		(() => {
			const v = TInt.fromText('[1@2001-01-01, 2@2001-01-02]');
			const again = wrapTemporal(v.ptr);
			again.free();
			assert.equal(v.ptr, 0);
			v.free();
		})();
		assert.equal(await released(from), 1);
	});

	it('releases a value a reader refuses once, when it refuses it', async () => {
		const from = await settled();
		(() => {
			using g = TGeogPoint.fromText('[POINT(0 0)@2001-01-01, POINT(1 1)@2001-01-02]');
			const hex = g.asHexWKB();
			for (let i = 0; i < 10; i++) assert.throws(() => TGeomPoint.fromHexWKB(hex), TypeError);
		})();
		assert.equal(await released(from), 11);
	});

	it('releases a value read through the class that declares the reader once', async () => {
		const from = await settled();
		(() => {
			using i = TInt.fromText('[1@2001-01-01, 2@2001-01-02]');
			const hex = i.asHexWKB();
			for (let k = 0; k < N; k++) assert.ok(Temporal.fromHexWKB(hex) instanceof TInt);
		})();
		assert.equal(await released(from), N + 1);
	});

	it('gives up the sequence an append replaces, and releases the rest once', async () => {
		const from = await settled();
		(() => {
			const seq = TInt.fromText('[1@2001-01-01, 2@2001-01-02]');
			const inst = TInt.fromText('3@2001-01-03');
			const appended = seq.appendTinstant(inst, 'Step', 0, null, true);
			// `params[].ownership` replaced: the answer replaces the sequence, so its
			// owner gives it up and no object over it releases it.
			assert.equal(seq.ptr, 0);
			assert.equal(appended.numInstants(), 3);
		})();
		// The instant and the answer, each once; the sequence is MEOS's.
		assert.equal(await released(from), 2);
	});

	it('keeps the sequence an append with expand false leaves to its caller', async () => {
		const from = await settled();
		(() => {
			const seq = TInt.fromText('[1@2001-01-01, 2@2001-01-02]');
			const inst = TInt.fromText('3@2001-01-03');
			const appended = seq.appendTinstant(inst, 'Step', 0, null, false);
			// `params[].ownershipWhen` expand: MEOS takes the sequence only where it
			// is true, so here the sequence stays usable and its owner releases it.
			assert.equal(appended.numInstants(), 3);
			assert.equal(seq.numInstants(), 2);
		})();
		// The sequence, the instant and the answer, each once.
		assert.equal(await released(from), 3);
	});

	it('appends to a sequence with room for the instant, which MEOS answers in place', async () => {
		const from = await settled();
		(() => {
			let seq = TInt.fromText('[1@2001-01-01]');
			let inPlace = 0;
			for (let day = 2; day <= 9; day++) {
				const ptr = seq.ptr;
				seq = seq.appendTinstant(TInt.fromText(`${day}@2001-01-0${day}`), 'Step', 0, null, true);
				if (seq.ptr === ptr) inPlace++;
				assert.equal(seq.numInstants(), day);
			}
			assert.ok(inPlace > 0, 'no append is answered in place');
		})();
		// The eight instants and the last answer, each once.
		assert.equal(await released(from), 9);
	});

	it('keeps the tree a cursor walks until the cursor is released', async () => {
		const from = await settled();
		const cursor = (() => {
			const tree = RTree.createIntspan();
			for (let i = 0; i < 3; i++) tree.insertSpan(IntSpan.fromText(`[${i}, ${i + 1})`), BigInt(i + 1));
			// The cursor copies its query and reads its tree (`params[].ownership`
			// borrowed), so the tree outlives every reference but the cursor's.
			return RTreeNNCursor.openSpan(tree, IntSpan.fromText('[0, 1)'));
		})();
		// The three spans inserted and the query, each once; not the tree.
		assert.equal(await released(from), 4);
		assert.equal(cursor.next()?.id, 1n);
		assert.equal(cursor.next()?.id, 2n);
		cursor.free();
		// The cursor, then the tree it held.
		assert.equal(await released(from), 6);
	});

	it('releases an index with the release the catalog states, and gives up a destroyed array', async () => {
		const from = await settled();
		(() => {
			for (let i = 0; i < 10; i++) RTree.createIntspan();
			// The catalog states no single release of a MeosArray (meos_array_destroy
			// and meos_array_destroy_free both free one), and destroy's argument as
			// freed: the call frees the array and its owner gives it up.
			const kept = MeosArray.create(8);
			kept.destroy();
			assert.equal(kept.ptr, 0);
			kept.destroy();
		})();
		// The ten trees, each once with rtree_free; the array is MEOS's to free.
		assert.equal(await released(from), 10);
	});
});
