import { expect, test } from "@playwright/test";
import remarkDirective from "remark-directive";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { remarkExcerpt } from "../../src/plugins/remark-excerpt.js";
import { postDescription } from "../../src/utils/post-encryption.ts";

const parser = unified().use(remarkParse).use(remarkDirective);
const prose = "用文章正文里的自然段说明真实的内容。";

function excerpt(markdown: string, fields: Record<string, unknown> = {}) {
	const frontmatter = { excerpt: "old", ...fields };
	remarkExcerpt()(parser.parse(markdown), { data: { astro: { frontmatter } } });
	return frontmatter.excerpt;
}

test("摘要跳过图片、指令、代码、占位目录和转载说明", () => {
	const markdown = [
		"# 标题",
		"![不可用于摘要的图片说明文字](/images/example.webp)",
		"[TOC]",
		":::warning[版权声明]\n不得把提示块内容用作自动摘要。\n:::",
		"本文转载自其他作者的文章，原文链接如下。",
		"~~~ts\nconst secret = 'not for public summary';\n~~~",
		"<img src='/images/cover.png' alt='测试' />",
		"[只有一个链接的内容不能用作摘要](https://example.com)",
		"用**文章**正文里的[自然段](https://example.com)说明真实的内容。",
		"后续段落也不要合并到摘要中。",
	].join("\n\n");
	expect(excerpt(markdown)).toBe(prose);
	expect(excerpt("## 目录\n\n[TOC]\n\n![占位](/image.png)")).toBe("");
});

test("截取摘要保留句子边界和完整 Unicode 码点", () => {
	const sentence = prose.repeat(4);
	expect(excerpt(sentence + "附".repeat(200))).toBe(sentence);
	expect(excerpt("文🌿".repeat(100))).toBe(`${"文🌿".repeat(79)}文…`);
});

test("显式摘要优先，公开文章没有适用段落时允许标题回退", () => {
	expect(postDescription({ description: "作者摘要" }, prose, "隐藏")).toBe(
		"作者摘要",
	);
	expect(postDescription({ description: " " }, prose, "隐藏")).toBe(prose);
	expect(postDescription({}, undefined, "隐藏") || "标题").toBe("标题");
});

test("加密文章不从正文提取摘要，关闭首页隐藏也不能使用旧缓存", () => {
	const hidden = { password: 123, description: "作者摘要" };
	const visible = { ...hidden, hideHomeContent: false };
	expect(excerpt(prose, visible)).toBe("");
	expect(excerpt(prose, { encrypted: true })).toBe("");
	expect(postDescription(hidden, prose, "已加密")).toBe("已加密");
	expect(postDescription(visible, prose, "已加密")).toBe("作者摘要");
	expect(
		postDescription({ ...visible, description: "" }, prose, "已加密"),
	).toBe("");
	expect(() => postDescription({ encrypted: true }, prose, "已加密")).toThrow();
});
