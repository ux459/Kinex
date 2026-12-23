import fs from "node:fs/promises";
import path from "node:path";
import { KinexError } from "./errors.js";

export const SITE_FILE = "site.json";

const DEFAULTS = {
  title: "Untitled Site",
  description: "",
  language: "en",
  url: "",
  theme: "default",
  menu: [],
  plugins: {},
  settings: {},
};

/** Walk upward from startDir until a directory containing site.json is found. */
export async function findSiteDir(startDir) {
  let dir = path.resolve(startDir);
  while (true) {
    const file = path.join(dir, SITE_FILE);
    try {
      const stat = await fs.stat(file);
      if (stat.isFile()) return dir;
    } catch {
      // keep walking up
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new KinexError(
    `No ${SITE_FILE} found in "${startDir}" or any parent directory. Run kinex inside a site project.`,
  );
}

export function normalizeSiteConfig(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new KinexError(`${SITE_FILE} must contain a JSON object.`);
  }
  const config = { ...DEFAULTS, ...raw };

  if (typeof config.title !== "string" || !config.title.trim()) {
    throw new KinexError(`${SITE_FILE}: "title" must be a non-empty string.`);
  }
  for (const key of ["description", "language", "url", "theme"]) {
    if (typeof config[key] !== "string") {
      throw new KinexError(`${SITE_FILE}: "${key}" must be a string.`);
    }
  }
  if (!config.description) config.description = "";
  if (!config.language) config.language = "en";
  if (!config.theme) config.theme = "default";

  let i18n = null;
  if (raw.i18n !== undefined) {
    if (
      raw.i18n === null ||
      typeof raw.i18n !== "object" ||
      Array.isArray(raw.i18n)
    ) {
      throw new KinexError(`${SITE_FILE}: "i18n" must be an object.`);
    }
    if (!Array.isArray(raw.i18n.locales) || raw.i18n.locales.length === 0) {
      throw new KinexError(
        `${SITE_FILE}: "i18n.locales" must be a non-empty array.`,
      );
    }
    const codes = new Set();
    const prefixes = new Set();
    const normalizedLocales = [];
    for (let index = 0; index < raw.i18n.locales.length; index += 1) {
      const rawLocale = raw.i18n.locales[index];
      const label = `i18n.locales[${index}]`;
      if (
        rawLocale === null ||
        typeof rawLocale !== "object" ||
        Array.isArray(rawLocale)
      ) {
        throw new KinexError(`${SITE_FILE}: ${label} must be an object.`);
      }
      if (
        typeof rawLocale.code !== "string" ||
        !/^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(rawLocale.code)
      ) {
        throw new KinexError(
          `${SITE_FILE}: ${label}.code must be a locale code such as "en" or "zh".`,
        );
      }
      if (codes.has(rawLocale.code)) {
        throw new KinexError(
          `${SITE_FILE}: duplicate locale code "${rawLocale.code}".`,
        );
      }
      codes.add(rawLocale.code);
      for (const field of ["label", "lang", "title", "description"]) {
        if (
          rawLocale[field] !== undefined &&
          typeof rawLocale[field] !== "string"
        ) {
          throw new KinexError(
            `${SITE_FILE}: ${label}.${field} must be a string.`,
          );
        }
      }
      for (const field of ["settings", "messages"]) {
        if (
          rawLocale[field] !== undefined &&
          (rawLocale[field] === null ||
            typeof rawLocale[field] !== "object" ||
            Array.isArray(rawLocale[field]))
        ) {
          throw new KinexError(
            `${SITE_FILE}: ${label}.${field} must be an object.`,
          );
        }
      }
      if (rawLocale.messages !== undefined) {
        for (const [key, value] of Object.entries(rawLocale.messages)) {
          if (typeof value !== "string") {
            throw new KinexError(
              `${SITE_FILE}: ${label}.messages.${key} must be a string.`,
            );
          }
        }
      }
      const locale = {
        code: rawLocale.code,
        label: rawLocale.label || rawLocale.code,
        lang: rawLocale.lang || rawLocale.code,
        prefix: rawLocale.prefix,
        title: rawLocale.title,
        description: rawLocale.description,
        settings: rawLocale.settings,
        messages: rawLocale.messages,
      };
      normalizedLocales.push(locale);
    }
    const defaultLocale =
      raw.i18n.defaultLocale === undefined
        ? normalizedLocales[0].code
        : raw.i18n.defaultLocale;
    if (
      typeof defaultLocale !== "string" ||
      !normalizedLocales.some((locale) => locale.code === defaultLocale)
    ) {
      throw new KinexError(
        `${SITE_FILE}: "i18n.defaultLocale" must name a locale in "i18n.locales".`,
      );
    }
    for (const locale of normalizedLocales) {
      if (locale.prefix === undefined) {
        locale.prefix = locale.code === defaultLocale ? "" : `/${locale.code}`;
      } else if (typeof locale.prefix !== "string") {
        throw new KinexError(
          `${SITE_FILE}: i18n locale "${locale.code}".prefix must be a string.`,
        );
      } else {
        locale.prefix = locale.prefix.replace(/\/+$/, "");
      }
      if (
        locale.prefix !== "" &&
        (!locale.prefix.startsWith("/") ||
          locale.prefix.startsWith("//") ||
          locale.prefix.includes("?") ||
          locale.prefix.includes("#"))
      ) {
        throw new KinexError(
          `${SITE_FILE}: i18n locale "${locale.code}".prefix must be empty or start with a single "/".`,
        );
      }
      if (prefixes.has(locale.prefix)) {
        throw new KinexError(
          `${SITE_FILE}: duplicate i18n locale prefix "${locale.prefix || "/"}".`,
        );
      }
      prefixes.add(locale.prefix);
    }
    i18n = { defaultLocale, locales: normalizedLocales };
    config.i18n = i18n;
  }

  if (!Array.isArray(config.menu)) {
    throw new KinexError(`${SITE_FILE}: "menu" must be an array.`);
  }
  config.menu = config.menu.map((item, index) => {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.label !== "string" ||
      typeof item.url !== "string"
    ) {
      throw new KinexError(
        `${SITE_FILE}: menu[${index}] must have string "label" and "url".`,
      );
    }
    const menuItem = { label: item.label, url: item.url };
    if (item.labels !== undefined) {
      menuItem.labels = localizeMenuMap(
        item.labels,
        `menu[${index}].labels`,
        i18n,
      );
    }

    // Optional menu metadata: a short description, a stable icon token, a
    // group id with a localizable heading, and one level of children. All of
    // it is optional so a plain `label` + `url` menu keeps working.
    for (const field of ["description", "icon", "group"]) {
      if (item[field] === undefined) continue;
      if (typeof item[field] !== "string") {
        throw new KinexError(
          `${SITE_FILE}: menu[${index}].${field} must be a string.`,
        );
      }
      menuItem[field] = item[field];
    }
    for (const [field, target] of [
      ["descriptions", "descriptions"],
      ["groups", "groups"],
    ]) {
      if (item[field] === undefined) continue;
      menuItem[target] = localizeMenuMap(
        item[field],
        `menu[${index}].${field}`,
        i18n,
      );
    }
    if (item.children === undefined) return menuItem;
    if (!Array.isArray(item.children)) {
      throw new KinexError(
        `${SITE_FILE}: menu[${index}].children must be an array.`,
      );
    }
    menuItem.children = item.children.map((child, childIndex) => {
      const childLabel = `menu[${index}].children[${childIndex}]`;
      if (
        !child ||
        typeof child !== "object" ||
        typeof child.label !== "string" ||
        typeof child.url !== "string"
      ) {
        throw new KinexError(
          `${SITE_FILE}: ${childLabel} must have string "label" and "url".`,
        );
      }
      const entry = { label: child.label, url: child.url };
      if (child.labels !== undefined) {
        entry.labels = localizeMenuMap(child.labels, `${childLabel}.labels`, i18n);
      }
      if (child.description !== undefined) {
        if (typeof child.description !== "string") {
          throw new KinexError(
            `${SITE_FILE}: ${childLabel}.description must be a string.`,
          );
        }
        entry.description = child.description;
      }
      if (child.descriptions !== undefined) {
        entry.descriptions = localizeMenuMap(
          child.descriptions,
          `${childLabel}.descriptions`,
          i18n,
        );
      }
      return entry;
    });
    return menuItem;
  });

  // Group headings live on the first menu item that names the group so the
  // config stays a flat list; later items inherit the same localizable heading.
  const menuGroups = new Map();
  for (const item of config.menu) {
    if (!item.group) continue;
    if (item.groups) {
      if (!menuGroups.has(item.group)) menuGroups.set(item.group, item.groups);
    }
  }
  for (const item of config.menu) {
    if (!item.group || item.groups) continue;
    const shared = menuGroups.get(item.group);
    if (shared) item.groups = { ...shared };
  }

  if (
    config.plugins === null ||
    typeof config.plugins !== "object" ||
    Array.isArray(config.plugins)
  ) {
    throw new KinexError(`${SITE_FILE}: "plugins" must be an object.`);
  }
  for (const [id, value] of Object.entries(config.plugins)) {
    const valid =
      value === false ||
      (value !== null && typeof value === "object" && !Array.isArray(value));
    if (!valid) {
      throw new KinexError(
        `${SITE_FILE}: plugins["${id}"] must be an object or false.`,
      );
    }
  }

  if (
    config.settings === null ||
    typeof config.settings !== "object" ||
    Array.isArray(config.settings)
  ) {
    throw new KinexError(`${SITE_FILE}: "settings" must be an object.`);
  }

  return config;
}

