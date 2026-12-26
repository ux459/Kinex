import type { SiteDefinition } from "../sdk/index.ts";
import type { GraphIssue, ResolvedGraph } from "./graph.ts";

/** Site DSL is checked against the resolved plugin graph: code routes first, no dangling refs. */
export function validateSite(site: SiteDefinition, graph: ResolvedGraph): GraphIssue[] {
	const issues: GraphIssue[] = [];
	const known = new Set([...graph.byId.keys(), ...graph.themes]);

	for (const pluginId of site.plugins) {
		if (!known.has(pluginId)) {
			issues.push({
				code: "site-unknown-plugin",
				pluginId,
				message: `kinex.site.ts 引用了未装载的插件 "${pluginId}"`,
			});
		}
	}

	for (const [route, ref] of Object.entries(site.routes)) {
		const plugin = graph.byId.get(ref.plugin);
		if (!plugin) {
			issues.push({
				code: "site-unknown-plugin",
				pluginId: ref.plugin,
				message: `路由 "${route}" 指向未装载的插件 "${ref.plugin}"`,
			});
			continue;
		}
		if (!plugin.pages || !(ref.page in plugin.pages)) {
			issues.push({
				code: "site-unknown-page",
				pluginId: ref.plugin,
				message: `路由 "${route}" 引用了插件 ${ref.plugin} 不存在的页面 "${ref.page}"`,
			});
		}
	}

	for (const [slotName, refs] of Object.entries(site.slots ?? {})) {
		for (const ref of refs) {
			const plugin = graph.byId.get(ref.plugin);
			if (!plugin) {
				issues.push({
					code: "site-unknown-plugin",
					pluginId: ref.plugin,
					message: `插槽 "${slotName}" 指向未装载的插件 "${ref.plugin}"`,
				});
				continue;
			}
			if (!plugin.slots || !(ref.slot in plugin.slots)) {
				issues.push({
					code: "site-unknown-slot",
					pluginId: ref.plugin,
					message: `插槽 "${slotName}" 引用了插件 ${ref.plugin} 不存在的插槽 "${ref.slot}"`,
				});
			}
		}
	}

	const prefix = site.contentPages?.prefix;
	if (prefix) {
		for (const route of Object.keys(site.routes)) {
			if (route === prefix || route.startsWith(`${prefix}/`)) {
				issues.push({
					code: "site-prefix-conflict",
					message: `内容页前缀 "${prefix}" 与插件路由 "${route}" 冲突（代码优先）`,
				});
			}
		}
	}

	return issues;
}
