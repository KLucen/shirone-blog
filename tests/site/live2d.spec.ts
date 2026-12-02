import { expect, type Page, test } from "@playwright/test";

const mascot = (page: Page) => page.locator("#live2d-widget");
const live2dAssets = "**/live2d-models/**";
const whaleModel = "**/whale-girl/whale-girl.model3.json";

async function goto(page: Page, path: string) {
	await page.goto(path, { waitUntil: "domcontentloaded" });
}

test.beforeEach(async ({ page, baseURL }) => {
	if (!baseURL) throw new Error("The blog preview URL is required");
	const origin = new URL(baseURL).origin;
	await page.route(
		(url) => url.origin !== origin,
		(route) => route.abort(),
	);
});

test("loads the selected form on demand and keeps it through a failed switch", async ({
	page,
}) => {
	const requests: string[] = [];
	await page.route(live2dAssets, (route) => {
		requests.push(new URL(route.request().url()).pathname);
		return route.continue();
	});
	const widget = mascot(page);
	const chibi = widget.locator('[data-form="chibi"]');
	const whale = widget.locator('[data-form="whale-girl"]');
	await goto(page, "/");
	await expect(widget).toHaveAttribute("data-mode", "live");
	await expect(chibi).toHaveAttribute("aria-pressed", "true");
	expect(requests.some((url) => url.includes("/whale-girl/"))).toBe(false);
	const position = await widget.boundingBox();
	let fail!: () => void;
	const failure = new Promise<void>((resolve) => {
		fail = resolve;
	});
	await page.route(whaleModel, async (route) => {
		await failure;
		await route.abort();
	});
	await whale.click();
	try {
		await expect(whale).toBeDisabled();
		await expect(chibi).toHaveAttribute("aria-pressed", "true");
		await expect(widget.locator("canvas")).toBeVisible();
	} finally {
		fail();
	}
	await expect(widget.getByRole("status")).toHaveText(/.+/);
	await expect(widget.locator("canvas")).toBeVisible();
	await expect(chibi).toHaveAttribute("aria-pressed", "true");
	expect(await widget.boundingBox()).toEqual(position);

	await page.unroute(whaleModel);
	await whale.click();
	await expect(whale).toHaveAttribute("aria-pressed", "true");
	await expect(widget.getByRole("status")).toBeEmpty();
	expect(await widget.boundingBox()).toEqual(position);

	await page.reload({ waitUntil: "domcontentloaded" });
	await expect(widget).toHaveAttribute("data-mode", "live");
	await expect(whale).toHaveAttribute("aria-pressed", "true");
	await page.waitForFunction(() => Boolean(window.swup?.navigate));
	const shell = await widget.elementHandle();
	for (const path of ["/card/", "/card/view/klee/"]) {
		await page.evaluate((target) => window.swup?.navigate(target), path);
		await expect(page).toHaveURL(new RegExp(`${path}$`));
		await expect(widget).toBeHidden();
	}
	await page.evaluate(() => window.swup?.navigate("/archive/"));
	await expect(page).toHaveURL(/\/archive\/$/);
	await expect(widget).toBeVisible();
	await expect(whale).toHaveAttribute("aria-pressed", "true");
	expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
});

test("defers the model on a direct card page and offers retry after an initial failure", async ({
	page,
}) => {
	const requests: string[] = [];
	await page.route(live2dAssets, (route) => {
		requests.push(route.request().url());
		return route.continue();
	});
	const widget = mascot(page);
	await goto(page, "/card/");
	await expect(widget).toHaveAttribute("data-ready", "");
	await expect(widget).toBeHidden();
	expect(requests).toHaveLength(0);

	const chibiModel = "**/chibi/chibi.model3.json";
	await page.route(chibiModel, (route) => route.abort());
	await goto(page, "/");
	const chibi = widget.locator('[data-form="chibi"]');
	await expect(widget.getByRole("status")).toHaveText(/.+/);
	await expect(widget.locator("[data-poster]")).toBeVisible();
	await expect(chibi).toHaveAttribute("aria-pressed", "true");
	await page.unroute(chibiModel);
	await chibi.click();
	await expect(widget).toHaveAttribute("data-mode", "live");
});

test("uses a still image when reduced motion is enabled", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	const models: string[] = [];
	page.on("request", (request) => {
		if (request.url().endsWith(".model3.json")) models.push(request.url());
	});
	await goto(page, "/");
	const widget = mascot(page);
	await expect(widget.locator("[data-poster]")).toBeVisible();
	await expect(widget.locator("[data-motion]")).toBeHidden();
	await widget.locator('[data-form="whale-girl"]').click();
	await expect(widget.locator("[data-poster]")).toHaveAttribute(
		"src",
		/\/whale-girl\/poster\.webp$/,
	);
	expect(models).toHaveLength(0);
});

test.describe("touch screen", () => {
	test.use({
		viewport: { width: 390, height: 664 },
		hasTouch: true,
		isMobile: true,
	});

	test("shows the character and keeps the floating controls touchable", async ({
		page,
	}) => {
		await goto(page, "/posts/guide/");
		const widget = mascot(page);
		await expect(widget).toHaveAttribute("data-mode", "live");
		await expect(widget.locator('[data-form="chibi"]')).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		await widget.locator("[data-motion]").tap();
		await widget.locator('[data-form="whale-girl"]').tap();
		await expect(widget.locator('[data-form="whale-girl"]')).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		const fab = page.locator("#fab-home-btn button");
		await expect(fab).toBeVisible();
		const widgetBox = await widget.boundingBox();
		const fabBox = await fab.boundingBox();
		expect(
			widgetBox && fabBox && widgetBox.x + widgetBox.width < fabBox.x,
		).toBe(true);
		await fab.tap();
		await expect(page).toHaveURL(/\/$/);
		await expect(widget.locator('[data-form="whale-girl"]')).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});
});
