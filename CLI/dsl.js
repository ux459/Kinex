// Kinex 0.1.8 declarative DSL: sections, explanatory motion and data sources.
// Pure parser + semantic validator + Astro data compiler. No kernel dependency.

const GLYPHS = new Set(["k", "orbit", "spark", "flow", "layer", "link", "tool"]);
const PRIMITIVES = new Set(["cause", "flow", "aggregate"]);
const KV = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.+)$/;

function error(code, line, message) {
  return { code, line, message };
}

export function parseDsl(source) {
  const errors = [];
  if (typeof source !== "string") {
    return { ok: false, document: null, errors: [error("E_TYPE", 0, "DSL source must be a string.")] };
  }
  const doc = {
    version: "0.1.8",
    locale: "zh",
    sections: [],
    data: [],
  };
  let current = null;
  let currentData = null;

  source.split(/\r?\n/).forEach((raw, i) => {
    const lineNo = i + 1;
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;

    if (/^kinex\s+0\.1\.8$/.test(line)) return;
    if (line.startsWith("kinex ")) {
      errors.push(error("E_VERSION", lineNo, `Unsupported DSL version line: ${line}`));
      return;
    }

    const sectionHeader = /^@section\s+([a-z][a-z0-9-]*)(?:\s*\{([^}]*)\})?$/.exec(line);
    if (sectionHeader) {
      const [, id, attrs = ""] = sectionHeader;
      if (doc.sections.some((s) => s.id === id)) {
        errors.push(error("E_DUPLICATE_ID", lineNo, `Duplicate section id "${id}".`));
      }
      const meta = {};
      for (const pair of attrs.split(/[,;]\s*/).map((s) => s.trim()).filter(Boolean)) {
        const m = /^([a-z_]+)\s*[:=]\s*([A-Za-z0-9_-]+)$/.exec(pair);
        if (!m) {
          errors.push(error("E_SYNTAX", lineNo, `Invalid section attribute "${pair}".`));
        } else {
          meta[m[1]] = m[2];
        }
      }
      current = { id, glyph: meta.glyph ?? "k", title: "", lead: "", motion: null, points: [] };
      currentData = null;
      doc.sections.push(current);
      return;
    }

    const dataHeader = /^@data\s+([a-z][a-z0-9-]*)(?:\s*\{([^}]*)\})?$/.exec(line);
    if (dataHeader) {
      const [, id, attrs = ""] = dataHeader;
      if (doc.data.some((d) => d.id === id)) {
        errors.push(error("E_DUPLICATE_ID", lineNo, `Duplicate data id "${id}".`));
      }
      const meta = {};
      for (const pair of attrs.split(/[,;]\s*/).map((s) => s.trim()).filter(Boolean)) {
        const m = /^([a-z_]+)\s*[:=]\s*([^,\s]+)$/.exec(pair);
        if (!m) errors.push(error("E_SYNTAX", lineNo, `Invalid data attribute "${pair}".`));
        else meta[m[1]] = m[2];
      }
      currentData = { id, ...meta };
      current = null;
      doc.data.push(currentData);
      return;
    }

    if (line.startsWith("@")) {
      const locale = /^@locale\s+([a-zA-Z-]+)$/.exec(line);
      if (locale) doc.locale = locale[1];
      else errors.push(error("E_UNKNOWN_DIRECTIVE", lineNo, `Unknown directive "${line}".`));
      return;
    }

    const kv = KV.exec(line);
    if (!kv) {
      errors.push(error("E_SYNTAX", lineNo, `Expected "key: value" or directive, got "${line}".`));
      return;
    }
    const [, key, value] = kv;
    if (currentData) {
      currentData[key] = value;
      return;
    }
    if (!current) {
      errors.push(error("E_OUT_OF_SCOPE", lineNo, `Field "${key}" is outside any @section or @data block.`));
      return;
    }
    if (key === "title" || key === "lead") current[key] = value;
    else if (key === "glyph") current.glyph = value;
    else if (key === "point") current.points.push(value);
    else if (key === "motion") {
      const m = /^(cause|flow|aggregate)\s+([a-z0-9_=\s,]+)$/.exec(value.trim());
      if (!m) {
        errors.push(error("E_INVALID_MOTION", lineNo, `Invalid motion declaration: ${value}`));
      } else {
        const [, primitive, rest] = m;
        const args = {};
        for (const part of rest.split(/\s+/)) {
          const pair = /^([a-z]+)=([A-Za-z0-9_,-]+)$/.exec(part);
          if (!pair) errors.push(error("E_INVALID_MOTION", lineNo, `Invalid motion argument "${part}".`));
          else args[pair[1]] = pair[2];
        }
        current.motion = { primitive, ...args };
      }
    } else {
      errors.push(error("E_UNKNOWN_FIELD", lineNo, `Unknown section field "${key}".`));
    }
  });

  const semantic = validateDslDocument(doc);
  return { ok: errors.length === 0 && semantic.length === 0, document: doc, errors: [...errors, ...semantic] };
}

export function validateDslDocument(doc) {
  const errors = [];
  if (!Array.isArray(doc?.sections) || doc.sections.length === 0) {
    return [error("E_NO_SECTIONS", 0, "DSL must declare at least one @section.")];
  }
  for (const section of doc.sections) {
    if (!section.title) errors.push(error("E_MISSING_FIELD", 0, `Section "${section.id}" needs a title.`));
    if (!GLYPHS.has(section.glyph)) {
      errors.push(error("E_INVALID_GLYPH", 0, `Section "${section.id}" has unknown glyph "${section.glyph}".`));
    }
    if (section.motion) {
      if (!PRIMITIVES.has(section.motion.primitive)) {
        errors.push(error("E_INVALID_MOTION", 0, `Section "${section.id}" has unknown primitive "${section.motion.primitive}".`));
      }
      if (section.motion.duration) {
        const d = Number(section.motion.duration);
        if (!Number.isFinite(d) || d < 100 || d > 10000) {
          errors.push(error("E_DURATION_RANGE", 0, `Section "${section.id}" duration must be 100..10000.`));
        }
      }
      const refs = section.motion.from ? [section.motion.from] : [];
      if (section.motion.to) refs.push(section.motion.to);
      if (section.motion.inputs) refs.push(...section.motion.inputs.split(","));
      if (section.motion.target) refs.push(section.motion.target);
      if (new Set(refs).size !== refs.length) {
        errors.push(error("E_DUPLICATE_REF", 0, `Section "${section.id}" has duplicate motion references.`));
      }
    }
  }
  for (const data of doc.data ?? []) {
    if (!data.source) errors.push(error("E_MISSING_FIELD", 0, `Data "${data.id}" needs a source.`));
  }
  return errors;
}

export function compileDsl(source) {
  const parsed = parseDsl(source);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, output: "" };
  const output = `// Generated by Kinex 0.1.8 DSL compiler\nexport const locale = ${JSON.stringify(parsed.document.locale)};\nexport const sections = ${JSON.stringify(parsed.document.sections, null, 2)};\nexport const dataSources = ${JSON.stringify(parsed.document.data, null, 2)};\n`;
  return { ok: true, errors: [], output };
}
