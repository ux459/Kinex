import { type MotionPreset, defineMotionPreset } from "../../../packages/sdk/index.ts";

export const drawerPreset: MotionPreset = defineMotionPreset({
	id: "drawer",
	durationMs: 240,
	easing: "cubic-bezier(0.2, 0, 0, 1)",
	intensity: 0.8,
});
