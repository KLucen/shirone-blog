import { attachMascotMotion, type MascotForm } from "./live2d-mascot-motion";
import { loadScriptOnce } from "./script-loader";

type Live2DModel = import("pixi-live2d-display/cubism4").Live2DModel;

export type Live2DRenderer = {
	load: (modelURL: string, form: MascotForm) => Promise<boolean>;
	resize: (width: number, height: number) => void;
	setRunning: (running: boolean) => void;
	focus: (x: number, y: number) => void;
	hasTapMotion: () => boolean;
	playTapMotion: () => Promise<void>;
	destroy: () => void;
};

export async function createLive2DRenderer(
	canvas: HTMLCanvasElement,
	coreURL: string,
): Promise<Live2DRenderer> {
	const [pixi] = await Promise.all([
		import("pixi.js"),
		loadScriptOnce(coreURL),
	]);
	const { Cubism4InternalModel, Live2DModel } = await import(
		"pixi-live2d-display/cubism4"
	);
	const app = new pixi.Application({
		view: canvas,
		width: 1,
		height: 1,
		backgroundAlpha: 0,
		autoDensity: true,
		autoStart: false,
		resolution: Math.min(window.devicePixelRatio, 2),
		powerPreference: "low-power",
	});
	app.ticker.maxFPS = 30;

	let model: Live2DModel | undefined;
	let mascotMotion: ReturnType<typeof attachMascotMotion> | undefined;
	let disposed = false;
	let running = false;
	let aimX = 0;
	let aimY = 0;

	function fit(target: Live2DModel, floor?: number) {
		const model = target.internalModel;
		const baseline =
			floor === undefined || !(model instanceof Cubism4InternalModel)
				? model.height
				: model.originalHeight / 2 - floor * model.pixelsPerUnit;
		target.anchor.set(0.5, baseline / model.height);
		target.scale.set(
			Math.min(
				(app.screen.width * 0.96) / model.width,
				(app.screen.height * 0.96) / baseline,
			),
		);
		target.position.set(app.screen.width / 2, app.screen.height - 2);
	}

	app.ticker.add(() => {
		// Use the same clock for the gesture and Cubism physics after a slow frame.
		const deltaMS = Math.min(app.ticker.deltaMS, 50);
		mascotMotion?.tick(deltaMS);
		model?.update(deltaMS);
	});

	return {
		async load(modelURL: string, form: MascotForm): Promise<boolean> {
			const next = await Live2DModel.from(modelURL, {
				autoInteract: false,
				autoUpdate: false,
			});
			if (disposed) {
				next.destroy({ texture: true, baseTexture: true });
				return false;
			}
			const previous = model;
			let nextMotion: typeof mascotMotion;
			try {
				nextMotion =
					next.internalModel instanceof Cubism4InternalModel
						? attachMascotMotion(next.internalModel, form)
						: undefined;
				fit(next, nextMotion?.floor);
				app.stage.addChild(next);
				if (previous) previous.renderable = false;
				app.render();
			} catch (error) {
				if (previous) previous.renderable = true;
				next.destroy({ texture: true, baseTexture: true });
				throw error;
			}
			mascotMotion?.cancel();
			previous?.destroy({ texture: true, baseTexture: true });
			model = next;
			mascotMotion = nextMotion;
			mascotMotion?.focus(aimX, aimY);
			return true;
		},
		resize(width: number, height: number) {
			if (app.screen.width === width && app.screen.height === height) return;
			app.renderer.resize(width, height);
			if (model) fit(model, mascotMotion?.floor);
			app.render();
		},
		setRunning(nextRunning: boolean) {
			running = nextRunning;
			if (running) app.start();
			else {
				app.stop();
				mascotMotion?.cancel();
			}
		},
		focus(x: number, y: number) {
			aimX = x;
			aimY = y;
			mascotMotion?.focus(x, y);
		},
		hasTapMotion() {
			return Boolean(mascotMotion);
		},
		async playTapMotion() {
			if (running) await mascotMotion?.play();
		},
		destroy() {
			disposed = true;
			mascotMotion?.cancel();
			app.destroy(false, { children: true, texture: true, baseTexture: true });
		},
	};
}
