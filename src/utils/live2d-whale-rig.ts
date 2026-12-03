import type { MascotRig, MeshRole, Point } from "./live2d-rig-types";

// The whale-girl PSD and its Cubism export share a 530 × 1020 canvas.
function point(x: number, y: number): Point {
	return [(x - 265) / 530, (510 - y) / 530];
}

const head = { head: 1, depth: 0.54 };
const leftEye = { center: point(301, 145) };
const rightEye = { center: point(244, 149) };
const lips = { center: point(274, 177) };
const skirt = { secondary: "skirt", pivot: point(278, 351) } as const;
const frontLock = { head: 1, secondary: "hair", weight: 0.5 } as const;
const longHair = { head: 0.48, secondary: "hair", weight: 0.24 } as const;
const idleBody = {};
const leftArm = { secondary: "arm", pivot: point(374, 278) } as const;

// ArtMesh IDs are from the detailed MOC3. Match them to the PSD bounds
// before changing the export so these layers continue to move together.
const meshes: Readonly<Record<string, MeshRole>> = {
	Cowlick: { head: 1, secondary: "cowlick", pivot: point(260, 43) },
	ArtMesh: head, // Left hair bow
	ArtMesh0: head,
	ArtMesh1: head, // White headpiece
	ArtMesh2: head,
	ArtMesh3: head,
	Fringe: head,
	ArtMesh4: { ...frontLock, pivot: point(330, 161) },
	ArtMesh5: { ...frontLock, pivot: point(215, 151) },
	ArtMesh8: head, // Left eyebrow
	ArtMesh9: head,
	ArtMesh10: { head: 1, eye: leftEye }, // Upper eyelid L
	ArtMesh11: { head: 1, eye: rightEye },
	ArtMesh12: { head: 1, eye: leftEye }, // Lower eyelid L
	ArtMesh13: { head: 1, eye: rightEye },
	ArtMesh14: { head: 1, eye: { ...leftEye, iris: true } },
	ArtMesh15: { head: 1, eye: { ...rightEye, iris: true } },
	ArtMesh16: { head: 1, eye: leftEye }, // Sclera L
	ArtMesh17: { head: 1, eye: rightEye },
	ArtMesh18: { head: 1, mouth: lips }, // Lip edge
	ArtMesh19: { head: 1, mouth: lips }, // Oral cavity
	Face: { head: 1, depth: 0.78 },
	ArtMesh20: { head: 0.32 }, // Neck and collar
	ArtMesh21: head, // Collar bow
	ArtMesh22: {
		...leftArm,
		wristPivot: point(466, 477),
	},
	ArtMesh23: idleBody,
	ArtMesh24: leftArm, // Sleeve L
	ArtMesh25: idleBody,
	ArtMesh26: skirt, // Waist bows
	ArtMesh27: skirt,
	Apron: skirt,
	ArtMesh28: skirt, // Skirt bows
	ArtMesh29: skirt,
	Bodice: skirt,
	ArtMesh30: skirt, // Overskirt
	ArtMesh31: skirt,
	ArtMesh32: skirt,
	ArtMesh33: idleBody, // Legs
	ArtMesh34: idleBody,
	ArtMesh35: { head: 1, depth: 0.43 }, // Hair roots
	ArtMesh36: { ...longHair, pivot: point(325, 145) },
	ArtMesh37: { ...longHair, pivot: point(223, 140) },
	ArtMesh38: { secondary: "tail", pivot: point(271, 369) },
};

function ease(value: number) {
	const progress = Math.min(1, Math.max(0, value));
	return progress * progress * (3 - 2 * progress);
}

function pulse(
	time: number,
	start: number,
	peak: number,
	hold: number,
	end: number,
) {
	return (
		ease((time - start) / (peak - start)) *
		(1 - ease((time - hold) / (end - hold)))
	);
}

export const whaleRig: MascotRig = {
	floor: point(265, 1003)[1],
	head: point(274, 198),
	seconds: 1.08,
	mesh: (id) => meshes[id] ?? idleBody,
	pose(time, elapsed, [aimX, aimY]) {
		// Her eyes move first. The head, clothing and tail settle in that order.
		const glance = pulse(elapsed, 0, 0.13, 0.35, 0.78);
		const turn = pulse(elapsed, 0.045, 0.29, 0.41, 0.9);
		const anticipation = pulse(elapsed, 0, 0.085, 0.09, 0.2);
		const hair = pulse(elapsed, 0.12, 0.36, 0.45, 0.95);
		const hairReturn = pulse(elapsed, 0.73, 0.92, 0.93, 1.05);
		const skirtSway = pulse(elapsed, 0.17, 0.43, 0.47, 0.99);
		const skirtReturn = pulse(elapsed, 0.77, 0.97, 0.985, 1.08);
		const tailSwing = pulse(elapsed, 0.22, 0.48, 0.55, 1.04);
		const smile = pulse(elapsed, 0.17, 0.4, 0.57, 0.85);
		const wave = pulse(elapsed, 0.24, 0.39, 0.53, 0.79);
		const handWave = wave * Math.sin(((elapsed - 0.31) * (2 * Math.PI)) / 0.22);
		const breath = Math.sin(time * ((2 * Math.PI) / 4.7));
		const blinkTime = (time + 1.25) % 4.93;
		const blink = Math.max(
			pulse(blinkTime, 4.52, 4.59, 4.62, 4.76),
			pulse(elapsed, 0.6, 0.67, 0.69, 0.79),
		);
		return {
			yaw: 0.19 * aimX * (1 - turn) + 0.14 * turn,
			pitch: 0.145 * aimY * (1 - turn) + 0.03 * turn,
			roll: 0.006 * aimX + 0.018 * turn,
			bodyAngles: [
				2.8 * aimX * (1 - turn) + 5.4 * turn,
				1.7 * aimY * (1 - turn) + 0.8 * turn,
				0.38 * breath +
					1.1 * aimX * (1 - turn) -
					1.4 * anticipation +
					4.2 * turn,
			],
			lean: 0.004 * breath - 0.005 * turn,
			breath: 0.004 * breath,
			gaze: [
				0.0051 * (aimX * (1 - glance) + glance),
				0.0027 * (aimY * (1 - glance) + 0.36 * glance),
			],
			blink,
			mouth: 0.58 + 0.07 * breath - 0.37 * smile + 0.18 * anticipation,
			smile: 0.16 * smile,
			cowlick:
				0.026 * Math.sin(time * 1.46) - 0.095 * hair + 0.065 * hairReturn,
			hair: 0.003 * breath + 0.008 * hair - 0.003 * hairReturn,
			skirt: -0.008 * skirtSway + 0.004 * skirtReturn,
			tail: 0.24 * tailSwing - 0.035 * skirtReturn,
			tailShift: 0.006 * tailSwing,
			tailOpacity: 1,
			arm: 0.19 * wave,
			wrist: 0.22 * handWave,
		};
	},
};
