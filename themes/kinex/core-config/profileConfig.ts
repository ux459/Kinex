import type { ProfileConfig } from "@kinex/theme/core-types/config.ts";
import { withUserConfig } from "@kinex/theme/core-config/config-overlay.ts";

/**
 * 博主资料：头像 / 名称 / 简介 / 社交链接（侧栏 Profile 卡片、页脚、RSS 作者等消费）。
 * 类型见 themes/kinex/core-types/config.ts。
 */
export const profileConfig: ProfileConfig = withUserConfig("profile", {
	avatar: "https://github.com/ux459.png", // Relative to the /src directory. Relative to the /public directory if it starts with '/'
	name: "ux459",
	bio: "把建站变成运行时。",
	links: [
		{
			name: "GitHub",
			icon: "fa7-brands:github",
			url: "https://github.com/ux459",
		},
		{
			name: "Email",
			icon: "fa7-solid:envelope",
			url: "mailto:ux459@foxmail.com",
		},
		{
			name: "X",
			icon: "fa7-brands:x-twitter",
			url: "https://x.com/AroUX459",
		},
	],
});
