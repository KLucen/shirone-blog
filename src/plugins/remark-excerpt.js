// Read prose only. Image alt text, directive bodies, HTML, and MDX expressions
// are never a fallback description. Link labels may accompany genuine prose.
function plainText(node) {
	switch (node.type) {
		case "text":
			return node.value;
		case "strong":
		case "emphasis":
		case "delete":
		case "link":
		case "linkReference":
			return node.children.map(plainText).join("");
		case "inlineCode":
			return /^[\p{L}\d_./ +#%-]{1,32}$/u.test(node.value) ? node.value : " ";
		default:
			return " ";
	}
}

function paragraphText(node) {
	if (node.type !== "paragraph") return "";
	if (
		node.children.some((child) =>
			/^(?:html|mdx|textDirective)/.test(child.type),
		) ||
		!node.children.some(
			(child) =>
				["text", "strong", "emphasis"].includes(child.type) &&
				/[\p{L}\p{N}]/u.test(plainText(child)),
		)
	)
		return "";
	const text = node.children
		.map(plainText)
		.join("")
		.replace(/(?:https?:\/\/|www\.)[^\s，。！？]+/gi, "")
		.replace(/==([^=]+)==/g, "$1")
		.replace(/（\s*）/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/^效果[：:]\s*/, "");
	if (
		/^(?:目录|版权声明|本文转载|转载自|原文作者|来源与版权|未完待续|待补充|待完善|这是第[一二]行|效果[（(]|TODO\b|TBD\b|table of contents\b|import |export |::|@\[)/i.test(
			text,
		) ||
		/[:：]$|[{}|]|\$\$|\[+\s*(?:TOC|目录)\s*\]+|!\[|\]\(|:[\w-]+\[/i.test(
			text,
		) ||
		(text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 10
	)
		return "";

	const chars = [...text];
	if (chars.length <= 160) return text;
	const prefix = chars.slice(0, 159).join("");
	const sentence = prefix.match(/^.*(?:[。！？!?]|[.](?=\s))[”’」』]?/u)?.[0];
	if (sentence && [...sentence].length >= 40) return sentence;
	const clause = prefix.match(/^.*(?=[，、；,; ])/u)?.[0];
	return `${(clause && [...clause].length >= 90 ? clause : prefix).trimEnd()}…`;
}

export function remarkExcerpt() {
	return (tree, { data }) => {
		const meta = data.astro.frontmatter;
		meta.excerpt = "";
		if (meta.encrypted || String(meta.password ?? "").trim()) return;
		for (const node of tree.children) {
			const excerpt = paragraphText(node);
			if (excerpt) {
				meta.excerpt = excerpt;
				break;
			}
		}
	};
}
