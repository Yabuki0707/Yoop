import fs from "node:fs";
import path from "node:path";

export const MAX_LINES_PER_FILE = 380;
const NON_LITERAL_DYNAMIC_IMPORT_ALLOWLIST = new Set(["src/agent/pi-bridge.ts"]);
const CONSOLE_ALLOWLIST = new Set(["src/cli.ts"]);
const COMMENT_TAG_RE = /\b(TODO|FIXME|XXX|HACK)\b/g;
const SUPPRESSION_RE = /@ts-ignore|@ts-expect-error|@ts-nocheck/;
const KEYWORDS_BEFORE_REGEX = new Set([
	"return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else",
	"yield", "await",
]);

function isIdentStart(ch) {
	return /[A-Za-z_$]/.test(ch) || (ch > "\u007f" && /[\p{L}]/u.test(ch));
}

function isIdentPart(ch) {
	return /[A-Za-z0-9_$]/.test(ch) || (ch > "\u007f" && /[\p{L}\p{N}]/u.test(ch));
}

export function tokenizeTs(code) {
	const tokens = [];
	const comments = [];
	const n = code.length;
	let i = 0;
	let line = 1;

	const last = () => tokens[tokens.length - 1];
	const canEndExpression = () => {
		const prev = last();
		if (!prev) return false;
		if (prev.kind === "ident") return !KEYWORDS_BEFORE_REGEX.has(prev.value);
		if (prev.kind === "number" || prev.kind === "string" || prev.kind === "template" || prev.kind === "regex") return true;
		return prev.value === ")" || prev.value === "]" || prev.value === "}";
	};

	const skipString = (start, quote) => {
		let j = start + 1;
		while (j < n) {
			const ch = code[j];
			if (ch === "\\") {
				if (code[j + 1] === "\n") line++;
				j += 2;
				continue;
			}
			if (ch === quote) return j + 1;
			if (ch === "\n") {
				line++;
				return j;
			}
			j++;
		}
		return n;
	};

	const skipTemplate = (start) => {
		let j = start + 1;
		let hasSub = false;
		while (j < n) {
			const ch = code[j];
			if (ch === "\\") {
				if (code[j + 1] === "\n") line++;
				j += 2;
				continue;
			}
			if (ch === "`") {
				const raw = code.slice(start + 1, j);
				return { end: j + 1, hasSub, templateValue: hasSub ? null : raw };
			}
			if (ch === "$" && code[j + 1] === "{") {
				hasSub = true;
				j += 2;
				let depth = 1;
				while (j < n && depth > 0) {
					const c = code[j];
					if (c === "\n") {
						line++;
						j++;
						continue;
					}
					if (c === "/" && code[j + 1] === "/") {
						while (j < n && code[j] !== "\n") j++;
						continue;
					}
					if (c === "/" && code[j + 1] === "*") {
						j += 2;
						while (j < n && !(code[j] === "*" && code[j + 1] === "/")) {
							if (code[j] === "\n") line++;
							j++;
						}
						j += 2;
						continue;
					}
					if (c === "'" || c === '"') {
						j = skipString(j, c);
						continue;
					}
					if (c === "`") {
						j = skipTemplate(j).end;
						continue;
					}
					if (c === "{") depth++;
					else if (c === "}") depth--;
					j++;
				}
				continue;
			}
			if (ch === "\n") line++;
			j++;
		}
		return { end: n, hasSub, templateValue: null };
	};

	while (i < n) {
		const ch = code[i];
		const next = code[i + 1];
		if (ch === "\n") {
			line++;
			i++;
			continue;
		}
		if (ch === " " || ch === "\t" || ch === "\r" || ch === "\f" || ch === "\v") {
			i++;
			continue;
		}
		if (ch === "/" && next === "/") {
			const start = i + 2;
			let j = start;
			while (j < n && code[j] !== "\n") j++;
			comments.push({ text: code.slice(start, j), line, start: i, end: j });
			i = j;
			continue;
		}
		if (ch === "/" && next === "*") {
			const start = i + 2;
			let j = start;
			const startLine = line;
			while (j < n && !(code[j] === "*" && code[j + 1] === "/")) {
				if (code[j] === "\n") line++;
				j++;
			}
			comments.push({ text: code.slice(start, j), line: startLine, start: i, end: Math.min(j + 2, n) });
			i = Math.min(j + 2, n);
			continue;
		}
		if (ch === "'" || ch === '"') {
			const end = skipString(i, ch);
			const raw = code.slice(i, end);
			const value = raw.length >= 2 && raw[raw.length - 1] === ch ? raw.slice(1, -1) : raw.slice(1);
			tokens.push({ kind: "string", value, line, start: i, end });
			i = end;
			continue;
		}
		if (ch === "`") {
			const startLine = line;
			const tpl = skipTemplate(i);
			tokens.push({
				kind: "template",
				value: tpl.templateValue,
				templateValue: tpl.templateValue,
				hasSub: tpl.hasSub,
				line: startLine,
				start: i,
				end: tpl.end,
			});
			i = tpl.end;
			continue;
		}
		if (ch === "/" && !canEndExpression()) {
			let j = i + 1;
			let inClass = false;
			let closed = false;
			while (j < n) {
				const c = code[j];
				if (c === "\\") {
					j += 2;
					continue;
				}
				if (c === "\n") break;
				if (c === "[") inClass = true;
				else if (c === "]") inClass = false;
				else if (c === "/" && !inClass) {
					j++;
					closed = true;
					break;
				}
				j++;
			}
			if (closed) {
				tokens.push({ kind: "regex", value: code.slice(i, j), line, start: i, end: j });
				i = j;
				continue;
			}
		}
		if (/[0-9]/.test(ch)) {
			let j = i + 1;
			while (j < n && /[0-9a-zA-Z._]/.test(code[j])) j++;
			tokens.push({ kind: "number", value: code.slice(i, j), line, start: i, end: j });
			i = j;
			continue;
		}
		if (isIdentStart(ch)) {
			let j = i + 1;
			while (j < n && isIdentPart(code[j])) j++;
			tokens.push({ kind: "ident", value: code.slice(i, j), line, start: i, end: j });
			i = j;
			continue;
		}
		tokens.push({ kind: "punct", value: ch, line, start: i, end: i + 1 });
		i++;
	}
	return { tokens, comments };
}

