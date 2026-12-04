// What the ports share: the records of a CSV file of meos/examples/data, the
// output written as the C programs write it, and the elapsed-time line.

import * as fs from 'node:fs';
import { performance } from 'node:perf_hooks';

/** The lines of a CSV file after its header, as the C programs read them */
export function records(file: string): string[] {
	const lines = fs.readFileSync(file, 'utf-8').split('\n');
	if (lines[lines.length - 1] === '') lines.pop();
	return lines.slice(1);
}

/** The first n - 1 comma-separated fields of a record, then the rest of it */
export function fields(line: string, n: number): string[] {
	const out: string[] = [];
	let rest = line;
	while (out.length < n - 1) {
		const comma = rest.indexOf(',');
		if (comma < 0) break;
		out.push(rest.slice(0, comma));
		rest = rest.slice(comma + 1);
	}
	out.push(rest);
	return out;
}

/** Writes the text as printf does, adding no newline */
export function print(text: string): void {
	process.stdout.write(text);
}

/** The C program's line stating how long it ran, from a start of performance.now() */
export function printElapsed(start: number): void {
	print(`The program took ${((performance.now() - start) / 1000).toFixed(6)} seconds to execute\n`);
}
