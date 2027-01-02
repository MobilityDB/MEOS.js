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
 * Generates the MEOS.js object layer from the catalog's object model:
 *
 *   core/objects/objects.generated.ts  — one class per class of the model, each
 *                                        method delegating to the flat wrapper
 *                                        FunctionsGenerator.ts emits for its
 *                                        function, plus the factory that wraps a
 *                                        MEOS pointer in the class its runtime
 *                                        type names.
 *   GAP-LEDGER.md                      — every method the model assigns that the
 *                                        layer cannot emit, and the contract each
 *                                        one is missing.
 *
 * The catalog's `objectModel` is the ecosystem-wide statement of the class
 * hierarchy implicit in MEOS: `lattice` carries the temporal tree, `companions`
 * the Box, Collection and Value hierarchies, and `classes.<Class>.methods`
 * assigns every public MEOS function to the class it is a method of, under its
 * canonical camelCase `ooName`. This projects that model onto TypeScript as the
 * object generators of MEOS.NET and GoMEOS (`tools/objectgen.py`) project it
 * onto C# and Go: one class per model class, the model's parent edge spelled as
 * `extends`, and one method per assigned function.
 *
 * THE WRAPPER SIGNATURES COME FROM FunctionsGenerator.emittedSignatures, never
 * from the raw C parameter list, so the two generators cannot disagree about a
 * folded out-parameter or about which functions have a wrapper at all — as the
 * siblings read `codegen.SIGNATURES`.
 *
 * NOTHING HERE NAMES A FUNCTION, A CLASS OR A METHOD. A member the model assigns
 * that no rule below can marshal is deferred into the ledger with the reason,
 * never guessed and never written by hand.
 *
 * Run: npm run generate
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	IDL_PATH,
	LICENSE_BANNER,
	emittedSignatures,
	ownTypeNames,
	ownTypeAliases,
	TS_KEPT_ALIASES,
	type Idl,
	type IdlFunction,
	type WrapperParam,
	type WrapperSignature,
} from './FunctionsGenerator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// -------------------------------------------------------------------------
// CATALOG SCHEMA (the parts this generator reads)
// -------------------------------------------------------------------------

interface MethodEntry {
	function: string;
	role: string;
	scope: string;
	ooName: string;
	/** The name spelling out the reading of an ever, always or temporal member (`everLessThan`). */
	readableName?: string;
	ooExclude?: boolean;
	/** On an operator: the operand the method is called on. */
	receiver?: 'left' | 'right' | 'none';
	/** On an operator: the type token of the other operand. */
	other?: string;
	/** On an operator: the class the other operand's SQL types instantiate. */
	otherClass?: string;
	/** Every SQL signature answers the receiver's own type (`answersReceiver`). */
	answersReceiver?: boolean;
	/**
	 * The record holding the values the function answers together, each field
	 * the out-parameter it is read from or the function's own result.
	 */
	record?: { name: string; fields: { name: string; param?: string; result?: boolean }[] };
	/** The class each receiver class gets back, where the answer is a template. */
	returnInstantiations?: { receiverClass: string; returnClass: string }[];
}
interface LatticeNode {
	kind: string;
	parent: string | null;
	temptypes?: string[];
	/** The prefixes of the class's functions, a leaf's its SQL type name (`tint`). */
	prefixes?: string[];
	doc?: string;
}
interface CompanionNode {
	parent: string | null;
	temptype?: string | null;
	traits?: string[];
	doc?: string;
}
interface ObjectModel {
	lattice: Record<string, LatticeNode>;
	axes: { subtype: { values: { name: string; value: number; class: string | null }[] } };
	companions: Record<string, { nodes?: Record<string, CompanionNode> } | string>;
	/** The records of several values answered together, which `methods[].record` names. */
	records?: Record<string, { doc: string; fields: { name: string; cType: string; canonical: string }[] }>;
	/**
	 * `byValue`: MEOS passes the class's values by value, and `cType` is then
	 * the type passed (a grid cell's `H3Index`), not the struct a pointer
	 * points to.
	 */
	classes: Record<string, { cType?: string; byValue?: boolean; methods: MethodEntry[]; operators?: MethodEntry[] }>;
}

/**
 * The object model with each member the catalog gives a `readableName`
 * (`everLessThan` on `eLessThan`, `temporalDwithin` on `tDwithin`) also stated
 * under that name, so the class carries the method of each name, built as every
 * member is built and overloaded with the members of its name. The catalog
 * states the names (parser/readable.py of MEOS-API); the binding keeps no rule
 * of its own, as #with_readable_names of MEOS.NET's tools/objectgen.py reads them.
 */
function withReadableNames(om: ObjectModel): ObjectModel {
	const also = (members: MethodEntry[] | undefined): MethodEntry[] =>
		[...(members ?? []), ...(members ?? []).filter(e => e.readableName)
			.map(e => ({ ...e, ooName: e.readableName as string }))];
	const classes: ObjectModel['classes'] = {};
	for (const [cls, spec] of Object.entries(om.classes)) {
		classes[cls] = { ...spec, methods: also(spec.methods), operators: also(spec.operators) };
	}
	return { ...om, classes };
}
interface Shape {
	outParams?: string[];
	arrayReturn?: {
		lengthFrom: { kind: string; name: string };
		element: { canonical: string };
		/** The function that releases the answered array, and what it holds with it. */
		releasedBy?: { function: string; param: string };
		/** The elements of one value of the answer, where a value is several of them (an (i, j) pair). */
		groupSize?: number;
	};
	inputArrays?: { param: string; lengthFrom: { kind: string; name: string }; element: { canonical: string } }[];
	outputArrays?: { param: string; lengthFrom?: { kind: string; name: string } }[];
	nullableResult?: string;
	/** The pointer parameters MEOS takes NULL for. */
	nullable?: string[];
	/** The value the SQL functions bind a C parameter to (`expand: "false"`). */
	boundArgs?: Record<string, string>;
}
/** A column of the rows a SQL signature answers (`sqlSignatures[].columns`). */
interface RowColumn {
	name: string;
	type: string;
	from: string;
	field?: string;
	element?: number;
	offset?: number;
}
interface RowSignature {
	args?: string[];
	ret?: string;
	retSet?: boolean;
	sqlName?: string;
	columns?: RowColumn[];
}
type RowFunction = IdlFunction & { sqlfn?: string; sqlSignatures?: RowSignature[] };
/** A piece of the answer the rows of a member are read off (#Generator.rowItems). */
interface RowItem {
	base: string;
	ts: string;
	array: boolean;
	param: string;
}
/**
 * Who owns a pointer the catalog states (MEOS-API's parser/ownership.py): of a
 * result, `ownership` caller or borrowed and the `release` freeing a value the
 * caller owns (`free`, or the releaser taking the pointer alone); of a pointer
 * parameter, `ownership` freed (the call frees it), replaced (the answer
 * replaces it), mutated (the call modifies it) or borrowed (the answer reads it
 * until it is released).
 */
type Owned = IdlFunction & {
	ownership?: 'caller' | 'borrowed';
	release?: string;
	params: (IdlFunction['params'][number] & {
		ownership?: 'freed' | 'replaced' | 'mutated' | 'borrowed';
		ownershipWhen?: string;
	})[];
};
/**
 * The layout of a block of rows a SQL signature takes (`sqlSignatures[].inputShape`):
 * the C parameters its elements, row by row, its rows, its columns and its count
 * fill, and either the C array true for its NULL elements or the value a NULL
 * element passes.
 */
interface BlockLayout {
	values: string;
	nulls?: string;
	rows?: string;
	columns?: string;
	count?: string;
	nullElement?: string;
}
interface Encoding {
	/** `host` for the time types a binding casts to its language's own,
	 *  `none` for a type no binding carries; absent for every other type. */
	bindingScope?: string;
	encodings?: string[];
	encoders?: Record<string, string>;
	decoders?: Record<string, string>;
	writers?: Record<string, Record<string, string>>;
	readers?: Record<string, Record<string, string>>;
}
/**
 * The two functions MEOS names from an enumeration that write and read its
 * values as text (`interptype_name`, `interptype_from_string`), as the catalog
 * states them in `enums[].text`.
 */
interface EnumText {
	name: string;
	fromString: string;
}
interface FullIdl extends Idl {
	objectModel: ObjectModel;
	structs: { name: string; sizeBytes?: number; fields: { name: string; canonical?: string; offset_bits: number }[] }[];
	enums: { name: string; values?: { name: string; value: number }[]; text?: EnumText }[];
	macros?: { name: string; value: unknown }[];
	typeEncodings?: Record<string, Encoding>;
	sourceCommit?: string;
	aggregates?: CatalogAggregate[];
}

/**
 * An aggregate of the catalog's `aggregates`: its SQL name, the name an engine
 * holding one function per name takes in place of it (`altSqlName`), and the
 * MEOS functions of its transition and final steps.
 */
interface CatalogAggregate {
	sqlName: string;
	altSqlName?: string;
	/** The SQL types of its arguments, the values' first. */
	args?: string[];
	transition?: { meos?: string };
	final?: { meos?: string };
}

// -------------------------------------------------------------------------
// THE MODEL
// -------------------------------------------------------------------------

/**
 * The C structs that carry the Temporal header and are discriminated by its
 * `subtype` field. A pointer to any of them is a Temporal at the surface and the
 * factory hands back the concrete class the header names, as #class_for_ctype
 * of MEOS.NET's tools/objectgen.py resolves them.
 */
const TEMPORAL_STRUCTS = new Set(['Temporal', 'TInstant', 'TSequence', 'TSequenceSet']);

/** The suffix a concrete class takes for each template subtype, as the siblings name them. */
const SUBTYPE_SUFFIX: Record<string, string> = { TInstant: 'Inst', TSequence: 'Seq', TSequenceSet: 'SeqSet' };

/** The struct field each root's runtime type is read from, as #factory_file of MEOS.NET reads it. */
const DISCRIMINATOR: Record<string, string> = {
	Temporal: 'temptype', Set: 'settype', Span: 'spantype', SpanSet: 'spansettype',
};

/**
 * The root whose header carries no MEOS type but the flag of its geodetic
 * class: the struct, its field and the C macro naming the flag, all three of
 * the catalog.
 */
const GEODETIC_FLAG: Record<string, { struct: string; field: string; macro: string }> = {
	Geo: { struct: 'GSERIALIZED', field: 'gflags', macro: 'LWFLAG_GEODETIC' },
};

const clean = (t: string) => t.replace(/\bconst\b/g, '').replace(/\bstruct\s+/g, '').replace(/\s+/g, ' ').trim();

/**
 * The class hierarchy the catalog defines, indexed for emission: the TypeScript
 * twin of #Model in MEOS.NET's tools/objectgen.py, built as its #_build builds it.
 */
class Model {
	readonly om: ObjectModel;
	readonly functions: Map<string, IdlFunction>;
	readonly parent = new Map<string, string | null>();
	readonly ctype = new Map<string, string>();
	readonly meostype = new Map<string, string>();
	readonly subtypeOf = new Map<string, string>();
	/** C struct -> the shallowest class a pointer to it is wrapped in. */
	readonly wrapRoot = new Map<string, string>();
	readonly doc = new Map<string, string>();
	/** The classes the catalog marks `byValue`, whose instances hold their value. */
	readonly byValue = new Set<string>();
	/** SQL type -> the class of its values (`tfloat` -> TFloat), read off each class's MEOS type. */
	readonly sqlClass = new Map<string, string>();

	/** Mirrors #_build of MEOS.NET's tools/objectgen.py, step for step. */
	constructor(readonly idl: FullIdl) {
		this.om = withReadableNames(idl.objectModel);
		this.functions = new Map(idl.functions.map(f => [f.name, f]));

		for (const [name, node] of Object.entries(this.om.lattice)) {
			this.parent.set(name, node.parent);
			if (node.doc) this.doc.set(name, node.doc);
			const temptypes = node.temptypes ?? [];
			if (node.kind === 'leaf' && temptypes.length === 1) this.meostype.set(name, temptypes[0]);
		}
		// The template subtypes are classes of their own, under the root.
		for (const v of this.om.axes.subtype.values)
			if (v.class) this.parent.set(v.class, 'Temporal');
		// A concrete class is `<leaf><suffix>`: it inherits the leaf's family
		// surface, and its instances are pointers to the template subtype's struct.
		for (const [leaf, node] of Object.entries(this.om.lattice)) {
			if (node.kind !== 'leaf') continue;
			for (const [subtype, suffix] of Object.entries(SUBTYPE_SUFFIX)) {
				const concrete = leaf + suffix;
				if (concrete in this.om.classes) {
					this.parent.set(concrete, leaf);
					this.subtypeOf.set(concrete, subtype);
				}
			}
		}
		for (const family of this.companionFamilies()) {
			const fam = this.om.companions[family] as { nodes: Record<string, CompanionNode> };
			for (const [name, node] of Object.entries(fam.nodes)) {
				if (name.startsWith('_')) continue;
				this.parent.set(name, node.parent);
				if (node.temptype) this.meostype.set(name, node.temptype);
				if (node.doc) this.doc.set(name, node.doc);
			}
		}
		// What a class's instances point to is the catalog's to say.
		for (const [name, spec] of Object.entries(this.om.classes))
			if (spec.cType) this.ctype.set(name, spec.cType);
		// A class MEOS passes by value holds its value, not a pointer: it is
		// wrapped from no pointer and extends no handle class, as GoMEOS's
		// objectgen.py declares one as a type over the flat layer's (#value_of).
		for (const [name, spec] of Object.entries(this.om.classes))
			if (spec.byValue && spec.cType) {
				this.byValue.add(name);
				this.parent.set(name, null);
			}
		for (const [name, t] of this.meostype) this.sqlClass.set(t.slice(2).toLowerCase(), name);
		for (const [name, ct] of this.ctype) {
			if (this.byValue.has(name)) continue;
			const best = this.wrapRoot.get(ct);
			if (best === undefined || this.depth(name) < this.depth(best)) this.wrapRoot.set(ct, name);
		}
	}

	companionFamilies(): string[] {
		return Object.keys(this.om.companions).filter(k => !k.startsWith('_'));
	}

	depth(cls: string): number {
		let d = 0;
		for (let p = this.parent.get(cls); p; p = this.parent.get(p)) d++;
		return d;
	}

	ancestors(cls: string): string[] {
		const out: string[] = [];
		for (let p = this.parent.get(cls); p; p = this.parent.get(p)) out.push(p);
		return out;
	}

	/** Every class the model defines, superclass before subclass. */
	classes(): string[] {
		const ordered: string[] = [];
		const emit = (n: string) => {
			if (ordered.includes(n)) return;
			const p = this.parent.get(n);
			if (p) emit(p);
			ordered.push(n);
		};
		[...this.parent.keys()].sort().forEach(emit);
		return ordered;
	}

	/**
	 * The release the catalog states for a value of the class (#release_of of
	 * MEOS.NET's tools/objectgen.py): the one `release` every function answering
	 * one value of its C type the caller owns states (`free` or a releaser's
	 * name), else undefined, where it states none or no single one. A
	 * `shape.arrayReturn` answers views into one block and states none.
	 */
	releaseOf(cls: string): string | undefined {
		let ct = this.ctype.get(cls);
		if (!ct) return undefined;
		if (TEMPORAL_STRUCTS.has(ct)) ct = 'Temporal';
		if (!this.releaseByCtype) {
			this.releaseByCtype = new Map();
			for (const f of this.idl.functions as Owned[]) {
				if (f.ownership !== 'caller' || (f as Owned & { shape?: Shape }).shape?.arrayReturn) continue;
				const c = clean(f.returnType.canonical);
				if (!c.endsWith('*') || c.endsWith('**')) continue;
				let base = c.slice(0, -1).trim();
				if (base === 'void') continue;
				if (TEMPORAL_STRUCTS.has(base)) base = 'Temporal';
				const set = this.releaseByCtype.get(base) ?? new Set<string | undefined>();
				set.add(f.release);
				this.releaseByCtype.set(base, set);
			}
		}
		const stated = this.releaseByCtype.get(ct);
		return stated?.size === 1 ? [...stated][0] : undefined;
	}
	private releaseByCtype?: Map<string, Set<string | undefined>>;

	/** The class a single pointer to this C type is wrapped in (#class_for_ctype). */
	classForCtype(cType: string): string | undefined {
		const c = clean(cType);
		if (!c.endsWith('*') || c.endsWith('**')) return undefined;
		const base = c.slice(0, -1).trim();
		if (TEMPORAL_STRUCTS.has(base)) return 'Temporal';
		return this.wrapRoot.get(base);
	}

	/** The geodetic and the planar class below `root`, as their traits state them. */
	byGeodetic(root: string): [string, string] {
		const below = Object.values(this.om.companions).flatMap(family =>
			typeof family === 'string' ? [] : Object.entries(family.nodes ?? {}).filter(([, node]) => node.parent === root));
		const geodetic = below.filter(([, node]) => node.traits?.includes('geodetic'));
		const planar = below.filter(([, node]) => !node.traits?.includes('geodetic'));
		if (geodetic.length !== 1 || planar.length !== 1)
			throw new Error(`${root} has ${geodetic.length} geodetic and ${planar.length} planar classes`);
		return [geodetic[0][0], planar[0][0]];
	}

	structOffset(struct: string, field: string): number {
		const s = this.idl.structs.find(x => x.name === struct);
		const f = s?.fields.find(x => x.name === field);
		if (!f) throw new Error(`${struct}.${field} is not in the catalog`);
		return f.offset_bits / 8;
	}

	/**
	 * The text pair of the enumeration a slot's C type names, so a member takes
	 * and answers its values as the SQL functions do, as text, through MEOS's
	 * own functions, and the binding names no value on its own; the lookup
	 * #enumValue makes for one value.
	 */
	enumText(cType: string): EnumText | undefined {
		const c = clean(cType).replace(/^enum\s+/, '');
		return this.idl.enums.find(e => e.name === c)?.text;
	}

	enumValue(enumName: string, valueName: string): number | undefined {
		return this.idl.enums.find(e => e.name === enumName)?.values?.find(v => v.name === valueName)?.value;
	}
}

// -------------------------------------------------------------------------
// MARSHALLING
// -------------------------------------------------------------------------

/**
 * How an element of an array MEOS answers is read off the heap, keyed by the C
 * type the element's canonical resolves to through the catalog's typedefs: the
 * C standard types only, as C_WIDTHS of FunctionsGenerator.ts is the one place
 * the flat surface writes a type by hand. A 64-bit integer is read as the flat
 * wrapper reads a scalar of the same width.
 */
const ELEMENT_READERS: Record<string, { ts: string; width: number; read: string; write: string }> = {
	'double': { ts: 'number', width: 8, read: '_v.getFloat64({o}, true)', write: '_v.setFloat64({o}, {x}, true)' },
	'float': { ts: 'number', width: 4, read: '_v.getFloat32({o}, true)', write: '_v.setFloat32({o}, {x}, true)' },
	'int': { ts: 'number', width: 4, read: '_v.getInt32({o}, true)', write: '_v.setInt32({o}, {x}, true)' },
	'int32_t': { ts: 'number', width: 4, read: '_v.getInt32({o}, true)', write: '_v.setInt32({o}, {x}, true)' },
	'int16_t': { ts: 'number', width: 2, read: '_v.getInt16({o}, true)', write: '_v.setInt16({o}, {x}, true)' },
	'uint16_t': { ts: 'number', width: 2, read: '_v.getUint16({o}, true)', write: '_v.setUint16({o}, {x}, true)' },
	'uint32_t': { ts: 'number', width: 4, read: '_v.getUint32({o}, true)', write: '_v.setUint32({o}, {x}, true)' },
	'int64_t': { ts: 'bigint', width: 8, read: '_v.getBigInt64({o}, true)', write: '_v.setBigInt64({o}, {x}, true)' },
	'uint64_t': { ts: 'bigint', width: 8, read: '_v.getBigUint64({o}, true)', write: '_v.setBigUint64({o}, {x}, true)' },
	'bool': { ts: 'boolean', width: 1, read: '_v.getUint8({o}) !== 0', write: '_v.setUint8({o}, {x} ? 1 : 0)' },
	'uint8_t': { ts: 'number', width: 1, read: '_v.getUint8({o})', write: '_v.setUint8({o}, {x})' },
};

