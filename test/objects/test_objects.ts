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
import {
	CBuffer,
	CBufferSet,
	FloatSpan,
	IntSet,
	TBox,
	TextSet,
	TsTzSpan,
	IntSpan,
	IntSpanSet,
	STBox,
	Temporal,
	TFloat,
	TFloatInst,
	TFloatSeq, TGeomPoint,
	TFloatSeqSet,
	TSequence,
	TNumber,
} from '../../core/objects/objects.generated.js';

// The object layer is generated from the catalog's objectModel
// (codegen/ObjectGenerator.ts); these cases exercise each marshalling rule it
// applies on the live module, not a method list of their own.

const T0 = '2000-01-01 00:00:00+00';
const T1 = '2000-01-01 00:01:00+00';
const T2 = '2000-01-01 00:02:00+00';

before(async () => {
	await initMeos();
});

describe('generated object layer: the factory', () => {
	it('wraps a value in the concrete class its header names', () => {
		const inst = TFloat.fromText(`1.5@${T0}`);
		const seq = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		const ss = TFloat.fromText(`{[1@${T0}, 3@${T1}], [5@${T2}]}`);
		assert.ok(inst instanceof TFloatInst);
		assert.ok(seq instanceof TFloatSeq);
		assert.ok(ss instanceof TFloatSeqSet);
		// The model's lattice is the class chain.
		assert.ok(seq instanceof TFloat && seq instanceof TNumber && seq instanceof Temporal);
		inst.free();
		seq.free();
		ss.free();
	});

	it('writes itself with the text writer the catalog names', () => {
		using t = TFloat.fromText(`[1.5@${T0}, 2.5@${T1}]`);
		assert.equal(t.toString(), `[1.5@${T0}, 2.5@${T1}]`);
	});
});

describe('generated object layer: arrays', () => {
	it('answers an array of values MEOS counts through an out-parameter', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		assert.deepEqual(t.values(), [1, 3]);
		assert.equal(t.timestamps().length, 2);
	});

	it('answers an array of MEOS values, each wrapped in its class', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		const instants = t.instants();
		assert.equal(instants.length, t.numInstants());
		for (const i of instants) assert.ok(i instanceof TFloatInst);
		assert.equal(instants[1].toString(), `3@${T2}`);
		instants.forEach(i => i.free());
	});

	it('takes an array of MEOS values for a counted array argument', () => {
		const a = TFloat.fromText(`1@${T0}`);
		const b = TFloat.fromText(`3@${T2}`);
		// the interpolation is passed as text, as the SQL constructor takes it, and
		// MEOS reads it (interptype_from_string); normalize as the SQL constructor does
		const seq = TSequence.make([a, b], true, true, 'linear', true);
		assert.ok(seq instanceof TFloatSeq);
		assert.equal(seq.toString(), `[1@${T0}, 3@${T2}]`);
		const merged = Temporal.mergeArray([a, b]);
		assert.equal(merged.numInstants(), 2);
		[a, b, seq, merged].forEach(x => x.free());
	});

	it('writes each value of an array as the writer of one value does', () => {
		const a = TGeomPoint.fromText(`SRID=5676;Point(1.123456 2)@${T0}`);
		const b = TGeomPoint.fromText(`SRID=5676;[Point(0 0)@${T0}, Point(1 1)@${T2}]`);
		assert.deepEqual(TGeomPoint.asTextArray([a, b], 3), [a.asText(3), b.asText(3)]);
		assert.deepEqual(TGeomPoint.asEWKTArray([a, b], 3), [a.asEWKT(3), b.asEWKT(3)]);
		[a, b].forEach(x => x.free());
	});

	it('copies each inline struct out of an answered array', () => {
		using ss = IntSpanSet.fromText('{[1, 3), [5, 7)}');
		const spans = ss.spans();
		assert.deepEqual(spans.map(s => s.toString()), ['[1, 3)', '[5, 7)']);
		for (const s of spans) assert.ok(s instanceof IntSpan);
		spans.forEach(s => s.free());
	});

	it('passes the inline structs of a counted array argument as values', () => {
		// cbufferset_make reads its buffers as Cbuffer values one after another,
		// a varlena header with each, at sizeof(Cbuffer).
		const a = CBuffer.fromText('Cbuffer(Point(1 1),0.5)');
		const b = CBuffer.fromText('Cbuffer(Point(2 2),1.5)');
		const set = CBufferSet.make([a, b]);
		assert.ok(set instanceof CBufferSet);
		assert.equal(set.numValues(), 2);
		assert.equal(set.toString(), '{"Cbuffer(POINT(1 1),0.5)", "Cbuffer(POINT(2 2),1.5)"}');
		[a, b, set].forEach(x => x.free());
	});
});

