import { KINEX_VERSION, type PluginDefinition } from "../../../packages/sdk/src/index.ts";

const plugin: PluginDefinition = {
	manifest: {
		id: "theme-demo",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["theme", "page:/", "page:/posts/[slug]", "content:post", "motion:card-to-detail"],
		permissions: ["db:read", "config:read", "motion:register", "admin:register"],
	},
	pages: {
		Home: async () => ({ kind: "page", route: "/" }),
		Post: async () => ({ kind: "page", route: "/posts/[slug]" }),
	},
	slots: {
		Profile: async () => ({ kind: "slot", name: "Profile" }),
	},
	setup(ctx) {
		const target = ctx.kind === "tenant" ? ctx.tenantId : "singleton";
		ctx.logger.info(`theme-demo 已装载（${target}）`);
	},
};

export default plugin;
