import fs from "node:fs";
import path from "node:path";

const STALE_LOCK_MS = 15_000;
const LOCK_TIMEOUT_MS = 5_000;
const RETRY_DELAY_MS = 10;

function sleep(ms: number): void {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function acquireLock(lockPath: string): () => void {
	const deadline = Date.now() + LOCK_TIMEOUT_MS;
	while (true) {
		try {
			const fd = fs.openSync(lockPath, "wx");
			try {
				fs.writeSync(fd, `${process.pid}:${Date.now()}`);
			} finally {
				fs.closeSync(fd);
			}
			let released = false;
			return () => {
				if (released) return;
				released = true;
				try {
					fs.unlinkSync(lockPath);
				} catch {
					// lock already removed
				}
			};
		} catch (err) {
			const code = (err as NodeJS.ErrnoException).code;
			if (code !== "EEXIST" && code !== "EPERM" && code !== "EACCES" && code !== "EBUSY") throw err;
			if (code === "EEXIST") {
				try {
					const stat = fs.statSync(lockPath);
					if (Date.now() - stat.mtimeMs > STALE_LOCK_MS) {
						fs.unlinkSync(lockPath);
						continue;
					}
				} catch {
					// lock disappeared between open and stat; retry immediately
				}
			}
			if (Date.now() >= deadline) throw new Error(`获取文件锁超时：${lockPath}`);
			sleep(RETRY_DELAY_MS);
		}
	}
}

export function withFileLock<T>(filePath: string, fn: () => T): T {
	const lockPath = `${path.resolve(filePath)}.lock`;
	fs.mkdirSync(path.dirname(lockPath), { recursive: true });
	const release = acquireLock(lockPath);
	try {
		return fn();
	} finally {
		release();
	}
}

export function withFileLocks<T>(filePaths: readonly string[], fn: () => T): T {
	const lockPaths = [...new Set(filePaths.map((p) => `${path.resolve(p)}.lock`))].sort();
	const releases: Array<() => void> = [];
	try {
		for (const lockPath of lockPaths) {
			fs.mkdirSync(path.dirname(lockPath), { recursive: true });
			releases.push(acquireLock(lockPath));
		}
		return fn();
	} finally {
		for (const release of releases.reverse()) release();
	}
}