describe('generated object layer: values and buffers', () => {
	it('carries a scalar-only struct as a value', () => {
		using t = TFloat.fromText(`1@${T0}`);
		using shifted = t.shiftTime({ time: 60_000_000n, day: 0, month: 0 });
		assert.equal(shifted.toString(), `1@${T1}`);
	});

	it('answers a byte buffer for the size MEOS writes', () => {
		using t = TFloat.fromText(`1@${T0}`);
		const wkb = t.asBinary(0);
		assert.ok(wkb instanceof Uint8Array && wkb.length > 0);
	});

	it('narrows a constructor to the class the model assigns it', () => {
		using s = IntSpan.make(1, 5, true, false);
		assert.ok(s instanceof IntSpan);
		assert.equal(s.toString(), '[1, 5)');
		assert.equal(s.lower(), 1);
		assert.equal(s.upper(), 5);
	});
});

describe('generated object layer: operators', () => {
	// The operators the catalog assigns each class (`classes.<C>.operators`),
	// one method per name that chooses the overload by its arguments.
	it('chooses the overload a scalar argument fits', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		using plus = t.tAdd(1);
		assert.equal(plus!.toString(), `[2@${T0}, 4@${T2}]`);
		assert.equal(t.nad(5), 2);
	});

	it('passes an argument no overload of the class takes to the inherited operator', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		using u = TFloat.fromText(`[10@${T0}, 10@${T2}]`);
		using sum = t.tAdd(u);
		assert.equal(sum!.toString(), `[11@${T0}, 13@${T2}]`);
	});

	it('takes a number minus a temporal value as a static member', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		using diff = TFloat.tSub(10, t);
		assert.equal(diff.toString(), `[9@${T0}, 7@${T2}]`);
	});

	it('answers the ever comparison MEOS answers', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		assert.equal(t.eEqual(3), 1);
		assert.equal(t.eEqual(5), 0);
	});

	it('is a member of the instantiation its SQL signatures name', () => {
		using s = IntSet.fromText('{1, 2, 3}');
		using sub = IntSet.fromText('{1, 2}');
		assert.equal(s.contains(2), true);
		assert.equal(s.contains(sub), true);
		using a = IntSpan.make(1, 5, true, false);
		using b = IntSpan.make(7, 9, true, false);
		assert.equal(a.contains(3), true);
		using u = a.union(b);
		assert.equal(u!.toString(), '{[1, 5), [7, 9)}');
	});

	it('refuses an argument no overload takes', () => {
		using t = TFloat.fromText(`1@${T0}`);
		assert.throws(() => (t as unknown as { nad(x: unknown): number }).nad('x'), TypeError);
	});
});

describe('generated object layer: byte arrays, scalar arrays and out-parameters', () => {
	it('reads a value back from the WKB it writes', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		using back = Temporal.fromBinary(t.asBinary(0));
		assert.ok(back instanceof TFloatSeq);
		assert.equal(back.toString(), t.toString());
		using s = IntSpan.make(1, 5, true, false);
		using sback = IntSpan.fromBinary(s.asBinary(0));
		assert.equal(sback.toString(), '[1, 5)');
	});

	it('answers a value MEOS writes through a pointer, or null where it finds none', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		const start = t.startTimestamptz();
		assert.equal(t.valueAtTimestamp(start, true), 1);
		using later = TFloat.fromText(`5@${T2}`);
		assert.equal(t.valueAtTimestamp(later.startTimestamptz() + 60_000_000n, true), null);
	});

	it('takes an array of scalars for a counted array argument', () => {
		using s = IntSet.make([3, 1, 2]);
		assert.equal(s.toString(), '{1, 2, 3}');
	});
});

describe('generated object layer: constructors from base values', () => {
	// `<base>_to_<type>` is `<Type>.from<Base>` in the model (MEOS-API #249).
	it('builds a box from a number', () => {
		using b = TBox.fromFloat(1.5);
		assert.equal(b.toString(), 'TBOXFLOAT X([1.5, 1.5])');
	});

	it('builds the instantiation the SQL return type names', () => {
		using s = IntSet.fromInt(3);
		assert.ok(s instanceof IntSet);
		assert.equal(s.toString(), '{3}');
		using f = FloatSpan.fromFloat(2.5);
		assert.equal(f.toString(), '[2.5, 2.5]');
	});
});

