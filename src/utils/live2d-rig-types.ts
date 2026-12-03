export type Point = readonly [number, number];
export type MascotForm = "chibi" | "whale-girl";

export type MeshRole = {
	head?: number;
	depth?: number;
	eye?: { center: Point; iris?: boolean; closed?: boolean };
	mouth?: { center: Point; closed?: boolean };
	secondary?: "cowlick" | "hair" | "skirt" | "tail" | "arm" | "wrist";
	pivot?: Point;
	wristPivot?: Point;
	weight?: number;
	fadeTail?: boolean;
};

export type Pose = {
	yaw: number;
	pitch: number;
	roll: number;
	bodyAngles: readonly [x: number, y: number, z: number];
	lean: number;
	breath: number;
	gaze: Point;
	blink: number;
	mouth: number;
	smile: number;
	cowlick: number;
	hair: number;
	skirt: number;
	tail: number;
	arm: number;
	wrist: number;
	tailShift: number;
	tailOpacity: number;
};

export type MascotRig = {
	floor: number;
	head: Point;
	seconds: number;
	mesh: (id: string) => MeshRole;
	pose: (time: number, elapsed: number, aim: Point) => Pose;
};
