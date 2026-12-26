import type { PiContainer, PiTuiAltScreen, PiTuiModule } from "../agent/pi-bridge.js";
import { getSpinnerFrame } from "../agent/subagents.js";
import type { SubagentRecordSnapshot } from "../core/types.js";
import { c, makeDivider } from "./theme.js";

export class SubagentPanelRenderer {
	private tick = 0;

	constructor(
		private readonly tuiLib: PiTuiModule,
		private readonly tui: PiTuiAltScreen,
		private readonly container: PiContainer,
	) {}

	render(records: readonly SubagentRecordSnapshot[]): void {
		this.container.clear();
		if (records.length === 0) {
			this.tui.requestRender();
			return;
		}
		this.tick++;
		const spinner = getSpinnerFrame(this.tick);
		const runningCount = records.filter((r) => r.status === "running").length;
		const title =
			runningCount > 0
				? `${c.brandBold("◈ 子代理")} ${c.muted(`${runningCount}/${records.length}`)}  ${c.subtle("/agents")}`
				: `${c.muted("◈ 子代理")} ${c.subtle(`${records.length} 已完成  /agents`)}`;

		this.container.addChild(makeDivider("┄", c.subtle));
		this.container.addChild(new this.tuiLib.Text(title, 1, 0));

		for (const r of records.slice(-4)) {
			const elapsed = (((r.endedAt ?? Date.now()) - r.startedAt) / 1000).toFixed(1);
			const icon =
				r.status === "running"
					? c.brandBold(spinner)
					: r.status === "done"
						? c.ok("✓")
						: r.status === "aborted"
							? c.warn("⊘")
							: c.err("✕");
			const modeTag = r.readOnly ? c.subtle("[只读]") : c.warn("[可写]");
			const modelTag = r.modelId && r.modelId !== "unknown" ? ` ${c.subtle(`[${r.modelId}]`)}` : "";
			const toolTag = r.currentTool ? ` ${c.accent(r.currentTool)}` : "";
			const meta = c.muted(`${elapsed}s · ${r.chars}字`);
			this.container.addChild(
				new this.tuiLib.Text(`  ${icon} ${c.bold(r.role)} ${modeTag}${modelTag}${toolTag}  ${meta}`, 1, 0),
			);
			const subLine =
				r.status === "error" ? c.err(`    ${r.error}`) : r.preview ? c.subtle(`    ${r.preview}`) : "";
			if (subLine) {
				this.container.addChild(new this.tuiLib.Text(subLine, 1, 0));
			}
		}
		this.tui.requestRender();
	}
}
