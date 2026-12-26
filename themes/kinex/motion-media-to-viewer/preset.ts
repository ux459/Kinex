import { type MotionPreset, defineMotionPreset } from "../../../packages/sdk/index.ts";

export const mediaToViewerPreset: MotionPreset = defineMotionPreset({
	id: "media-to-viewer",
	durationMs: 280,
	easing: "cubic-bezier(0.2, 0, 0, 1)",
	intensity: 0.9,
});
