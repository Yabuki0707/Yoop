const PREVIEW_MAX_LINES = 2;
const PREVIEW_MAX_LINE_LEN = 72;
const PREVIEW_PARTIAL_LIMIT = 4096;

export class StreamPreview {
	private lines: string[] = [];
	private partial = "";

	push(delta: string): void {
		if (!delta) return;
		const clean = delta.replace(/\r/g, "");
		let start = 0;
		for (let i = 0; i < clean.length; i++) {
			if (clean[i] === "\n") {
				this.commitLine(this.partial + clean.slice(start, i));
				this.partial = "";
				start = i + 1;
			}
		}
		if (start < clean.length) {
			this.partial += clean.slice(start);
			if (this.partial.length > PREVIEW_PARTIAL_LIMIT) {
				this.partial = this.partial.slice(-PREVIEW_PARTIAL_LIMIT);
			}
		}
	}

	fromText(text: string): void {
		this.lines = [];
		this.partial = "";
		this.push(text);
	}

	private commitLine(raw: string): void {
		const trimmed = raw.trim();
		if (!trimmed) return;
		this.lines.push(trimmed);
		if (this.lines.length > PREVIEW_MAX_LINES) this.lines.shift();
	}

	render(): string {
		const visible = [...this.lines];
		const partialTrimmed = this.partial.trim();
		if (partialTrimmed) visible.push(partialTrimmed);
		return visible
			.slice(-PREVIEW_MAX_LINES)
			.map((line) => (line.length > PREVIEW_MAX_LINE_LEN ? `…${line.slice(-PREVIEW_MAX_LINE_LEN)}` : line))
			.join(" / ");
	}
}