/**
 * The deferral kinds, each declared whether or not it fires, so an empty row
 * reads as a measurement — as DEFERRAL_KINDS of MEOS.NET's tools/objectgen.py.
 */
const DEFERRAL_KINDS: Record<string, string> = {
	'function absent from the catalog':
		"The model assigns a method to a function the catalog's own function list does not carry.",
	'no emitted wrapper':
		'The flat surface emits no generated wrapper for the function, so the layer has no signature to build on.',
	'return needs a class':
		'The function answers a type no class stands for and no scalar or array rule reads.',
	'argument needs a class':
		'The function takes a type no class stands for and no marshalling rule reads.',
	'out-parameter needs a reader':
		'The function answers a value through a pointer no reader in this generator reads.',
	'overloads no argument test tells apart':
		'Two operators of one name take arguments no runtime test distinguishes (an int and a float are both a number), so the call cannot choose between them.',
	'name taken by a method':
		'A method of the class or an ancestor already has the name the operator would take.',
	'name taken by an ancestor':
		'An ancestor already has a method of this name with other parameters, and TypeScript has no overloading by argument type.',
	'aggregate served by several transitions':
		'Several transition functions serve one aggregate name over values of the class, and nothing in the values tells them apart.',
	'aggregate state not threadable':
		'The transition and the final function of the aggregate do not pass one state pointer from call to call.',
	'aggregate argument or result needs marshalling':
		'An argument of the transition or the result of the final function has no rule of this generator.',
	'takes the values of an array it is handed':
		'The catalog states the function frees or replaces an array argument (`params[].ownership`), whose values are objects the caller still holds, each released by its owner (#_own), so it stays in the flat layer.',
	'takes an argument, its answer read beside others':
		'The catalog states the function frees, replaces or keeps an argument (`params[].ownership`), and its answer is read beside values it writes, which the body giving the argument up (#_giveUp) or keeping it (#_keepAlive) does not read, so it stays in the flat layer.',
	'answers a value MEOS keeps':
		'The catalog states MEOS keeps the answer (`ownership` borrowed), and a value of this layer is one its owner releases, so it stays in the flat layer.',
	'rows the layer cannot read':
		'The catalog states the columns of the rows the function answers (`sqlSignatures[].columns`), and no record the layer builds reads them (#asRows).',
};

/** A struct carried as a value: its catalog size and each field's offset and reader. */
interface ValueStruct {
	size: number;
	fields: { name: string; offset: number; r: { ts: string; width: number; read: string; write: string } }[];
}
/** A struct read off an answered array, its MEOS values copied ({x} is the field's raw read). */
interface HeldStruct {
	size: number;
	fields: { name: string; ts: string; offset: number; read: string; value: string }[];
}
/** A struct written in place for a call; a field with no `write` is a string. */
interface WrittenStruct {
	size: number;
	fields: { name: string; ts: string; offset: number; write: string | undefined }[];
}

interface Emitted {
	fn: string;
	name: string;
	isStatic: boolean;
	params: { name: string; ts: string; optional?: boolean; default?: string }[];
	ret: string;
	body: string[];
	/** A helper the class's own dispatching method calls, never called from outside. */
	helper?: boolean;
	/** A member answering the records of the rows of its function (#asRows). */
	rows?: boolean;
	/** The comment above the method; the MEOS function by default. */
	doc?: string;
	/** The class each receiver class gets back (`returnInstantiations`). */
	returnPairs?: { receiverClass: string; returnClass: string }[];
	/** The signature of each overload a dispatching method chooses among, declared above it. */
	overloads?: Overload[];
}

/** One signature of a method, as an overload declaration states it. */
interface Overload {
	params: { name: string; ts: string; optional: boolean }[];
	ret: string;
}

/**
 * The portable spelling of each encoding the catalog's `typeEncodings` names,
 * the SQL dialect's (asText, asEWKT, asBinary, asHexWKB, asEWKB, asHexEWKB,
 * asMFJSON and their `from` readers), in the order #portableFormat prefers
 * them, as #FORMAT_SPELLING of the siblings' tools/objectgen.py.
 */
const FORMAT_SPELLING: Record<string, string> = {
	text: 'Text', ewkt: 'EWKT', wkb: 'Binary', hexwkb: 'HexWKB', ewkb: 'EWKB', hexewkb: 'HexEWKB', mfjson: 'MFJSON',
};

/**
 * The `ooName`s by which the model calls a reader or writer by its role, the
 * input and output functions and the hex ones of the point cloud types: the
 * object layer names none of them so (#portableName).
 */
const ROLE_NAMES = new Set(['in', 'out', 'hexIn', 'hexOut']);

/** The TypeScript twin of #Generator in MEOS.NET's tools/objectgen.py. */
class Generator {
	readonly deferred: { cls: string; member: string; kind: string; detail: string }[] = [];
	/** class -> method name -> its signature key, own only; ancestors are walked. */
	private readonly memberSigs = new Map<string, Map<string, string>>();
	private readonly staticSigs = new Map<string, Map<string, string>>();
	/** class -> C function -> the instance method behind it, own and inherited. */
	private readonly classFunctions = new Map<string, Map<string, Emitted>>();
	/** C function -> (class, static method), for the portable readers. */
	private readonly staticFunctions = new Map<string, { cls: string; m: Emitted }>();
	private readonly textWriter = new Map<string, string | undefined>();
	emitted = 0;
	/** Every member the classes declare, for the check of the structs a record shadows. */
	readonly members_: Emitted[] = [];

	/**
	 * The flat surface's type of its own -> the class MEOS passes by value over
	 * it: a `byValue` class whose `cType` the flat layer declares under its own
	 * name (H3Index over a bigint), as #value_of of GoMEOS's objectgen.py reads
	 * the class of a value beside #classForCtype reading the class of a pointer.
	 */
	private readonly valueOf: Map<string, string>;

	/** Takes the model and the flat signatures, as #Generator's __init__ takes the model. */
	constructor(private readonly m: Model, private readonly sigs: Map<string, WrapperSignature>) {
		const own = ownTypeAliases();
		this.valueOf = new Map([...m.byValue].map(c => [m.ctype.get(c)!, c] as [string, string]).filter(([ct]) => own.has(ct)));
	}

	/** The class MEOS passes by value over a slot of this TypeScript type, if any. */
	private valueClass(ts: string): string | undefined {
		return this.valueOf.get(ts);
	}

	/**
	 * The text pair of an enumeration slot whose two functions the flat surface
	 * emits, as #classForCtype names the class of a pointer slot: a pair the
	 * flat layer lacks leaves the slot a number.
	 */
	private flatText(cType: string): EnumText | undefined {
		const text = this.m.enumText(cType);
		return text && this.sigs.has(text.name) && this.sigs.has(text.fromString) ? text : undefined;
	}

	private defer(cls: string, member: string, kind: string, detail: string): undefined {
		this.deferred.push({ cls, member, kind, detail });
		return undefined;
	}

	/**
	 * The function releasing a value of the class where the catalog states one
	 * other than `free` (#Model.releaseOf): rtree_free, sptree_free,
	 * skiplist_free, a cursor's close, whose flat wrapper takes the pointer
	 * alone. Undefined for a value released with _free and for one the catalog
	 * states no release of (#unreleased).
	 */
	private classRelease(cls: string): string | undefined {
		const release = this.m.releaseOf(cls);
		return release && release !== 'free' && this.sigs.get(release)?.params.length === 1 ? release : undefined;
	}

	/**
	 * Whether the catalog states no release of a value of the class whole (a
	 * struct without a body, a value no single function frees), which its
	 * owner then leaves unreleased (#_keepAlive), as MEOS.NET's #unreleased.
	 */
	private unreleased(cls: string): boolean {
		return this.m.ctype.has(cls) && !this.m.byValue.has(cls) && this.m.releaseOf(cls) === undefined;
	}

	/**
	 * The arguments a call takes, as the catalog states them
	 * (`params[].ownership`): one it frees (`freed`) or that its answer
	 * replaces (`replaced`), whose owner gives it up after the call (#_giveUp).
	 */
	private taken(f: Owned): string[] {
		return f.params.filter(p => p.ownership === 'freed' || p.ownership === 'replaced').map(p => p.name);
	}

	/**
	 * The lines giving the arguments a call takes up (#_giveUp), those it takes
	 * only where a bool argument is true (`params[].ownershipWhen` names it) where
	 * it is: elsewhere the caller still holds them.
	 */
	private givesUp(f: Owned, objectOf: (n: string) => string): string[] {
		const by = new Map<string | undefined, string[]>();
		for (const n of this.taken(f)) {
			const when = f.params.find(p => p.name === n)?.ownershipWhen;
			by.set(when, [...(by.get(when) ?? []), objectOf(n)]);
		}
		return [...by].map(([when, values]) =>
			`${when === undefined ? '' : `if (${objectOf(when)}) `}_giveUp(${values.join(', ')});`);
	}

	/** The arguments the answer reads until it is released (`params[].ownership` borrowed). */
	private borrowedArgs(f: Owned): string[] {
		return f.params.filter(p => p.ownership === 'borrowed').map(p => p.name);
	}

