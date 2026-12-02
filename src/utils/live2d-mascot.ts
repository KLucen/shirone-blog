type Renderer = Awaited<
	ReturnType<typeof import("./live2d-renderer").createLive2DRenderer>
>;
type Form = "chibi" | "whale-girl";

const FORM_KEY = "shirone-live2d-form";
const COLLAPSED_KEY = "shirone-live2d-collapsed";

function readPreference(key: string) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function savePreference(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		// The current page still honors the choice when storage is unavailable.
	}
}

function connect(element: HTMLElement) {
	const root = element.dataset.root ?? "";
	const stage = element.querySelector<HTMLElement>("[data-stage]");
	const canvas = element.querySelector<HTMLCanvasElement>("[data-canvas]");
	const poster = element.querySelector<HTMLImageElement>("[data-poster]");
	const content = element.querySelector<HTMLElement>("[data-content]");
	const toggle = element.querySelector<HTMLButtonElement>("[data-toggle]");
	const motion = element.querySelector<HTMLButtonElement>("[data-motion]");
	const status = element.querySelector<HTMLElement>("[data-status]");
	const buttons = Array.from(
		element.querySelectorAll<HTMLButtonElement>("[data-form]"),
	);
	if (
		!root ||
		!stage ||
		!canvas ||
		!poster ||
		!content ||
		!toggle ||
		!motion ||
		!status
	)
		return;
	const view = { stage, canvas, poster, content, toggle, motion, status };

	const listeners = new AbortController();
	const listenerOptions = { signal: listeners.signal };
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
	let renderer: Renderer | undefined;
	let form: Form =
		readPreference(FORM_KEY) === "whale-girl" ? "whale-girl" : "chibi";
	let collapsed = readPreference(COLLAPSED_KEY) === "true";
	let visible = false;
	let loaded: Form | undefined;
	let loading = false;
	let failed: Form | undefined;

	const modelURL = (key: Form) => `${root}${key}/${key}.model3.json`;

	function setForm(next: Form) {
		form = next;
		for (const button of buttons) {
			button.setAttribute("aria-pressed", String(button.dataset.form === form));
		}
	}

	function setCollapsed(next: boolean) {
		collapsed = next;
		view.content.hidden = collapsed;
		view.toggle.setAttribute("aria-expanded", String(!collapsed));
		element.toggleAttribute("data-collapsed", collapsed);
	}

	function syncRendering() {
		const animate =
			visible && !document.hidden && !reducedMotion.matches && loaded === form;
		renderer?.setRunning(animate);
		view.motion.hidden = !(animate && renderer?.hasTapMotion());
	}

	async function load(requested: Form) {
		if (
			loading ||
			requested === loaded ||
			!visible ||
			document.hidden ||
			reducedMotion.matches
		)
			return;

		loading = true;
		view.status.textContent = "";
		for (const button of buttons) button.setAttribute("aria-disabled", "true");
		try {
			if (!renderer) {
				const { createLive2DRenderer } = await import("./live2d-renderer");
				if (listeners.signal.aborted) return;
				renderer = await createLive2DRenderer(
					view.canvas,
					`${root}core/live2dcubismcore.min.js`,
				);
				if (listeners.signal.aborted) {
					renderer.destroy();
					return;
				}
				if (view.stage.clientWidth && view.stage.clientHeight) {
					renderer.resize(view.stage.clientWidth, view.stage.clientHeight);
				}
			}
			const success = await renderer.load(modelURL(requested), requested);
			if (!success || listeners.signal.aborted) return;
			loaded = requested;
			failed = undefined;
			setForm(requested);
			savePreference(FORM_KEY, form);
			refresh();
		} catch (error) {
			if (listeners.signal.aborted) return;
			console.warn("Unable to display the Live2D model.", error);
			failed = requested;
			view.status.textContent = element.dataset.loadError ?? "";
		} finally {
			loading = false;
			for (const button of buttons) button.removeAttribute("aria-disabled");
		}
	}

	function refresh() {
		const width = view.stage.clientWidth;
		const height = view.stage.clientHeight;
		visible = width > 0 && height > 0;
		if (visible) renderer?.resize(width, height);
		const live = loaded === form && !reducedMotion.matches;
		element.dataset.mode = live ? "live" : "poster";
		const posterURL = `${root}${form}/poster.webp`;
		if (visible && !live && view.poster.getAttribute("src") !== posterURL) {
			view.poster.src = posterURL;
		}
		if (visible && !document.hidden && loaded !== form && failed !== form)
			void load(form);
		syncRendering();
	}

	const observer = new ResizeObserver(refresh);
	observer.observe(stage);
	document.addEventListener("visibilitychange", refresh, listenerOptions);
	reducedMotion.addEventListener("change", refresh, listenerOptions);
	document.addEventListener(
		"pointermove",
		(event) => {
			if (
				!visible ||
				event.pointerType !== "mouse" ||
				reducedMotion.matches ||
				!loaded
			)
				return;
			const bounds = canvas.getBoundingClientRect();
			renderer?.focus(event.clientX - bounds.left, event.clientY - bounds.top);
		},
		{ ...listenerOptions, passive: true },
	);
	motion.addEventListener(
		"click",
		() => renderer?.playTapMotion(),
		listenerOptions,
	);
	toggle.addEventListener(
		"click",
		() => {
			setCollapsed(!collapsed);
			savePreference(COLLAPSED_KEY, String(collapsed));
			refresh();
		},
		listenerOptions,
	);
	for (const button of buttons) {
		button.addEventListener(
			"click",
			() => {
				const next = button.dataset.form as Form;
				if (loading || (next === form && loaded === next)) return;
				if (reducedMotion.matches) {
					view.status.textContent = "";
					setForm(next);
					savePreference(FORM_KEY, form);
					refresh();
					return;
				}
				void load(next);
			},
			listenerOptions,
		);
		button.disabled = false;
	}

	setForm(form);
	setCollapsed(collapsed);
	toggle.disabled = false;
	element.dataset.ready = "";
	refresh();

	return () => {
		listeners.abort();
		observer.disconnect();
		renderer?.destroy();
	};
}

export function registerLive2DMascot(): void {
	if (customElements.get("shirone-live2d")) return;
	customElements.define(
		"shirone-live2d",
		class extends HTMLElement {
			private cleanup?: () => void;

			connectedCallback() {
				this.cleanup = connect(this);
			}

			disconnectedCallback() {
				this.cleanup?.();
			}
		},
	);
}
