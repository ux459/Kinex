/**
 * 技能页数据源（纯内容）。
 * 页面展示与筛选规则由 config/skillsConfig.ts 控制。
 */
import type { SkillItem } from "@kinex/theme/core-types/skillsConfig.ts";

export const skillsData: SkillItem[] = []

/** 获取所有技能数据列表 */
export function getSkillsList(): SkillItem[] {
	return skillsData;
}
