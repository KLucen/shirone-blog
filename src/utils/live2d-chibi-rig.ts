import type { MascotRig, MeshRole, Point } from "./live2d-rig-types";

type Key = readonly [time: number, value: number];

const TAP_SECONDS = 1.22;
const TAU = 2 * Math.PI;
const BLINK_CYCLE = 17.9;
const IDLE_BLINKS = [2.65, 6.72, 11.54, 15.1];

const nod: readonly Key[] = [
	[0, 0],
	[0.1, 0.048],
	[0.26, -0.135],
	[0.44, 0.055],
	[0.7, -0.019],
	[0.96, 0],
];
const gesture: readonly Key[] = [
	[0, 0],
	[0.18, 1],
	[0.75, 1],
	[TAP_SECONDS, 0],
];
const armRaise: readonly Key[] = [
	[0, 0],
	[0.12, 0],
	[0.42, -0.08],
	[0.54, -0.07],
	[0.74, -0.09],
	[0.9, -0.065],
	[1.15, 0.004],
	[TAP_SECONDS, 0],
];
const wristWave: readonly Key[] = [
	[0, 0],
	[0.29, 0.2],
	[0.45, -0.48],
	[0.57, 0.52],
	[0.69, -0.48],
	[0.81, 0.43],
	[0.96, -0.1],
	[1.15, 0],
];
const mouthOpen: readonly Key[] = [
	[0, 0],
	[0.1, 0.08],
	[0.24, 0.6],
	[0.41, 0.14],
	[0.54, 0.48],
	[0.79, 0.2],
	[1.09, 0],
];
const cowlickFollow: readonly Key[] = [
	[0, 0],
	[0.13, -0.05],
	[0.28, 0.2],
	[0.47, -0.15],
	[0.66, 0.09],
	[0.83, -0.04],
	[1.09, 0],
];
const hairFollow: readonly Key[] = [
	[0, 0],
	[0.16, 0],
	[0.38, -0.061],
	[0.51, 0.065],
	[0.75, -0.034],
	[0.94, 0.014],
	[1.15, 0],
];
const skirtFollow: readonly Key[] = [
	[0, 0],
	[0.29, 0],
	[0.49, 0.037],
	[0.79, -0.027],
	[1.02, 0.012],
	[TAP_SECONDS, 0],
];
const tailFollow: readonly Key[] = [
	[0, 0],
	[0.24, 0.01],
	[0.41, -0.035],
	[0.65, 0.05],
	[0.87, -0.035],
	[1.06, 0.015],
	[TAP_SECONDS, 0],
];

function sample(time: number, keys: readonly Key[]): number {
	for (let i = 1; i < keys.length; i++) {
		const [endTime, endValue] = keys[i];
		if (time > endTime) continue;
		const [startTime, startValue] = keys[i - 1];
		const progress = Math.max(0, (time - startTime) / (endTime - startTime));
		const eased = (1 - Math.cos(Math.PI * progress)) / 2;
		return startValue + (endValue - startValue) * eased;
	}
	return keys[keys.length - 1][1];
}

const blinkShape: readonly Key[] = [
	[0, 0],
	[0.076, 1],
	[0.116, 1],
	[0.23, 0],
];

// The PSD has a 544 × 623 canvas and the exported model uses a centered origin.
function fromArt(x: number, y: number): Point {
	return [(x - 272) / 544, (311.5 - y) / 544];
}

const head = fromArt(248, 311);
const rightEye = fromArt(198, 266);
const leftEye = fromArt(293, 258);
const mouth = fromArt(250, 292);
const shoulder = fromArt(174, 372);
const wrist = fromArt(108, 416);
const waist = fromArt(249, 405);
const tail = fromArt(344, 536);

