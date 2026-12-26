import path from "node:path";
import { loadRecentProjects, resolveUserSpecialDir } from "../../core/paths.js";
import { initYoopProject, isYoopProject, loadProject } from "../../core/project.js";
import type { PiSelectItem } from "../../agent/pi-bridge.js";
import { shortPath } from "../theme.js";
import type { MenuContext } from "./types.js";

export async function pickOrCreateProject(
	ctx: MenuContext,
	options: { mandatory?: boolean } = {},
): Promise<boolean> {
	const mandatory = Boolean(options.mandatory);
	while (true) {
		const cwd = path.resolve(process.cwd());
		const cwdIsProject = isYoopProject(cwd);
		const recent = loadRecentProjects().filter(
			(p) => !cwdIsProject || path.resolve(p).toLowerCase() !== cwd.toLowerCase(),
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
				description: shortPath(resolveUserSpecialDir("desktop")),
			},
			{
				value: "__create_docs__",
				label: ctx.t("newDocs"),
				description: shortPath(resolveUserSpecialDir("documents")),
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
			const base = resolveUserSpecialDir(choice === "__create_desktop__" ? "desktop" : "documents");
			const name = await ctx.overlays.promptTextInput(ctx.t("projectName"), { subtitle: base });
			if (!name) continue;
			const root = path.join(base, name);
			initYoopProject(root, { name, permission: ctx.globalSettings.defaultPermission });
			const loaded = loadProject(root);
			if (loaded) {
				ctx.setProject(loaded);
				return true;
			}
			continue;
		}

		if (choice === "__create_custom__") {
			const parentDir = await ctx.overlays.promptTextInput(ctx.t("parentDir"), { initialValue: cwd });
			if (!parentDir) continue;
			const name = await ctx.overlays.promptTextInput(ctx.t("projectName"), { subtitle: parentDir });
			if (!name) continue;
			const root = path.join(path.resolve(parentDir), name);
			initYoopProject(root, { name, permission: ctx.globalSettings.defaultPermission });
			const loaded = loadProject(root);
			if (loaded) {
				ctx.setProject(loaded);
				return true;
			}
			continue;
		}

		if (choice === "__init_cwd__") {
			initYoopProject(cwd, { permission: ctx.globalSettings.defaultPermission });
			const loaded = loadProject(cwd);
			if (loaded) {
				ctx.setProject(loaded);
				return true;
			}
			continue;
		}

		if (choice === "__open_custom__") {
			const dir = await ctx.overlays.promptTextInput(ctx.t("projectPath"), { initialValue: cwd });
			if (!dir) continue;
			const abs = path.resolve(dir);
			if (!isYoopProject(abs)) {
				initYoopProject(abs, { permission: ctx.globalSettings.defaultPermission });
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
