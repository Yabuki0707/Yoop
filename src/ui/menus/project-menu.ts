import path from "node:path";
import {
	loadRecentProjects,
	normalizeComparablePath,
	preloadUserSpecialDirs,
	resolveUserSpecialDir,
} from "../../core/paths.js";
import { initYoopProject, isYoopProject, loadProject } from "../../core/project.js";
import type { PiSelectItem } from "../../agent/pi-bridge.js";
import { normalizePickedPath, pickDirectoryNative } from "../folder-picker.js";
import { shortPath } from "../theme.js";
import type { MenuContext } from "./types.js";

async function pickDirectory(ctx: MenuContext, title: string): Promise<string | null> {
	const mode = await ctx.overlays.selectMenu(
		title,
			[
				{ value: "dialog", label: ctx.t("projectPickDialogLabel"), description: ctx.t("projectPickDialogDesc") },
				{ value: "input", label: ctx.t("projectPickInputLabel"), description: ctx.t("projectPickInputDesc") },
			],
		{ width: "68%" },
	);
	if (!mode) return null;

	if (mode === "dialog") {
		const res = pickDirectoryNative({ title });
		ctx.updateStatusBar();
		if (res.ok) return res.path;
		if (!res.cancelled) ctx.appendNotice(ctx.t("fileManagerFailed", { error: res.error }), "err");
		return null;
	}

	const raw = await ctx.overlays.promptTextInput(title, {
		subtitle: ctx.t("projectPathInputSubtitle"),
	});
	const normalized = normalizePickedPath(raw);
	if (raw !== null && !normalized) {
		ctx.appendNotice(ctx.t("pathEmpty"), "warn");
	}
	return normalized;
}

export async function pickOrCreateProject(
	ctx: MenuContext,
	options: { mandatory?: boolean } = {},
): Promise<boolean> {
	const mandatory = Boolean(options.mandatory);
	await preloadUserSpecialDirs();
	const desktopDir = resolveUserSpecialDir("desktop");
	const documentsDir = resolveUserSpecialDir("documents");
	while (true) {
		const cwd = path.resolve(process.cwd());
		const cwdIsProject = isYoopProject(cwd);
		const recent = loadRecentProjects().filter(
			(p) => !cwdIsProject || normalizeComparablePath(p) !== normalizeComparablePath(cwd),
		);

		const items: Array<PiSelectItem<string>> = [];
		if (cwdIsProject) {
			items.push({
				value: cwd,
				label: `◉ ${path.basename(cwd)}`,
				description: `${ctx.t("currentTag")} · ${shortPath(cwd)}`,
			});
		}
		for (const p of recent) {
			items.push({ value: p, label: path.basename(p), description: shortPath(p) });
		}
		items.push(
			{
				value: "__create_desktop__",
				label: ctx.t("newDesktop"),
				description: shortPath(desktopDir),
			},
			{
				value: "__create_docs__",
				label: ctx.t("newDocs"),
				description: shortPath(documentsDir),
			},
			{ value: "__create_custom__", label: ctx.t("newCustom") },
			{ value: "__open_custom__", label: ctx.t("openDir") },
		);
		if (!cwdIsProject) {
			items.push({ value: "__init_cwd__", label: ctx.t("initCwd"), description: shortPath(cwd) });
		}

		const choice = await ctx.overlays.selectMenu(
			mandatory ? ctx.t("selectProject") : ctx.t("switchProject"),
			items,
			{
				footerHint: mandatory ? ctx.t("hintSelectQuit") : ctx.t("hintSelect"),
				maxVisible: 12,
				width: "84%",
			},
		);

		if (!choice) return false;

		if (choice === "__create_desktop__" || choice === "__create_docs__") {
			const base = choice === "__create_desktop__" ? desktopDir : documentsDir;
			const name = await ctx.overlays.promptTextInput(ctx.t("projectName"), { subtitle: base });
			if (!name) continue;
			const root = path.join(base, name);
			initYoopProject(root, { name });
			const loaded = loadProject(root);
			if (loaded) {
				ctx.setProject(loaded);
				return true;
			}
			continue;
		}

		if (choice === "__create_custom__") {
			const parentDir = await pickDirectory(ctx, ctx.t("parentDir"));
			if (!parentDir) continue;
			const name = await ctx.overlays.promptTextInput(ctx.t("projectName"), { subtitle: parentDir });
			if (!name) continue;
			const root = path.join(path.resolve(parentDir), name);
			initYoopProject(root, { name });
			const loaded = loadProject(root);
			if (loaded) {
				ctx.setProject(loaded);
				return true;
			}
			continue;
		}

		if (choice === "__init_cwd__") {
			initYoopProject(cwd);
			const loaded = loadProject(cwd);
			if (loaded) {
				ctx.setProject(loaded);
				return true;
			}
			continue;
		}

		if (choice === "__open_custom__") {
			const abs = await pickDirectory(ctx, ctx.t("projectPath"));
			if (!abs) continue;
			if (!isYoopProject(abs)) {
				initYoopProject(abs);
			}
			const loaded = loadProject(abs);
			if (loaded) {
				ctx.setProject(loaded);
				return true;
			}
			continue;
		}

		const loaded = loadProject(choice);
		if (loaded) {
			ctx.setProject(loaded);
			return true;
		}
	}
}
