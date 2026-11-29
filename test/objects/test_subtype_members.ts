import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { TFloat, TFloatInst, TInstant } from '../../core/objects/objects.generated.js';

// A concrete class is the product of its leaf and its template subtype, and its one
// base is the leaf: a TFloatInst is a TFloat and no TInstant. It carries the
// subtype's instance members itself, as test_nullable_arguments.ts reads a value
// from its text, so a value the factory answers reaches them.

before(async () => {
	await initMeos();
});

describe('generated object layer: a concrete class reaches its subtype members', () => {
	it('answers the timestamp of an instant read from its text', () => {
		using t = TFloat.fromText('1.5@2020-01-01');
		assert.ok(t instanceof TFloatInst);
		assert.ok(!(t instanceof TInstant));
		assert.equal((t as TFloatInst).timestamptz(), (t as TFloatInst).startTimestamptz());
	});
});
