import assert from "node:assert/strict";
import test from "node:test";
import { permalinkConfig } from "../src/config/permalinkConfig.ts";
import {
	getAdditionalPermalink,
	getPostRouteSlugs,
} from "../src/utils/permalink-utils.ts";

function routes(data, id = "python/day01-20-full.md") {
	const entry = { id, data };
	const paths = getPostRouteSlugs(entry).map((slug) => `posts/${slug}`);
	const extra = getAdditionalPermalink(entry);
	if (extra) paths.push(extra);
	return paths;
}

test("a custom permalink matching a post's default URL is emitted only once", () => {
	assert.deepEqual(routes({ permalink: "/posts/python/day01-20-full/" }), [
		"posts/python/day01-20-full",
	]);
});

test("aliases share one registration with matching permalinks and defaults", () => {
	for (const alias of ["original", "/posts/original/"]) {
		assert.deepEqual(
			routes({ alias, permalink: "posts/original" }, "lesson.mdx"),
			["posts/lesson", "posts/original"],
		);
	}
	assert.deepEqual(
		routes({ alias: "/posts/lesson/", permalink: "posts/lesson" }, "lesson"),
		["posts/lesson"],
	);
});

test("distinct permalink paths preserve the original and legacy URLs", () => {
	for (const permalink of ["posts/42.html", "original", "posts/Lesson"]) {
		assert.deepEqual(
			routes({ alias: "/posts/original", permalink }, "lesson.markdown"),
			["posts/lesson", "posts/original", permalink],
		);
	}
});

test("global templates and custom overrides register only additional paths", (t) => {
	const previous = { ...permalinkConfig };
	t.after(() => Object.assign(permalinkConfig, previous));
	permalinkConfig.enable = false;
	assert.deepEqual(routes({}, "lesson"), ["posts/lesson"]);
	permalinkConfig.enable = true;
	permalinkConfig.format = "posts/%postname%";
	assert.deepEqual(routes({}, "lesson"), ["posts/lesson"]);
	permalinkConfig.format = "archive/%postname%";
	assert.deepEqual(routes({}, "lesson"), ["posts/lesson", "archive/lesson"]);
	assert.deepEqual(routes({ permalink: "posts/lesson" }, "lesson"), [
		"posts/lesson",
	]);
});