describe('generated object layer: the wrappers the flat surface no longer writes by hand', () => {
	it('reads the bounds of a timestamptz span', () => {
		using s = TsTzSpan.fromText(`[${T0}, ${T2})`);
		using t = TFloat.fromText(`1@${T0}`);
		assert.equal(s.lower(), t.startTimestamptz());
		assert.ok(s.upper() > s.lower());
	});

	it('compares and tells the adjacency of spans by their bounds', () => {
		using a = TsTzSpan.fromText(`[${T0}, ${T1})`);
		using b = TsTzSpan.fromText(`[${T0}, ${T1})`);
		using c = TsTzSpan.fromText(`[${T1}, ${T2})`);
		assert.equal(a.eq(b), true);
		assert.equal(a.adjacent(c), true);
	});

	it('answers the n-th text of a set, or null past its end', () => {
		using s = TextSet.fromText('{"a", "b"}');
		assert.equal(s.valueN(1), 'a');
		assert.equal(s.valueN(3), null);
	});

	it('writes hex WKB and MF-JSON, with no SRS for a null one', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		using back = Temporal.fromHexWKB(t.asHexWKB(0));
		assert.equal(back.toString(), t.toString());
		assert.ok(t.asMFJSON(0, 3, 6, null).includes('"MovingFloat"'));
	});

	it('answers the n-th instant at the index MEOS counts from 1', () => {
		using t = TFloat.fromText(`[1@${T0}, 3@${T2}]`);
		using second = t.instantN(2);
		assert.equal(second!.toString(), `3@${T2}`);
	});
});

describe('generated object layer: SQL defaults', () => {
	it('takes the default the SQL signature states for a trailing argument', () => {
		// intspan(integer, integer, boolean DEFAULT true, boolean DEFAULT false)
		using s = IntSpan.make(1, 5);
		assert.equal(s.toString(), '[1, 5)');
		using closed = IntSpan.make(1, 5, true, true);
		assert.equal(closed.toString(), '[1, 6)');
	});

	it('takes the default through a method choosing among overloads', () => {
		// nearestApproachDistance(stbox, stbox, boolean DEFAULT true) is one of
		// the overloads STBox.nad chooses among by the arguments' types
		using a = STBox.fromText('STBOX X((1,1),(2,2))');
		using b = STBox.fromText('STBOX X((5,5),(6,6))');
		assert.ok(Math.abs(a.nad(b)! - Math.sqrt(18)) < 1e-9);
		assert.equal(a.nad(b), a.nad(b, true));
		using c = STBox.fromText('STBOX X((1,1),(3,3))');
		using d = STBox.fromText('STBOX X((2,2),(4,4))');
		assert.equal(c.nad(d), 0);
	});
});

describe('generated object layer: members answering their receiver type', () => {
	it('types the answer as the class the member is called on', () => {
		// span_expand answers a Span * in C; every SQL signature answers its
		// receiver's own type, so IntSpan.expand answers an IntSpan, whose own
		// members the result reaches without a cast.
		using s = IntSpan.make(1, 5);
		using e = s.expand(1);
		assert.ok(e instanceof IntSpan);
		assert.equal(e!.lower(), 0);
		assert.equal(e!.upper(), 6);
		using moved = s.shift(10);
		assert.equal(moved.lower(), 11);
	});
});

describe('generated object layer: the defaults a type encoding states', () => {
	it('writes WKB and text with the defaults typeEncodings gives the writer', () => {
		// set_as_hexwkb's variant defaults to 0 and span_out's maxdd to 15
		// (typeEncodings encoderAux, writerAux).
		using s = IntSet.fromText('{1, 2}');
		using back = IntSet.fromHexWKB(s.asHexWKB());
		assert.equal(back.toString(), '{1, 2}');
		using f = FloatSpan.fromText('[1.5, 2.5]');
		assert.equal(f.asText(), f.toString());
	});
});

describe('generated object layer: answers narrowed per receiver class', () => {
	it('answers the instantiation the SQL signature names for this receiver', () => {
		// spanset_span returns a Span * in C; span(intspanset) answers an intspan,
		// so IntSpanSet.span answers an IntSpan, whose own members it reaches.
		using ss = IntSpanSet.fromText('{[1, 3), [5, 8)}');
		using bounding = ss.span();
		assert.ok(bounding instanceof IntSpan);
		assert.equal(bounding.lower(), 1);
		assert.equal(bounding.upper(), 8);
		using s = IntSpan.make(2, 4);
		using single = s.toSpanset();
		assert.ok(single instanceof IntSpanSet);
		assert.equal(single.lower(), 2);
	});
});