export function extractImports(tokens) {
	const imports = [];
	const n = tokens.length;
	for (let i = 0; i < n; i++) {
		const t = tokens[i];
		if (t.kind !== "ident") continue;
		const prev = tokens[i - 1];
		const isProperty = prev && (prev.value === "." || (prev.value === "?" && prev.kind === "punct"));
		if (t.value === "import" && !isProperty) {
			const next = tokens[i + 1];
			if (!next) continue;
			if (next.value === ".") continue;
			if (next.value === "(") {
				const arg = tokens[i + 2];
				if (!arg) continue;
				if (arg.kind === "string" || (arg.kind === "template" && !arg.hasSub)) {
					imports.push({
						specifier: arg.kind === "string" ? arg.value : arg.templateValue,
						line: arg.line,
						kind: "dynamic",
						nonLiteral: false,
					});
				} else {
					imports.push({
						specifier: null,
						line: t.line,
						kind: "dynamic",
						nonLiteral: true,
						templateSubstitution: arg.kind === "template" && arg.hasSub,
					});
				}
				continue;
			}
			if (next.kind === "string") {
				imports.push({ specifier: next.value, line: next.line, kind: "side-effect", nonLiteral: false });
				i += 1;
				continue;
			}
			let j = i + 1;
			let depth = 0;
			while (j < n) {
				const cur = tokens[j];
				if (cur.value === "{" || cur.value === "(" || cur.value === "[") depth++;
				else if (cur.value === "}" || cur.value === ")" || cur.value === "]") depth--;
				if (depth === 0 && cur.kind === "ident" && cur.value === "from" && tokens[j + 1]?.kind === "string") {
					imports.push({ specifier: tokens[j + 1].value, line: tokens[j + 1].line, kind: "static", nonLiteral: false });
					i = j + 1;
					break;
				}
				if (
					depth === 0 &&
					cur.kind === "ident" &&
					cur.value === "require" &&
					tokens[j + 1]?.value === "(" &&
					tokens[j + 2]?.kind === "string"
				) {
					imports.push({ specifier: tokens[j + 2].value, line: tokens[j + 2].line, kind: "require", nonLiteral: false });
					i = j + 2;
					break;
				}
				if (depth === 0 && cur.value === ";") break;
				j++;
			}
			continue;
		}
		if (t.value === "export" && !isProperty) {
			let j = i + 1;
			if (tokens[j]?.value === "type") j++;
			const head = tokens[j];
			if (!head) continue;
			if (head.value === "{") {
				let depth = 0;
				while (j < n) {
					const cur = tokens[j];
					if (cur.value === "{") depth++;
					else if (cur.value === "}") {
						depth--;
						if (depth === 0) {
							if (tokens[j + 1]?.value === "from" && tokens[j + 2]?.kind === "string") {
								imports.push({
									specifier: tokens[j + 2].value,
									line: tokens[j + 2].line,
									kind: "export",
									nonLiteral: false,
								});
								i = j + 2;
							}
							break;
						}
					} else if (depth === 0 && cur.value === ";") break;
					j++;
				}
				continue;
			}
			if (head.value === "*") {
				let k = j + 1;
				while (k < n && tokens[k].value !== ";") {
					if (tokens[k].kind === "ident" && tokens[k].value === "from" && tokens[k + 1]?.kind === "string") {
						imports.push({ specifier: tokens[k + 1].value, line: tokens[k + 1].line, kind: "export", nonLiteral: false });
						i = k + 1;
						break;
					}
					if (tokens[k].value === "{") break;
					k++;
				}
			}
			continue;
		}
		if (t.value === "require" && !isProperty && tokens[i + 1]?.value === "(" && tokens[i + 2]?.kind === "string") {
			imports.push({ specifier: tokens[i + 2].value, line: tokens[i + 2].line, kind: "require", nonLiteral: false });
			i += 2;
		}
	}
	return imports;
}

