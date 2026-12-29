import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	LOCK_FILE,
	redactUrl,
	resolveContentSource,
} from "./resolve-source.mjs";

// 由源码仓 build 在静态产物完成后调用。只读本次同步的锁文件，不重新查询远端。
function writeRelease() {
	const resolved = resolveContentSource();
	if (resolved.mode !== "external" || resolved.source.type !== "git") return;
	const { source } = JSON.parse(readFileSync(LOCK_FILE, "utf8"));
	if (
		source?.type !== "git" ||
		source.ref !== resolved.source.ref ||
		source.url !== redactUrl(resolved.source.url) ||
		typeof source.commit !== "string" ||
		!/^[a-f0-9]{40}$/.test(source.commit)
	) {
		throw new Error("Content lock does not match the build source.");
	}
	// 不向客户端暴露地址、访问凭据、提交号、目录或锁文件中的其他配置。
	const marker = {
		schema: 1,
		contentVersion: createHash("sha256")
			.update("shirone-content-v1:" + source.commit)
			.digest("hex"),
		builtAt: new Date().toISOString(),
	};
	writeFileSync(
		join("dist", "shirone-release.json"),
		JSON.stringify(marker) + "\n",
	);
}

writeRelease();