	/** One method for one model entry, or a deferral: #method_for of MEOS.NET. */
	method(cls: string, entry: MethodEntry): Emitted | undefined {
		const oo = entry.ooName;
		const fname = entry.function;
		const f = this.m.functions.get(fname);
		if (!f) return this.defer(cls, oo, 'function absent from the catalog', `no catalog function ${fname}`);
		const sig = this.sigs.get(fname);
		if (!sig) return this.defer(cls, oo, 'no emitted wrapper', `${fname} has no generated wrapper`);
		const shape = (f as IdlFunction & { shape?: Shape }).shape ?? {};
		// The arguments the call takes and those its answer reads (#taken,
		// #borrowedArgs): a member taking the values of an array argument stays in
		// the flat layer, those values being objects the caller still holds.
		const owned = f as Owned;
		const taken = this.taken(owned);
		const kept = this.borrowedArgs(owned);
		if (taken.some(n => (shape.inputArrays ?? []).some(a => a.param === n)))
			return this.defer(cls, oo, 'takes the values of an array it is handed',
				`${fname} frees or replaces the values of an array argument`);

		let params = [...sig.params];
		const recv = this.m.ctype.get(cls);
		let isStatic = true;
		const args = new Map<string, string>();
		// The receiver is a pointer the wrapper takes as one: the flat surface
		// passes a `text *` as a JavaScript string, which no handle holds. An
		// operator the model reflects onto its right operand (`receiver: right`,
		// rsub) is called on its SECOND parameter.
		const at = entry.receiver === 'right' ? 1 : 0;
		const otherName = entry.role === 'operator' ? sig.params[1 - at]?.name : undefined;
		const r = params[at];
		if (entry.receiver === 'none') {
			// An operation with no SQL commutator onto its right operand
			// (`receiver: none`, sub_float_tfloat) is a static member taking both
			// operands, `TFloat.sub(10, t)`, as #operator_methods of GoMEOS's
			// tools/objectgen.py and #method_for of MEOS.NET's emit it.
			isStatic = true;
		} else if (entry.role === 'constructor' && this.builtOfAnother(cls, f)) {
			// Its first argument is no value of the class (#builtOfAnother), so it
			// has no receiver: `TCBuffer.make(tpoint, tfloat)`.
			isStatic = true;
		} else if (r && recv && r.ts === 'Ptr' && clean(r.canonical) === `${recv} *`) {
			isStatic = false;
			args.set(r.name, 'this.ptr');
			params = params.filter((_p, i) => i !== at);
		} else if (r && this.m.byValue.has(cls) && this.valueClass(r.ts) === cls) {
			// A receiver MEOS takes by value, which the instance holds (#valueOf).
			isStatic = false;
			args.set(r.name, 'this.value');
			params = params.filter((_p, i) => i !== at);
		} else if (entry.role === 'operator' && at === 0 && r?.ts === 'string' && clean(r.canonical) === 'text *') {
			// A `text *` receiver the flat surface takes as a JavaScript string
			// (`ever_eq_text_ttext`): the class's members on a text are statics
			// taking it as one (`Text.hash(txt, ...)`, #method), and an operator on
			// a text is one too, its text the first argument, as MEOS.NET's
			// `Text.EverEq(TText)` calls the same function on its own handle.
			isStatic = true;
		} else if (entry.role === 'operator') {
			return this.defer(cls, oo, 'argument needs a class',
				`${fname} takes its receiver as ${r ? clean(r.canonical) : 'nothing'}, which no handle holds`);
		}

		const setup: string[] = [];
		const teardown: string[] = [];
		const outReads: { param: string; ts: string; expr: string }[] = [];
		const decl: { name: string; ts: string }[] = [];

		// An array ARGUMENT is one parameter to the caller and two to MEOS, the
		// pointer and its length; which parameters those are is the catalog's to say.
		const inputArrays = new Map((shape.inputArrays ?? []).map(a => [a.param, a]));
		const lengthOf = new Map<string, string>();
		// An array MEOS takes as NULL (`shape.nullable`, as `zcoords` of
		// tpointseq_make_coords) is also `null`, which crosses as a null pointer, as
		// #nullableParam passes a value. The arrays MEOS always reads state the count
		// first, a null one counting no elements.
		const nullArrays = new Set((shape.nullable ?? []).filter(n => inputArrays.has(n)));
		// The arrays MEOS reads a NULL element of (`params[].nullableElements`), as
		// #call_body of MEOS.NET's tools/objectgen.py takes them.
		const nullElements = new Set(f.params.filter(q => q.nullableElements).map(q => q.name));
		const countedFirst = [...(shape.inputArrays ?? [])]
			.sort((a, b) => Number(nullArrays.has(a.param)) - Number(nullArrays.has(b.param)));
		for (const a of countedFirst)
			if (a.lengthFrom.kind === 'param' && !lengthOf.has(a.lengthFrom.name)) lengthOf.set(a.lengthFrom.name, a.param);

		// A block of rows a signature's layout states (`sqlSignatures[].inputShape`), as
		// #sig_call_block of MobilityDuck's tools/codegen_duck_udfs.py reads one: one
		// argument to the caller, a list of rows of the same length, and to MEOS its
		// elements row by row, its rows, its columns, its count and its NULL flags,
		// the parameters other than its elements taking no argument of their own.
		// A layout stating neither rows nor columns is a list, its elements and its
		// count, which `shape.inputArrays` states too, so the array argument below
		// takes it: meos_pc_schema_register_dims reads its `dims` that way.
		const blockOf = new Map<string, BlockLayout>();
		const blockPart = new Set<string>();
		for (const s of (f as IdlFunction & { sqlSignatures?: { inputShape?: Record<string, BlockLayout> }[] })
			.sqlSignatures ?? [])
			for (const lay of Object.values(s.inputShape ?? {})) {
				if (!lay.rows && !lay.columns) continue;
				blockOf.set(lay.values, lay);
				for (const part of [lay.nulls, lay.rows, lay.columns, lay.count])
					if (part) blockPart.add(part);
			}

		// An answered array's length, which MEOS writes through the parameter the
		// shape names.
		const arrayReturn = shape.arrayReturn;
		// With no array answered, the arrays MEOS fills state the count
		// themselves (`outputArrays[].lengthFrom`), as #_output_array_wrapper of
		// MEOS.NET's tools/codegen.py takes it from the first of them.
		const ownLength = (shape.outputArrays ?? []).find(a => a.lengthFrom?.kind === 'param')?.lengthFrom;
		const countOut = arrayReturn?.lengthFrom.kind === 'param' ? arrayReturn.lengthFrom.name
			: !arrayReturn && ownLength ? ownLength.name : undefined;
		// The length of a byte buffer MEOS answers, written through `size_t *`.
		const outs = new Set(shape.outParams ?? []);
		// The arrays MEOS fills beside the answered one, read with it.
		const outputArrays = new Set((shape.outputArrays ?? []).map(a => a.param));
		const outArrays: { param: string; slot: string; read: { ts: string; width: number; expr: string } }[] = [];
		const sizeOut = params.find(p => outs.has(p.name) && clean(p.canonical) === 'size_t *'
			&& clean(sig.retCanonical) === 'uint8_t *');

		for (const p of params) {
			if (blockPart.has(p.name)) continue;
			const block = blockOf.get(p.name);
			if (block) {
				const scalar = ELEMENT_READERS[this.resolve(clean(p.canonical).replace(/\s*\*$/, ''))];
				if (!scalar)
					return this.defer(cls, oo, 'argument needs a class',
						`block ${p.name} of type ${clean(p.canonical)} has no element writer`);
				const v = p.tsName, t = temp(p.name), w = scalar.width;
				const optional = (shape.nullable ?? []).includes(p.name);
				decl.push({ name: v, ts: `(${scalar.ts} | null)[][]${optional ? ' | null' : ''}` });
				const nullValue = block.nullElement === undefined ? undefined
					: scalar.ts === 'boolean' ? String(block.nullElement === 'true') : block.nullElement;
				setup.push(
					`const ${t}Rows = ${v} ? ${v}.length : 0;`,
					`const ${t}Cols = ${t}Rows ? ${v}![0].length : 0;`,
					`if (${v} && (${t}Rows === 0 || ${t}Cols === 0)) throw new Error('An array of values of a block of pixels has one or two dimensions, not 0');`,
					`if (${v} && ${v}.some(_r => _r.length !== ${t}Cols)) throw new Error('multidimensional arrays must have array expressions with matching dimensions');`,
					`const ${t} = ${v} ? _alloc(${t}Rows * ${t}Cols * ${w}) : 0;`);
				if (block.nulls) setup.push(`const ${t}Nulls = ${v} ? _alloc(${t}Rows * ${t}Cols) : 0;`);
				const onNull = block.nulls ? `_n.setUint8(_i, 1);`
					: `${scalar.write.replace('{o}', `_i * ${w}`).replace('{x}', nullValue ?? '0')};`;
				setup.push(
					`if (${v}) { const _v = _view(${t}, ${t}Rows * ${t}Cols * ${w});` +
					(block.nulls ? ` const _n = _view(${t}Nulls, ${t}Rows * ${t}Cols);` : '') +
					` ${v}.flat().forEach((_x, _i) => { if (_x === null) { ${onNull} } else { ${scalar.write.replace('{o}', `_i * ${w}`).replace('{x}', '_x')}; } }); }`);
				teardown.push(`if (${t}) _free(${t});`);
				if (block.nulls) teardown.push(`if (${t}Nulls) _free(${t}Nulls);`);
				args.set(p.name, t);
				if (block.nulls) args.set(block.nulls, `${t}Nulls`);
				if (block.rows) args.set(block.rows, `${t}Rows`);
				if (block.columns) args.set(block.columns, `${t}Cols`);
				if (block.count) args.set(block.count, `${t}Rows * ${t}Cols`);
				continue;
			}
			if (p.name === countOut && clean(p.canonical) === 'int *') {
				setup.push(`const _count = _alloc(4);`);
				teardown.push(`_free(_count);`);
				args.set(p.name, '_count');
				continue;
			}
			if (sizeOut && p.name === sizeOut.name) {
				args.set(p.name, '_sizeOut');
				continue;
			}
			if (outputArrays.has(p.name) && countOut) {
				// An array MEOS fills beside the one it answers, as many values as the
				// count states (`outputArrays`): MEOS writes the array's address into
				// the slot, and the method reads it as it reads the answered array.
				// `int64_t **values` points at the slot of an array of `int64_t`, and
				// `Jsonb ***values` at the slot of an array of `Jsonb *`.
				const elem = clean(p.canonical).replace(/\s*\*\s*\*$/, '').trim();
				const read = this.arrayElement(elem, f.params.find(q => q.name === p.name)?.typedef);
				if (!read)
					return this.defer(cls, oo, 'out-parameter needs a reader',
						`out-parameter ${p.name} of type ${clean(p.canonical)}`);
				const tmp = temp(p.name);
				setup.push(`const ${tmp} = _alloc(8);`);
				teardown.push(`_free(${tmp});`);
				args.set(p.name, tmp);
				outArrays.push({ param: p.name, slot: tmp, read });
				continue;
			}
			// A pointer to a MEOS value is the value itself, handed over for the call
			// to fill (`rtree_search_span(..., MeosArray *result)`), so it stays an
			// ordinary argument, as #answer of MEOS.NET's tools/objectgen.py reads it.
			if (outs.has(p.name) && !this.m.classForCtype(p.canonical)) {
				// A scalar MEOS writes through a single pointer, read back after the
				// call as OUT_PARAM_READERS of MEOS.NET's tools/objectgen.py reads it,
				// or a MEOS value whose address it writes (`T **`), wrapped in its
				// class as #wrapped_out_reader there wraps it.
				const pointee = clean(p.canonical).replace(/\*$/, '').trim();
				const handle = clean(p.canonical).endsWith('**') ? this.m.classForCtype(pointee) : undefined;
				const reader = clean(p.canonical).endsWith('**') ? undefined : ELEMENT_READERS[this.resolve(pointee)];
				if (!reader && !handle)
					return this.defer(cls, oo, 'out-parameter needs a reader',
						`out-parameter ${p.name} of type ${clean(p.canonical)}`);
				const tmp = temp(p.name);
				const width = reader ? reader.width : 8;
				setup.push(`const ${tmp} = _alloc(${width});`);
				teardown.push(`_free(${tmp});`);
				args.set(p.name, tmp);
				if (handle) {
					outReads.push({ param: p.name, ts: handle, expr: `wrap${this.rootOf(handle)}(Number(_view(${tmp}, 8).getBigUint64(0, true))) as ${handle}` });
					continue;
				}
				const kept = pointee === 'TimestampTz' || pointee === 'DateADT' ? pointee : reader!.ts;
				outReads.push({ param: p.name, ts: kept, expr: `((_v: DataView) => ${reader!.read.replace('{o}', '0')})(_view(${tmp}, ${reader!.width}))` });
				continue;
			}
			if (lengthOf.has(p.name)) {
				// A length of 64 bits (size_t) is a bigint in the flat layer.
				const counted = lengthOf.get(p.name)!;
				const len = nullArrays.has(counted) ? `(${safe(counted)}?.length ?? 0)` : `${safe(counted)}.length`;
				args.set(p.name, p.ts === 'bigint' ? `BigInt(${len})` : len);
				continue;
			}
			const arr = inputArrays.get(p.name);
			const isNull = nullArrays.has(p.name) ? `${p.tsName} === null` : undefined;
			const orNull = isNull ? ' | null' : '';
			const unlessNull = isNull ? `${isNull} ? 0 : ` : '';
			const freed = (t: string) => isNull ? `if (${t}) _free(${t});` : `_free(${t});`;
			if (arr && clean(arr.element.canonical) === 'text *') {
				// An array of texts is an array of strings, as a `text *` the flat
				// layer takes alone is a string: each is made a text (F.makeText)
				// for the call and freed after it.
				const tmp = temp(p.name);
				const someNull = nullElements.has(p.name);
				decl.push({ name: p.tsName, ts: `${someNull ? '(string | null)' : 'string'}[]${orNull}` });
				setup.push(`const ${tmp}_t = ${isNull ? `${isNull} ? [] : ` : ''}${p.tsName}.map(x => ${someNull ? '_textOrNull(x)' : 'F.makeText(x)'});`,
					`const ${tmp} = ${unlessNull}_ptrArray(${tmp}_t);`);
				teardown.push(freed(tmp), `${tmp}_t.forEach(x => ${someNull ? '{ if (x) _free(x); }' : '_free(x)'});`);
				args.set(p.name, tmp);
				continue;
			}
			if (arr) {
				const elem = this.m.classForCtype(arr.element.canonical);
				// An array of structs a class stands for, laid out inline: each
				// value's bytes are copied into one buffer at the struct's stride.
				const owner = this.m.wrapRoot.get(clean(arr.element.canonical));
				const stride = owner && this.inlineSize(clean(arr.element.canonical));
				if (!elem && owner && stride) {
					decl.push({ name: p.tsName, ts: `${owner}[]${orNull}` });
					const tmp = temp(p.name);
					setup.push(`const ${tmp} = ${unlessNull}_structArray(${p.tsName}.map(x => x.ptr), ${stride});`);
					teardown.push(freed(tmp));
					args.set(p.name, tmp);
					continue;
				}
				// An array of scalars: WKB bytes are a Uint8Array copied in whole,
				// every other scalar is written at its width, as MEOS.NET pins the
				// caller's own array of scalars (#call_body there).
				const scalar = elem ? undefined : ELEMENT_READERS[this.resolve(clean(arr.element.canonical))];
				if (!elem && scalar) {
					const tmp = temp(p.name);
					if (scalar.width === 1 && scalar.ts === 'number') {
						decl.push({ name: p.tsName, ts: `Uint8Array${orNull}` });
						setup.push(`const ${tmp} = ${unlessNull}_bytes(${p.tsName});`);
					} else {
						// The values of a class MEOS passes by value (the slot's
						// `typedef`, #arrayElement) are written as the values they hold.
						const value = this.valueClass(f.params.find(q => q.name === p.name)?.typedef ?? '');
						decl.push({ name: p.tsName, ts: `${value ?? scalar.ts}[]${orNull}` });
						const w = scalar.width;
						setup.push(`const ${tmp} = ${unlessNull}_alloc(Math.max(${p.tsName}.length, 1) * ${w});`,
							`${isNull ? `if (${p.tsName} !== null) ` : ''}{ const _v = _view(${tmp}, Math.max(${p.tsName}.length, 1) * ${w}); ${p.tsName}.forEach((_x, _i) => ${scalar.write.replace('{o}', `_i * ${w}`).replace('{x}', value ? '_x.value' : '_x')}); }`);
					}
					teardown.push(freed(tmp));
					args.set(p.name, tmp);
					continue;
				}
				// An array of structs of scalars and strings no class stands for, laid
				// out in place for the call (#written_struct of MEOS.NET); the block
				// and every string in it are freed after the call.
				const written = elem ? undefined : clean(arr.element.canonical);
				if (written && this.writtenStruct(written)) {
					this.usedWritten.add(written);
					decl.push({ name: p.tsName, ts: `${written}[]${orNull}` });
					const tmp = temp(p.name);
					setup.push(`const ${tmp}Strs: Ptr[] = [];`, `const ${tmp} = ${unlessNull}_write${written}Array(${p.tsName}, ${tmp}Strs);`);
					teardown.push(`${tmp}Strs.forEach(_free);`, freed(tmp));
					args.set(p.name, tmp);
					continue;
				}
				if (!elem)
					return this.defer(cls, oo, 'argument needs a class',
						`argument ${p.name} is an array of ${clean(arr.element.canonical)}, which has no class`);
				decl.push({ name: p.tsName, ts: `${elem}[]${orNull}` });
				const tmp = temp(p.name);
				setup.push(`const ${tmp} = ${unlessNull}_ptrArray(${p.tsName}.map(x => x.ptr));`);
				teardown.push(freed(tmp));
				args.set(p.name, tmp);
				continue;
			}
			const mapped = this.nullableParam(p, (shape.nullable ?? []).includes(p.name));
			if (!mapped)
				return this.defer(cls, oo, 'argument needs a class',
					`argument ${p.name} of type ${clean(p.canonical)} needs marshalling`);
			// The other operand of an operator, typed as the class its SQL
			// signatures instantiate it to (`otherClass`, a class below the one the
			// C type names), so the method states what it takes and a dispatcher
			// can tell its overloads apart.
			let ts = mapped.ts;
			if (p.name === otherName && entry.otherClass && entry.otherClass !== ts
				&& this.m.ancestors(entry.otherClass).includes(ts))
				ts = entry.otherClass;
			decl.push({ name: p.tsName, ts });
			args.set(p.name, mapped.arg);
			if (mapped.setup) setup.push(mapped.setup);
			if (mapped.teardown) teardown.push(mapped.teardown);
		}

		const call = `F.${fname}(${sig.params.map(p => args.get(p.name)!).join(', ')})`;
		// A null answer is an answer only where the catalog says MEOS returns one
		// (`nullableResult`), where the wrapper folds a bool+result call, or where
		// the catalog states MEOS answers nothing (`noAnswerTest`, a false `bool`).
		const nullable = shape.nullableResult !== undefined || sig.folded || sig.noAnswer;
		let ret: string;
		let body: string[];

		if (outReads.length && sig.ret !== 'boolean' && !sig.folded && !arrayReturn && !sizeOut) {
			// A return that is an answer of its own, with the values MEOS writes
			// beside it: the method answers them together, in the order MEOS
			// declares them, as MEOS.NET's #answer does.
			const r = this.returned(sig, nullable);
			if (!r || nullable)
				return this.defer(cls, oo, 'out-parameter needs a reader',
					`${outReads.length} value(s) answered beside a ${sig.retCanonical} return`);
			const rec = this.answeredRecord(entry, outReads, { ts: r.ts, expr: '_r' });
			ret = rec?.ts ?? `[${[r.ts, ...outReads.map(o => o.ts)].join(', ')}]`;
			body = [`const _r = ${r.wrap.replace('$', call)};`,
				`return ${rec?.expr ?? `[_r, ${outReads.map(o => o.expr).join(', ')}]`};`];
		} else if (outReads.length) {
			// A `bool` beside the values MEOS writes says whether they exist, so
			// the method answers the value, or the values together, or null, as
			// MEOS.NET's #answer does.
			if (sig.ret !== 'boolean' || sig.folded || arrayReturn || sizeOut)
				return this.defer(cls, oo, 'out-parameter needs a reader',
					`${outReads.length} value(s) answered beside a ${sig.retCanonical} return`);
			const rec = this.answeredRecord(entry, outReads);
			const one = outReads.length === 1;
			ret = `${rec?.ts ?? (one ? outReads[0].ts : `[${outReads.map(o => o.ts).join(', ')}]`)} | null`;
			body = [`if (!${call}) return null;`,
				`return ${rec?.expr ?? (one ? outReads[0].expr : `[${outReads.map(o => o.expr).join(', ')}]`)};`];
		} else if (outArrays.length && !arrayReturn && countOut && args.get(countOut) === '_count') {
			// One value answered beside the arrays MEOS fills, all of the count it
			// writes (`tpoint_as_mvtgeom`: a geometry and the time of each of its
			// vertices). A null answer or a false `bool` says MEOS answered nothing
			// and wrote nothing, so the method answers null, as the `bool` case of
			// #_output_array_wrapper of MEOS.NET's tools/codegen.py does; a `bool`
			// is that answer alone, any other value is answered with the arrays.
			const found = sig.ret === 'boolean';
			const r = found ? undefined : this.returned(sig, false);
			if (!found && !r)
				return this.defer(cls, oo, 'return needs a class',
					`${clean(sig.retCanonical)} answered beside output arrays`);
			const pieces = [...(r ? [r.ts] : []), ...outArrays.map(o => `${o.read.ts}[]`)];
			ret = `${pieces.length === 1 ? pieces[0] : `[${pieces.join(', ')}]`} | null`;
			body = [
				`const _r = ${call};`,
				`if (!_r) return null;`,
				`const _n = _view(_count, 4).getInt32(0, true);`,
				...outArrays.map((o, k) => `const _a${k} = Number(_view(${o.slot}, 8).getBigUint64(0, true));`),
				`try {`,
			];
			outArrays.forEach((o, k) => {
				body.push(`\tconst _o${k}: ${o.read.ts}[] = [];`,
					`\tif (_a${k}) { const _arr = _a${k}; const _v = _view(_arr, _n * ${o.read.width}); `
					+ `for (let _i = 0; _i < _n; _i++) _o${k}.push(${o.read.expr.replace('{o}', `_i * ${o.read.width}`)}); }`);
			});
			const outs = [...(r ? [r.wrap.replace('$', '_r')] : []), ...outArrays.map((_o, k) => `_o${k}`)];
			body.push(`\treturn ${outs.length === 1 ? outs[0] : `[${outs.join(', ')}]`};`, `} finally {`,
				...outArrays.map((_o, k) => `\tif (_a${k}) _free(_a${k});`), `}`);
		} else if (outArrays.length && arrayReturn && countOut && args.get(countOut) === '_count') {
			// The answered array with the arrays MEOS fills beside it, all of the
			// count MEOS writes, answered together in the order MEOS declares them;
			// MEOS allocates each, and the method frees each after reading it.
			const read = this.arrayElement(arrayReturn.element.canonical, f.returnType.typedef);
			if (!read)
				return this.defer(cls, oo, 'return needs a class',
					`array of ${clean(arrayReturn.element.canonical)} needs a reader`);
			const all = [{ ptr: '_a0', read }, ...outArrays.map((o, k) => ({ ptr: `_a${k + 1}`, read: o.read, slot: o.slot }))];
			// The arrays the catalog names a record of are that record
			// (#answeredRecord), and an array flagging the absent elements of the
			// answered one (`arrayShape.nulls`: the nodata pixels of dumpValues)
			// is read into it, a flagged element null, as a block a method takes
			// holds one.
			const answered = (lists: string[]) => this.answeredRecord(entry,
				outArrays.map((o, k) => ({ param: o.param, ts: `${o.read.ts}[]`, expr: lists[k + 1] })),
				{ ts: `${read.ts}[]`, expr: lists[0] });
			const flags = ((f as IdlFunction & { sqlSignatures?: { arrayShape?: { nulls?: string } }[] }).sqlSignatures ?? [])
				.map(s => s.arrayShape?.nulls).find(Boolean);
			const flagged = flags !== undefined && outArrays.length === 1 && outArrays[0].param === flags;
			const none = all.map(() => '[]');
			const lists = all.map((_a, k) => `_o${k}`);
			ret = flagged ? `(${read.ts} | null)[]`
				: answered(lists)?.ts ?? `[${all.map(a => `${a.read.ts}[]`).join(', ')}]`;
			body = [
				`const _a0 = ${call};`,
				`if (!_a0) return ${flagged ? '[]' : answered(none)?.expr ?? `[${none.join(', ')}]`};`,
				`const _n = _view(_count, 4).getInt32(0, true);`,
				...all.slice(1).map(a => `const ${a.ptr} = Number(_view(${(a as { slot: string }).slot}, 8).getBigUint64(0, true));`),
				`try {`,
			];
			all.forEach((a, k) => {
				body.push(`\tconst _o${k}: ${a.read.ts}[] = [];`,
					`\tif (${a.ptr}) { const _arr = ${a.ptr}; const _v = _view(_arr, _n * ${a.read.width}); `
					+ `for (let _i = 0; _i < _n; _i++) _o${k}.push(${a.read.expr.replace('{o}', `_i * ${a.read.width}`)}); }`);
			});
			body.push(`\treturn ${flagged ? '_o0.map((_v, _i) => _o1[_i] ? null : _v)'
				: answered(lists)?.expr ?? `[${lists.join(', ')}]`};`, `} finally {`,
				...all.map(a => `\tif (${a.ptr}) _free(${a.ptr});`), `}`);
		} else if (arrayReturn && countOut && args.get(countOut) === '_count'
			&& this.heldStruct(clean(arrayReturn.element.canonical))) {
			// An array of structs holding MEOS values: each element is read with
			// copies of what it holds, then the array is released, values with it,
			// by the function the catalog names (`releasedBy`), as
			// #held_struct_array of MEOS.NET's tools/objectgen.py does.
			const name = clean(arrayReturn.element.canonical);
			const s = this.heldStruct(name)!;
			const release = arrayReturn.releasedBy?.function;
			if (!release || this.sigs.get(release)?.params.length !== 2)
				return this.defer(cls, oo, 'return needs a class',
					`array of ${name} holds MEOS values and the catalog names no function releasing it`);
			this.usedHeld.add(name);
			ret = `${name}[]`;
			body = [
				`const _arr = ${call};`,
				`if (!_arr) return [];`,
				`const _n = _view(_count, 4).getInt32(0, true);`,
				`try {`,
				`\tconst _out: ${name}[] = [];`,
				`\tfor (let _i = 0; _i < _n; _i++) _out.push(_held${name}(_arr + _i * ${s.size}));`,
				`\treturn _out;`,
				`} finally {`,
				`\tF.${release}(_arr, _n);`,
				`}`,
			];
		} else if (arrayReturn && countOut && (args.get(countOut) === '_count' || lengthOf.has(countOut))) {
			// The length is the one MEOS writes, or that of the array it takes: one
			// element for each value of it (`asTextArray`).
			const length = lengthOf.has(countOut) ? args.get(countOut)
				: '_view(_count, 4).getInt32(0, true)';
			const read = this.arrayElement(arrayReturn.element.canonical, f.returnType.typedef);
			if (!read)
				return this.defer(cls, oo, 'return needs a class',
					`array of ${clean(arrayReturn.element.canonical)} needs a reader`);
			ret = `${read.ts}[]`;
			body = [
				`const _arr = ${call};`,
				`if (!_arr) return [];`,
				`try {`,
				`\tconst _n = ${length};`,
				`\tconst _v = _view(_arr, _n * ${read.width});`,
				`\tconst _out: ${read.ts}[] = [];`,
				`\tfor (let _i = 0; _i < _n; _i++) _out.push(${read.expr.replace('{o}', `_i * ${read.width}`)});`,
				`\treturn _out;`,
				`} finally {`,
				`\t_free(_arr);`,
				`}`,
			];
		} else if (arrayReturn) {
			return this.defer(cls, oo, 'return needs a class',
				`array of ${clean(arrayReturn.element.canonical)} whose length is not an int * out-parameter`);
		} else if (sizeOut) {
			ret = 'Uint8Array';
			body = [`return F.readWkb(_sizeOut => ${call});`];
		} else {
			const r = this.returned(sig, nullable);
			if (!r)
				return this.defer(cls, oo, 'return needs a class', `return ${sig.retCanonical} needs wrapping`);
			let { ts, wrap } = r;
			// A result MEOS keeps (`ownership` borrowed) is a value no owner of this
			// layer releases, so a member answering one as a class stays in the
			// flat layer.
			if (owned.ownership === 'borrowed' && /^wrap\w+\(/.test(wrap))
				return this.defer(cls, oo, 'answers a value MEOS keeps', `${fname} answers a value MEOS keeps`);
			// A constructor the model assigns to this class answers this class, and so
			// does a static member whose every SQL signature answers the SQL type of
			// the class (geom_from_ewkt answers a geometry): the factory already wraps
			// the pointer in the class its header names, so only the static type
			// narrows from the struct's root to it.
			// The template subtypes (TSequence) hold no instances of their own: a
			// sequence is the concrete <leaf>Seq the factory picks, under its leaf.
			const answered = ts.replace(/ \| null$/, '');
			const template = this.m.om.axes.subtype.values.some(v => v.class === cls);
			const rets = isStatic ? ((f as RowFunction).sqlSignatures ?? []).map(s => s.ret) : [];
			const ofClass = rets.length > 0 && rets.every(t => t && this.m.sqlClass.get(t) === cls);
			if ((entry.role === 'constructor' || ofClass) && !template && answered !== cls && this.m.ancestors(cls).includes(answered)) {
				const narrowed = ts.endsWith(' | null') ? `${cls} | null` : cls;
				wrap = wrap.replace(` as ${ts}`, ` as ${narrowed}`);
				ts = narrowed;
			}
			// A member the model states answers its receiver's own type
			// (`answersReceiver`, every SQL signature answering the receiver's SQL
			// type) answers the class it is called on, where the C return names the
			// template: IntSpan.expand answers an IntSpan, not a Span.
			// A class held by value builds its answer as itself (`new H3Index`),
			// which is not the `this` of a subclass, so it answers its own class.
			else if (!isStatic && entry.answersReceiver && !this.m.byValue.has(cls)
				&& (answered === cls || this.m.ancestors(cls).includes(answered))) {
				const narrowed = ts.endsWith(' | null') ? 'this | null' : 'this';
				wrap = wrap.replace(` as ${ts}`, ` as ${narrowed}`);
				ts = narrowed;
			}
			ret = ts;
			const answer = wrap === '$' ? call : wrap.replace('$', call);
			// The object each argument of the call is: the receiver is `this`.
			const objectOf = (n: string) => {
				const i = sig.params.findIndex(q => q.name === n);
				return !isStatic && i === at ? 'this' : sig.params[i].tsName;
			};
			if (taken.length || kept.length) {
				// The arguments the call takes are its after it, so their owners give
				// them up (#_giveUp) before the answer is wrapped: MEOS may answer the
				// pointer it took (an append with room for the instant), whose owner is
				// the one #_own makes for the answer. The answer reads the borrowed
				// arguments until it is released, so its owner holds theirs
				// (#_keepAlive).
				const giveUp = this.givesUp(owned, objectOf);
				if (ret === 'void')
					body = [`${answer};`, ...giveUp];
				else if (taken.length && wrap !== '$')
					body = [`const _raw = ${call};`, ...giveUp, `const _answer = ${wrap.replace('$', '_raw')};`];
				else
					body = [`const _answer = ${answer};`, ...giveUp];
				if (kept.length)
					body.push(`_keepAlive(_answer, [${kept.map(objectOf).join(', ')}]);`);
				if (ret !== 'void') body.push('return _answer;');
			} else
				body = [wrap === '$' ? (ret === 'void' ? `${call};` : `return ${call};`) : `return ${answer};`];
		}
		if ((taken.length || kept.length) && !body.some(l => l.includes('_giveUp') || l.includes('_keepAlive')))
			return this.defer(cls, oo, 'takes an argument, its answer read beside others',
				`${fname} takes or keeps an argument and its body reads more than one answer`);

		// MEOS reads the arrays of one count in step, so a shorter one is read past
		// its end; the call refuses them, as #call_body of MEOS.NET's
		// tools/objectgen.py does (method.parallel there).
		for (const count of lengthOf.keys()) {
			const names = (shape.inputArrays ?? [])
				.filter(a => a.lengthFrom.kind === 'param' && a.lengthFrom.name === count)
				.map(a => sig.params.find(q => q.name === a.param)!.tsName)
				.filter(t => decl.some(d => d.name === t));
			if (names.length < 2) continue;
			const first = safe(lengthOf.get(count)!);
			const test = names.filter(t => t !== first).map(t => {
				const differs = `${first}.length !== ${t}.length`;
				return [...nullArrays].some(n => safe(n) === t) ? `(${t} !== null && ${differs})` : differs;
			}).join(' || ');
			const named = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
			setup.unshift(`if (${test}) throw new RangeError('${named} are read in step, so they hold the same number of elements');`);
		}

		// MobilityDB refuses a NULL element of an array, so the call refuses a null
		// one before anything is allocated, as #call_body of MEOS.NET's
		// tools/objectgen.py does. The bytes of a Uint8Array are never null, and MEOS
		// reads the NULL elements of the arrays in `nullElements`.
		for (const a of [...inputArrays.values()].reverse()) {
			if (nullElements.has(a.param)) continue;
			const taken = decl.find(d => d.name === sig.params.find(q => q.name === a.param)?.tsName);
			if (taken && !taken.ts.startsWith('Uint8Array')) setup.unshift(`_refuseNull(${taken.name});`);
		}

		if (teardown.length)
			body = [...setup, 'try {', ...body.map(l => `\t${l}`), '} finally {', ...teardown.map(l => `\t${l}`), '}'];
		else
			body = [...setup, ...body];
		this.applySqlDefaults(f, decl);
		const emitted: Emitted = { fn: fname, name: oo, isStatic, params: decl, ret, body, returnPairs: entry.returnInstantiations };
		if (this.hasRows(f)) return this.asRows(cls, entry, f, emitted, isStatic ? -1 : at);
		return emitted;
	}

	/** The records the layer declares: name -> its fields and the SQL type of its row, or the struct standing for it. */
	readonly records = new Map<string, { fields: { name: string; ts: string }[]; of: string; struct?: boolean; doc?: string }>();
	/** class -> the members an ancestor hands down to it, its signatures naming one record a class (#asRows). */
	readonly handed = new Map<string, MethodEntry[]>();
	/** The structs a record of another layout takes the name of, declared in the module alone as `_<name>`. */
	readonly shadowed = new Set<string>();

	/**
	 * The record holding the values a member answers together, as the catalog
	 * states it (`methods[].record`, `objectModel.records`): each field is the
	 * value MEOS writes through the parameter it names, or the function's own
	 * result. Answers undefined for a member the catalog names no record of.
	 */
	private answeredRecord(entry: MethodEntry, outs: { param: string; ts: string; expr: string }[],
		result?: { ts: string; expr: string }): { ts: string; expr: string } | undefined {
		const stated = entry.record;
		if (!stated) return undefined;
		const fields: { name: string; ts: string }[] = [];
		const items: string[] = [];
		for (const x of stated.fields) {
			const from = x.result ? result : outs.find(o => o.param === x.param);
			if (!from) throw new Error(`${entry.function}: no value answers the field ${x.name} of ${stated.name}`);
			const name = this.fieldName(x.name);
			fields.push({ name, ts: from.ts });
			items.push(`${name}: ${from.expr}`);
		}
		const known = this.records.get(stated.name);
		if (known && JSON.stringify(known.fields) !== JSON.stringify(fields))
			throw new Error(`${entry.function}: the record ${stated.name} has other fields elsewhere`);
		this.records.set(stated.name, { fields, of: entry.function, doc: this.m.om.records![stated.name].doc });
		return { ts: stated.name, expr: `{ ${items.join(', ')} }` };
	}

	/** Whether a signature of the function states the columns of the rows it answers. */
	private hasRows(f: IdlFunction): boolean {
		return ((f as RowFunction).sqlSignatures ?? []).some(s => s.columns?.length);
	}

	/** The SQL name of the function a signature of f states. */
	private sqlFn(f: IdlFunction, s: RowSignature): string {
		return s.sqlName ?? (f as RowFunction).sqlfn ?? '';
	}

	/** Whether `above` is the class or one of its ancestors. */
	private atOrAbove(above: string, cls: string): boolean {
		return above === cls || this.m.ancestors(cls).includes(above);
	}

	/**
	 * The nearest class above the classes of a column's SQL types over the
	 * signatures (`tint` and `tfloat` give TNumber), or undefined when one of
	 * them has no class.
	 */
	private columnClass(types: string[]): string | undefined {
		let common: string | undefined;
		for (const t of types) {
			const c = this.m.sqlClass.get(t);
			if (!c) return undefined;
			common = common === undefined ? c : [common, ...this.m.ancestors(common)].find(a => this.atOrAbove(a, c));
			if (!common) return undefined;
		}
		return common;
	}

	/**
	 * The signatures stating the rows a member of the class answers: those over
	 * the class, a class above it or a class below it, or every one when none is
	 * over a type of a class (a raster); of these, when they are of several SQL
	 * functions (`valueCount` and `valuePercent` over `raster_value_count`),
	 * those of the SQL function the member is named as. #row_signatures of
	 * PyMEOS's tools/oo_codegen/classgen.py reads them so.
	 */
	private rowSignatures(f: IdlFunction, name: string, receiver: number, cls: string): RowSignature[] {
		const all = (f as RowFunction).sqlSignatures ?? [];
		const over = (s: RowSignature) => (receiver >= 0 ? this.m.sqlClass.get(s.args?.[receiver] ?? '') : undefined);
		const classed = all.some(s => over(s));
		let out = all.filter(s => s.columns?.length && (receiver < 0 || !classed
			|| (over(s) && (this.atOrAbove(cls, over(s)!) || this.atOrAbove(over(s)!, cls)))));
		if (new Set(out.map(s => this.sqlFn(f, s))).size > 1) out = out.filter(s => this.sqlFn(f, s) === name);
		return out;
	}

	/**
	 * The name of the record a row of the signature is: its SQL type (`ret`),
	 * each word spelled as the class of that name spells it (`int_tstzspanset` is
	 * IntTsTzSpanSet), else the SQL name of the function when the type is
	 * `record` (`jsonbEach` is JsonbEach).
	 */
	private rowName(f: IdlFunction, s: RowSignature): string {
		const ret = s.ret ?? 'record';
		const upper = (w: string) => w.slice(0, 1).toUpperCase() + w.slice(1);
		if (ret === 'record') return upper(this.sqlFn(f, s));
		const spelled = new Map([...Object.keys(this.m.om.classes), ...Object.keys(this.m.om.lattice)].map(c => [c.toLowerCase(), c]));
		return ret.split('_').map(w => spelled.get(w) ?? upper(w)).join('');
	}

	/** The name of the field of a column in the TypeScript idiom: `frame_id` is frameId, `W` is w. */
	private fieldName(column: string): string {
		if (/^[A-Z]+$/.test(column)) return column.toLowerCase();
		return column.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
	}

	/** The fields of a struct the layer reads, by name, with their TypeScript types. */
	private structFields(name: string): { name: string; ts: string }[] | undefined {
		const v = this.valueStructs().get(name);
		if (v) return v.fields.map(f => ({ name: f.name, ts: f.r!.ts }));
		return this.heldStruct(name)?.fields.map(f => ({ name: f.name, ts: f.ts }));
	}

	/**
	 * The pieces of the answer a member builds before its rows are read
	 * (`_answered`): the array MEOS answers, or the value answered beside the
	 * arrays MEOS fills (tpoint_as_mvtgeom's geometry), then each array it fills,
	 * in the order the member answers them; each with the expression reading it,
	 * its TypeScript type (of one element, for an array) and the parameter it is
	 * written through.
	 */
	private rowItems(f: IdlFunction, ret: string): { items: RowItem[]; nullable: boolean } | undefined {
		const nullable = ret.endsWith(' | null');
		const whole = nullable ? ret.slice(0, -' | null'.length) : ret;
		const pieces: string[] = [];
		if (whole.startsWith('[') && whole.endsWith(']')) {
			let depth = 0, from = 1;
			for (let i = 1; i < whole.length - 1; i++) {
				const c = whole[i];
				if ('[(<{'.includes(c)) depth++;
				else if (')]>}'.includes(c)) depth--;
				else if (c === ',' && depth === 0) { pieces.push(whole.slice(from, i).trim()); from = i + 1; }
			}
			pieces.push(whole.slice(from, whole.length - 1).trim());
		} else pieces.push(whole);
		const shape = (f as IdlFunction & { shape?: Shape }).shape ?? {};
		const filled = new Set((shape.outputArrays ?? []).map(a => a.param));
		const outs = (this.sigs.get(f.name)?.params ?? []).filter(p => filled.has(p.name)).map(p => p.name);
		const answered = shape.arrayReturn ? 'array' : pieces.length === outs.length + 1 ? 'value' : undefined;
		if (pieces.length !== outs.length + (answered ? 1 : 0)) return undefined;
		const base = (k: number) => (pieces.length === 1 ? '_answered' : `_answered[${k}]`);
		const items: RowItem[] = [];
		pieces.forEach((p, k) => {
			const array = k > 0 || answered === 'array';
			if (array && !p.endsWith('[]')) return;
			items.push({ base: base(k), ts: array ? p.slice(0, -2) : p, array,
				param: answered && k === 0 ? 'return' : outs[k - (answered ? 1 : 0)] });
		});
		return items.length === pieces.length ? { items, nullable } : undefined;
	}

	/**
	 * The TypeScript type of a column of the rows of a function and the
	 * expression of its value in row `_i`, as the catalog states the column's
	 * source (`from`): the row's number (`ordinal`); an element of the array the
	 * function answers, a field of it (`field`), a value of a group of its
	 * elements (`element`, `offset`); an element of an array MEOS fills, or the
	 * whole of it for the one row of a function answering one. A value the
	 * factory wraps in the class of its runtime type is typed as the class of its
	 * column.
	 */
	private rowColumn(f: IdlFunction, col: RowColumn, types: string[], items: RowItem[], retSet: boolean):
		{ ts: string; expr: string } | undefined {
		if (col.from === 'ordinal') return { ts: 'number', expr: retSet ? '_i + 1' : '1' };
		const item = items.find(it => it.param === col.from);
		if (!item) return undefined;
		const shape = (f as IdlFunction & { shape?: Shape }).shape ?? {};
		if (!item.array) return retSet ? undefined : { ts: item.ts, expr: item.base };
		if (col.field !== undefined) {
			const field = this.structFields(item.ts)?.find(x => x.name === col.field);
			return field && retSet ? { ts: field.ts, expr: `${item.base}[_i].${field.name}` } : undefined;
		}
		let ts = item.ts;
		let expr: string;
		if (col.element !== undefined) {
			const g = shape.arrayReturn?.groupSize;
			if (retSet && !g) return undefined;
			expr = `${item.base}[${retSet ? `_i * ${g} + ${col.element}` : col.element}]`;
			if (col.offset) expr = `${expr} + ${col.offset}`;
		} else if (!retSet) return { ts: `${ts}[]`, expr: item.base };
		else expr = `${item.base}[_i]`;
		const narrow = this.columnClass(types);
		if (narrow && narrow !== ts && this.m.ancestors(narrow).includes(ts) && this.m.classes().includes(narrow)) {
			expr = `${expr} as ${narrow}`;
			ts = narrow;
		}
		return { ts, expr };
	}

	/**
	 * A member answering the rows of a function, as the catalog's signatures
	 * over the class state them (`sqlSignatures[].columns`): a list of records,
	 * one a row, or the record of the one row a signature not `retSet` answers,
	 * as every binding answers them. The record is named as #rowName names it,
	 * and its fields are the columns, in their order. A member over a class whose
	 * signatures name several records goes to the classes below it, each
	 * answering the record its own signatures name. The member's answer is built
	 * as the member answering the arrays (`_answered`), and the rows are read off
	 * it, as #rows of PyMEOS's tools/oo_codegen/classgen.py reads them.
	 */
	private asRows(cls: string, entry: MethodEntry, f: IdlFunction, m: Emitted, receiver: number): Emitted | undefined {
		const oo = entry.ooName;
		const handed = (this.handed.get(cls) ?? []).includes(entry);
		// A member handed down is a member of the classes whose values it is
		// called on; a template subtype below Temporal is none of them.
		if (handed && receiver < 0) return undefined;
		const sigs = this.rowSignatures(f, oo, receiver, cls);
		const names = [...new Set(sigs.map(s => this.rowName(f, s)))].sort();
		if (names.length > 1) {
			const below = this.m.classes().filter(c => this.m.parent.get(c) === cls);
			for (const c of below) this.handed.set(c, [...(this.handed.get(c) ?? []), entry]);
			if (!below.length)
				return this.defer(cls, oo, 'rows the layer cannot read', `${f.name} answers the rows of ${names.join(', ')}`);
			return undefined;
		}
		if (!names.length)
			return handed ? undefined : this.defer(cls, oo, 'rows the layer cannot read', `no signature of ${f.name} states its rows`);
		let rec = names[0];
		if (rec in this.m.om.classes || rec in this.m.om.lattice)
			return this.defer(cls, oo, 'rows the layer cannot read', `the record ${rec} of ${f.name} is the name of a class`);
		const sig = sigs[0];
		const retSet = !!sig.retSet;
		const got = this.rowItems(f, m.ret);
		if (!got) return this.defer(cls, oo, 'rows the layer cannot read', `${f.name} answers ${m.ret}, which no row reads`);
		const fields: { name: string; ts: string }[] = [];
		const exprs: string[] = [];
		for (const [k, col] of sig.columns!.entries()) {
			const types: string[] = [];
			for (const s of sigs) {
				const other = s.columns?.[k];
				if (other?.name !== col.name || other.from !== col.from)
					return this.defer(cls, oo, 'rows the layer cannot read', `the columns of ${rec} differ between its signatures`);
				types.push(other.type);
			}
			const c = this.rowColumn(f, col, types, got.items, retSet);
			if (!c) return this.defer(cls, oo, 'rows the layer cannot read', `column ${col.name} of ${rec} from ${f.name}`);
			fields.push({ name: this.fieldName(col.name), ts: c.ts });
			exprs.push(c.expr);
		}
		// A struct the layer reads that has the record's name stands for it where
		// it has the record's fields (GeomVal); one of other fields (ValueCount,
		// with a percent beside the count) is declared in the module alone.
		const same = (a: { name: string; ts: string }[], b: { name: string; ts: string }[]) =>
			a.length === b.length && a.every((x, i) => x.name === b[i].name && x.ts === b[i].ts);
		const structName = [...this.valueStructs().keys(), ...this.m.idl.structs.map(x => x.name)]
			.find(n => n.toLowerCase() === rec.toLowerCase() && this.structFields(n));
		let struct = false;
		let body = m.body;
		let inner = m.ret;
		if (structName && same(this.structFields(structName)!, fields)) {
			rec = structName;
			struct = true;
		} else if (structName === rec) {
			this.shadowed.add(rec);
			const own = new RegExp(`\\b${rec}\\b`, 'g');
			body = body.map(l => l.replace(own, `_${rec}`));
			inner = inner.replace(own, `_${rec}`);
		}
		const known = this.records.get(rec);
		if (known && !same(known.fields, fields))
			return this.defer(cls, oo, 'rows the layer cannot read', `the record ${rec} has other fields elsewhere`);
		this.records.set(rec, { fields, of: (sig.ret ?? 'record') === 'record' ? this.sqlFn(f, sig) : sig.ret!, struct });
		const make = `{ ${fields.map((x, i) => (x.name === exprs[i] ? x.name : `${x.name}: ${exprs[i]}`)).join(', ')} }`;
		const lines = [`const _answered = ((): ${inner} => {`, ...body.map(l => `\t${l}`), '})();'];
		let ret: string;
		if (retSet) {
			const first = got.items.find(it => it.array)!;
			const g = (f as IdlFunction & { shape?: Shape }).shape?.arrayReturn?.groupSize;
			const n = g && sig.columns!.some(c => c.element !== undefined) ? `${first.base}.length / ${g}` : `${first.base}.length`;
			if (got.nullable) lines.push('if (_answered === null) return null;');
			lines.push(`return Array.from({ length: ${n} }, (_x, _i): ${rec} => (${make}));`);
			ret = got.nullable ? `${rec}[] | null` : `${rec}[]`;
		} else {
			const grouped = sig.columns!.some(c => c.element !== undefined);
			if (got.nullable) lines.push('if (_answered === null) return null;');
			else if (grouped) lines.push('if (!_answered.length) return null;');
			lines.push(`return ${make};`);
			ret = got.nullable || grouped ? `${rec} | null` : rec;
		}
		return { ...m, ret, body: lines, returnPairs: undefined, rows: true };
	}

	/** The records the members answer: a row of its SQL type, or values answered together (#answeredRecord). */
	recordCode(): string {
		const lines: string[] = [];
		for (const [name, r] of [...this.records].sort(([a], [b]) => a.localeCompare(b))) {
			if (r.struct) continue;
			lines.push(`/** ${r.doc ?? `A row of \`${r.of}\`.`} */`, `export interface ${name} {`);
			for (const x of r.fields) lines.push(`\treadonly ${x.name}: ${x.ts};`);
			lines.push('}', '');
		}
		return lines.join('\n');
	}

	/**
	 * The defaults the SQL signatures state for the trailing parameters
	 * (`sqlSignatures[].argDefaults`): intspan_make's lower_inc and upper_inc
	 * default to the `[)` bounds, floatspan_out's maxdd to 15, the zone of
	 * temporal_time_split to 'UTC'. A parameter takes
	 * one only where every signature states the same default for it, read in the
	 * signature's own order where `sqlArgParams` gives one, and the literal is of
	 * the parameter's own TypeScript kind: a SQL default of another type
	 * (set_as_hexwkb's text endianness, where the C function takes a uint8_t
	 * variant) says nothing about the C argument and is not carried. Only the
	 * trailing run takes defaults, so no required parameter follows one. The
	 * sibling generators (#method_for of MEOS.NET) carry none; this projects the
	 * catalog's own.
	 *
	 * Where SQL states none, the default of a type's writer is the one
	 * `typeEncodings` states for that C argument (`encoderAux`, `writerAux`):
	 * set_as_hexwkb's variant is 0, tbox_out's maxdd 15, temporal_as_mfjson's srs
	 * null. These name the C parameter itself, so they need no reading of a SQL
	 * literal, and a parameter takes one only where every encoding naming the
	 * function as its writer states the same.
	 */
	private applySqlDefaults(f: IdlFunction, decl: { name: string; ts: string; default?: string }[]): void {
		const sigs = (f as IdlFunction & { sqlSignatures?: { args: string[]; argDefaults?: (string | null)[]; sqlArgParams?: string[] }[] }).sqlSignatures ?? [];
		const aux = this.writerDefaults(f.name);
		if (!sigs.length && !aux.size) return;
		const cNames = f.params.map(p => p.name);
		const defaultOf = (cName: string): string | undefined => {
			if (!sigs.length) return undefined;
			let found: string | undefined;
			for (const sig of sigs) {
				const order = sig.sqlArgParams ?? cNames.slice(0, sig.args.length);
				const at = order.indexOf(cName);
				const lit = at < 0 ? null : sig.argDefaults?.[at] ?? null;
				if (lit === null || (found !== undefined && found !== lit)) return undefined;
				found = lit;
			}
			return found;
		};
		const byTs = (ts: string, lit: string): string | undefined => {
			const v = lit.trim().toLowerCase();
			if (ts === 'boolean' && (v === 'true' || v === 'false')) return v;
			if (ts === 'number' && /^-?\d+(\.\d+)?$/.test(v)) return v;
			const text = ts === 'string' ? /^'((?:[^']|'')*)'$/.exec(lit.trim()) : null;
			if (text) return `'${text[1].replace(/''/g, "'").replace(/[\\']/g, '\\$&')}'`;
			return undefined;
		};
		const tsNameToC = new Map(f.params.map(p => [safe(p.name), p.name]));
		for (let i = decl.length - 1; i >= 0; i--) {
			const cName = tsNameToC.get(decl[i].name);
			const lit = cName ? defaultOf(cName) : undefined;
			const value = (lit !== undefined ? byTs(decl[i].ts, lit) : undefined)
				?? (cName ? this.auxLiteral(aux.get(cName), decl[i].ts) : undefined);
			if (value === undefined) break;
			decl[i].default = value;
		}
	}

	/**
	 * The default every encoding naming `fn` as its writer states for each of its
	 * C arguments (`encoders` with `encoderAux`, `writers` with `writerAux`), by
	 * argument name; an argument two entries disagree on has none.
	 */
	private writerDefaults(fn: string): Map<string, unknown> {
		type Aux = { name: string; kind?: string; default?: unknown }[];
		const found = new Map<string, unknown>();
		const clash = new Set<string>();
		const take = (list: Aux | undefined) => {
			for (const a of list ?? []) {
				if (!('default' in a)) continue;
				if (found.has(a.name) && found.get(a.name) !== a.default) clash.add(a.name);
				else found.set(a.name, a.default);
			}
		};
		for (const enc of Object.values(this.m.idl.typeEncodings ?? {}) as (Encoding & { encoderAux?: Record<string, Aux>; writerAux?: Record<string, Record<string, Aux>> })[]) {
			for (const [format, writer] of Object.entries(enc.encoders ?? {}))
				if (writer === fn) take(enc.encoderAux?.[format]);
			for (const [format, bySql] of Object.entries(enc.writers ?? {}))
				for (const [sql, writer] of Object.entries(bySql))
					if (writer === fn) take(enc.writerAux?.[format]?.[sql]);
		}
		for (const c of clash) found.delete(c);
		return found;
	}

	/** An encoding's default as a TypeScript literal of the parameter's type, or undefined. */
	private auxLiteral(value: unknown, ts: string): string | undefined {
		if (value === undefined) return undefined;
		if (value === null) return /\| null$/.test(ts) ? 'null' : undefined;
		if (typeof value === 'number' && ts === 'number') return String(value);
		if (typeof value === 'boolean' && ts === 'boolean') return String(value);
		return undefined;
	}

	/**
	 * One argument as #param maps it, which MEOS takes as NULL when the shape lists
	 * it in `nullable` (MEOS's `@nullable`, as `maxt` of temporal_append_tinstant):
	 * a pointer to a MEOS value or to a value struct is then also typed `null`. A
	 * string the flat layer already types `string | null` (#emittedSignatures).
	 */
	private nullableParam(p: WrapperParam, nullable: boolean):
		{ ts: string; arg: string; setup?: string; teardown?: string } | undefined {
		const mapped = this.param(p);
		if (!mapped || !nullable || p.ts !== 'Ptr' || mapped.ts === 'Ptr') return mapped;
		return { ...mapped, ts: `${mapped.ts} | null` };
	}

	/**
	 * One argument: #map_param of MEOS.NET. A value struct (#value_struct) is
	 * written into a buffer of its catalog size for the call. A null crosses as a
	 * null pointer, whatever its type: MEOS answers its error for an argument it
	 * needs and reads one whose NULL has a meaning (#nullableParam).
	 */
	private param(p: WrapperParam): { ts: string; arg: string; setup?: string; teardown?: string } | undefined {
		if (p.ts !== 'Ptr') {
			// A value of a class MEOS passes by value crosses as the value it holds.
			const value = this.valueClass(p.ts);
			if (value) return { ts: value, arg: `${p.tsName}.value` };
			const text = this.flatText(p.canonical);
			return text ? { ts: 'string', arg: `F.${text.fromString}(${p.tsName})` } : { ts: p.ts, arg: p.tsName };
		}
		const cls = this.m.classForCtype(p.canonical);
		if (cls) return { ts: cls, arg: `(${p.tsName}?.ptr ?? 0)` };
		const vs = this.valueStruct(p.canonical);
		if (vs) {
			const tmp = temp(p.name);
			this.usedStructs.add(vs);
			return { ts: vs, arg: tmp, setup: `const ${tmp} = ${p.tsName} ? _put${vs}(${p.tsName}) : 0;`, teardown: `if (${tmp}) _free(${tmp});` };
		}
		// An untyped pointer stays untyped: MEOS states nothing about what it
		// points at, so the caller hands over the `ptr` of the value it means.
		if (clean(p.canonical) === 'void *') return { ts: 'Ptr', arg: p.tsName };
		return undefined;
	}

	/** The return: #map_return of MEOS.NET. A value struct is read and its buffer freed. */
	private returned(sig: WrapperSignature, nullable: boolean): { ts: string; wrap: string } | undefined {
		// The value the flat wrapper answers, which answers null where MEOS
		// answers nothing (`noAnswer`): a value built from it is built only
		// from a present one.
		const answered = sig.noAnswer ? sig.ret.replace(/ \| null$/, '') : sig.ret;
		const orNull = (ts: string, build: string) => sig.noAnswer
			? { ts: `${ts} | null`, wrap: `((_a) => _a === null ? null : ${build.replace('$', '_a')})($)` }
			: { ts, wrap: build };
		if (answered !== 'Ptr') {
			const value = this.valueClass(answered);
			if (value) return orNull(value, `new ${value}($)`);
			const text = this.flatText(sig.retCanonical);
			return text ? orNull('string', `F.${text.name}($)!`) : { ts: sig.ret, wrap: '$' };
		}
		const cls = this.m.classForCtype(sig.retCanonical);
		const root = cls && this.rootOf(cls);
		if (cls && nullable) return { ts: `${cls} | null`, wrap: `wrap${root}OrNull($) as ${cls} | null` };
		if (cls) return { ts: cls, wrap: `wrap${root}($) as ${cls}` };
		const vs = this.valueStruct(sig.retCanonical);
		if (vs) {
			this.usedStructs.add(vs);
			return nullable ? { ts: `${vs} | null`, wrap: `_take${vs}($)` } : { ts: vs, wrap: `_take${vs}($)!` };
		}
		if (clean(sig.retCanonical) === 'void *') return { ts: sig.ret, wrap: '$' };
		return undefined;
	}

	/**
	 * The struct a single pointer to a scalar-only struct carries, as
	 * #value_struct of MEOS.NET's tools/objectgen.py reads it.
	 */
	private valueStruct(cType: string): string | undefined {
		const c = clean(cType);
		if (!c.endsWith('*') || c.endsWith('**')) return undefined;
		const base = c.slice(0, -1).trim();
		return this.valueStructs().has(base) ? base : undefined;
	}

	/** The value structs a method of the layer reads or writes, so only those are emitted. */
	readonly usedStructs = new Set<string>();
	private valueStructCache?: Map<string, ValueStruct>;

	/**
	 * Every struct the layer carries as a value, derived as #configure of
	 * MEOS.NET's tools/codegen.py derives BY_VALUE_STRUCTS: no class stands for
	 * it, and the catalog states its whole layout in scalars (#scalar_bytes there,
	 * ELEMENT_READERS here). A struct a class stands for is that class's.
	 */
	valueStructs(): Map<string, ValueStruct> {
		if (this.valueStructCache) return this.valueStructCache;
		const classed = new Set(this.m.ctype.values());
		const out = new Map<string, ValueStruct>();
		for (const s of this.m.idl.structs) {
			if (classed.has(s.name) || !s.sizeBytes || !s.fields?.length) continue;
			const fields = s.fields.map(f => ({
				name: f.name, offset: f.offset_bits / 8, r: ELEMENT_READERS[this.resolve(clean(f.canonical ?? ''))],
			}));
			if (fields.every(f => f.r && Number.isInteger(f.offset))) out.set(s.name, { size: s.sizeBytes, fields });
		}
		this.valueStructCache = out;
		return out;
	}

	/** The held and written structs a method of the layer reads or writes, so only those are emitted. */
	readonly usedHeld = new Set<string>();
	readonly usedWritten = new Set<string>();

	/**
	 * The function the model states copies a value of the class or of an
	 * ancestor (its member `copy`), taking that one value: #copy_function of
	 * MEOS.NET's tools/objectgen.py.
	 */
	private copyFunction(cls: string): string | undefined {
		for (const owner of [cls, ...this.m.ancestors(cls)])
			for (const e of this.m.om.classes[owner]?.methods ?? [])
				if (e.ooName === 'copy' && !e.ooExclude && this.sigs.get(e.function)?.params.length === 1)
					return e.function;
		return undefined;
	}

	/**
	 * A struct no class stands for whose fields are scalars or pointers to a
	 * class the model can copy, read off an answered array: #held_struct of
	 * MEOS.NET's tools/objectgen.py. Each field is read at the offset the catalog
	 * states, a scalar as its TypeScript type and a MEOS value as a copy of the
	 * one the element points at (null where it points at nothing), so what the
	 * caller holds outlives the release of the array. A struct of scalars alone
	 * is a value struct (#valueStructs) and is not one of these.
	 */
	heldStruct(name: string): HeldStruct | undefined {
		if (this.valueStructs().has(name) || new Set(this.m.ctype.values()).has(name)) return undefined;
		const s = this.m.idl.structs.find(x => x.name === name);
		if (!s?.sizeBytes || !s.fields?.length) return undefined;
		const fields: HeldStruct['fields'] = [];
		for (const f of s.fields) {
			const offset = f.offset_bits / 8;
			const canonical = clean(f.canonical ?? '');
			const cls = this.m.classForCtype(canonical);
			if (cls) {
				const copy = this.copyFunction(cls);
				if (!copy) return undefined;
				fields.push({ name: f.name, ts: `${cls} | null`, offset, read: 'Number(_v.getBigUint64({o}, true))',
					value: `{x} ? wrap${this.rootOf(cls)}(F.${copy}({x})) as ${cls} : null` });
				continue;
			}
			const r = ELEMENT_READERS[this.resolve(canonical)];
			if (!r || !Number.isInteger(offset)) return undefined;
			fields.push({ name: f.name, ts: r.ts, offset, read: r.read, value: '{x}' });
		}
		return fields.some(f => f.value !== '{x}') ? { size: s.sizeBytes, fields } : undefined;
	}

	/**
	 * A struct no class stands for whose fields are scalars or strings, which a
	 * function reads in place from an array of them: #written_struct of
	 * MEOS.NET's tools/objectgen.py. Each value is laid out at the struct's size
	 * and each field at the offset the catalog states: a string as a UTF-8 copy
	 * the call holds and frees after it (a null as NULL), any other scalar at its
	 * own width.
	 */
	writtenStruct(name: string): WrittenStruct | undefined {
		if (new Set(this.m.ctype.values()).has(name) || this.m.classForCtype(`${name} *`)) return undefined;
		const s = this.m.idl.structs.find(x => x.name === name);
		if (!s?.sizeBytes || !s.fields?.length) return undefined;
		const fields: WrittenStruct['fields'] = [];
		for (const f of s.fields) {
			const offset = f.offset_bits / 8;
			const canonical = clean(f.canonical ?? '');
			if (!Number.isInteger(offset)) return undefined;
			if (canonical === 'char *') {
				fields.push({ name: f.name, ts: 'string | null', offset, write: undefined });
				continue;
			}
			const r = ELEMENT_READERS[this.resolve(canonical)];
			if (!r) return undefined;
			fields.push({ name: f.name, ts: r.ts, offset, write: r.write });
		}
		return { size: s.sizeBytes, fields };
	}

	/**
	 * The interface and reader of every held struct, and the interface and array
	 * writer of every written struct, the layer used. A reader takes every field
	 * off the element before it copies a MEOS value, since a copy may grow the
	 * heap; a writer makes its strings before it takes the view it writes through,
	 * for the same reason.
	 */
	structCode(): string {
		const lines: string[] = [];
		for (const name of [...this.usedHeld].sort()) {
			const s = this.heldStruct(name)!;
			lines.push(`/** The MEOS ${name} struct, read with copies of the MEOS values it holds. */`, `export interface ${name} {`);
			for (const f of s.fields) lines.push(`\t${f.name}: ${f.ts};`);
			lines.push('}', '');
			lines.push(`function _held${name}(ptr: Ptr): ${name} {`, `\tconst _v = _view(ptr, ${s.size});`);
			for (const f of s.fields) lines.push(`\tconst _${f.name} = ${f.read.replace('{o}', String(f.offset))};`);
			lines.push('\treturn {');
			for (const f of s.fields) lines.push(`\t\t${f.name}: ${f.value.replaceAll('{x}', `_${f.name}`)},`);
			lines.push('\t};', '}', '');
		}
		for (const name of [...this.usedWritten].sort()) {
			const s = this.writtenStruct(name)!;
			lines.push(`/** The MEOS ${name} struct, written in place for the call that reads it. */`, `export interface ${name} {`);
			for (const f of s.fields) lines.push(`\t${f.name}: ${f.ts};`);
			lines.push('}', '');
			lines.push(`/** The values one after another at ${s.size} bytes each; the strings go to \`strs\`, freed with the block. */`,
				`function _write${name}Array(values: ${name}[], strs: Ptr[]): Ptr {`,
				`\tconst ptr = _alloc(Math.max(values.length, 1) * ${s.size});`,
				'\tvalues.forEach((value, _i) => {');
			for (const f of s.fields.filter(f => !f.write))
				lines.push(`\t\tconst _${f.name} = _cstring(value.${f.name});`, `\t\tif (_${f.name}) strs.push(_${f.name});`);
			lines.push(`\t\tconst _v = _view(ptr + _i * ${s.size}, ${s.size});`);
			for (const f of s.fields)
				lines.push(f.write
					? `\t\t${f.write.replace('{o}', String(f.offset)).replace('{x}', `value.${f.name}`)};`
					: `\t\t_v.setBigUint64(${f.offset}, BigInt(_${f.name}), true);`);
			lines.push('\t});', '\treturn ptr;', '}', '');
		}
		return lines.join('\n');
	}

	/**
	 * The size of a class's struct where it lies inline in an array, the size
	 * the catalog states for it, as #struct_stride of MEOS.NET's objectgen.py
	 * reads it. A struct of a fixed size with a varlena header lies inline at
	 * that size too: `cbufferset_make` reads `values[i]` at `sizeof(Cbuffer)`
	 * and sets the header of each copy it keeps.
	 */
	private inlineSize(struct: string): number | undefined {
		return this.m.idl.structs.find(x => x.name === struct)?.sizeBytes;
	}

	/**
	 * The interface, reader and writer of every value struct the layer used: the
	 * TypeScript form of the value structs #gen_structs of MEOS.NET's codegen.py
	 * emits, with the field offsets the catalog states.
	 */
	valueStructCode(): string {
		const lines: string[] = [];
		const used = [...this.valueStructs()].filter(([n]) => this.usedStructs.has(n)).sort(([a], [b]) => a.localeCompare(b));
		for (const [name, s] of used) {
			lines.push(`/** The MEOS ${name} struct, carried as a value. */`, `export interface ${name} {`);
			for (const f of s.fields) lines.push(`\t${f.name}: ${f.r.ts};`);
			lines.push('}', '');
			lines.push(`function _read${name}(ptr: Ptr): ${name} {`, `\tconst _v = _view(ptr, ${s.size});`, '\treturn {');
			for (const f of s.fields) lines.push(`\t\t${f.name}: ${f.r.read.replace('{o}', String(f.offset))},`);
			lines.push('\t};', '}', '');
			lines.push(`function _put${name}(value: ${name}): Ptr {`, `\tconst ptr = _alloc(${s.size});`, `\tconst _v = _view(ptr, ${s.size});`);
			for (const f of s.fields) lines.push(`\t${f.r.write.replace('{o}', String(f.offset)).replace('{x}', `value.${f.name}`)};`);
			lines.push('\treturn ptr;', '}', '');
			lines.push(`function _take${name}(ptr: Ptr | null): ${name} | null {`, '\tif (!ptr) return null;',
				'\ttry {', `\t\treturn _read${name}(ptr);`, '\t} finally {', '\t\t_free(ptr);', '\t}', '}', '');
		}
		return lines.join('\n');
	}

	/**
	 * How an element of an answered array is read. `typedef` is the type of its
	 * own the catalog states on the array's slot (`uint64_t *` of an H3Index):
	 * an element of a class MEOS passes by value is held in that class.
	 */
	private arrayElement(canonical: string, typedef?: string): { ts: string; width: number; expr: string } | undefined {
		const c = clean(canonical);
		const value = typedef ? this.valueClass(typedef) : undefined;
		const scalar = value ? ELEMENT_READERS[this.resolve(c)] : undefined;
		if (value && scalar) return { ts: value, width: scalar.width, expr: `new ${value}(${scalar.read})` };
		// A text is a string, as a `text *` the flat layer answers alone is, and so is
		// a C string; each is read and freed (F.takeText, F.takeString) before the array is.
		if (c === 'text *') return { ts: 'string', width: 8, expr: 'F.takeText(Number(_v.getBigUint64({o}, true)))' };
		if (c === 'char *') return { ts: 'string', width: 8, expr: 'F.takeString(Number(_v.getBigUint64({o}, true)))!' };
		const cls = this.m.classForCtype(c);
		if (cls) return { ts: cls, width: 8, expr: `wrap${this.rootOf(cls)}(Number(_v.getBigUint64({o}, true))) as ${cls}` };
		// An array of structs laid out inline: a value struct is read off it, and
		// each struct a class stands for is copied out of the array MEOS frees.
		const vs = this.valueStructs().get(c);
		if (vs) {
			this.usedStructs.add(c);
			return { ts: c, width: vs.size, expr: `_read${c}(_arr + {o})` };
		}
		const owner = this.m.wrapRoot.get(c);
		const inline = owner && this.inlineSize(c);
		if (owner && inline)
			return { ts: owner, width: inline, expr: `wrap${this.rootOf(owner)}(_copy(_arr + {o}, ${inline})) as ${owner}` };
		const r = ELEMENT_READERS[this.resolve(c)];
		if (!r) return undefined;
		// A name the flat surface keeps as an alias (TimestampTz, DateADT) stays it.
		const kept = this.m.idl.typedefs?.some(t => t.name === c) && (c === 'TimestampTz' || c === 'DateADT');
		return { ts: kept ? c : r.ts, width: r.width, expr: r.read };
	}

	private resolve(name: string): string {
		const td = new Map((this.m.idl.typedefs ?? []).map(t => [t.name, clean(t.canonical)]));
		let t = name;
		for (let hops = 0; td.has(t) && hops < 8; hops++) t = td.get(t)!;
		return t;
	}

	/** The class a wrap function is named after: the shallowest class of the same C struct. */
	rootOf(cls: string): string {
		const ct = this.m.ctype.get(cls);
		if (ct && TEMPORAL_STRUCTS.has(ct)) return 'Temporal';
		return (ct && this.m.wrapRoot.get(ct)) ?? cls;
	}

	// -- emission -------------------------------------------------------

	private sigKey(m: Emitted): string {
		return `(${m.params.map(p => p.ts).join(',')})=>${m.ret}`;
	}

	/**
	 * Whether SQL states the first argument of a constructor as a type of another
	 * class. The C type cannot tell: tcbuffer_make, SQL
	 * `tcbuffer(tgeompoint, tfloat)`, takes a `Temporal *`, as a value of TCBuffer
	 * is held. A constructor with no SQL signature (`temporal_copy`) copies the
	 * value it is called on, which stays its receiver.
	 */
	private builtOfAnother(cls: string, f: IdlFunction): boolean {
		const sigs = (f as RowFunction).sqlSignatures ?? [];
		return sigs.length > 0 && sigs.every(s => {
			const first = this.m.sqlClass.get(s.args?.[0] ?? '');
			return first !== undefined && first !== cls
				&& !this.m.ancestors(cls).includes(first) && !this.m.ancestors(first).includes(cls);
		});
	}

	/**
	 * A static whose name an ancestor's static has with other parameters, as one
	 * method choosing by its arguments (#dispatcher): TCBufferInst.make takes a
	 * circular buffer and a timestamp, and passes a temporal point and a temporal
	 * radius to TCBuffer.make. Undefined where no argument test tells them apart.
	 */
	private staticOverride(cls: string, m: Emitted): Emitted[] | undefined {
		if (!m.isStatic) return undefined;
		const prior = this.m.ancestors(cls)
			.map(a => this.publicStatics.get(a)?.find(o => o.name === m.name)).find(o => o);
		if (!prior || this.testKey(prior) === this.testKey(m)) return undefined;
		const inherited = { params: prior.params.map(p => this.members(p.ts)), rets: this.members(prior.ret),
			overloads: prior.overloads ?? [this.overload(prior)] };
		if (!this.members(m.ret).every(r => inherited.rets.some(p => this.assignable(r, p)))) return undefined;
		const dispatcher = this.dispatcher(cls, m.name, [m], inherited);
		return dispatcher && [{ ...m, name: this.helperName(m.fn), helper: true }, dispatcher.method];
	}

	private inheritedSig(cls: string, name: string, statics: boolean): string | undefined {
		const table = statics ? this.staticSigs : this.memberSigs;
		for (const a of this.m.ancestors(cls)) {
			const s = table.get(a)?.get(name);
			if (s !== undefined) return s;
		}
		return undefined;
	}

	/**
	 * Whether a method may stand in a subclass beside an ancestor's of the same
	 * name. TypeScript accepts it only where it is assignable to the ancestor's,
	 * which a method is when its parameters are a prefix of the ancestor's
	 * (`distance(gs2)` beside an inherited `distance(g2, use_spheroid)`); the
	 * return is left to tsc. Any other pairing is deferred, never renamed — the
	 * siblings key the same check on the whole signature (#inherited_names of
	 * MEOS.NET).
	 */
	private compatible(cls: string, m: Emitted): boolean {
		const prior = this.inheritedSig(cls, m.name, m.isStatic);
		if (prior === undefined) return true;
		const types = (key: string) => key.slice(1, key.indexOf(')=>')).split(',').filter(Boolean);
		const inherited = types(prior);
		const own = types(this.sigKey(m));
		// An ancestor answering `this` takes an override that answers it too: a
		// concrete class is not assignable to the type `this` stands for.
		const priorRet = prior.slice(prior.indexOf(')=>') + 3);
		if (/^this( \| null)?$/.test(priorRet) && !/^this( \| null)?$/.test(m.ret)) return false;
		return own.length <= inherited.length && own.every((t, i) => t === inherited[i]);
	}

	/** One class: #emit_class of MEOS.NET. */
	/**
	 * The aggregates over the values of a class, one static method each: the
	 * catalog's `aggregates` whose transition takes the class's C type after its
	 * state, named as an engine holding one function per name calls them, the
	 * aggregate's `altSqlName` or else its `sqlName`, as MobilityDuck registers
	 * one. Its class is the leaf whose prefix is the SQL type of the aggregate's
	 * values (`tint` names TInt), as the object model reads a function's class off
	 * its prefix, so each transition of tMinAgg is a method of its own class
	 * (TInt.tMinAgg, TFloat.tMinAgg), and otherwise the class of the C type the
	 * transition takes its values as (#aggregateClass). The method threads the
	 * transition over the values from a NULL state,
	 * as MEOS's C callers do, and answers the final function's result; the final
	 * function frees the state. An aggregate the catalog states without a final
	 * function (extent) answers its state, as PostgreSQL answers an aggregate with
	 * no FINALFUNC and as the aggregates of PyMEOS's tools/oo_codegen/classgen.py
	 * do: the value the transition returns. An aggregate two transitions serve under one name
	 * over this class has no method of its own: its overloads take the same
	 * values and nothing tells them apart.
	 */
	/**
	 * The class of an aggregate: the leaf of the lattice whose prefix is the SQL
	 * type of its values, else the class of the C type its transition takes them as.
	 */
	private aggregateClass(agg: CatalogAggregate, valueCtype: string): string | undefined {
		const sql = agg.args?.[0];
		const leaf = sql && Object.entries(this.m.om.lattice)
			.find(([, n]) => n.kind === 'leaf' && (n.prefixes ?? []).includes(sql));
		return leaf ? leaf[0] : this.m.classForCtype(valueCtype);
	}

	private aggregateMethods(cls: string): Emitted[] {
		const ctype = this.m.ctype.get(cls);
		if (!ctype) return [];
		const byName = new Map<string, { agg: CatalogAggregate; transition: string; final?: string }[]>();
		for (const agg of this.m.idl.aggregates ?? []) {
			const transition = agg.transition?.meos, final = agg.final?.meos;
			const sig = transition && this.sigs.get(transition);
			if (!transition || !sig || sig.params.length < 2) continue;
			if (this.aggregateClass(agg, sig.params[1].canonical) !== cls) continue;
			const name = agg.altSqlName ?? agg.sqlName;
			const seen = byName.get(name) ?? [];
			if (!seen.some(s => s.transition === transition)) seen.push({ agg, transition, final });
			byName.set(name, seen);
		}
		const out: Emitted[] = [];
		for (const [name, overloads] of byName) {
			if (overloads.length > 1) {
				this.defer(cls, name, 'aggregate served by several transitions',
					overloads.map(o => o.transition).join(', '));
				continue;
			}
			const { transition, final } = overloads[0];
			// With no final function the state is the answer, typed by the transition
			const tsig = this.sigs.get(transition)!, fsig = final ? this.sigs.get(final) : tsig;
			const state = tsig.params[0];
			if (state.ts !== 'Ptr' || tsig.ret !== 'Ptr' || !fsig || (final && fsig.params.length !== 1)) {
				this.defer(cls, name, 'aggregate state not threadable',
					`${transition} and ${final ?? 'no final'} do not pass one state pointer`);
				continue;
			}
			// The value crosses as #param passes the transition's own argument.
			const item = this.param(tsig.params[1]);
			if (!item || item.setup) {
				this.defer(cls, name, 'aggregate argument or result needs marshalling', `${transition} value`);
				continue;
			}
			// A value of an ancestor's C type is taken as this class's own.
			const valueTs = this.m.ancestors(cls).includes(item.ts) ? cls : item.ts;
			const params: Emitted['params'] = [{ name: 'values', ts: `${valueTs}[]` }];
			const itemArg = item.arg.replace(new RegExp(`\\b${tsig.params[1].tsName}\\b`), '_v');
			const args = ['_state', itemArg], setup: string[] = [], teardown: string[] = [];
			let ok = true;
			for (const p of tsig.params.slice(2)) {
				const mapped = this.param(p);
				if (!mapped) { ok = false; break; }
				params.push({ name: p.tsName, ts: mapped.ts });
				args.push(mapped.arg);
				if (mapped.setup) setup.push(mapped.setup);
				if (mapped.teardown) teardown.push(mapped.teardown);
			}
			const ret = ok ? this.returned(fsig, true) : undefined;
			if (!ok || !ret) {
				this.defer(cls, name, 'aggregate argument or result needs marshalling',
					`${transition} / ${final}`);
				continue;
			}
			// A null value is a NULL row, which an aggregate of MobilityDB skips
			const loop = `for (const _v of values) if (_v !== null && _v !== undefined) _state = F.${transition}(${args.join(', ')});`;
			const body = [
				...setup,
				'let _state: Ptr = 0;',
				...(teardown.length
					? ['try {', `\t${loop}`, '} finally {', ...teardown.map(t => `\t${t}`), '}']
					: [loop]),
				`return ${ret.wrap.replace('$', final ? `F.${final}(_state)` : '_state')};`,
			];
			out.push({ fn: transition, name, isStatic: true, params, ret: ret.ts, body,
				doc: final
					? `Aggregate ${name}: MEOS ${transition} over the values, then ${final}`
					: `Aggregate ${name}: MEOS ${transition} over the values, its state the answer` });
		}
		return out;
	}

	emitClass(cls: string): string {
		const parent = this.m.parent.get(cls) || 'MeosObject';
		const entries = [...(this.m.om.classes[cls]?.methods ?? []).filter(e => !e.ooExclude),
			...(this.handed.get(cls) ?? [])];
		const own: Emitted[] = [];
		const named = new Set(entries.filter(e => !ROLE_NAMES.has(e.ooName)).map(e => e.ooName));
		const releaseFn = this.classRelease(cls);
		const release = releaseFn ? entries.find(e => e.function === releaseFn) : undefined;
		for (const e of entries) {
			if (e === release) {
				// The release the catalog states for the class, which the owner of a
				// value calls (#_releaseOf): `free` is MeosObject's own, and any other
				// name releases through it, so the value is released once.
				if (e.ooName !== 'free')
					own.push({ fn: e.function, name: e.ooName, isStatic: false, params: [], ret: 'void',
						body: ['this.free();'], doc: `MEOS: ${e.function}, releasing the value as #free does` });
				continue;
			}
			let m = this.method(cls, e);
			if (!m) continue;
			if (ROLE_NAMES.has(e.ooName)) {
				const portable = this.portableName(cls, e, m, named);
				if (!portable) continue;
				m = { ...m, name: portable };
			}
			if (!this.compatible(cls, m)) {
				const override = this.staticOverride(cls, m);
				if (override) {
					own.push(...override);
					continue;
				}
				this.defer(cls, m.name, 'name taken by an ancestor',
					`${m.fn} ${this.sigKey(m)} beside the inherited ${this.inheritedSig(cls, m.name, m.isStatic)}`);
				continue;
			}
			own.push(m);
		}
		for (const m of this.aggregateMethods(cls)) {
			if (own.some(o => o.name === m.name) || !this.compatible(cls, m)) {
				this.defer(cls, m.name, 'name taken by a method', `aggregate over ${m.fn}`);
				continue;
			}
			own.push(m);
		}
		// A concrete class is the product of its leaf and its template subtype
		// (Model.subtypeOf), and its one base is the leaf, so a value of the class
		// is no instance of the subtype's class: the class carries each instance
		// member of its subtype that no member of its own or of an ancestor
		// spells, as #emit_class of MEOS.NET's tools/objectgen.py gives it them.
		// The subtype's constructors stay on the subtype's class.
		const subtype = this.m.subtypeOf.get(cls);
		if (subtype) {
			for (const e of (this.m.om.classes[subtype]?.methods ?? []).filter(e => !e.ooExclude)) {
				if (e.role === 'constructor') continue;
				const m = this.method(cls, e);
				if (!m || m.isStatic || own.some(o => o.name === m.name) || !this.compatible(cls, m)) continue;
				own.push(m);
			}
		}

		const functions = new Map(this.classFunctions.get(parent) ?? []);
		for (const m of own) if (!m.isStatic) functions.set(m.fn, m);
		this.classFunctions.set(cls, functions);
		for (const m of own) if (m.isStatic) this.staticFunctions.set(m.fn, { cls, m });

		own.push(...this.portableMethods(cls, own, functions));
		own.push(...this.operatorMethods(cls, own));
		own.push(...this.narrowingOverrides(cls, own));
		own.push(...this.readerOverrides(cls, own));
		own.sort((a, b) => (Number(a.isStatic) - Number(b.isStatic)) || a.name.localeCompare(b.name));
		this.publicMembers.set(cls, own.filter(m => !m.isStatic && !m.helper));
		this.publicStatics.set(cls, own.filter(m => m.isStatic && !m.helper));
		const ownSigs = new Map<string, string>();
		const ownStatics = new Map<string, string>();
		for (const m of own) (m.isStatic ? ownStatics : ownSigs).set(m.name, this.sigKey(m));
		this.emitted += own.length;
		this.members_.push(...own);

		const lines: string[] = [
			'/**',
			` * ${(this.m.doc.get(cls) ?? this.defaultDoc(cls)).replace(/\*\//g, '* /')}`,
			' */',
		];
		const byValue = this.m.byValue.has(cls);
		if (byValue) {
			// A value MEOS passes by value is held as that value, the flat layer's
			// type, converted at each call, with no handle to free: the TypeScript
			// form of GoMEOS's `type H3Index functions.H3Index` (#emit_class there).
			lines.push(`export class ${cls} {`, '',
				`\t/** Holds the value MEOS passes by value, of C type ${this.m.ctype.get(cls)}. */`,
				`\tconstructor(readonly value: F.${this.m.ctype.get(cls)}) {}`);
		} else {
			lines.push(`export class ${cls} extends ${parent} {`);
		}
		lines.push(...this.toStringMethod(cls, functions, byValue));
		for (const m of own) {
			const overrides = !m.isStatic && this.inheritedSig(cls, m.name, false) !== undefined;
			lines.push('', `\t/** ${m.doc ?? `MEOS: ${m.fn}`} */`);
			const head = `${m.helper ? 'private ' : ''}${m.isStatic ? 'static ' : ''}${overrides ? 'override ' : ''}${m.name}`;
			for (const o of m.overloads ?? [])
				lines.push(`\t${head}(${o.params.map(p => `${p.name}${p.optional ? '?' : ''}: ${p.ts}`).join(', ')}): ${o.ret};`);
			lines.push(`\t${head}(${m.params.map(p => `${p.name}${p.optional ? '?' : ''}: ${p.ts}${p.default !== undefined ? ` = ${p.default}` : ''}`).join(', ')}): ${m.ret} {`);
			for (const l of m.body) lines.push(`\t\t${l}`);
			lines.push('\t}');
		}
		lines.push('}', '');
		// The release its owner frees a value of the class with, as the catalog
		// states it (#classRelease); a value it states no release of is left
		// unreleased (#unreleased); any other is released with _free (#_releaseOf).
		if (releaseFn && !byValue)
			lines.push(`// A ${cls} is released with MEOS ${releaseFn}.`,
				`_releases.set(${cls}, F.${releaseFn});`, '');
		else if (!byValue && this.unreleased(cls))
			lines.push(`// The catalog states no release of a ${cls}: its values are left unreleased.`,
				`_releases.set(${cls}, _leave);`, '');
		this.memberSigs.set(cls, ownSigs);
		this.staticSigs.set(cls, ownStatics);
		return lines.join('\n');
	}

	/** #doc_for of MEOS.NET. */
	private defaultDoc(cls: string): string {
		const subtype = this.m.subtypeOf.get(cls);
		if (subtype) return `A ${this.m.parent.get(cls)} of subtype ${subtype}.`;
		return `The ${cls} class of the MEOS object model.`;
	}

	/** class -> operator name -> what its dispatching method takes and answers. */
	private readonly operatorSigs = new Map<string, Map<string, { params: string[][]; rets: string[]; overloads: Overload[] }>>();

	/** class -> the instance members it declares, which #narrowingOverrides reads. */
	private readonly publicMembers = new Map<string, Emitted[]>();

	/** class -> the static members it declares, which #readerOverrides reads. */
	private readonly publicStatics = new Map<string, Emitted[]>();

	/**
	 * The operators the model assigns the class (`classes.<C>.operators`, the
	 * receiver-typed rule #_classify_operator of MEOS-API's parser/object_model.py
	 * states), one method per `ooName`. A name with one overload is an ordinary
	 * method. A name with several is one method that tests its arguments and calls
	 * the overload they fit, each overload a private helper built as #method builds
	 * any method: TypeScript has no overloading by argument type, so the choice
	 * MEOS.NET's C# compiler makes (#emit_class there emits each overload) is made
	 * at run time here. An ancestor's operator of the same name stays reachable:
	 * an argument no overload of the class takes is passed to it.
	 *
	 * Overloads no runtime test can tell apart (an int and a float are both a
	 * number) are deferred together; picking one would call the wrong function for
	 * the other's values.
	 */
	private operatorMethods(cls: string, own: Emitted[]): Emitted[] {
		// A static operator (`receiver: none`) is grouped apart from the instance
		// operators of its name: `TFloat.sub(10, t)` stands beside `t.sub(10)`.
		const groups = new Map<string, MethodEntry[]>();
		for (const e of this.m.om.classes[cls]?.operators ?? []) {
			if (e.ooExclude) continue;
			const key = `${e.receiver === 'none' ? 'static' : 'member'} ${e.ooName}`;
			groups.set(key, [...(groups.get(key) ?? []), { ...e, role: 'operator' }]);
		}
		const taken = new Set(own.filter(m => !m.isStatic).map(m => m.name));
		const takenStatic = new Set(own.filter(m => m.isStatic).map(m => m.name));
		const out: Emitted[] = [];
		const sigs = new Map<string, { params: string[][]; rets: string[]; overloads: Overload[] }>();
		// A function two names of the model state (`eLessThan` and its readable
		// name `everLessThan`) has one helper, which the dispatcher of each name calls
		const helpers = new Set<string>();
		for (const [key, entries] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
			const name = entries[0].ooName;
			if (key.startsWith('static ')) {
				if (takenStatic.has(name) || this.inheritedSig(cls, name, true) !== undefined) {
					for (const e of entries)
						this.defer(cls, name, 'name taken by a static', `${e.function}: a static of ${cls} or an ancestor is named ${name}`);
					continue;
				}
				const statics = entries.map(e => this.method(cls, e)).filter((m): m is Emitted => !!m);
				const keptStatic = this.distinguishable(cls, name, statics);
				if (keptStatic.length === 1) out.push({ ...keptStatic[0], name });
				else if (keptStatic.length > 1)
					for (const m of keptStatic)
						this.defer(cls, name, 'static overloads', `${m.fn}: ${keptStatic.length} static overloads of ${name}`);
				continue;
			}
			const byMethod = this.inheritedSig(cls, name, false) !== undefined
				&& !this.inheritedOperator(cls, name);
			if (taken.has(name) || byMethod || this.inheritedSig(cls, name, true) !== undefined) {
				for (const e of entries)
					this.defer(cls, name, 'name taken by a method', `${e.function}: a method of ${cls} or an ancestor is named ${name}`);
				continue;
			}
			const overloads = entries.map(e => this.method(cls, e)).filter((m): m is Emitted => !!m);
			const kept = this.distinguishable(cls, name, overloads);
			if (!kept.length) continue;
			const inherited = this.inheritedOperator(cls, name);
			if (kept.length === 1 && !inherited) {
				const m = kept[0];
				out.push({ ...m, name });
				sigs.set(name, { params: m.params.map(p => [p.ts]), rets: this.members(m.ret), overloads: [this.overload(m)] });
				continue;
			}
			const dispatcher = this.dispatcher(cls, name, kept, inherited);
			if (!dispatcher) continue;
			for (const m of kept) {
				const helper = this.helperName(m.fn);
				if (helpers.has(helper)) continue;
				helpers.add(helper);
				out.push({ ...m, name: helper, helper: true });
			}
			out.push(dispatcher.method);
			sigs.set(name, dispatcher.sig);
		}
		this.operatorSigs.set(cls, sigs);
		return out;
	}

	/** The signature of a method, as an overload of a dispatching method declares it. */
	private overload(m: Emitted): Overload {
		return {
			params: m.params.map(p => ({ name: p.name, ts: p.ts, optional: !!p.optional || p.default !== undefined })),
			ret: m.ret,
		};
	}

	/**
	 * A method of overloads called through the one signature of its
	 * implementation, each parameter the union of the types its overloads take
	 * there: an override passes on arguments of those unions, which no single
	 * overload takes.
	 */
	private implementation(callee: string, params: string[][], rets: string[]): string {
		const args = params.map((ts, i) => `arg${i}?: ${ts.join(' | ')}`).join(', ');
		return `(${callee} as unknown as (${args}) => ${rets.join(' | ')})`;
	}

	private helperName(fn: string): string {
		return `_${fn}`;
	}

	/** The members of a union type, as the emitted signatures spell them. */
	private members(ts: string): string[] {
		return ts.split(' | ').map(t => t.trim());
	}

	/** The nearest ancestor's dispatching method of this name, if any. */
	private inheritedOperator(cls: string, name: string) {
		for (const a of this.m.ancestors(cls)) {
			const s = this.operatorSigs.get(a)?.get(name);
			if (s) return s;
		}
		return undefined;
	}

	/**
	 * The test an argument of a parameter type passes, and the key two types share
	 * when no test tells them apart. A class is told by `instanceof`, a value
	 * struct (#value_struct) by being a plain object, and a scalar by `typeof`.
	 */
	private argumentTest(ts: string, v: string): { key: string; test: string } {
		if (this.m.parent.has(ts) || ts === 'MeosObject') return { key: `class:${ts}`, test: `${v} instanceof ${ts}` };
		if (ts.endsWith('[]')) return { key: 'array', test: `Array.isArray(${v})` };
		if (ts === 'Uint8Array') return { key: 'bytes', test: `${v} instanceof Uint8Array` };
		if (this.valueStructs().has(ts))
			return { key: 'struct', test: `typeof ${v} === 'object' && ${v} !== null && !(${v} instanceof MeosObject) && !Array.isArray(${v})` };
		const alias = ownTypeAliases().get(ts) ?? TS_KEPT_ALIASES.get(ts);
		const prim = alias ?? (['string', 'boolean', 'bigint'].includes(ts) ? ts : 'number');
		return { key: prim, test: `typeof ${v} === '${prim}'` };
	}

	private testKey(m: Emitted): string {
		return m.params.map(p => this.argumentTest(p.ts, 'x').key).join(',');
	}

	/** The overloads that some argument test tells apart; the rest are deferred. */
	private distinguishable(cls: string, name: string, overloads: Emitted[]): Emitted[] {
		const byKey = new Map<string, Emitted[]>();
		for (const m of overloads) byKey.set(this.testKey(m), [...(byKey.get(this.testKey(m)) ?? []), m]);
		const kept: Emitted[] = [];
		for (const [key, ms] of byKey) {
			if (ms.length === 1) {
				kept.push(ms[0]);
				continue;
			}
			for (const m of ms)
				this.defer(cls, name, 'overloads no argument test tells apart',
					`${m.fn} takes (${key}), as ${ms.filter(o => o !== m).map(o => o.fn).join(', ')} does`);
		}
		return kept;
	}

	private depth(ts: string): number {
		return this.m.parent.has(ts) ? this.m.depth(ts) : -1;
	}

	/**
	 * The method that chooses among the overloads by its arguments. Its parameters
	 * are the overloads' positions, each the union of the types taken there and
	 * optional where an overload takes fewer; it answers the union of their
	 * answers. The deeper class is tested first, so a TFloat argument reaches the
	 * overload taking a TFloat before the one taking any Temporal. Above it, each
	 * overload is declared with its own answer, the method's own first and then
	 * those it inherits, so Set.union(Set) answers `this | null` and
	 * Set.union(Span) a SpanSet, and an override stays assignable to its ancestor.
	 */
	private dispatcher(cls: string, name: string, overloads: Emitted[],
		inherited?: { params: string[][]; rets: string[]; overloads: Overload[] }) {
		const arity = Math.max(...overloads.map(m => m.params.length), inherited?.params.length ?? 0);
		const longest = overloads.reduce((a, b) => (b.params.length > a.params.length ? b : a));
		const names = Array.from({ length: arity }, (_v, i) => longest.params[i]?.name ?? `arg${i}`);
		const types: string[][] = names.map((_n, i) => {
			const at = new Set<string>();
			for (const m of overloads) if (m.params[i]) at.add(m.params[i].ts);
			for (const t of inherited?.params[i] ?? []) at.add(t);
			return [...at];
		});
		const rets = [...new Set([...overloads.flatMap(m => this.members(m.ret)), ...(inherited?.rets ?? [])])];
		// What an override answers must be what its ancestor answers.
		if (inherited && !rets.every(r => inherited.rets.some(p => this.assignable(r, p)))) {
			for (const m of overloads)
				this.defer(cls, name, 'name taken by an ancestor',
					`${m.fn} answers ${m.ret}, which the inherited ${name} (${inherited.rets.join(' | ')}) does not`);
			return undefined;
		}
		// An overload may be called without the arguments its SQL signature
		// defaults (#applySqlDefaults), where no other overload takes exactly the
		// arguments before them: there an omitted argument would reach both.
		const keys = new Set(overloads.map(m => this.testKey(m)));
		const omittable = (m: Emitted, i: number): boolean => {
			const p = m.params[i];
			if (!p || (p.default === undefined && !p.optional)) return false;
			const before = m.params.slice(0, i).map(q => this.argumentTest(q.ts, 'x').key).join(',');
			return !keys.has(before);
		};
		const optional = names.map((_n, i) => overloads.some(m => m.params.length <= i || omittable(m, i))
			|| (inherited !== undefined && inherited.params.length <= i));
		const ordered = [...overloads].sort((a, b) =>
			b.params.reduce((s, p) => s + this.depth(p.ts), 0) - a.params.reduce((s, p) => s + this.depth(p.ts), 0)
			|| b.params.length - a.params.length);
		const own = ordered.map(m => this.overload(m));
		const key = (o: Overload) => o.params.map(p => `${p.ts}${p.optional ? '?' : ''}`).join(',');
		const sigs = [...own, ...(inherited?.overloads ?? []).filter(o => !own.some(m => key(m) === key(o)))];
		const body: string[] = [];
		for (const m of ordered) {
			const conds = names.map((n, i) => {
				if (!m.params[i]) return `${n} === undefined`;
				const test = this.argumentTest(m.params[i].ts, n).test;
				return omittable(m, i) ? `(${n} === undefined || ${test})` : test;
			});
			const args = m.params.map((p, i) => `${names[i]} as ${p.ts}`).join(', ');
			body.push(`if (${conds.join(' && ') || 'true'}) return this.${this.helperName(m.fn)}(${args});`);
		}
		body.push(inherited
			? `return ${this.implementation(`super.${name}`, names.map((_n, i) => inherited.params[i] ?? ['never']), inherited.rets)}(${names.map((n, i) => `${n} as ${inherited.params[i]?.join(' | ') ?? 'never'}`).join(', ')});`
			: `throw new TypeError(\`${cls}.${name}: no overload takes these arguments\`);`);
		return {
			method: {
				// Overloads that are all statics (an operator on a text) are chosen
				// among by a static, whose `this` is the class holding them.
				fn: overloads.map(m => m.fn).join(', '), name, isStatic: overloads.every(m => m.isStatic),
				params: names.map((n, i) => ({ name: n, ts: types[i].join(' | '), optional: optional[i] })),
				ret: rets.join(' | '), body,
				doc: `MEOS: ${overloads.map(m => m.fn).join(', ')}, chosen by the arguments' types`,
				returnPairs: this.agreedPairs(overloads),
				overloads: sigs,
			} as Emitted,
			sig: { params: types, rets, overloads: sigs },
		};
	}

	/**
	 * The pairs a dispatching method keeps from its overloads: a receiver class
	 * keeps its answer only where every overload states one for it and all state
	 * the same, so the narrowed answer is that of whichever overload is called.
	 */
	private agreedPairs(overloads: Emitted[]): { receiverClass: string; returnClass: string }[] | undefined {
		if (!overloads.every(m => m.returnPairs?.length)) return undefined;
		const answer = new Map<string, Set<string>>();
		for (const m of overloads)
			for (const p of m.returnPairs!)
				answer.set(p.receiverClass, (answer.get(p.receiverClass) ?? new Set()).add(p.returnClass));
		const kept = [...answer]
			.filter(([r, ts]) => ts.size === 1 && overloads.every(m => m.returnPairs!.some(p => p.receiverClass === r)))
			.map(([r, ts]) => ({ receiverClass: r, returnClass: [...ts][0] }));
		return kept.length ? kept : undefined;
	}

	/**
	 * The overrides narrowing what an inherited member answers in this class,
	 * from its `returnInstantiations` in the object model: SpanSet.span answers a
	 * Span, and on an IntSpanSet it answers an IntSpan, which the factory has
	 * already wrapped it in, so IntSpanSet carries `override span(): IntSpan`
	 * calling `super`. A pair narrows only where its class is below the one the
	 * member is declared to answer, and only for a member the class does not
	 * declare itself; the nearest ancestor declaring the member is the one read.
	 */
	private narrowingOverrides(cls: string, own: Emitted[]): Emitted[] {
		const taken = new Set(own.map(m => m.name));
		const out: Emitted[] = [];
		for (const anc of this.m.ancestors(cls)) {
			for (const m of this.publicMembers.get(anc) ?? []) {
				if (taken.has(m.name)) continue;
				taken.add(m.name);
				const pair = m.returnPairs?.find(p => p.receiverClass === cls);
				if (!pair) continue;
				const members = this.members(m.ret);
				const nullable = members.includes('null');
				const classes = members.filter(t => t !== 'null');
				if (classes.length !== 1 || pair.returnClass === classes[0]
					|| !this.assignable(pair.returnClass, classes[0])) continue;
				const ret = nullable ? `${pair.returnClass} | null` : pair.returnClass;
				const args = m.params.map(p => p.name).join(', ');
				const callee = m.overloads
					? this.implementation(`super.${m.name}`, m.params.map(p => this.members(p.ts)), members)
					: `super.${m.name}`;
				out.push({
					fn: m.fn, name: m.name, isStatic: false, params: m.params, ret,
					body: [`return ${callee}(${args}) as ${ret};`],
					doc: `MEOS: ${m.fn}, which answers a ${pair.returnClass} for a ${cls}`,
				});
			}
		}
		return out;
	}

	/**
	 * The readers a class inherits, each refusing a value of another class. A
	 * reader of a format (#portableFormat answers 'from') an ancestor declares
	 * reads any value of that ancestor: temporal_from_hexwkb reads the WKB of
	 * every temporal type, and the factory wraps the value read in its own class,
	 * so Temporal.fromHexWKB answers a TGeogPoint for a temporal geography point.
	 * Read through TGeomPoint, that value is not a TGeomPoint, and the class's
	 * static of the same name, which calls `super`, frees it and throws a
	 * TypeError, as a reader of the type itself (tgeompoint_in) refuses the text
	 * of another type. A class held by value, which the factory does not wrap,
	 * takes none.
	 */
	private readerOverrides(cls: string, own: Emitted[]): Emitted[] {
		if (this.m.byValue.has(cls)) return [];
		const taken = new Set(own.filter(m => m.isStatic).map(m => m.name));
		const out: Emitted[] = [];
		for (const anc of this.m.ancestors(cls)) {
			for (const m of this.publicStatics.get(anc) ?? []) {
				if (taken.has(m.name)) continue;
				taken.add(m.name);
				if (this.portableFormat(m.fn)?.[0] !== 'from') continue;
				const members = this.members(m.ret);
				const classes = members.filter(t => t !== 'null');
				if (classes.length !== 1 || !this.assignable(cls, classes[0]) || cls === classes[0]) continue;
				const nullable = members.includes('null');
				const args = m.params.map(p => p.name).join(', ');
				const read = `super.${m.name}(${args})`;
				out.push({
					fn: m.fn, name: m.name, isStatic: true, params: m.params,
					ret: nullable ? `${cls} | null` : cls,
					body: nullable
						? [`const _r = ${read};`, `return _r === null ? null : _ofClass(_r, ${cls});`]
						: [`return _ofClass(${read}, ${cls});`],
					doc: `MEOS: ${m.fn}, refusing a value of another class than ${cls}`,
				});
			}
		}
		return out;
	}

	/** Whether a value of type `a` is one of type `b`, by the class chain. */
	private assignable(a: string, b: string): boolean {
		return a === b || (this.m.parent.has(a) && this.m.ancestors(a).includes(b));
	}

	/** class -> C function -> the writer whose method the class drops (#portableName). */
	private readonly droppedWriters = new Map<string, Map<string, Emitted>>();
	/** Each method named by its role and what became of it, for the run's summary. */
	readonly roleOutcomes: { cls: string; ooName: string; fn: string; outcome: string }[] = [];

	/**
	 * The verb and spelling of the first format, in #FORMAT_SPELLING's order,
	 * that `typeEncodings` reads or writes with the function, for any type, as
	 * #portable_format of GoMEOS's tools/objectgen.py reads it: a function a
	 * `readers` or `decoders` entry names reads, one a `writers` or `encoders`
	 * entry names writes. `tgeompoint_in` reads the text and the EWKT of
	 * tgeompoint, so it is ['from', 'Text']; `set_out` writes the text of every
	 * set type, so it is ['as', 'Text'].
	 */
	private portableFormat(fn: string): ['as' | 'from', string] | undefined {
		const found = new Set<string>();
		for (const enc of Object.values(this.m.idl.typeEncodings ?? {}) as Encoding[]) {
			for (const [verb, byType, byClass] of [['as', 'writers', 'encoders'], ['from', 'readers', 'decoders']] as const) {
				for (const [format, perType] of Object.entries(enc[byType] ?? {}))
					if (Object.values(perType).includes(fn)) found.add(`${verb} ${format}`);
				for (const [format, f] of Object.entries(enc[byClass] ?? {}))
					if (f === fn) found.add(`${verb} ${format}`);
			}
		}
		for (const [format, spelling] of Object.entries(FORMAT_SPELLING))
			for (const verb of ['as', 'from'] as const)
				if (found.has(`${verb} ${format}`)) return [verb, spelling];
		return undefined;
	}

	/**
	 * The name of an own method the model calls by its role (#ROLE_NAMES), as
	 * #take_portable_names of GoMEOS's tools/objectgen.py names a type support
	 * function: the portable name of the format `typeEncodings` reads or writes
	 * with its function (#portableFormat), `static fromText` for
	 * `bigintset_in` and `asText` for `set_out`. A class whose model already has
	 * that name drops the method; one whose function serves no format leaves it
	 * to the flat layer (`F.geom_in`), as #plumbing leaves a type support
	 * function serving none. A dropped text writer stays the one `toString`
	 * calls (#toStringMethod).
	 */
	private portableName(cls: string, e: MethodEntry, m: Emitted, named: Set<string>): string | undefined {
		const record = (outcome: string) => this.roleOutcomes.push({ cls, ooName: e.ooName, fn: e.function, outcome });
		const format = this.portableFormat(e.function);
		if (!format) return record('left the object layer'), undefined;
		const [verb, spelling] = format;
		const name = verb + spelling;
		if ((verb === 'from') !== m.isStatic)
			return record(`left the object layer (${name} on ${m.isStatic ? 'no receiver' : 'a receiver'})`), undefined;
		if (named.has(name)) {
			if (!m.isStatic) {
				const dropped = this.droppedWriters.get(cls) ?? new Map<string, Emitted>();
				this.droppedWriters.set(cls, dropped.set(m.fn, m));
			}
			return record(`dropped (${name} already)`), undefined;
		}
		record(`renamed to ${m.isStatic ? 'static ' : ''}${name}`);
		return name;
	}

	/**
	 * The portable reader and writer of every encoding the catalog's
	 * `typeEncodings` gives the class's type, as #portable_methods of MEOS.NET's
	 * tools/objectgen.py reads them: the function of the type's SQL name in
	 * `readers`/`writers`, else the C type's `decoders`/`encoders`. Where the
	 * class or an ancestor has no method of that name, `as<Format>` forwards to
	 * the instance method behind the writer and `from<Format>` to the static one
	 * behind the reader.
	 */
	private portableMethods(cls: string, own: Emitted[], functions: Map<string, Emitted>): Emitted[] {
		const meostype = this.m.meostype.get(cls);
		const enc = this.m.idl.typeEncodings?.[this.m.ctype.get(cls) ?? ''];
		if (!meostype || !enc) return [];
		const sqltype = meostype.slice(2).toLowerCase();
		const taken = new Set(own.map(m => m.name));
		const out: Emitted[] = [];
		for (const format of enc.encodings ?? []) {
			const spelling = FORMAT_SPELLING[format];
			if (!spelling) continue;
			for (const [verb, byType, byClass] of [['as', 'writers', 'encoders'], ['from', 'readers', 'decoders']] as const) {
				const name = verb + spelling;
				const fn = enc[byType]?.[format]?.[sqltype] ?? enc[byClass]?.[format];
				if (!fn || taken.has(name)) continue;
				if (this.inheritedSig(cls, name, verb === 'from') !== undefined) continue;
				let target: Emitted | undefined;
				let owner = 'this';
				if (verb === 'as') {
					target = functions.get(fn);
				} else {
					const s = this.staticFunctions.get(fn);
					target = s?.m;
					owner = s?.cls ?? '';
				}
				if (!target) continue;
				const call = `${owner}.${target.name}(${target.params.map(p => p.name).join(', ')})`;
				// A reader an ancestor declares answers a value of the ancestor, the class
				// the factory wraps it in (Temporal.fromWKB answers a TGeogPoint for a
				// temporal geography point); the class's reader of that format answers
				// a value of the class and refuses another, as #readerOverrides makes the
				// readers it inherits do
				const members = this.members(target.ret);
				const classes = members.filter(t => t !== 'null');
				if (verb === 'from' && !this.m.byValue.has(cls) && classes.length === 1
					&& classes[0] !== cls && this.assignable(cls, classes[0])) {
					const nullable = members.includes('null');
					out.push({
						fn, name, isStatic: true, params: target.params,
						ret: nullable ? `${cls} | null` : cls,
						body: nullable
							? [`const _r = ${call};`, `return _r === null ? null : _ofClass(_r, ${cls});`]
							: [`return _ofClass(${call}, ${cls});`],
						doc: `MEOS: ${fn}, refusing a value of another class than ${cls}`,
					});
					taken.add(name);
					continue;
				}
				out.push({ fn, name, isStatic: verb === 'from', params: target.params, ret: target.ret, body: [`return ${call};`] });
				taken.add(name);
			}
		}
		return out;
	}

	/**
	 * `toString` over the text writer the catalog names for the class, as
	 * #to_string and #text_writer of MEOS.NET read it: the writer of its SQL type
	 * in `writers.text`, else the text encoder of its C type, with MEOS's default
	 * precision where the writer takes one. A class whose writer is the one it
	 * inherits emits none of its own. A class extending none (`root`, one MEOS
	 * passes by value) declares it rather than overriding it.
	 */
	private toStringMethod(cls: string, functions: Map<string, Emitted>, root = false): string[] {
		const parent = this.m.parent.get(cls);
		const inherited = parent ? this.textWriter.get(parent) : undefined;
		const enc = this.m.idl.typeEncodings?.[this.m.ctype.get(cls) ?? ''];
		const meostype = this.m.meostype.get(cls);
		const own = (meostype && enc?.writers?.text?.[meostype.slice(2).toLowerCase()]) || enc?.encoders?.text;
		const writer = own ?? inherited;
		this.textWriter.set(cls, writer);
		if (!writer || writer === inherited) return [];
		// A writer the class drops for its portable name (#portableName) is
		// still the one it is written as: its body is the toString's own.
		const dropped = functions.has(writer) ? undefined : this.droppedWriters.get(cls)?.get(writer);
		const out = functions.get(writer) ?? dropped;
		if (!out || out.ret !== 'string') return [];
		const digits = this.m.idl.macros?.find(m => m.name === 'OUT_DEFAULT_DECIMAL_DIGITS')?.value;
		let args: string;
		if (out.params.length === 0) args = '';
		else if (out.params.length === 1 && out.params[0].ts === 'number' && digits !== undefined) args = String(digits);
		else return [];
		return [
			'',
			`\t/** The text MEOS writes this value as (MEOS: ${writer}). */`,
			`\t${root ? '' : 'override '}toString(): string {`,
			...(dropped
				? [...dropped.params.map(p => `\t\tconst ${p.name} = ${args};`), ...dropped.body.map(l => `\t\t${l}`)]
				: [`\t\treturn this.${out.name}(${args});`]),
			'\t}',
		];
	}

	// -- the factory ----------------------------------------------------

	/**
	 * The runtime factory, #factory_file of MEOS.NET: a MEOS value carries its own
	 * type in its header, read at the offset the catalog's struct layout gives.
	 */
	factory(): string {
		const lines: string[] = [];
		const subtypeOffset = this.m.structOffset('Temporal', 'subtype');
		const subtypeValues = new Map(this.m.om.axes.subtype.values.filter(v => v.class).map(v => [v.class!, v.value]));
		const roots = [...new Set([...this.m.wrapRoot]
			.filter(([c, r]) => !TEMPORAL_STRUCTS.has(c) || r === 'Temporal').map(([, r]) => r))].sort();
		for (const root of roots) {
			const field = DISCRIMINATOR[root];
			lines.push(
				`/** The value at \`ptr\` as the ${root} class its runtime type names. */`,
				`export function wrap${root}(ptr: Ptr): ${root} {`,
			);
			const flag = GEODETIC_FLAG[root];
			if (flag) {
				const [geodetic, planar] = this.m.byGeodetic(root);
				const bit = this.m.idl.macros?.find(m => m.name === flag.macro)?.value;
				if (typeof bit !== 'number') throw new Error(`the catalog states no value of ${flag.macro}`);
				const offset = this.m.structOffset(flag.struct, flag.field);
				lines.push(`\t// ${flag.struct}.${flag.field}, at byte ${offset}; ${flag.macro} is ${bit}`,
					`\treturn _byte(ptr, ${offset}) & ${bit} ? new ${geodetic}(ptr) : new ${planar}(ptr);`, '}', '');
			} else if (!field) {
				lines.push(`\treturn new ${root}(ptr);`, '}', '');
			} else {
				const offset = this.m.structOffset(root, field);
				const cases: [number, string, string][] = [];
				for (const [cls, mt] of this.m.meostype) {
					const value = this.m.enumValue('MeosType', mt);
					if (value === undefined || this.m.ctype.get(cls) !== root) continue;
					const hasConcrete = [...this.m.subtypeOf.keys()].some(c => this.m.parent.get(c) === cls);
					cases.push([value, mt, root === 'Temporal' && hasConcrete ? `wrap${cls}Subtype(ptr)` : `new ${cls}(ptr)`]);
				}
				cases.sort((a, b) => a[0] - b[0]);
				lines.push(`\t// ${root}.${field}, at byte ${offset}`, `\tswitch (_byte(ptr, ${offset})) {`);
				for (const [v, mt, expr] of cases) lines.push(`\t\tcase ${v}: return ${expr}; // ${mt}`);
				lines.push(`\t\tdefault: return new ${root}(ptr);`, '\t}', '}', '');
			}
			lines.push(
				`/** As wrap${root}, answering null for a null pointer or no answer. */`,
				`export function wrap${root}OrNull(ptr: Ptr | null): ${root} | null {`,
				`\treturn ptr ? wrap${root}(ptr) : null;`,
				'}',
				'',
			);
		}
		for (const leaf of [...new Set([...this.m.subtypeOf.keys()].map(c => this.m.parent.get(c)!))].sort()) {
			lines.push(`function wrap${leaf}Subtype(ptr: Ptr): ${leaf} {`, `\tswitch (_byte(ptr, ${subtypeOffset})) {`);
			for (const [subtype, suffix] of Object.entries(SUBTYPE_SUFFIX)) {
				const concrete = leaf + suffix;
				if (this.m.parent.has(concrete)) lines.push(`\t\tcase ${subtypeValues.get(subtype)}: return new ${concrete}(ptr);`);
			}
			lines.push(`\t\tdefault: return new ${leaf}(ptr);`, '\t}', '}', '');
		}
		return lines.join('\n');
	}
}

/** The keywords FunctionsGenerator.ts's safeName escapes, so a length reads the parameter it names. */
const TS_KEYWORDS = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
	'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import',
	'in', 'instanceof', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof',
	'var', 'void', 'while', 'with', 'as', 'implements', 'interface', 'let', 'package', 'private', 'protected',
	'public', 'static', 'yield', 'type', 'declare']);
