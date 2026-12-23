export type Locale = "zh" | "en";
export type PageKey = "home" | "docs" | "motion";

export const SITE_URL = "https://kinex.cobo.zh.kg";
export const REPO_URL = "https://github.com/ux459/Kinex";
export const NPM_URL = "https://www.npmjs.com/package/kinex";

export interface UiCopy {
  lang: string;
  brand: string;
  switchLabel: string;
  skipLabel: string;
  nav: {
    home: string;
    docs: string;
    motion: string;
    github: string;
  };
  exitHint: string;
  progressLabel: string;
  footer: {
    tagline: string;
    product: string;
    docs: string;
    motion: string;
    community: string;
    github: string;
    npm: string;
    copyright: string;
  };
}

export const ui: Record<Locale, UiCopy> = {
  zh: {
    lang: "zh-Hans",
    brand: "Kinex",
    switchLabel: "English",
    skipLabel: "跳到正文",
    nav: {
      home: "首页",
      docs: "文档",
      motion: "动效",
      github: "GitHub",
    },
    exitHint: "按 Esc 退出分段滚动",
    progressLabel: "分节",
    footer: {
      tagline: "把机制讲清楚的站点工具链与解释动效引擎。",
      product: "产品",
      docs: "文档",
      motion: "动效",
      community: "社区",
      github: "GitHub 仓库",
      npm: "npm 包",
      copyright: "© 2026 Kinex · MIT License",
    },
  },
  en: {
    lang: "en",
    brand: "Kinex",
    switchLabel: "中文",
    skipLabel: "Skip to content",
    nav: {
      home: "Home",
      docs: "Docs",
      motion: "Motion",
      github: "GitHub",
    },
    exitHint: "Press Esc to exit section scroll",
    progressLabel: "Section",
    footer: {
      tagline: "A site toolkit and explanatory motion engine that shows its work.",
      product: "Product",
      docs: "Docs",
      motion: "Motion",
      community: "Community",
      github: "GitHub repository",
      npm: "npm package",
      copyright: "© 2026 Kinex · MIT License",
    },
  },
};

/** Locale-aware route helper. zh lives at the root, en under /en/. */
export function href(locale: Locale, page: PageKey): string {
  const prefix = locale === "en" ? "/en" : "";
  if (page === "home") return `${prefix}/`;
  return `${prefix}/${page}/`;
}
