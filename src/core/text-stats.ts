export interface WordCountBreakdown {
	/** 番茄小说后台口径总字数：汉字 + 英文单词 + 数字组 + 常规标点（不含空白与换行） */
	fanqieTotal: number;
	/** 纯正文有效字数：汉字 + 英文单词 + 数字组（不含标点与空白） */
	pureContentWords: number;
	hanChars: number;
	englishWords: number;
	numberGroups: number;
	punctChars: number;
	/** 对白字数（全角中文引号/直角引号内的番茄字数） */
	dialogueWords: number;
	/** 对白占比（0-100） */
	dialoguePercent: number;
}

export interface ParagraphExtremum {
	length: number;
	paragraphIndex: number;
	lineNumber: number;
	preview: string;
}

export interface ParagraphFrequencyBin {
	low: number;
	high: number;
	rangeLabel: string;
	count: number;
	percent: number;
}

export interface ParagraphLengthStats {
	count: number;
	min: ParagraphExtremum | null;
	max: ParagraphExtremum | null;
	mean: number;
	variance: number;
	stdDev: number;
	binStep: number;
	bins: ParagraphFrequencyBin[];
}

export interface TextStatsReport {
	words: WordCountBreakdown;
	paragraphs: ParagraphLengthStats;
}

const HAN_RE = /\p{Script=Han}/gu;
const ENGLISH_WORD_RE = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
const NUMBER_GROUP_RE = /\d+(?:\.\d+)?/g;
const PUNCT_RE = /[\p{P}\p{S}]/gu;
const DIALOGUE_RE = /“([^”\r\n]+)”|「([^」\r\n]+)」|『([^』\r\n]+)』/g;

