export class CliUsageError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "CliUsageError";
	}
}

export interface CliArgs {
	help: boolean;
	version: boolean;
	json: boolean;
	printMode: boolean;
	project: string | null;
	sessionFile: string | null;
	promptFile: string | null;
	prompt: string | null;
	mode: string | null;
	model: string | null;
	thinking: string | null;
}

const VALUE_FLAGS = new Set([
	"--project",
	"--session",
	"--prompt-file",
	"--print",
	"-p",
	"--mode",
	"--model",
	"--thinking",
]);
const OPTIONAL_VALUE_FLAGS = new Set(["--print", "-p"]);
const BOOL_FLAGS = new Set(["--json", "--help", "-h", "--version", "-v"]);
const ALL_FLAGS = new Set([...VALUE_FLAGS, ...BOOL_FLAGS]);

function flagNames(flag: string, shortFlag?: string): string[] {
	return shortFlag ? [flag, shortFlag] : [flag];
}

function readFlag(
	argv: readonly string[],
	flag: string,
	shortFlag?: string,
): { present: boolean; value: string | null } {
	const names = flagNames(flag, shortFlag);
	for (let i = 0; i < argv.length; i++) {
		const token = argv[i]!;
		if (token === "--") break;
		for (const name of names) {
			if (token.startsWith(`${name}=`)) {
				const value = token.slice(name.length + 1);
				if (value.length === 0) throw new CliUsageError(`参数 ${name} 缺少取值`);
				return { present: true, value };
			}
			if (token === name) {
				if (argv[i + 1] === "--") {
					const after = argv[i + 2];
					if (after !== undefined) return { present: true, value: after };
					if (OPTIONAL_VALUE_FLAGS.has(name)) return { present: true, value: null };
					throw new CliUsageError(`参数 ${name} 缺少取值`);
				}
				const next = argv[i + 1];
				if (next === undefined || ALL_FLAGS.has(next)) {
					if (OPTIONAL_VALUE_FLAGS.has(name)) return { present: true, value: null };
					throw new CliUsageError(`参数 ${name} 缺少取值`);
				}
				return { present: true, value: next };
			}
		}
	}
	return { present: false, value: null };
}

function hasFlag(argv: readonly string[], flag: string, shortFlag?: string): boolean {
	const names = flagNames(flag, shortFlag);
	for (let i = 0; i < argv.length; i++) {
		const token = argv[i]!;
		if (token === "--") break;
		if (names.includes(token)) return true;
	}
	return false;
}

export function parseCliArgs(argv: readonly string[]): CliArgs {
	const help = hasFlag(argv, "--help", "-h");
	const version = hasFlag(argv, "--version", "-v");
	if (help || version) {
		return {
			help,
			version,
			json: false,
			printMode: false,
			project: null,
			sessionFile: null,
			promptFile: null,
			prompt: null,
			mode: null,
			model: null,
			thinking: null,
		};
	}
	const project = readFlag(argv, "--project");
	const session = readFlag(argv, "--session");
	const promptFile = readFlag(argv, "--prompt-file");
	const print = readFlag(argv, "--print", "-p");
	const mode = readFlag(argv, "--mode");
	const model = readFlag(argv, "--model");
	const thinking = readFlag(argv, "--thinking");
	return {
		help: false,
		version: false,
		json: hasFlag(argv, "--json"),
		printMode: print.present,
		project: project.value,
		sessionFile: session.value,
		promptFile: promptFile.value,
		prompt: print.value,
		mode: mode.value,
		model: model.value,
		thinking: thinking.value,
	};
}