const safe = (n: string) => (TS_KEYWORDS.has(n) ? `${n}_` : n);

/**
 * The local holding the marshalled copy of parameter `n` for the call: `_n`, or
 * `_n_` where `_n` names a helper the module defines, as #safe escapes a
 * keyword. `const _bytes = _bytes(bytes)` would read the local in its own
 * initializer, and every call to the helper after it would call the local.
 */
const temp = (n: string) => (PRELUDE_HELPERS.has(`_${n}`) ? `_${n}_` : `_${n}`);

// -------------------------------------------------------------------------
// FILES
// -------------------------------------------------------------------------

/**
 * The runtime the classes stand on: the heap helpers of the generated functions
 * module, and the base class every handle extends — #base_file of MEOS.NET,
 * whose value one owner per pointer releases (#_own), on `free()` / `using` or
 * once no object over it is reachable.
 */
const PRELUDE = `import { getModule } from '../runtime/meos.js';
import * as F from '../functions/functions.generated.js';
import type { Ptr, TimestampTz, DateADT@OWN_TYPES@ } from '../functions/functions.generated.js';

export type { Ptr, TimestampTz, DateADT@OWN_TYPES@ };

/** A view of \`size\` bytes of the WASM heap at \`ptr\`, taken after any growth. */
function _view(ptr: Ptr, size: number): DataView {
	const heap = getModule().HEAPU8;
	return new DataView(heap.buffer, heap.byteOffset + ptr, size);
}

/** The byte at \`ptr + offset\`. */
function _byte(ptr: Ptr, offset: number): number {
	return getModule().HEAPU8[ptr + offset];
}

/** \`size\` zeroed bytes of the WASM heap, freed with _free. */
function _alloc(size: number): Ptr {
	return F.heapCopy(new Uint8Array(size));
}

/** Frees memory MEOS or _alloc allocated. */
function _free(ptr: Ptr): void {
	F.meos_free(ptr);
}

/**
 * \`value\` when it is a value of \`cls\`, the one a reader of \`cls\` answers;
 * else the value is freed and a TypeError names both classes.
 */
function _ofClass<T>(value: MeosObject, cls: abstract new (...args: never[]) => T): T {
	if (value instanceof cls) return value;
	const read = value.constructor.name;
	value.free();
	throw new TypeError(\`the value read is a \${read}, not a \${cls.name}\`);
}

/** Refuses a null element of an array, a NULL element, with the error MobilityDB raises for one. */
function _refuseNull(values: readonly unknown[] | null): void {
	if (values?.some(v => v === null || v === undefined)) throw new TypeError('null array element not allowed in this context');
}

/** A string made a text for the call, a null one the NULL element MEOS reads. */
function _textOrNull(value: string | null | undefined): Ptr {
	return value === null || value === undefined ? 0 : F.makeText(value);
}

/** A C array of the given pointers (8 bytes each in wasm64); freed with _free. */
function _ptrArray(ptrs: Ptr[]): Ptr {
	const bytes = new Uint8Array(Math.max(ptrs.length, 1) * 8);
	const view = new DataView(bytes.buffer);
	ptrs.forEach((p, i) => view.setBigUint64(i * 8, BigInt(p), true));
	return F.heapCopy(bytes);
}

/** The caller's bytes copied into the heap, freed with _free. */
function _bytes(bytes: Uint8Array): Ptr {
	const out = _alloc(Math.max(bytes.length, 1));
	getModule().HEAPU8.set(bytes, out);
	return out;
}

/** A NUL-terminated UTF-8 copy of a string in the heap, or NULL for null; freed with _free. */
function _cstring(s: string | null): Ptr {
	return s === null ? (0 as Ptr) : _bytes(new TextEncoder().encode(s + '\\0'));
}

/** A copy of \`size\` bytes at \`ptr\` in a buffer of its own, freed with _free. */
function _copy(ptr: Ptr, size: number): Ptr {
	const out = _alloc(size);
	const heap = getModule().HEAPU8;
	heap.copyWithin(out, ptr, ptr + size);
	return out;
}

/** One buffer holding each struct of \`size\` bytes at \`ptrs\`, in order; freed with _free. */
function _structArray(ptrs: Ptr[], size: number): Ptr {
	const out = _alloc(Math.max(ptrs.length, 1) * size);
	const heap = getModule().HEAPU8;
	ptrs.forEach((p, i) => heap.copyWithin(out + i * size, p, p + size));
	return out;
}

/**
 * What releasing one MEOS value takes: its pointer, 0 once it is released or
 * handed to another owner (#_own), and the release of its class (#_releaseOf).
 * #_registry holds it for an owner, so it refers to no object over the value.
 */
interface _Held {
	ptr: Ptr;
	readonly release: (ptr: Ptr) => void;
}

/**
 * The one owner of a MEOS value, shared by every object over its pointer. It
 * holds the objects of the values its value reads until it is released
 * (#_keepAlive), so the collector cannot release them first.
 */
class _Owner {
	kept?: MeosObject[];
	constructor(readonly held: _Held) {}
}

/** The release of a value the catalog states no release of: it is left to MEOS. */
function _leave(_ptr: Ptr): void {}

/** The number of MEOS values the object layer has released, which #releaseCount answers. */
let _released = 0;

/** Releases the value once: a second call, or one for a value handed over, does nothing. */
function _release(held: _Held): void {
	const ptr = held.ptr;
	if (!ptr) return;
	held.ptr = 0 as Ptr;
	if (_owners.get(ptr)?.held === held) _owners.delete(ptr);
	if (held.release === _leave) return;
	held.release(ptr);
	_released++;
}

/** Releases the value of an owner no object refers to any more. */
const _registry = new FinalizationRegistry<_Held>(_release);

/** Pointer -> its owner, so every object over one pointer shares one owner (#_own). */
const _owners = new Map<Ptr, { ref: WeakRef<_Owner>; held: _Held }>();

/**
 * The owner of the value at \`ptr\`: the owner an object over it already has,
 * else a new one releasing it with \`release\` once no object refers to it. A
 * value read as another class (the factory wrapping a pointer an object holds,
 * a cast, a reader re-typing its answer) shares its owner, and is released
 * once. An owner collected but not yet finalized hands its release over to the
 * owner answered, since both release the one value at \`ptr\`.
 */
function _own(ptr: Ptr, release: (ptr: Ptr) => void): _Owner {
	if (!ptr) return new _Owner({ ptr, release });
	const known = _owners.get(ptr);
	const live = known?.ref.deref();
	if (live) return live;
	if (known) known.held.ptr = 0 as Ptr;
	const owner = new _Owner({ ptr, release });
	_owners.set(ptr, { ref: new WeakRef(owner), held: owner.held });
	_registry.register(owner, owner.held, owner);
	return owner;
}

/** Class -> the release its value is freed with, where the object model states one. */
const _releases = new Map<abstract new (...args: never[]) => MeosObject, (ptr: Ptr) => void>();

/** The release of the class or of its nearest ancestor stating one, else _free. */
function _releaseOf(cls: abstract new (...args: never[]) => MeosObject): (ptr: Ptr) => void {
	for (let c: unknown = cls; c && c !== MeosObject; c = Object.getPrototypeOf(c)) {
		const release = _releases.get(c as typeof cls);
		if (release) return release;
	}
	return _free;
}

/** The number of MEOS values the object layer has released, freed or collected. */
export function releaseCount(): number {
	return _released;
}

/**
 * A handle on a value MEOS allocated. The pointer is what every generated
 * method forwards to the C API. The value is released once: by \`free()\` (or
 * \`using\`), else when no object over it is reachable any more (#_own).
 */
export abstract class MeosObject {
	readonly #owner: _Owner;

	/** Holds the pointer, as MEOSObject of MEOS.NET does, under its owner (#_own). */
	constructor(ptr: Ptr) {
		this.#owner = _own(ptr, _releaseOf(new.target));
	}

	/** The MEOS value, or 0 once it is released. */
	get ptr(): Ptr {
		return this.#owner.held.ptr;
	}

	/**
	 * Releases the MEOS value now; every object over it is unusable afterwards,
	 * and a second call does nothing.
	 */
	free(): void {
		_registry.unregister(this.#owner);
		_release(this.#owner.held);
		// The values it read (#_keepAlive) are held no longer.
		this.#owner.kept = undefined;
	}

	[Symbol.dispose](): void {
		this.free();
	}

	/**
	 * Gives the value up without releasing it: a MEOS call took it, freeing it
	 * or answering it replaced (#_giveUp). Every object over it answers a ptr of
	 * 0 afterwards.
	 */
	_giveUp(): void {
		const held = this.#owner.held;
		_registry.unregister(this.#owner);
		if (held.ptr && _owners.get(held.ptr)?.held === held) _owners.delete(held.ptr);
		held.ptr = 0 as Ptr;
		this.#owner.kept = undefined;
	}

	/** Holds \`others\` until this value is released (#_keepAlive). */
	_keep(others: MeosObject[]): void {
		(this.#owner.kept ??= []).push(...others);
	}
}

/**
 * The owners of the arguments a MEOS call took give them up (\`params[].ownership\`
 * freed or replaced), so none of them releases a value MEOS freed or answered.
 */
function _giveUp(...taken: MeosObject[]): void {
	for (const v of taken) v._giveUp();
}

/**
 * \`answer\`, its owner holding the objects of the arguments it reads until it is
 * released (\`params[].ownership\` borrowed): a cursor holds the tree it walks.
 */
function _keepAlive<T>(answer: T, kept: MeosObject[]): T {
	if (answer instanceof MeosObject) answer._keep(kept);
	return answer;
}
`;

