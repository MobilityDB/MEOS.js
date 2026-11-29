import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { initMeos } from '../../core/runtime/meos.js';
import { TFloat, TFloatInst } from '../../core/objects/objects.generated.js';

// An argument MEOS takes as NULL (its @nullable, the shape's `nullable`) is a
// method's argument that can be null, which crosses as a null pointer, beside the
// optional block of pixels of test_blocks.ts. The gap a temporal_append_tinstant
// splits a sequence at is the one its maxt states, and none when maxt is null: a
// zero interval is not null, as it splits at every gap of time.

before(async () => {
	await initMeos();
});

describe('generated object layer: an argument MEOS takes as NULL', () => {
	it('appends an instant across a gap of time when maxt is null', () => {
		using seq = TFloat.fromText('[1@2001-01-01, 2@2001-01-02]');
		using inst = TFloatInst.make(3, TFloat.fromText('3@2001-01-04').startTimestamptz());
		using appended = seq.appendTinstant(inst, 'Linear', 0, null, false);
		assert.equal(appended.asText(), '[1@2001-01-01 00:00:00+00, 2@2001-01-02 00:00:00+00, 3@2001-01-04 00:00:00+00]');
		assert.equal(appended.numSequences(), 1);
	});

	it('splits at a gap of time longer than maxt', () => {
		using seq = TFloat.fromText('[1@2001-01-01, 2@2001-01-02]');
		using inst = TFloatInst.make(3, TFloat.fromText('3@2001-01-04').startTimestamptz());
		using appended = seq.appendTinstant(inst, 'Linear', 0, { time: 0n, day: 1, month: 0 }, false);
		assert.equal(appended.asText(), '{[1@2001-01-01 00:00:00+00, 2@2001-01-02 00:00:00+00], [3@2001-01-04 00:00:00+00]}');
		assert.equal(appended.numSequences(), 2);
	});

	it('splits at every gap of time when maxt is a zero interval', () => {
		using seq = TFloat.fromText('[1@2001-01-01, 2@2001-01-02]');
		using inst = TFloatInst.make(3, TFloat.fromText('3@2001-01-03').startTimestamptz());
		using appended = seq.appendTinstant(inst, 'Linear', 0, { time: 0n, day: 0, month: 0 }, false);
		assert.equal(appended.numSequences(), 2);
	});
});
