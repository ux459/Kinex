export type Locale = "zh" | "en";

export interface Section {
  id: string;
  eyebrow: string;
  title: string;
  lead: string;
  glyph: "k" | "orbit" | "spark" | "flow" | "layer" | "link" | "tool";
  points: { label: string; body: string }[];
}

export interface SiteCopy {
  lang: string;
  switchLabel: string;
  switchHref: string;
  nav: { label: string; href: string }[];
  metaTitle: string;
  metaDescription: string;
  exitHint: string;
  progressLabel: string;
  sections: Section[];
}

const zh: SiteCopy = {
  lang: "zh-Hans",
  switchLabel: "EN",
  switchHref: "/en/",
  nav: [
    { label: "理念", href: "#thesis" },
    { label: "动效", href: "#motion" },
    { label: "引擎", href: "#engine" },
    { label: "路线", href: "#roadmap" },
  ],
  metaTitle: "Kinex — 把过程讲清楚的静态站点",
  metaDescription: "Kinex 0.1.8：以 Astro 为强制构建器，完整滚动劫持、解释性动效、DSL 与插件 SDK。",
  exitHint: "按 Esc 退出分段滚动",
  progressLabel: "分段",
  sections: [
    {
      id: "hero",
      eyebrow: "KINEX 0.1.8 · ASTRO BUILDER",
      title: "静态站点，把过程讲清楚。",
      lead: "不是把内容缩小塞进模板，而是让机制本身可见。Kinex 用 Astro 生成静态页面，用一套完整的滚动叙事把每一段意思送到眼前。",
      glyph: "k",
      points: [
        { label: "Astro 强制构建", body: "页面由真实的 Astro 编译，输出纯静态 HTML。" },
        { label: "滚动叙事", body: "一次手势一个分节，随时可以退出。" },
        { label: "过程可见", body: "因果、流转、汇聚三种动效原语。" },
      ],
    },
    {
      id: "thesis",
      eyebrow: "01 / 理念",
      title: "解释，而不是装饰。",
      lead: "大多数动效只是让空白变小。Kinex 要求每一段动画都对应一个真实的关系：谁导致了谁，东西经过了哪里，若干来源如何汇成一个结果。",
      glyph: "orbit",
      points: [
        { label: "内容先在 HTML 里", body: "关闭 JavaScript 也能读完所有节点与图注。" },
        { label: "减弱动效全关", body: "prefers-reduced-motion 下不注册计时器与观察器。" },
        { label: "一元素一个控制者", body: "避免入场与揭示两套 opacity 互相覆盖。" },
      ],
    },
    {
      id: "motion",
      eyebrow: "02 / 动效原语",
      title: "三种关系，足够说明一切。",
      lead: "因果、流转、汇聚。带过冲的缓动让节点像被「放」进位置，而不是慢慢淡出来；重播控件已移除，画面只按需要播放一次。",
      glyph: "spark",
      points: [
        { label: "Cause", body: "一个触发沿路径击中目标，扩散环标出落点。" },
        { label: "Flow", body: "沿真实几何路径前进，保留经过的中间节点。" },
        { label: "Aggregate", body: "多路输入带错峰汇入目标，呈现合成结果。" },
      ],
    },
    {
      id: "engine",
      eyebrow: "03 / 引擎",
      title: "Astro 构建，Kinex 编排。",
      lead: "0.1.8 把 Astro 定为唯一构建器。引擎自身负责动效、Skill、MCP、DSL 与插件生命周期；模板层彻底交给 Astro 组件。",
      glyph: "layer",
      points: [
        { label: "CLI/", body: "内核、插件机制、命令层与 DSL 解析。" },
        { label: "SRC/", body: "运行时资产、动效核心与 Skill/MCP 适配。" },
        { label: "Theme/Website", body: "纯 Astro 的官网主题，无旧版模板残留。" },
      ],
    },
    {
      id: "scroll",
      eyebrow: "04 / 滚动劫持",
      title: "一次手势，一整段意思。",
      lead: "在桌面滚轮、键盘翻页与触屏滑动上，一次手势推进一个分节。随时用 Esc、退出按钮、页内锚点或到达首尾脱身，并记住你的选择。",
      glyph: "flow",
      points: [
        { label: "多入口", body: "wheel 累积阈值、PageUp/Down、方向键、Home/End、数字直达。" },
        { label: "可退出", body: "Esc、可见退出控件、锚点跳转、首尾放行，四路齐备。" },
        { label: "不抢嵌套", body: "代码块、表格与内部滚动区保持原生滚动。" },
      ],
    },
    {
      id: "roadmap",
      eyebrow: "05 / 0.1.8 路线",
      title: "更强引擎，更开放接口。",
      lead: "这一版把 Kinex 从静态站点生成器推进为可编排的内容运行时：DSL 描述结构，插件 SDK 描述能力，P2P 负责分发，PHP 作为可选依赖。",
      glyph: "link",
      points: [
        { label: "DSL", body: "以声明式语法描述分节、动效与数据来源。" },
        { label: "P2P", body: "节点之间直接同步与分发静态产物。" },
        { label: "PHP 选择性依赖", body: "只在需要动态网关时启用，默认零服务端依赖。" },
      ],
    },
    {
      id: "start",
      eyebrow: "06 / 开始",
      title: "从一句说明开始。",
      lead: "写一个分节，描述一组关系，交给 Astro 编译。其余的交回给读者。",
      glyph: "tool",
      points: [
        { label: "构建", body: "npm run build:website" },
        { label: "部署", body: "推送 main，GitHub Actions 自动发布" },
        { label: "域名", body: "kinex.cobo.zh.kg" },
      ],
    },
  ],
};

