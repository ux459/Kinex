// Kinex 0.1.8 Plugin SDK: stable public surface for third-party plugins.
// Plugins depend only on these contracts, never on kernel internals.

export const SDK_VERSION = "0.1.8";

export const CONTRACTS = Object.freeze({
  "astro-builder": "Mandatory Astro build/dev delegation",
  "dsl-compiler": "Declarative DSL parsing, validation and compilation",
  "explain-motion": "cause/flow/aggregate markup, runtime and validation",
  "scroll-hijack": "Enhanced section scroll hijacking",
  "skill-registry": "Engine Skill discovery",
  "mcp-transport": "JSON-RPC 2.0 MCP tool surface",
  "p2p-manifest": "Content-addressed artifact manifest",
  "php-gateway": "Optional dynamic PHP gateway",
});

export function definePlugin(manifest) {
  const errors = validateManifest(manifest);
  if (errors.length) {
    throw new Error(`Invalid Kinex plugin manifest: ${errors.join("; ")}`);
  }
  return Object.freeze({
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    contract: manifest.contract,
    dependsOn: Object.freeze([...(manifest.dependsOn ?? [])]),
    apply: typeof manifest.apply === "function" ? manifest.apply : undefined,
  });
}

export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== "object") return ["manifest must be an object"];
  if (!/^[a-z][a-z0-9-]{1,63}$/.test(manifest.id ?? "")) errors.push("invalid id");
  if (typeof manifest.name !== "string" || !manifest.name.trim()) errors.push("missing name");
  if (typeof manifest.version !== "string" || !manifest.version.trim()) errors.push("missing version");
  if (typeof manifest.contract !== "string" || !(manifest.contract in CONTRACTS)) {
    errors.push(`unknown contract "${manifest.contract}"`);
  }
  if (manifest.dependsOn !== undefined && !Array.isArray(manifest.dependsOn)) {
    errors.push("dependsOn must be an array");
  }
  if (manifest.apply !== undefined && typeof manifest.apply !== "function") {
    errors.push("apply must be a function");
  }
  return errors;
}

export function createPluginContext() {
  const provided = new Map();
  const hooks = new Map();
  return Object.freeze({
    provide(contract, value) {
      if (!(contract in CONTRACTS)) throw new Error(`Unknown contract: ${contract}`);
      provided.set(contract, value);
    },
    require(contract) {
      if (!provided.has(contract)) throw new Error(`Contract not provided: ${contract}`);
      return provided.get(contract);
    },
    on(name, fn) {
      if (!hooks.has(name)) hooks.set(name, []);
      hooks.get(name).push(fn);
    },
    dispatch(name, payload) {
      return (hooks.get(name) ?? []).map((fn) => fn(payload));
    },
    contracts: Object.keys(CONTRACTS),
  });
}
