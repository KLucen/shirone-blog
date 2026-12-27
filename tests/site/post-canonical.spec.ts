import { expect, test } from "@playwright/test";

test("文章标准链接、分享地址和结构化数据在直达及站内导航后保持一致", async ({
	page,
}) => {
	await page.route("**/*", (route) => {
		const request = route.request();
		if (request.resourceType() === "media") return route.abort();
		return route.continue();
	});
	await page.goto("/", { waitUntil: "domcontentloaded" });
	const canonical = page.locator('head link[rel="canonical"]');
	const og = page.locator('head meta[property="og:url"]');
	const homepage = await og.getAttribute("content");
	const path = await page
		.locator("#post-list .m3-blog-postcard__title")
		.first()
		.getAttribute("href");
	if (!homepage || !path) throw new Error("需要首页分享地址和一篇可访问的文章");
	const expected = new URL(path, homepage).href;
	const verify = async () => {
		await expect(canonical).toHaveCount(1);
		await expect(canonical).toHaveAttribute("href", expected);
		await expect(og).toHaveAttribute("content", expected);
		await expect(
			page.locator('head meta[property="twitter:url"]'),
		).toHaveAttribute("content", expected);
		const data = await page
			.locator('head script[type="application/ld+json"]')
			.allTextContents();
		expect(
			data
				.map((text) => JSON.parse(text))
				.find((item) => item["@type"] === "BlogPosting")?.url,
		).toBe(expected);
	};

	await page.waitForFunction(() => Boolean(window.swup?.navigate));
	await page.evaluate((target) => {
		document.documentElement.dataset.canonicalNavigation = "swup";
		window.swup?.navigate(target);
	}, path);
	await verify();
	await expect(page.locator("html")).toHaveAttribute(
		"data-canonical-navigation",
		"swup",
	);
	await page.evaluate(() => window.swup?.navigate("/"));
	await expect(canonical).toHaveCount(0);
	await expect(og).toHaveAttribute("content", homepage);
	await page.goto(path, { waitUntil: "domcontentloaded" });
	await verify();
});