const en: SiteCopy = {
  lang: "en",
  switchLabel: "中文",
  switchHref: "/",
  nav: [
    { label: "Thesis", href: "#thesis" },
    { label: "Motion", href: "#motion" },
    { label: "Engine", href: "#engine" },
    { label: "Roadmap", href: "#roadmap" },
  ],
  metaTitle: "Kinex — Static sites that show their work.",
  metaDescription: "Kinex 0.1.8: Astro as the mandatory builder, full scroll hijack, explanatory motion, DSL and plugin SDK.",
  exitHint: "Press Esc to exit section scroll",
  progressLabel: "Section",
  sections: [
    {
      id: "hero",
      eyebrow: "KINEX 0.1.8 · ASTRO BUILDER",
      title: "Static sites that show their work.",
      lead: "Not content squeezed into a template, but the mechanism made visible. Kinex compiles static pages with Astro and delivers each idea one full section at a time.",
      glyph: "k",
      points: [
        { label: "Astro mandated", body: "Pages are compiled by real Astro into static HTML." },
        { label: "Scroll narrative", body: "One gesture per section, with instant escape." },
        { label: "Visible process", body: "Cause, flow, and aggregate motion primitives." },
      ],
    },
    {
      id: "thesis",
      eyebrow: "01 / Thesis",
      title: "Explain, do not decorate.",
      lead: "Most motion just shrinks the blank space. Kinex requires every animation to stand for a real relationship: what caused what, where something travelled, how inputs combined.",
      glyph: "orbit",
      points: [
        { label: "Content first", body: "Every node and caption is readable with JavaScript off." },
        { label: "Reduced motion wins", body: "No timers or observers under prefers-reduced-motion." },
        { label: "One owner per element", body: "No competing opacity rules between entrance and reveal." },
      ],
    },
    {
      id: "motion",
      eyebrow: "02 / Primitives",
      title: "Three relationships are enough.",
      lead: "Cause, flow, aggregate. Overshooting easing makes a node feel placed rather than faded in; the replay control is gone, and the figure plays once when it is needed.",
      glyph: "spark",
      points: [
        { label: "Cause", body: "A trigger travels to its target and a ring marks the landing." },
        { label: "Flow", body: "A marker follows real measured geometry through intermediate nodes." },
        { label: "Aggregate", body: "Staggered inputs converge into a single composed result." },
      ],
    },
    {
      id: "engine",
      eyebrow: "03 / Engine",
      title: "Astro builds. Kinex orchestrates.",
      lead: "0.1.8 makes Astro the only builder. The engine owns motion, Skills, MCP, DSL, and plugin lifecycles; templates belong wholly to Astro components.",
      glyph: "layer",
      points: [
        { label: "CLI/", body: "Kernel, plugin system, command layer, DSL parser." },
        { label: "SRC/", body: "Runtime assets, motion core, Skill/MCP adapters." },
        { label: "Theme/Website", body: "A pure Astro Website theme, with no legacy templates." },
      ],
    },
    {
      id: "scroll",
      eyebrow: "04 / Scroll hijack",
      title: "One gesture, one whole idea.",
      lead: "Wheel, keyboard paging, and touch swipes advance one section at a time. Escape through Esc, the visible exit control, an in-page anchor, or the first and last section — and the choice is remembered.",
      glyph: "flow",
      points: [
        { label: "Many inputs", body: "Wheel threshold, PageUp/Down, arrows, Home/End, number keys." },
        { label: "Four escapes", body: "Esc, exit button, in-page anchors, and natural pass-through." },
        { label: "Nested scroll safe", body: "Code blocks, tables, and inner scrollers stay native." },
      ],
    },
    {
      id: "roadmap",
      eyebrow: "05 / 0.1.8 Roadmap",
      title: "A stronger engine, an open interface.",
      lead: "This release moves Kinex toward an orchestratable content runtime: DSL describes structure, the plugin SDK describes capability, P2P distributes artifacts, and PHP is an optional dependency.",
      glyph: "link",
      points: [
        { label: "DSL", body: "Declarative syntax for sections, motion, and data sources." },
        { label: "P2P", body: "Direct synchronization and distribution of static artifacts." },
        { label: "Optional PHP", body: "Enabled only for dynamic gateways; zero server dependency by default." },
      ],
    },
    {
      id: "start",
      eyebrow: "06 / Start",
      title: "Begin with one clear statement.",
      lead: "Write a section, describe a relationship, let Astro compile it. The rest belongs to the reader.",
      glyph: "tool",
      points: [
        { label: "Build", body: "npm run build:website" },
        { label: "Deploy", body: "Push main — GitHub Actions publishes automatically" },
        { label: "Domain", body: "kinex.cobo.zh.kg" },
      ],
    },
  ],
};

export const copy: Record<Locale, SiteCopy> = { zh, en };
