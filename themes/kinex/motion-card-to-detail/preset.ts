import { type MotionPreset, defineMotionPreset } from "../../../packages/sdk/index.ts";

export const cardToDetailPreset: MotionPreset = defineMotionPreset({
	id: "card-to-detail",
	durationMs: 320,
	easing: "cubic-bezier(0.2, 0, 0, 1)",
	intensity: 1,
});