const layers: Readonly<Record<string, MeshRole>> = {
	Cowlick: { head: 1, secondary: "cowlick", pivot: fromArt(259, 65) },
	Bow_Left: { head: 1 },
	Bow_Right: { head: 1 },
	Bonnet: { head: 1 },
	Hair_Fringe: { head: 1 },
	Hair_Side_Left: { head: 1 },
	Hair_Side_Right: { head: 1 },
	BackHair: { head: 1 },
	Brow_Left: { head: 1 },
	Brow_Right: { head: 1 },
	FaceSkin: { head: 1 },
	Neck: { head: 0.33 },
	Body_FrontCurl_Left: {
		head: 0.58,
		secondary: "hair",
		pivot: fromArt(350, 293),
	},
	Body_FrontCurl_Right: {
		head: 0.58,
		secondary: "hair",
		pivot: fromArt(146, 295),
	},
	Body_BackHair_Left: {
		head: 0.22,
		secondary: "hair",
		pivot: fromArt(351, 295),
		weight: 0.32,
	},
	Body_BackHair_Right: {
		head: 0.22,
		secondary: "hair",
		pivot: fromArt(144, 295),
		weight: 0.32,
	},
	Body_Hand_Right: { secondary: "arm", pivot: shoulder, wristPivot: wrist },
	Body_Sleeve_Right: { secondary: "arm", pivot: shoulder },
	Body_Cuff_Right: { secondary: "arm", pivot: shoulder },
	Body_ChestBow: { secondary: "hair", pivot: fromArt(248, 333), weight: 0.34 },
	Body_Apron: { secondary: "skirt", pivot: waist, weight: 0.76 },
	Body_DressSkirt: { secondary: "skirt", pivot: waist },
	Body_WhiteHem: { secondary: "skirt", pivot: waist },
	Body_WhaleTail: { secondary: "tail", pivot: tail },
};

function eye(center: Point, id: string): MeshRole {
	return {
		head: 1,
		eye: {
			center,
			iris: id.endsWith("_Iris"),
			closed: id.endsWith("_Closed"),
		},
	};
}

export const chibiRig: MascotRig = {
	floor: fromArt(0, 612)[1],
	head,
	seconds: TAP_SECONDS,
	mesh(id) {
		if (id.startsWith("Eye_Left_")) return eye(leftEye, id);
		if (id.startsWith("Eye_Right_")) return eye(rightEye, id);
		if (id.startsWith("Mouth_")) {
			return {
				head: 1,
				mouth: { center: mouth, closed: id === "Mouth_Closed" },
			};
		}
		return layers[id] ?? {};
	},
	pose(time, elapsed, aim) {
		const [aimX, aimY] = aim;
		const active = sample(elapsed, gesture);
		const breath = Math.sin((TAU * time) / 4.2);
		const idleBlinkTime = time % BLINK_CYCLE;
		const blink = Math.max(
			...IDLE_BLINKS.map((start) => sample(idleBlinkTime - start, blinkShape)),
			sample(elapsed - 0.13, blinkShape),
		);
		const nodAngle = sample(elapsed, nod);
		return {
			yaw: aimX * 0.258 * (1 - 0.68 * active) - 0.04 * active,
			pitch: aimY * 0.17 * (1 - 0.72 * active) + nodAngle,
			roll: -0.029 * aimX + 0.034 * active,
			bodyAngles: [
				3.6 * aimX * (1 - 0.8 * active) + 2.1 * active,
				2.6 * aimY * (1 - 0.8 * active) + 25 * nodAngle,
				0.55 * breath +
					1.65 * aimX * (1 - active) +
					4.8 * active +
					12 * nodAngle,
			],
			lean: 0.008 * breath - 0.017 * active,
			breath: 0.008 * breath,
			gaze: [aimX * 0.0052, aimY * 0.0038],
			blink,
			mouth: 0.42 + 0.045 * breath + sample(elapsed, mouthOpen),
			smile: 0.087 * active,
			cowlick:
				0.025 * Math.sin((TAU * time) / 4.2 - 0.45) +
				sample(elapsed, cowlickFollow),
			hair:
				0.016 * Math.sin((TAU * time) / 4.2 - 0.8) +
				sample(elapsed, hairFollow),
			skirt:
				0.009 * Math.sin((TAU * time) / 4.2 - 1.35) +
				sample(elapsed, skirtFollow),
			tail:
				0.022 * Math.sin((TAU * time) / 4.2 - 1.85) +
				sample(elapsed, tailFollow),
			arm: sample(elapsed, armRaise),
			wrist: sample(elapsed, wristWave),
			tailShift: 0,
			tailOpacity: 1,
		};
	},
};