export function analyzeSourceFile(relPath, code) {
	const issues = [];
	const lines = code.split(/\r?\n/);
	if (lines.length > MAX_LINES_PER_FILE) {
		issues.push(`${relPath}: ${lines.length} lines exceeds max ${MAX_LINES_PER_FILE}`);
	}
	for (let i = 0; i < lines.length; i++) {
		if (SUPPRESSION_RE.test(lines[i])) {
			issues.push(`${relPath}:${i + 1}: forbidden TypeScript suppression directive`);
		}
	}
	const { tokens, comments } = tokenizeTs(code);
	const imports = extractImports(tokens);

	for (const comment of comments) {
		COMMENT_TAG_RE.lastIndex = 0;
		let match;
		while ((match = COMMENT_TAG_RE.exec(comment.text)) !== null) {
			const line = comment.line + comment.text.slice(0, match.index).split("\n").length - 1;
			issues.push(`${relPath}:${line}: forbidden ${match[1]} marker in comment`);
		}
	}

	for (let i = 0; i < tokens.length; i++) {
		const t = tokens[i];
		const prev = tokens[i - 1];
		const next = tokens[i + 1];
		if (t.kind === "ident" && t.value === "any") {
			const isProperty = prev && prev.value === ".";
			const isKey = next && next.value === ":";
			if (!isProperty && !isKey) issues.push(`${relPath}:${t.line}: forbidden explicit 'any' type`);
		}
		if (t.kind === "ident" && t.value === "console" && next && next.value === ".") {
			if (!CONSOLE_ALLOWLIST.has(relPath)) {
				issues.push(`${relPath}:${t.line}: forbidden console.* outside src/cli.ts`);
			}
		}
		if (t.kind === "ident" && t.value === "catch") {
			let j = i + 1;
			if (tokens[j]?.value === "(") {
				let depth = 0;
				while (j < tokens.length) {
					if (tokens[j].value === "(") depth++;
					else if (tokens[j].value === ")") {
						depth--;
						if (depth === 0) {
							j++;
							break;
						}
					}
					j++;
				}
			}
			const open = tokens[j];
			const close = tokens[j + 1];
			if (open?.value === "{" && close?.value === "}") {
				const hasComment = comments.some((c) => c.start > open.end && c.end < close.start);
				if (!hasComment) issues.push(`${relPath}:${t.line}: empty catch block`);
				i = j + 1;
			}
		}
	}

	for (const imp of imports) {
		if (imp.nonLiteral) {
			if (imp.templateSubstitution) {
				issues.push(`${relPath}:${imp.line}: dynamic import template with substitution is not statically checkable`);
			} else if (!NON_LITERAL_DYNAMIC_IMPORT_ALLOWLIST.has(relPath)) {
				issues.push(`${relPath}:${imp.line}: dynamic import must use a string literal`);
			}
			continue;
		}
		if (imp.specifier.startsWith(".")) continue;
		if (imp.specifier.startsWith("node:")) continue;
		issues.push(`${relPath}:${imp.line}: unexpected bare package import '${imp.specifier}'`);
	}

	return { issues, imports, lineCount: lines.length };
}

