// Dependency-free subset JSON Schema validator for the Kinex motion AI schema.
// Supported: local $ref, type, const, enum, pattern, min/maxLength, minimum,
// maximum, min/maxItems, items, required, properties, additionalProperties:false,
// oneOf, allOf, anyOf. Document-wide uniqueness and reference existence are
// semantic rules owned by src/motion/core/model.js, not checked here.

const CHECKS = {
  object: (v) => v !== null && typeof v === 'object' && !Array.isArray(v),
  array: (v) => Array.isArray(v),
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  integer: (v) => typeof v === 'number' && Number.isInteger(v),
  boolean: (v) => typeof v === 'boolean',
  null: (v) => v === null,
};
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObject = (v) => CHECKS.object(v);

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => hasOwn(b, k) && deepEqual(a[k], b[k]));
}

function pointer(path, key) {
  return `${path}/${String(key).replace(/~/g, '~0').replace(/\//g, '~1')}`;
}

function resolveRef(root, ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#')) return undefined;
  if (ref === '#') return root;
  if (!ref.startsWith('#/')) return undefined;
  let node = root;
  for (const token of ref.slice(2).split('/')) {
    const key = token.replace(/~1/g, '/').replace(/~0/g, '~');
    if (!isObject(node) || !hasOwn(node, key)) return undefined;
    node = node[key];
  }
  return node;
}

function check(schema, value, path, root, errors) {
  if (schema === true) return;
  if (schema === false) return errors.push({ path, message: 'value is not allowed here' });
  if (!isObject(schema)) return;
  if (schema.$ref !== undefined) {
    const target = resolveRef(root, schema.$ref);
    if (target === undefined) return errors.push({ path, message: `cannot resolve $ref ${String(schema.$ref)}` });
    return check(target, value, path, root, errors);
  }
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeof t === 'string' && hasOwn(CHECKS, t) && CHECKS[t](value))) {
      return errors.push({ path, message: `must be ${types.join(' or ')}` });
    }
  }
  if (hasOwn(schema, 'const') && !deepEqual(value, schema.const)) {
    errors.push({ path, message: `must equal ${JSON.stringify(schema.const)}` });
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((o) => deepEqual(value, o))) {
    errors.push({ path, message: `must be one of ${schema.enum.map((o) => JSON.stringify(o)).join(', ')}` });
  }
  if (typeof value === 'string') {
    const length = Array.from(value).length;
    if (typeof schema.pattern === 'string') {
      let matched = true;
      try { matched = new RegExp(schema.pattern).test(value); } catch { /* invalid schema pattern */ }
      if (!matched) errors.push({ path, message: `must match ${schema.pattern}` });
    }
    if (typeof schema.minLength === 'number' && length < schema.minLength) errors.push({ path, message: `must be at least ${schema.minLength} characters` });
    if (typeof schema.maxLength === 'number' && length > schema.maxLength) errors.push({ path, message: `must be at most ${schema.maxLength} characters` });
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (typeof schema.minimum === 'number' && value < schema.minimum) errors.push({ path, message: `must be >= ${schema.minimum}` });
    if (typeof schema.maximum === 'number' && value > schema.maximum) errors.push({ path, message: `must be <= ${schema.maximum}` });
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) errors.push({ path, message: `must have at least ${schema.minItems} items` });
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) errors.push({ path, message: `must have at most ${schema.maxItems} items` });
    if (Array.isArray(schema.items)) {
      schema.items.forEach((sub, i) => { if (i < value.length) check(sub, value[i], pointer(path, i), root, errors); });
    } else if (schema.items !== undefined) {
      value.forEach((item, i) => check(schema.items, item, pointer(path, i), root, errors));
    }
  }
  if (isObject(value)) {
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) if (!hasOwn(value, key)) errors.push({ path: pointer(path, key), message: 'is required' });
    }
    const properties = isObject(schema.properties) ? schema.properties : {};
    for (const key of Object.keys(properties)) {
      if (hasOwn(value, key)) check(properties[key], value[key], pointer(path, key), root, errors);
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!hasOwn(properties, key)) errors.push({ path: pointer(path, key), message: 'is not an allowed property' });
      }
    }
  }
  if (Array.isArray(schema.allOf)) for (const sub of schema.allOf) check(sub, value, path, root, errors);
  if (Array.isArray(schema.anyOf)) {
    const ok = schema.anyOf.some((sub) => {
      const nested = [];
      check(sub, value, path, root, nested);
      return nested.length === 0;
    });
    if (!ok) errors.push({ path, message: `must match at least one of ${schema.anyOf.length} variants` });
  }
  if (Array.isArray(schema.oneOf)) {
    let matched = 0;
    let chosen = null;
    for (const sub of schema.oneOf) {
      const nested = [];
      check(sub, value, path, root, nested);
      if (nested.length === 0) matched += 1;
      const target = sub && sub.$ref ? resolveRef(root, sub.$ref) : sub;
      const primitive = isObject(target) && isObject(target.properties) && isObject(target.properties.primitive);
      if (primitive && isObject(value) && target.properties.primitive.const === value.primitive) chosen = nested;
    }
    if (matched !== 1) {
      if (matched === 0 && chosen && chosen.length > 0) errors.push(...chosen);
      else errors.push({ path, message: `must match exactly one of ${schema.oneOf.length} variants (matched ${matched})` });
    }
  }
}

export function validateAgainstSchema(schema, value) {
  const errors = [];
  try {
    check(schema, value, '', schema, errors);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push({ path: '', message: `schema check failed: ${message}` });
  }
  return { ok: errors.length === 0, errors };
}