function stripMarkdownSyntax(line: string): string {
	return line
		.replace(/^\s{0,3}#{1,6}\s+/, "")
		.replace(/^\s*>\s?/, "")
		.replace(/[*_`~]/g, "");
}

function countSegmentWords(raw: string): {
	fanqieTotal: number;
	pureContentWords: number;
	hanChars: number;
	englishWords: number;
	numberGroups: number;
	punctChars: number;
} {
	const cleaned = stripMarkdownSyntax(raw);
	const hanChars = cleaned.match(HAN_RE)?.length ?? 0;
	const englishWords = cleaned.match(ENGLISH_WORD_RE)?.length ?? 0;
	const numberGroups = cleaned.match(NUMBER_GROUP_RE)?.length ?? 0;
	const punctChars = cleaned.match(PUNCT_RE)?.length ?? 0;
	const pureContentWords = hanChars + englishWords + numberGroups;
	return {
		fanqieTotal: pureContentWords + punctChars,
		pureContentWords,
		hanChars,
		englishWords,
		numberGroups,
		punctChars,
	};
}

export function countFanqieWords(text: string): WordCountBreakdown {
	const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
	let hanChars = 0;
	let englishWords = 0;
	let numberGroups = 0;
	let punctChars = 0;
	let dialogueWords = 0;

	for (const line of lines) {
		const trimmed = line.trim();
		if (!trimmed) continue;
		const seg = countSegmentWords(trimmed);
		hanChars += seg.hanChars;
		englishWords += seg.englishWords;
		numberGroups += seg.numberGroups;
		punctChars += seg.punctChars;

		for (const match of trimmed.matchAll(DIALOGUE_RE)) {
			const inner = match[1] ?? match[2] ?? match[3] ?? "";
			dialogueWords += countSegmentWords(inner).fanqieTotal;
		}
	}

	const pureContentWords = hanChars + englishWords + numberGroups;
	const fanqieTotal = pureContentWords + punctChars;
	const dialoguePercent = fanqieTotal > 0 ? Number(((dialogueWords / fanqieTotal) * 100).toFixed(1)) : 0;

	return {
		fanqieTotal,
		pureContentWords,
		hanChars,
		englishWords,
		numberGroups,
		punctChars,
		dialogueWords,
		dialoguePercent,
	};
}

export function buildParagraphFrequencyBins(lengths: readonly number[]): {
	step: number;
	bins: ParagraphFrequencyBin[];
} {
	if (lengths.length === 0) return { step: 5, bins: [] };
	let minVal = Infinity;
	let maxVal = -Infinity;
	for (const len of lengths) {
		if (len < minVal) minVal = len;
		if (len > maxVal) maxVal = len;
	}
	const baseStart = Math.floor(minVal / 5) * 5;

	let step = Math.max(5, Math.ceil((maxVal - baseStart + 1) / 10));
	step = Math.ceil(step / 5) * 5;
	let binCount = Math.max(1, Math.ceil((maxVal - baseStart + 1) / step));
	while (binCount > 10) {
		step += 5;
		binCount = Math.max(1, Math.ceil((maxVal - baseStart + 1) / step));
	}

	const counts = new Array<number>(binCount).fill(0);
	for (const len of lengths) {
		const idx = Math.min(binCount - 1, Math.max(0, Math.floor((len - baseStart) / step)));
		counts[idx] = (counts[idx] ?? 0) + 1;
	}

	const total = lengths.length;
	const bins: ParagraphFrequencyBin[] = counts.map((count, idx) => {
		const low = baseStart + idx * step;
		const high = low + step - 1;
		return {
			low,
			high,
			rangeLabel: `${low}–${high}字`,
			count,
			percent: Number(((count / total) * 100).toFixed(1)),
		};
	});

	return { step, bins };
}

function makePreview(line: string, maxLen = 24): string {
	const clean = line.trim();
	return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

export function computeParagraphStats(
	text: string,
	options: { excludeHeadings?: boolean | undefined } = {},
): ParagraphLengthStats {
	const excludeHeadings = options.excludeHeadings !== false;
	const rawLines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

	interface ParaItem {
		length: number;
		lineNumber: number;
		text: string;
	}

	const collect = (skipHeadings: boolean): ParaItem[] => {
		const items: ParaItem[] = [];
		for (let i = 0; i < rawLines.length; i++) {
			const trimmed = rawLines[i]!.trim();
			if (!trimmed) continue;
			if (skipHeadings && /^#{1,6}\s+/.test(trimmed)) continue;
			if (/^[-*_]{3,}$/.test(trimmed)) continue;
			const len = countSegmentWords(trimmed).fanqieTotal;
			if (len <= 0) continue;
			items.push({ length: len, lineNumber: i + 1, text: trimmed });
		}
		return items;
	};

	let items = collect(excludeHeadings);
	if (items.length === 0 && excludeHeadings) {
		items = collect(false);
	}
	if (items.length === 0) {
		return { count: 0, min: null, max: null, mean: 0, variance: 0, stdDev: 0, binStep: 5, bins: [] };
	}

	let minItem = items[0]!;
	let minIdx = 1;
	let maxItem = items[0]!;
	let maxIdx = 1;
	let sum = 0;

	for (let i = 0; i < items.length; i++) {
		const cur = items[i]!;
		sum += cur.length;
		if (cur.length < minItem.length) {
			minItem = cur;
			minIdx = i + 1;
		}
		if (cur.length > maxItem.length) {
			maxItem = cur;
			maxIdx = i + 1;
		}
	}

	const mean = sum / items.length;
	let sqSum = 0;
	for (const cur of items) {
		const diff = cur.length - mean;
		sqSum += diff * diff;
	}
	const variance = sqSum / items.length;
	const stdDev = Math.sqrt(variance);
	const { step, bins } = buildParagraphFrequencyBins(items.map((x) => x.length));

	return {
		count: items.length,
		min: {
			length: minItem.length,
			paragraphIndex: minIdx,
			lineNumber: minItem.lineNumber,
			preview: makePreview(minItem.text),
		},
		max: {
			length: maxItem.length,
			paragraphIndex: maxIdx,
			lineNumber: maxItem.lineNumber,
			preview: makePreview(maxItem.text),
		},
		mean: Number(mean.toFixed(2)),
		variance: Number(variance.toFixed(2)),
		stdDev: Number(stdDev.toFixed(2)),
		binStep: step,
		bins,
	};
}

export function analyzeTextStats(
	text: string,
	options: { excludeHeadings?: boolean | undefined } = {},
): TextStatsReport {
	return {
		words: countFanqieWords(text),
		paragraphs: computeParagraphStats(text, options),
	};
}

export function formatTextStatsReport(report: TextStatsReport, title?: string): string {
	const { words: w, paragraphs: p } = report;
	const lines: string[] = [];
	if (title) lines.push(`### 字数与段长统计 · ${title}`);
	lines.push(
		`- **番茄口径总字数**：${w.fanqieTotal} 字（汉字 ${w.hanChars} + 英文词 ${w.englishWords} + 数字组 ${w.numberGroups} + 标点 ${w.punctChars}，不含空格与空行）`,
		`- **纯正文有效字数**（去标点）：${w.pureContentWords} 字`,
		`- **对白字数 / 占比**：${w.dialogueWords} 字（${w.dialoguePercent}%）`,
	);

	if (p.count === 0) {
		lines.push("- **段长统计**：无有效自然段");
		return lines.join("\n");
	}

	lines.push(
		"",
		`#### 段长统计（共 ${p.count} 段，按番茄口径）`,
		`- **极值**：最短 ${p.min!.length} 字（第 ${p.min!.paragraphIndex} 段 / L${p.min!.lineNumber}：「${p.min!.preview}」）｜最长 ${p.max!.length} 字（第 ${p.max!.paragraphIndex} 段 / L${p.max!.lineNumber}：「${p.max!.preview}」）`,
		`- **均长**：${p.mean} 字`,
		`- **方差**：${p.variance}（标准差 ${p.stdDev} 字）`,
		"",
		`#### 段长区间频率分布（${p.bins.length} 档 · 每档 ${p.binStep} 字）`,
		"| 段长区间 | 段数 | 占比 | 分布 |",
		"| --- | ---: | ---: | --- |",
	);

	const maxCount = Math.max(1, ...p.bins.map((b) => b.count));
	for (const b of p.bins) {
		const barLen = b.count === 0 ? 0 : Math.max(1, Math.round((b.count / maxCount) * 12));
		const bar = "█".repeat(barLen);
		lines.push(`| ${b.rangeLabel} | ${b.count} | ${b.percent}% | ${bar} |`);
	}

	return lines.join("\n");
}