export function getLayer(relPath) {
	const norm = relPath.replace(/\\/g, "/");
	if (norm.startsWith("src/core/")) return "core";
	if (norm.startsWith("src/agent/")) return "agent";
	if (norm.startsWith("src/ui/")) return "ui";
	return "entry";
}

function walk(dir, ext) {
	if (!fs.existsSync(dir)) return [];
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(full, ext));
		else if (entry.name.endsWith(ext)) out.push(full);
	}
	return out;
}

export function findImportCycles(graph) {
	const cycles = [];
	const state = new Map();
	const stack = [];
	const visit = (node) => {
		state.set(node, 1);
		stack.push(node);
		for (const dep of graph.get(node) ?? []) {
			const depState = state.get(dep) ?? 0;
			if (depState === 0) {
				visit(dep);
			} else if (depState === 1) {
				const idx = stack.indexOf(dep);
				if (idx >= 0) cycles.push([...stack.slice(idx), dep]);
			}
		}
		stack.pop();
		state.set(node, 2);
	};
	for (const node of [...graph.keys()].sort()) {
		if ((state.get(node) ?? 0) === 0) visit(node);
	}
	return cycles;
}

const LAYER_FORBIDDEN = {
	core: new Set(["agent", "ui", "entry"]),
	agent: new Set(["ui", "entry"]),
	ui: new Set(["entry"]),
	entry: new Set(),
};

export function analyzeSourceTree(srcDir, rootDir = path.dirname(srcDir)) {
	const errors = [];
	for (const file of walk(srcDir, ".mjs")) {
		errors.push(`Legacy JS file left in src/: ${path.relative(rootDir, file).replace(/\\/g, "/")}`);
	}
	const tsFiles = walk(srcDir, ".ts");
	if (tsFiles.length === 0) {
		errors.push("No .ts files found under src/");
	}
	const relByAbs = new Map();
	const codeByRel = new Map();
	for (const file of tsFiles) {
		const rel = path.relative(rootDir, file).replace(/\\/g, "/");
		relByAbs.set(path.resolve(file), rel);
		codeByRel.set(rel, fs.readFileSync(file, "utf8"));
	}
	const graph = new Map();
	for (const [rel, code] of codeByRel) {
		const { issues, imports } = analyzeSourceFile(rel, code);
		errors.push(...issues);
		const layer = getLayer(rel);
		const edges = [];
		for (const imp of imports) {
			if (!imp.specifier || !imp.specifier.startsWith(".")) continue;
			const resolved = path.resolve(path.dirname(path.join(rootDir, rel)), imp.specifier.replace(/\.js$/, ".ts"));
			const targetRel = relByAbs.get(resolved);
			if (!targetRel) {
				errors.push(`${rel}:${imp.line}: unresolved relative import '${imp.specifier}'`);
				continue;
			}
			edges.push(targetRel);
			const targetLayer = getLayer(targetRel);
			if (LAYER_FORBIDDEN[layer].has(targetLayer)) {
				errors.push(`Layer violation: ${rel} (${layer}) must not import ${targetRel} (${targetLayer})`);
			}
		}
		graph.set(rel, edges);
	}
	for (const cycle of findImportCycles(graph)) {
		errors.push(`Import cycle: ${cycle.join(" -> ")}`);
	}
	return { errors, tsFileCount: tsFiles.length, tsFiles };
}
