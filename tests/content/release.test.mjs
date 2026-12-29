import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
	new URL("../../scripts/content/write-release.mjs", import.meta.url),
);

function fixture(t) {
	const dir = mkdtempSync(join(tmpdir(), "shirone-release-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	mkdirSync(join(dir, "dist"));
	const marker = join(dir, "dist", "shirone-release.json");
	const run = (extra = {}) =>
		spawnSync(process.execPath, [script], {
			cwd: dir,
			encoding: "utf8",
			env: {
				...process.env,
				CONTENT_REPO_URL: "https://example.invalid/content",
				CONTENT_REPO_REF: "main",
				CONTENT_DIR: "",
				SHIRONE_CONTENT_SYNC: "1",
				...extra,
			},
		});
	function lock(fields = {}) {
		const source = {
			type: "git",
			ref: "main",
			url: "https://example.invalid/content",
			commit: "1".repeat(40),
			...fields,
		};
		writeFileSync(
			join(dir, "content.lock.json"),
			JSON.stringify({ source, config: ["private.yaml"] }),
		);
	}
	return { run, lock, marker };
}

test("release contains only a digest of the synchronized commit and build metadata", (t) => {
	const { run, lock, marker } = fixture(t);
	lock({ url: "https://***@example.invalid/content" });
	const result = run({
		CONTENT_REPO_URL: "https://example:secret@example.invalid/content",
	});
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(readFileSync(marker, "utf8"));
	assert.equal(new Date(data.builtAt).toISOString(), data.builtAt);
	assert.deepEqual(data, {
		schema: 1,
		contentVersion: createHash("sha256")
			.update("shirone-content-v1:" + "1".repeat(40))
			.digest("hex"),
		builtAt: data.builtAt,
	});
});

test("release skips local and directory sources even with an old Git lock", (t) => {
	const { run, lock, marker } = fixture(t);
	lock();
	assert.equal(run({ SHIRONE_CONTENT_SYNC: "0" }).status, 0);
	assert.equal(run({ CONTENT_DIR: "content" }).status, 0);
	assert.equal(existsSync(marker), false);
});

test("stale and invalid locks never mark a deployment as current", (t) => {
	const { run, lock, marker } = fixture(t);
	for (const fields of [
		{ commit: "123" },
		{ ref: "other" },
		{ url: "wrong" },
		{ type: "path" },
	]) {
		lock(fields);
		assert.notEqual(run().status, 0);
		assert.equal(existsSync(marker), false);
	}
});
