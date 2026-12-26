#!/usr/bin/env node
import { YoopApp } from "../src/ui-app.mjs";
import { YOOP_LOGO } from "../src/theme.mjs";

const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
	console.log(YOOP_LOGO.join("\n"));
	console.log(`
  yoop                  启动并选择项目
  yoop --project <dir>  指定项目目录
  yoop -v, --version    版本
  yoop -h, --help       帮助
`);
	process.exit(0);
}

if (args.includes("--version") || args.includes("-v")) {
	console.log("yoop 0.1.0 (YarnLoop)");
	process.exit(0);
}

let project = null;
const pIdx = args.indexOf("--project");
if (pIdx !== -1 && args[pIdx + 1]) {
	project = args[pIdx + 1];
}

const app = new YoopApp({ project });
await app.init();
