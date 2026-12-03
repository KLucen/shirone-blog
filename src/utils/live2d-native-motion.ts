import type { Cubism4InternalModel } from "pixi-live2d-display/cubism4";
import type { MascotForm, Pose } from "./live2d-rig-types";

const DEGREES_PER_RADIAN = 180 / Math.PI;
const BODY_PARAMETER_IDS = [
	"ParamBodyAngleX",
	"ParamBodyAngleY",
	"ParamBodyAngleZ",
] as const;

export function attachNativeMascotMotion(
	model: Cubism4InternalModel,
	form: MascotForm,
	getPose: () => Pose,
): boolean {
	const core = model.coreModel;
	const parameters = core.getModel().parameters as ReturnType<
		typeof core.getModel
	>["parameters"] & { keyCounts?: Int32Array };
	const { ids, keyCounts } = parameters;
	if (
		!keyCounts ||
		!BODY_PARAMETER_IDS.some((id) => keyCounts[ids.indexOf(id)] >= 2)
	) {
		return false;
	}

	const physics = model.physics?._physicsRig;
	const physicsInputs = new Set(physics?.inputs.map(({ source }) => source.id));
	const physicsOutputs = new Set(
		physics?.outputs.map(({ destination }) => destination.id),
	);
	const chibi = form === "chibi";
	const tailReveal = ({ tailShift }: Pose) => tailShift / 0.006;
	const sources: Record<string, (pose: Pose) => number> = {
		ParamAngleX: (pose) =>
			pose.yaw * DEGREES_PER_RADIAN + (chibi ? 0 : 7 * tailReveal(pose)),
		ParamAngleY: ({ pitch }) => pitch * DEGREES_PER_RADIAN,
		ParamAngleZ: ({ roll }) => -roll * DEGREES_PER_RADIAN,
		ParamBodyAngleX: ({ bodyAngles }) => bodyAngles[0] * (chibi ? 1.45 : 1),
		ParamBodyAngleY: ({ bodyAngles }) => bodyAngles[1],
		ParamBodyAngleZ: ({ bodyAngles }) => bodyAngles[2] * (chibi ? 1.18 : 1),
		...(chibi && {
			ParamBodyLean: ({ bodyAngles }: Pose) => bodyAngles[0] * 1.25,
		}),
		ParamBreath: ({ breath }) => 0.5 + breath / (chibi ? 0.016 : 0.008),
		ParamEyeBallX: ({ gaze }) => gaze[0] / (chibi ? 0.0052 : 0.0051),
		ParamEyeBallY: ({ gaze }) => gaze[1] / (chibi ? 0.0038 : 0.0027),
		ParamEyeLOpen: ({ blink }) => 1 - blink,
		ParamEyeROpen: ({ blink }) => 1 - blink,
		ParamEyeLSmile: ({ smile }) => smile * 4,
		ParamEyeRSmile: ({ smile }) => smile * 4,
		ParamMouthOpenY: ({ mouth }) => Math.max(0, mouth - (chibi ? 0.42 : 0.58)),
		ParamMouthForm: ({ smile }) => smile / (chibi ? 0.12 : 0.18),
		ParamArmWave: ({ arm }) => arm / (chibi ? -0.09 : 0.19),
		ParamWristWave: ({ wrist }) => wrist / (chibi ? 0.52 : 0.22),
		ParamHairFront: ({ cowlick }) => cowlick / 0.25,
		ParamHairSide: ({ hair }) => hair / (chibi ? 0.09 : 0.018),
		ParamHairBack: ({ hair }) => hair / (chibi ? 0.12 : 0.025),
		ParamSkirtSway: ({ skirt }) => skirt / (chibi ? 0.05 : 0.012),
		ParamTail: ({ tail }) => tail / (chibi ? 0.08 : 0.24),
		ParamTailReveal: tailReveal,
	};
	const bindings = Object.entries(sources).flatMap(([id, sample]) => {
		const index = ids.indexOf(id);
		return index >= 0 &&
			(keyCounts[index] >= 2 || physicsInputs.has(id)) &&
			!physicsOutputs.has(id)
			? [{ index, sample }]
			: [];
	});

	// Cubism evaluates physics immediately after this hook and then updates the ArtMeshes.
	model.updateNaturalMovements = () => {
		const pose = getPose();
		for (const { index, sample } of bindings)
			core.setParameterValueByIndex(index, sample(pose));
	};
	return true;
}
