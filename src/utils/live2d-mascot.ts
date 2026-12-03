import { prefersReducedMotion } from "./motion";

type Renderer = Awaited<
	ReturnType<typeof import("./live2d-renderer").createLive2DRenderer>
>;
type Form = "chibi" | "whale-girl";

const FORM_KEY = "shirone-live2d-form";
const EYE_ORIGIN = {
	chibi: { aspect: 544 / 623, heightFromFeet: 0.59 },
	"whale-girl": { aspect: 530 / 1020, heightFromFeet: 0.85 },
} satisfies Record<Form, { aspect: number; heightFromFeet: number }>;

function viewportAxis(point: number, origin: number, extent: number) {
	// Leave room to track nearby pointers when the mascot sits close to an edge.
	const delta = point - origin;
	const normalized =
		delta / Math.max(160, delta < 0 ? origin : extent - origin);
	return Math.max(-1, Math.min(1, normalized));
}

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
	const motion = element.querySelector<HTMLButtonElement>("[data-motion]");
	const forms = element.querySelector<HTMLElement>("[data-forms]");
	const collapse = element.querySelector<HTMLButtonElement>("[data-collapse]");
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
		!motion ||
		!forms ||
		!collapse ||
		!status
	)
		return;
	const view = { stage, canvas, poster, content, motion, forms, status };

	const listeners = new AbortController();
	const listenerOptions = { signal: listeners.signal };
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
	let motionReduced = prefersReducedMotion();
	let renderer: Renderer | undefined;
	let form: Form =
		readPreference(FORM_KEY) === "whale-girl" ? "whale-girl" : "chibi";
	let visible = false;
	let loaded: Form | undefined;
	let loading = false;
	let failed: Form | undefined;
	let pendingOpen: object | undefined;

	const modelURL = (key: Form) => `${root}${key}/${key}.model3.json`;
	const resetGaze = () => renderer?.focus(0, 0);

	function setForm(next: Form) {
		form = next;
		for (const button of buttons) {
			button.setAttribute("aria-pressed", String(button.dataset.form === form));
		}
	}

	function setFormsOpen(open: boolean) {
		pendingOpen = undefined;
		element.removeAttribute("data-reacting");
		view.forms.inert = !open;
		view.motion.setAttribute("aria-expanded", String(open));
	}

	function dismissForms(restoreFocus = false) {
		if (view.forms.inert && !pendingOpen) return;
		if (restoreFocus) view.motion.focus({ preventScroll: true });
		setFormsOpen(false);
	}

	async function activateCharacter(event: MouseEvent) {
		if (pendingOpen) return;
		const keyboard = event.detail === 0;
		element.toggleAttribute("data-immediate-panel", keyboard);
		if (!view.forms.inert) {
			dismissForms();
			return;
		}
		if (
			!keyboard &&
			!motionReduced &&
			loaded === form &&
			renderer?.hasTapMotion()
		) {
			const request = {};
			pendingOpen = request;
			element.setAttribute("data-reacting", "");
			try {
				await renderer.playTapMotion();
			} catch (error) {
				console.warn("Unable to play the Live2D gesture.", error);
			}
			if (pendingOpen !== request || listeners.signal.aborted) return;
		}
		setFormsOpen(true);
		if (keyboard) {
			view.forms
				.querySelector<HTMLButtonElement>('[data-form][aria-pressed="true"]')
				?.focus({ preventScroll: true });
		}
	}

	async function load(requested: Form) {
		if (
			loading ||
			requested === loaded ||
			!visible ||
			document.hidden ||
			motionReduced
		)
			return false;

		loading = true;
		view.status.textContent = "";
		for (const button of buttons) button.setAttribute("aria-disabled", "true");
		try {
			if (!renderer) {
				const { createLive2DRenderer } = await import("./live2d-renderer");
				if (listeners.signal.aborted) return false;
				renderer = await createLive2DRenderer(
					view.canvas,
					`${root}core/live2dcubismcore.min.js`,
				);
				if (listeners.signal.aborted) {
					renderer.destroy();
					return false;
				}
				if (view.stage.clientWidth && view.stage.clientHeight) {
					renderer.resize(view.stage.clientWidth, view.stage.clientHeight);
				}
			}
			const success = await renderer.load(modelURL(requested), requested);
			if (!success || listeners.signal.aborted) return false;
			loaded = requested;
			failed = undefined;
			setForm(requested);
			savePreference(FORM_KEY, form);
			refresh();
			return true;
		} catch (error) {
			if (listeners.signal.aborted) return false;
			console.warn("Unable to display the Live2D model.", error);
			failed = requested;
			view.status.textContent = element.dataset.loadError ?? "";
			return false;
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
		const live = loaded === form && !motionReduced;
		element.dataset.mode = live ? "live" : "poster";
		const posterURL = `${root}${form}/poster.webp`;
		if (visible && !live && view.poster.getAttribute("src") !== posterURL) {
			view.poster.src = posterURL;
		}
		if (!visible || document.hidden) dismissForms();
		if (visible && !document.hidden && !live && failed !== form)
			void load(form);
		renderer?.setRunning(visible && !document.hidden && live);
	}

	function refreshMotionPreference() {
		const next = prefersReducedMotion();
		if (next === motionReduced) return;
		motionReduced = next;
		resetGaze();
		refresh();
	}

	const observer = new ResizeObserver(refresh);
	observer.observe(stage);
	const rootAttributes = new MutationObserver(refreshMotionPreference);
	rootAttributes.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["class"],
	});
	document.addEventListener("visibilitychange", refresh, listenerOptions);
	reducedMotion.addEventListener(
		"change",
		refreshMotionPreference,
		listenerOptions,
	);
	document.addEventListener("swup:content:replace", refresh, listenerOptions);
	document.addEventListener(
		"pointermove",
		(event) => {
			if (
				!visible ||
				event.pointerType !== "mouse" ||
				motionReduced ||
				loaded !== form
			)
				return;
			const bounds = canvas.getBoundingClientRect();
			const { aspect, heightFromFeet } = EYE_ORIGIN[form];
			const height = Math.min(bounds.height, bounds.width / aspect);
			renderer?.focus(
				viewportAxis(
					event.clientX,
					bounds.left + bounds.width / 2,
					window.innerWidth,
				),
				-viewportAxis(
					event.clientY,
					bounds.bottom - height * heightFromFeet,
					window.innerHeight,
				),
			);
		},
		{ ...listenerOptions, passive: true },
	);
	document.documentElement.addEventListener(
		"pointerleave",
		resetGaze,
		listenerOptions,
	);
	window.addEventListener("blur", resetGaze, listenerOptions);
	document.addEventListener(
		"swup:visit:start",
		() => dismissForms(),
		listenerOptions,
	);
	document.addEventListener(
		"pointerdown",
		(event) => {
			if (!event.composedPath().includes(element)) dismissForms();
		},
		listenerOptions,
	);
	document.addEventListener(
		"focusin",
		(event) => {
			if (!event.composedPath().includes(element)) dismissForms();
		},
		listenerOptions,
	);
	document.addEventListener(
		"keydown",
		(event) => {
			if (
				event.defaultPrevented ||
				event.key !== "Escape" ||
				(view.forms.inert && !pendingOpen)
			)
				return;
			event.preventDefault();
			dismissForms(element.contains(document.activeElement));
		},
		listenerOptions,
	);
	motion.addEventListener("click", activateCharacter, listenerOptions);
	collapse.addEventListener("click", () => dismissForms(true), listenerOptions);
	for (const button of buttons) {
		button.addEventListener(
			"click",
			async () => {
				const next = button.dataset.form as Form;
				if (loading) return;
				if (motionReduced) {
					setForm(next);
					savePreference(FORM_KEY, form);
					refresh();
				} else if (next !== loaded && !(await load(next))) {
					return;
				}
				view.status.textContent = "";
				dismissForms(view.forms.contains(document.activeElement));
			},
			listenerOptions,
		);
	}

	setForm(form);
	motion.disabled = false;
	element.dataset.ready = "";
	refresh();

	return () => {
		listeners.abort();
		observer.disconnect();
		rootAttributes.disconnect();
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
