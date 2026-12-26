<script lang="ts">
/** 技能页主体（有机体）：配置数据筛选与技能卡片编排。 */
import Chips from "@kinex/theme/ui-atom-chips/Chips.svelte";
import Card from "@kinex/theme/ui-atom-card/Card.svelte";
import PageHeader from "@kinex/theme/ui-molecule-page-header/PageHeader.svelte";
import SkillCard from "@kinex/theme/ui-molecule-skill-card/SkillCard.svelte";
import I18nKey from "@kinex/theme/core-i18n/i18nKey.ts";
import { i18n } from "@kinex/theme/core-config/translation.ts";
import type { SkillCategory, SkillItem } from "@kinex/theme/core-types/skillsConfig.ts";

let {
	categories = [] as SkillCategory[],
	items = [] as SkillItem[],
	title = i18n(I18nKey.skills),
	subtitle = i18n(I18nKey.skillsBanner),
}: {
	categories?: SkillCategory[];
	items?: SkillItem[];
	title?: string;
	subtitle?: string;
} = $props();

let selectedCategory = $state("");
const enabledItems = $derived(items.filter((item) => item.enable !== false));
const activeCategories = $derived(
	categories.filter((category) =>
		enabledItems.some((item) => item.category === category.key),
	),
);
const categoryItems = $derived(
	activeCategories.map((category) => ({
		value: category.key,
		label: category.label,
		leadingIcon: category.icon ?? "",
	})),
);
const filteredItems = $derived(
	selectedCategory
		? enabledItems.filter((item) => item.category === selectedCategory)
		: enabledItems,
);
</script>

<Card color="var(--card-bg)" radius="l" class="skills-section px-8 py-6">
	<PageHeader
		icon="material-symbols:workspaces-outline-rounded"
		{title}
		{subtitle}
	/>

	{#if categoryItems.length > 1}
		<div class="skills-section__filters" aria-label={i18n(I18nKey.skillCategories)}>
			<Chips items={categoryItems} variant="filter" bind:value={selectedCategory} />
		</div>
	{/if}

	<p class="skills-section__count">{filteredItems.length} {i18n(I18nKey.skillsCounts)}</p>

	<div class="skills-section__grid" aria-live="polite">
		{#each filteredItems as skill, index (skill.name)}
			<SkillCard {skill} delay={Math.min(index, 7) * 45} />
		{/each}
	</div>
</Card>

<style lang="stylus">
@import "@kinex/theme/core-styles/breakpoints.styl"

.skills-section
	display: block

	@media (max-width: bp-sm - 1px)
		padding: 1rem 0.75rem

	&__filters
		padding-bottom: 1rem
		border-bottom: 1px solid var(--outline-variant)

	&__count
		margin: 1rem 0
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-small)

	&__grid
		display: grid
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr))
		gap: 0.75rem
</style>