/** The helpers PRELUDE defines, which #temp keeps the locals of a call from shadowing. */
const PRELUDE_HELPERS = new Set([...PRELUDE.matchAll(/^function (_\w+)\(/gm)].map(m => m[1]));

/** GAP-LEDGER.md, as gapledger.Ledger of MEOS.NET writes its object-layer section. */
function ledger(gen: Generator, commit: string): string {
	const lines = [
		'# Gap ledger of the object layer',
		'',
		'Generated by `codegen/ObjectGenerator.ts` from the MEOS-API catalog of MobilityDB',
		`\`${commit}\`. Every method the object model assigns that the layer does not emit is a`,
		'row here, with the contract it is missing. Do not edit; run `npm run generate`.',
		'',
	];
	for (const [kind, missing] of Object.entries(DEFERRAL_KINDS)) {
		const rows = gen.deferred.filter(d => d.kind === kind);
		lines.push(`## ${kind} (${rows.length})`, '', missing, '');
		if (rows.length) {
			lines.push('| class | member | what is missing |', '|---|---|---|');
			for (const r of [...rows].sort((a, b) => a.cls.localeCompare(b.cls) || a.member.localeCompare(b.member)))
				lines.push(`| ${r.cls} | ${r.member} | ${r.detail.replace(/\|/g, '\\|')} |`);
			lines.push('');
		}
	}
	return lines.join('\n');
}

function main(): void {
	const idl: FullIdl = JSON.parse(fs.readFileSync(IDL_PATH, 'utf-8'));
	const sigs = emittedSignatures(idl);
	const model = new Model(idl);
	const gen = new Generator(model, sigs);
	// A type the catalog marks bindingScope (host: the time types a binding
	// casts to its language's own; none: a type no binding carries) has no
	// class, as #check_scope_classes of MEOS-API refuses one in the model, so a
	// class over one stops the generation rather than reaching the object layer.
	const scoped = model.classes()
		.filter(c => idl.typeEncodings?.[model.ctype.get(c) ?? '']?.bindingScope)
		.map(c => `${c} (${model.ctype.get(c)}, bindingScope ${idl.typeEncodings![model.ctype.get(c)!].bindingScope})`)
		.sort();
	if (scoped.length) {
		console.error(`ObjectGenerator: classes over types out of the object layer: ${scoped.join('; ')}`);
		process.exit(1);
	}

	const BANNER = LICENSE_BANNER + '/* AUTO-GENERATED - DO NOT ' + 'EDIT. Run: npm run generate */\n';
	const classes = model.classes();
	const body = classes.map(c => gen.emitClass(c)).join('\n');
	// A struct a record of other fields takes the name of is read by the members
	// answering that record alone, so it is declared in the module alone; a
	// member of the layer naming it would answer a type the package does not
	// export.
	let structs = gen.valueStructCode() + '\n' + gen.structCode();
	for (const name of gen.shadowed) {
		const own = new RegExp(`\\b${name}\\b`);
		const users = gen.members_.filter(m => !m.rows && [m.ret, ...m.params.map(p => p.ts)].some(t => own.test(t)));
		if (users.length) {
			console.error(`ObjectGenerator: the record ${name} shadows a struct ${users.map(m => m.name).join(', ')} answer or take`);
			process.exit(1);
		}
		structs = structs.replace(new RegExp(`\\b${name}\\b`, 'g'), `_${name}`).replace(`export interface _${name} `, `interface _${name} `);
	}
	structs += '\n' + gen.recordCode();
	// The types of their own the flat surface declares over a width (H3Index),
	// which the signatures name. A class MEOS passes by value of the same name
	// (H3Index) stands for it here, and holds a value of it as `F.H3Index`.
	const own = ownTypeNames().filter(n => !model.byValue.has(n)).map(n => `, ${n}`).join('');
	const out = BANNER + PRELUDE.replaceAll('@OWN_TYPES@', own) + '\n' + structs + '\n' + body + '\n' + gen.factory();

	const outDir = path.resolve(__dirname, '../core/objects');
	fs.mkdirSync(outDir, { recursive: true });
	fs.writeFileSync(path.join(outDir, 'objects.generated.ts'), out);
	fs.writeFileSync(path.resolve(__dirname, '../GAP-LEDGER.md'), ledger(gen, idl.sourceCommit ?? 'unknown'));
	console.log(`ObjectGenerator: ${classes.length} classes, ${gen.emitted} methods emitted, ${gen.deferred.length} deferred to GAP-LEDGER.md`);
	if (process.env.ROLE_OUTCOMES)
		fs.writeFileSync(process.env.ROLE_OUTCOMES, gen.roleOutcomes.map(o => `${o.cls}\t${o.ooName}\t${o.fn}\t${o.outcome}`).join('\n') + '\n');
}

main();