/**
 * Validate and copy a `{ localeCode: string }` map used by menu labels,
 * descriptions, and group headings. Requires i18n so unknown codes cannot
 * silently produce untranslated UI.
 */
function localizeMenuMap(value, label, i18n) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new KinexError(`${SITE_FILE}: ${label} must be an object.`);
  }
  if (!i18n) {
    throw new KinexError(
      `${SITE_FILE}: ${label} requires "i18n" to be configured.`,
    );
  }
  const knownCodes = new Set(i18n.locales.map((locale) => locale.code));
  for (const [code, text] of Object.entries(value)) {
    if (!knownCodes.has(code)) {
      throw new KinexError(
        `${SITE_FILE}: ${label} uses unknown locale "${code}".`,
      );
    }
    if (typeof text !== "string" || !text.trim()) {
      throw new KinexError(
        `${SITE_FILE}: ${label}["${code}"] must be a non-empty string.`,
      );
    }
  }
  return { ...value };
}

export async function loadSiteConfig(siteDir) {
  const file = path.join(siteDir, SITE_FILE);
  let text;
  try {
    text = await fs.readFile(file, "utf8");
  } catch (error) {
    throw new KinexError(`Cannot read ${file}: ${error.message}`);
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new KinexError(`Invalid JSON in ${file}: ${error.message}`);
  }
  return normalizeSiteConfig(raw);
}
