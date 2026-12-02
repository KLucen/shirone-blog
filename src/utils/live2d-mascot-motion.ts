import type { Cubism4InternalModel } from "pixi-live2d-display/cubism4";

export type MascotForm = "chibi" | "whale-girl";

const TAU = 2 * Math.PI;
const TAP_DURATION = 1.12;
const RIGS = {
	chibi: { floor: -0.55, cowlick: [-0.019, 0.444], tail: [0.13, -0.43] },
	"whale-girl": { floor: -0.93, cowlick: [0.003, 0.887], tail: undefined },
} as const;

/**
 * Drive the first pass of the mascot's exported meshes. The draw-time offsets
 * are temporary so Cubism still owns the source mesh data and pose evaluation.
 */
export function attachMascotMotion(
	model: Cubism4InternalModel,
	form: MascotForm,
) {
	const rig = RIGS[form];
	const eyeIds = new Set(["ArtMesh", "ArtMesh0"]);
	const tailId = form === "chibi" ? "ArtMesh1" : undefined;
	const meshes = model.getDrawableIDs().map((id, index) => {
		const vertices = model.coreModel.getDrawableVertices(index);
		const eye = eyeIds.has(id);
		return {
			id,
			eye,
			vertices,
			saved: vertices.slice(),
			eyeCenter: eye ? (vertices[1] + vertices[7]) / 2 : 0,
			pivot:
				id === "Cowlick" ? rig.cowlick : id === tailId ? rig.tail : undefined,
		};
	});
	const originalDraw = model.draw.bind(model);
	let time = 0;
	let blinkAt = 2.6;
	let blinkIndex = 0;
	let tapAt = -TAP_DURATION;

	model.draw = (gl) => {
		const blinkAge = (time - blinkAt) / 0.21;
		const blink =
			blinkAge > 0 && blinkAge < 1 ? Math.sin(Math.PI * blinkAge) ** 2 : 0;
		const tapAge = Math.min(1, (time - tapAt) / TAP_DURATION);
		const tap = Math.sin(TAU * tapAge) * (1 - tapAge) ** 2;
		const breath = Math.sin((TAU * time) / 4.1);
		const { x: gazeX, y: gazeY } = model.focusController;
		const tilt = 0.014 * breath - 0.025 * gazeX + 0.11 * tap;
		const sinTilt = Math.sin(tilt);
		const cosTilt = Math.cos(tilt);
		const lift = 1 + 0.012 * breath + 0.006 * gazeY + 0.024 * tap;

		for (const mesh of meshes) {
			mesh.saved.set(mesh.vertices);
			const angle =
				mesh.id === tailId
					? 0.032 * Math.sin((TAU * time) / 3.6 - 1) + 0.13 * tap
					: 0.04 * Math.sin((TAU * time) / 3.6) - 0.046 * gazeX + 0.19 * tap;
			const sin = Math.sin(angle);
			const cos = Math.cos(angle);

			for (let index = 0; index < mesh.vertices.length; index += 2) {
				let x = mesh.saved[index];
				let y = mesh.saved[index + 1];
				if (mesh.eye)
					y = mesh.eyeCenter + (y - mesh.eyeCenter) * (1 - 0.93 * blink);
				if (mesh.pivot) {
					const [px, py] = mesh.pivot;
					const dx = x - px;
					const dy = y - py;
					x = px + dx * cos - dy * sin;
					y = py + dx * sin + dy * cos;
				}
				const height = (y - rig.floor) * lift;
				mesh.vertices[index] = x * cosTilt - height * sinTilt;
				mesh.vertices[index + 1] = rig.floor + x * sinTilt + height * cosTilt;
			}
		}
		try {
			originalDraw(gl);
		} finally {
			for (const mesh of meshes) mesh.vertices.set(mesh.saved);
		}
	};

	return {
		tick(deltaMS: number) {
			time += Math.min(deltaMS, 50) / 1000;
			if (time > blinkAt + 0.21) {
				blinkAt = time + ([3.8, 5.1, 2.9, 4.6][blinkIndex++ % 4] ?? 4);
			}
		},
		play() {
			if (time - tapAt > 0.35) tapAt = time;
		},
	};
}
