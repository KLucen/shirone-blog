import { attachMascotMotion, type MascotForm } from "./live2d-mascot-motion";
import { loadScriptOnce } from "./script-loader";

type Live2DModel = import("pixi-live2d-display/cubism4").Live2DModel;

export async function createLive2DRenderer(
	canvas: HTMLCanvasElement,
	coreURL: string,
) {
	const [pixi] = await Promise.all([
		import("pixi.js"),
		loadScriptOnce(coreURL),
	]);
	const { Cubism4InternalModel, Live2DModel, MotionPriority } = await import(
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

	function fit(target: Live2DModel) {
		target.scale.set(1);
		target.anchor.set(0.5, 1);
		target.scale.set(
			Math.min(
				app.screen.width / target.width,
				app.screen.height / target.height,
			),
		);
		target.position.set(app.screen.width / 2, app.screen.height);
	}

	app.ticker.add(() => {
		model?.update(app.ticker.deltaMS);
		mascotMotion?.tick(app.ticker.deltaMS);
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
				fit(next);
				app.stage.addChild(next);
				if (previous) previous.renderable = false;
				app.render();
			} catch (error) {
				if (previous) previous.renderable = true;
				next.destroy({ texture: true, baseTexture: true });
				throw error;
			}
			previous?.destroy({ texture: true, baseTexture: true });
			model = next;
			mascotMotion = nextMotion;
			return true;
		},
		resize(width: number, height: number) {
			if (app.screen.width === width && app.screen.height === height) return;
			app.renderer.resize(width, height);
			if (model) fit(model);
			app.render();
		},
		setRunning(running: boolean) {
			if (running) app.start();
			else app.stop();
		},
		focus(x: number, y: number) {
			model?.focus(x, y);
		},
		hasTapMotion() {
			return Boolean(
				mascotMotion ||
					model?.internalModel.motionManager.definitions.TapBody?.length,
			);
		},
		playTapMotion() {
			if (model?.internalModel.motionManager.definitions.TapBody?.length) {
				void model
					.motion("TapBody", undefined, MotionPriority.NORMAL)
					.catch(() => {});
			} else {
				mascotMotion?.play();
			}
		},
		destroy() {
			disposed = true;
			app.destroy(false, { children: true, texture: true, baseTexture: true });
		},
	};
}
