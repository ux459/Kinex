/**
 * 项目页数据源（纯内容）。
 * 页面展示与筛选规则由 config/projectsConfig.ts 控制。
 */
import type { ProjectItem } from "@kinex/theme/core-types/projectsConfig.ts";

export const projectsData: ProjectItem[] = []

/** 获取所有项目数据列表 */
export function getProjectsList(): ProjectItem[] {
	return projectsData;
}
