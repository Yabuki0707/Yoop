import fs from "node:fs";

export interface DiffLine {
	kind: "ctx" | "add" | "del" | "meta";
	text: string;
}

export interface DiffPreviewResult {
	added: number;
	removed: number;
	lines: DiffLine[];
	truncated: boolean;
}

function splitLines(text: string): string[] {
	if (!text) return [];
	return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
}

function computeLcsOps(a: readonly string[], b: readonly string[]): Array<{ kind: "ctx" | "add" | "del"; text: string }> {
	const m = a.length;
	const n = b.length;
	// Guard against quadratic blowup on giant files: fall back to trim-common prefix/suffix diff
	if (m * n > 250_000) {
		let start = 0;
		while (start < m && start < n && a[start] === b[start]) start++;
		let endA = m - 1;
		let endB = n - 1;
		while (endA >= start && endB >= start && a[endA] === b[endB]) {
			endA--;
			endB--;
		}
		const ops: Array<{ kind: "ctx" | "add" | "del"; text: string }> = [];
		for (let i = 0; i < start; i++) ops.push({ kind: "ctx", text: a[i]! });
		for (let i = start; i <= endA; i++) ops.push({ kind: "del", text: a[i]! });
		for (let i = start; i <= endB; i++) ops.push({ kind: "add", text: b[i]! });
		for (let i = endA + 1; i < m; i++) ops.push({ kind: "ctx", text: a[i]! });
		return ops;
	}

	const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
	for (let i = m - 1; i >= 0; i--) {
		const row = dp[i]!;
		const nextRow = dp[i + 1]!;
		for (let j = n - 1; j >= 0; j--) {
			if (a[i] === b[j]) {
				row[j] = (nextRow[j + 1] ?? 0) + 1;
			} else {
				row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
			}
		}
	}

	const ops: Array<{ kind: "ctx" | "add" | "del"; text: string }> = [];
	let i = 0;
	let j = 0;
	while (i < m && j < n) {
		if (a[i] === b[j]) {
			ops.push({ kind: "ctx", text: a[i]! });
			i++;
			j++;
		} else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
			ops.push({ kind: "del", text: a[i]! });
			i++;
		} else {
			ops.push({ kind: "add", text: b[j]! });
			j++;
		}
	}
	while (i < m) ops.push({ kind: "del", text: a[i++]! });
	while (j < n) ops.push({ kind: "add", text: b[j++]! });
	return ops;
}

export function buildLineDiffPreview(
	beforeText: string | null,
	afterText: string,
	options: { contextLines?: number | undefined; maxLines?: number | undefined } = {},
): DiffPreviewResult {
	const ctxRadius = options.contextLines ?? 2;
	const maxLines = options.maxLines ?? 18;
	const afterLines = splitLines(afterText);

	if (beforeText === null) {
		const preview = afterLines.slice(0, maxLines).map((l): DiffLine => ({ kind: "add", text: `+ ${l}` }));
		const truncated = afterLines.length > maxLines;
		if (truncated) {
			preview.push({ kind: "meta", text: `… 新建文件其余 ${afterLines.length - maxLines} 行已省略` });
		}
		return { added: afterLines.length, removed: 0, lines: preview, truncated };
	}

	const beforeLines = splitLines(beforeText);
	const ops = computeLcsOps(beforeLines, afterLines);
	let added = 0;
	let removed = 0;
	const changedIndexes: number[] = [];

	for (let i = 0; i < ops.length; i++) {
		const kind = ops[i]!.kind;
		if (kind === "add") {
			added++;
			changedIndexes.push(i);
		} else if (kind === "del") {
			removed++;
			changedIndexes.push(i);
		}
	}

	if (changedIndexes.length === 0) {
		return { added: 0, removed: 0, lines: [{ kind: "meta", text: "（文件内容无实质行变更）" }], truncated: false };
	}

	const keep = new Uint8Array(ops.length);
	for (const idx of changedIndexes) {
		const lo = Math.max(0, idx - ctxRadius);
		const hi = Math.min(ops.length - 1, idx + ctxRadius);
		for (let k = lo; k <= hi; k++) keep[k] = 1;
	}

	const out: DiffLine[] = [];
	let skippedBlock = false;
	for (let i = 0; i < ops.length; i++) {
		if (!keep[i]) {
			skippedBlock = true;
			continue;
		}
		if (skippedBlock && out.length > 0) {
			out.push({ kind: "meta", text: "···" });
		}
		skippedBlock = false;
		const op = ops[i]!;
		const prefix = op.kind === "add" ? "+ " : op.kind === "del" ? "- " : "  ";
		out.push({ kind: op.kind, text: `${prefix}${op.text}` });
	}

	const truncated = out.length > maxLines;
	const sliced = truncated ? out.slice(0, maxLines) : out;
	if (truncated) {
		sliced.push({ kind: "meta", text: `… 其余 ${out.length - maxLines} 行变更已省略` });
	}
	return { added, removed, lines: sliced, truncated };
}

export function previewMutationDiff(
	toolName: string,
	targetPath: string,
	input: Record<string, unknown> | undefined,
): DiffPreviewResult | null {
	const name = toolName.toLowerCase();
	if (name !== "write" && name !== "edit") return null;
	const exists = fs.existsSync(targetPath) && fs.statSync(targetPath).isFile();
	const before = exists ? fs.readFileSync(targetPath, "utf8") : null;

	if (name === "write") {
		const content = typeof input?.content === "string" ? input.content : String(input?.content ?? "");
		return buildLineDiffPreview(before, content);
	}

	if (before === null) return null;
	const oldText = typeof input?.oldText === "string" ? input.oldText : "";
	const newText = typeof input?.newText === "string" ? input.newText : "";
	if (!oldText) return null;
	const idx = before.indexOf(oldText);
	if (idx === -1) return buildLineDiffPreview(oldText, newText);
	const after = `${before.slice(0, idx)}${newText}${before.slice(idx + oldText.length)}`;
	return buildLineDiffPreview(before, after);
}
