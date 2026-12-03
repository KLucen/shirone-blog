import type { Cubism4InternalModel } from "pixi-live2d-display/cubism4";
import { chibiRig } from "./live2d-chibi-rig";
import { attachNativeMascotMotion } from "./live2d-native-motion";
import type {
	MascotForm,
	MascotRig,
	MeshRole,
	Point,
	Pose,
} from "./live2d-rig-types";
import { whaleRig } from "./live2d-whale-rig";

export type { MascotForm } from "./live2d-rig-types";

export type MascotMotion = {
	floor: number;
	tick: (deltaMS: number) => void;
	focus: (x: number, y: number) => void;
	play: () => Promise<void>;
	cancel: () => void;
};

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function rotation(
	pivot: Point,
	angle: number,
): { sin: number; cos: number; x: number; y: number } {
	const sin = Math.sin(angle);
	const cos = Math.cos(angle);
	const [x, y] = pivot;
	return {
		sin,
		cos,
		x: x - x * cos + y * sin,
		y: y - x * sin - y * cos,
	};
}

function deform(
	vertices: Float32Array,
	rest: Float32Array,
	role: MeshRole,
	pose: Pose,
	head: Point,
	floor: number,
): void {
	const phase = role.secondary;
	const secondary =
		role.pivot && phase
			? rotation(role.pivot, pose[phase] * (role.weight ?? 1))
			: undefined;
	const wrist = role.wristPivot
		? rotation(role.wristPivot, pose.wrist)
		: undefined;
	const headWeight = role.head ?? 0;
	const headTurn = rotation(head, pose.roll * headWeight);
	const yaw = pose.yaw * headWeight;
	const pitch = pose.pitch * headWeight;
	const yawSin = Math.sin(yaw);
	const pitchSin = Math.sin(pitch);
	const yawScale = Math.cos(yaw);
	const pitchScale = Math.cos(pitch);
	const depth = role.depth ?? (role.eye || role.mouth ? 1 : 0.65);
	const eye = role.eye;
	const mouth = role.mouth;
	const eyeOpening = 1 - 0.94 * pose.blink;
	const gazeAmount = eye?.iris ? (1 - pose.blink) ** 2 : 0;
	const bodySin = Math.sin(pose.lean);
	const bodyCos = Math.cos(pose.lean);

	for (let i = 0; i < rest.length; i += 2) {
		let x = rest[i];
		let y = rest[i + 1];
		if (eye && !eye.closed) {
			if (eye.iris) x += pose.gaze[0] * gazeAmount;
			y = eye.center[1] + (y - eye.center[1]) * eyeOpening;
			if (eye.iris) y += pose.gaze[1] * gazeAmount * eyeOpening;
		}
		if (mouth && !mouth.closed) {
			x = mouth.center[0] + (x - mouth.center[0]) * (1 + pose.smile);
			y = mouth.center[1] + (y - mouth.center[1]) * pose.mouth;
		}
		if (wrist) {
			[x, y] = [
				x * wrist.cos - y * wrist.sin + wrist.x,
				x * wrist.sin + y * wrist.cos + wrist.y,
			];
		}
		if (secondary) {
			[x, y] = [
				x * secondary.cos - y * secondary.sin + secondary.x,
				x * secondary.sin + y * secondary.cos + secondary.y,
			];
		}
		if (phase === "tail") x += pose.tailShift;
		if (headWeight) {
			const height = y - head[1];
			const width = x - head[0];
			// Face features project farther than temple and hair layers.
			x = head[0] + width * yawScale + yawSin * (height * 0.38 + depth * 0.063);
			y =
				head[1] +
				height * pitchScale +
				pitchSin * (height * 0.25 + depth * 0.051);
			[x, y] = [
				x * headTurn.cos - y * headTurn.sin + headTurn.x,
				x * headTurn.sin + y * headTurn.cos + headTurn.y,
			];
		}
		const height = Math.max(0, y - floor);
		const bend = clamp(height / 0.25, 0, 1);
		const stretched = height * (1 + pose.breath);
		vertices[i] = x + bend * (x * (bodyCos - 1) - stretched * bodySin);
		vertices[i + 1] =
			y +
			(stretched - height) +
			bend * (x * bodySin + stretched * (bodyCos - 1));
	}
}

function attachLegacyDeformation(
	model: Cubism4InternalModel,
	rig: MascotRig,
	getPose: () => Pose,
): void {
	const core = model.coreModel;
	const meshes = model.getDrawableIDs().map((id, index) => ({
		index,
		role: rig.mesh(id),
		rest: core.getDrawableVertices(index).slice(),
	}));
	const originalDraw = model.draw.bind(model);
	const originalOpacity = core.getDrawableOpacity.bind(core);

	model.draw = (gl) => {
		const pose = getPose();
		core.getDrawableOpacity = (index) => {
			const role = meshes[index].role;
			let opacity = originalOpacity(index);
			if (role.fadeTail) opacity *= pose.tailOpacity;
			// These alternatives have their own artwork when present in the atlas.
			if (role.eye?.closed) opacity *= pose.blink ** 8;
			if (role.mouth?.closed) opacity *= (1 - pose.mouth) ** 5;
			return opacity;
		};
		try {
			for (const mesh of meshes) {
				deform(
					core.getDrawableVertices(mesh.index),
					mesh.rest,
					mesh.role,
					pose,
					rig.head,
					rig.floor,
				);
			}
			originalDraw(gl);
		} finally {
			core.getDrawableOpacity = originalOpacity;
			for (const mesh of meshes)
				core.getDrawableVertices(mesh.index).set(mesh.rest);
		}
	};
}

export function attachMascotMotion(
	model: Cubism4InternalModel,
	form: MascotForm,
): MascotMotion {
	const rig = form === "chibi" ? chibiRig : whaleRig;
	const target = [0, 0];
	const aim: [number, number] = [0, 0];
	let time = 0;
	let gesture:
		| { since: number; done: Promise<void>; finish: () => void }
		| undefined;
	let pose = rig.pose(0, -1, aim);

	function stopGesture() {
		gesture?.finish();
		gesture = undefined;
	}

	const getPose = () => pose;
	if (!attachNativeMascotMotion(model, form, getPose)) {
		attachLegacyDeformation(model, rig, getPose);
	}

	return {
		floor: rig.floor,
		tick(deltaMS: number) {
			const delta = Math.min(Math.max(deltaMS, 0), 50) / 1000;
			time += delta;
			const follow = 1 - Math.exp(-delta / 0.09);
			aim[0] += (target[0] - aim[0]) * follow;
			aim[1] += (target[1] - aim[1]) * follow;
			const elapsed = gesture ? time - gesture.since : -1;
			if (elapsed >= rig.seconds) stopGesture();
			pose = rig.pose(time, gesture ? elapsed : -1, aim);
		},
		focus(x: number, y: number) {
			target[0] = clamp(x, -1, 1);
			target[1] = clamp(y, -1, 1);
		},
		play() {
			if (gesture) return gesture.done;
			let finish = () => {};
			const done = new Promise<void>((resolve) => {
				finish = resolve;
			});
			gesture = { since: time, done, finish };
			return done;
		},
		cancel() {
			stopGesture();
			pose = rig.pose(time, -1, aim);
		},
	};
}
