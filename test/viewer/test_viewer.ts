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
import { TGeomPoint } from '../../core/objects/objects.generated.js';
import {
	positionAt,
	tgeompointsFromCollection,
	tgeompointsFromHexWKB,
} from '../../viewer/index.js';

const T0 = '2024-01-15 09:00:00+00';
const T1 = '2024-01-15 09:05:00+00';
const T2 = '2024-01-15 09:10:00+00';

const SEQ = `SRID=4326;[POINT(4.35 50.85)@${T0}, POINT(4.36 50.86)@${T1}, POINT(4.37 50.85)@${T2}]`;
const SEQSET =
	`SRID=4326;{[POINT(4.35 50.85)@${T0}, POINT(4.36 50.86)@${T1}],` +
	`[POINT(4.40 50.88)@2024-01-15 09:20:00+00, POINT(4.41 50.89)@2024-01-15 09:25:00+00]}`;
// The middle instant lies 5e-7 degrees off the line through its neighbours:
// redundant within a band of 1e-6, kept by an exact collinearity test
const NEARLY_COLLINEAR =
	`SRID=4326;[POINT(4.0 50.0)@${T0}, POINT(4.0000005 50.0005)@${T1}, POINT(4.0 50.001)@${T2}]`;

/** The documents an OGC API Moving Features server answers for these points */
function collection(points: TGeomPoint[]): (url: string) => Promise<unknown> {
	const docs = new Map<string, unknown>();
	docs.set('/collections/c/items', { features: points.map((_, i) => ({ id: i + 1 })) });
	points.forEach((p, i) => {
		const mf = JSON.parse(p.asMFJSON(0, 0, 15, null));
		const members = (mf.sequences ?? [mf]).map((s: object, k: number) =>
			({ ...mf, sequences: undefined, ...s, type: 'MovingPoint', id: k + 1 }));
		docs.set(`/collections/c/items/${i + 1}/tgsequence`,
			{ type: 'TemporalGeometrySequence', geometrySequence: members });
	});
	return async url => {
		if (!docs.has(url)) throw new Error(`no document for ${url}`);
		return docs.get(url);
	};
}

before(async () => {
	await initMeos();
});

describe('tgeompointsFromHexWKB', () => {
	it('reads one temporal point per line, blank lines aside', () => {
		using a = TGeomPoint.fromText(SEQ);
		using b = TGeomPoint.fromText(SEQSET);
		const points = tgeompointsFromHexWKB(`${a.asHexWKB()}\n\n${b.asHexWKB()}\n`);
		assert.equal(points.length, 2);
		assert.equal(points[0].asText(), a.asText());
		assert.equal(points[1].asText(), b.asText());
	});
});

describe('tgeompointsFromCollection', () => {
	it('reads every sequence of every feature of a collection', async () => {
		using a = TGeomPoint.fromText(SEQ);
		using b = TGeomPoint.fromText(SEQSET);
		const points = await tgeompointsFromCollection('', 'c', collection([a, b]));
		assert.deepEqual(points.map(p => p.numInstants()), [3, 2, 2]);
		assert.equal(points[0].asText(), a.asText());
	});

	it('keeps an instant a band of 1e-6 degrees would drop', async () => {
		using a = TGeomPoint.fromText(NEARLY_COLLINEAR);
		assert.equal(a.numInstants(), 3);
		const [read] = await tgeompointsFromCollection('', 'c', collection([a]));
		assert.equal(read.numInstants(), 3);
		assert.equal(read.asText(), a.asText());
	});

	it('reads every page of the features of a collection', async () => {
		using a = TGeomPoint.fromText(SEQ);
		using b = TGeomPoint.fromText(SEQSET);
		const origin = 'http://localhost:8080';
		const whole = collection([a, b, a]);
		// One feature a page: the link to the second is a path, as MobilityAPI
		// states it, and the link to the third a whole URL
		const second = '/collections/c/items?after=1&limit=1';
		const pages = new Map<string, unknown>([
			['/collections/c/items', { features: [{ id: 1 }], links: [{ rel: 'next', href: second }] }],
			[second, { features: [{ id: 2 }], links: [{ rel: 'next', href: `${origin}/last` }] }],
			['/last', { features: [{ id: 3 }], links: [{ rel: 'self', href: '/last' }] }],
		]);
		const points = await tgeompointsFromCollection(origin, 'c', async url => {
			assert.ok(url.startsWith(origin), `${url} is not a URL of the server`);
			const path = url.slice(origin.length);
			return pages.get(path) ?? whole(path);
		});
		assert.deepEqual(points.map(p => p.numInstants()), [3, 2, 2, 3]);
	});

	it('names the URL a server fails on', async () => {
		await assert.rejects(tgeompointsFromCollection('', 'none', collection([])),
			/\/collections\/none\/items/);
	});
});

/** The documents a server answering the binary format, as MobilityAPI does, gives for these points */
function binaryCollection(points: TGeomPoint[]): (url: string, accept?: string) => Promise<unknown> {
	const json = collection(points);
	return async (url, accept) => {
		const m = /^\/collections\/c\/items\/(\d+)\/tgsequence$/.exec(url);
		if (m && accept?.startsWith('application/octet-stream')) return points[Number(m[1]) - 1].asBinary();
		return json(url);
	};
}

describe('tgeompointsFromCollection - binary', () => {
	it('reads the same members from the binary format as from MF-JSON', async () => {
		using a = TGeomPoint.fromText(SEQ);
		using b = TGeomPoint.fromText(SEQSET);
		const fromJson = await tgeompointsFromCollection('', 'c', collection([a, b]));
		const fromBinary = await tgeompointsFromCollection('', 'c', binaryCollection([a, b]));
		assert.deepEqual(fromBinary.map(p => p.asText()), fromJson.map(p => p.asText()));
		assert.deepEqual(fromBinary.map(p => p.numInstants()), [3, 2, 2]);
	});

	it('keeps an instant whole, having no sequences', async () => {
		using a = TGeomPoint.fromText(`SRID=4326;POINT(4.35 50.85)@${T0}`);
		const [read] = await tgeompointsFromCollection('', 'c', binaryCollection([a]));
		assert.equal(read.asText(), a.asText());
	});
});

describe('positionAt', () => {
	it('answers the instants of a sequence and its interpolation between them', () => {
		using t = TGeomPoint.fromText(SEQ);
		assert.deepEqual(positionAt(t, t.startTimestamptz()), [4.35, 50.85]);
		assert.deepEqual(positionAt(t, t.endTimestamptz()), [4.37, 50.85]);
		const mid = (t.startTimestamptz() + t.endTimestamptz()) / 2n;
		assert.deepEqual(positionAt(t, mid), [4.36, 50.86]);
	});

	it('answers null outside the time of the point and in a gap', () => {
		using t = TGeomPoint.fromText(SEQSET);
		assert.equal(positionAt(t, t.startTimestamptz() - 1n), null);
		assert.equal(positionAt(t, t.endTimestamptz() + 1n), null);
		using gap = TGeomPoint.fromText(`SRID=4326;POINT(0 0)@2024-01-15 09:15:00+00`);
		assert.equal(positionAt(t, gap.startTimestamptz()), null);
	});
});
