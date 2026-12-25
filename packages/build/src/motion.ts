import { writeFileSync } from "node:fs";
import type { Pool } from "mysql2/promise";
import { resolveTenant } from "../../db/src/seed.ts";

export interface MotionValues {
	enabled: boolean;
	durationMs: number;
	easing: string;
	intensity: number;
}

export const defaultMotion: MotionValues = {
	enabled: true,
	durationMs: 320,
	easing: "cubic-bezier(0.2, 0, 0, 1)",
	intensity: 1,
};

export function renderMotionCss(values: MotionValues): string {
	const duration = values.enabled ? `${values.durationMs}ms` : "0ms";
	const intensity = values.enabled ? values.intensity : 0;
	return `:root {
	--kinex-motion-duration: ${duration};
	--kinex-motion-easing: ${values.easing};
	--kinex-motion-intensity: ${intensity};
}

@media (prefers-reduced-motion: reduce) {
	:root {
		--kinex-motion-duration: 0ms;
		--kinex-motion-intensity: 0;
	}
}
`;
}

function num(value: unknown, fallback: number): number {
	const parsed = typeof value === "number" ? value : Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
}

export async function writeMotionCss(
	pool: Pool,
	tenantIdOrSlug: string,
	filePath: string,
): Promise<MotionValues> {
	const tenant = await resolveTenant(pool, tenantIdOrSlug);
	if (!tenant) throw new Error(`动效配置失败：未知租户 ${tenantIdOrSlug}`);

	const [rows] = await pool.query<Array<{ config_key: string; value: unknown }>>(
		"SELECT config_key, value FROM site_config WHERE tenant_id = ? AND config_key LIKE 'motion.%'",
		[tenant.id],
	);
	const values: Record<string, unknown> = {};
	for (const row of rows) values[row.config_key] = row.value;

	const motion: MotionValues = {
		enabled: values["motion.enabled"] === undefined ? defaultMotion.enabled : Boolean(values["motion.enabled"]),
		durationMs: num(values["motion.durationMs"], defaultMotion.durationMs),
		easing:
			typeof values["motion.easing"] === "string" && values["motion.easing"].length > 0
				? values["motion.easing"]
				: defaultMotion.easing,
		intensity: num(values["motion.intensity"], defaultMotion.intensity),
	};

	writeFileSync(filePath, renderMotionCss(motion));
	return motion;
}
