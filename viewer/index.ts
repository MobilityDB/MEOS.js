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
 * What every viewer of the MobilityDB ecosystem shares, whatever it draws with
 * (deck.gl, OpenLayers, Leaflet): reading its moving objects as temporal points
 * and asking MEOS where each one is at the time of the clock. It depends on no
 * map library.
 */

import type { TimestampTz } from '../core/functions/functions.generated.js';
import { TGeomPoint } from '../core/objects/objects.generated.js';

/**
 * The temporal points of a text holding one hex WKB per line, each answered in
 * the class of its subtype, a TGeomPoint for a temporal geometry point
 */
export function tgeompointsFromHexWKB(text: string): TGeomPoint[] {
	return text.split('\n').map(line => line.trim()).filter(line => line.length > 0)
		.map(hex => TGeomPoint.fromHexWKB(hex) as TGeomPoint);
}

/** The media type of a value in the binary format MEOS gives every type */
const binaryMedia = 'application/octet-stream';

/**
 * A function answering the document at a URL: its bytes when the request
 * accepts the binary format and the server answers in it, else its JSON
 */
export type JsonGetter = (url: string, accept?: string) => Promise<unknown>;

const fetchJson: JsonGetter = async (url, accept) => {
	const res = await fetch(url, accept ? { headers: { Accept: accept } } : undefined);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	if (res.headers.get('Content-Type') === binaryMedia) return new Uint8Array(await res.arrayBuffer());
	return res.json();
};

/** The member sequences of a temporal point read from its binary format, or the point whole when it has none */
function members(bytes: Uint8Array): TGeomPoint[] {
	const whole = TGeomPoint.fromBinary(bytes) as TGeomPoint;
	const interp = whole.interp();
	if (interp === 'None' || interp === 'Discrete') return [whole];
	try {
		return whole.sequences() as TGeomPoint[];
	} finally {
		whole.free();
	}
}

interface Items {
	features: { id: string | number }[];
	links?: { rel: string; href: string }[];
}
interface TemporalGeometrySequence { geometrySequence: unknown[] }

/**
 * The temporal geometries of the moving features of a collection of an OGC
 * API Moving Features server such as MobilityAPI: every member of the
 * TemporalGeometrySequence of every feature (OGC API Moving Features, Part 1),
 * read from the binary format when the server answers in it, as MobilityAPI
 * does, and from the MF-JSON of each member otherwise. A server answers the
 * features page by page, and every page is read, through the link of relation
 * `next` that each one but the last carries.
 * @param origin The origin of the server, empty for the page's own
 * @param cid The identifier of the collection
 * @param get The function answering a JSON document, `fetch` by default
 */
export async function tgeompointsFromCollection(origin: string, cid: string,
	get: JsonGetter = fetchJson): Promise<TGeomPoint[]> {
	const base = `${origin}/collections/${encodeURIComponent(cid)}`;
	const features: Items['features'] = [];
	for (let url: string | undefined = `${base}/items`; url !== undefined;) {
		const page = await get(url) as Items;
		features.push(...page.features);
		const next = page.links?.find(link => link.rel === 'next')?.href;
		// The server may state the link as a path from its origin
		url = next?.startsWith('/') ? origin + next : next;
	}
	const result: TGeomPoint[] = [];
	for (const feature of features) {
		const fid = encodeURIComponent(String(feature.id));
		const body = await get(`${base}/items/${fid}/tgsequence`, `${binaryMedia}, application/json`);
		if (body instanceof Uint8Array) {
			result.push(...members(body));
			continue;
		}
		const seq = body as TemporalGeometrySequence;
		for (const member of seq.geometrySequence)
			result.push(TGeomPoint.fromMFJSON(JSON.stringify(member)));
	}
	return result;
}

/**
 * The x and y coordinates MEOS answers for a temporal point at a timestamp,
 * or null when the point is not defined at it
 * @param t Temporal point
 * @param ts Timestamp, as the timestamps of MEOS.js count it
 */
export function positionAt(t: TGeomPoint, ts: TimestampTz): [number, number] | null {
	const value = t.valueAtTimestamp(ts, true);
	if (value === null) return null;
	try {
		const m = /\(\s*([-+\d.eE]+)\s+([-+\d.eE]+)/.exec(value.toString());
		return m ? [Number(m[1]), Number(m[2])] : null;
	} finally {
		value.free();
	}
}
