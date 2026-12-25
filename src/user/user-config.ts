/**
 * 用户配置覆盖层（由 kinex build 从 MySQL 生成，请勿手工编辑）。
 * 数据源：site_config，租户 default。
 */

/** 领域名 -> 该领域的用户覆盖值。 */
export const userConfigOverrides: Readonly<Record<string, unknown>> = {
	"motion": {
		"durationMs": 320,
		"easing": "cubic-bezier(0.2, 0, 0, 1)",
		"enabled": true,
		"intensity": 1
	},
	"site": {
		"lang": "zh_CN",
		"title": "Kinex"
	}
};

/** 本次生成消费的数据源，用于溯源。 */
export const userConfigSources: readonly string[] = ["mysql:site_config"];
