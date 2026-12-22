/**
 * Stage-based hook bus.
 *
 * Handlers receive a payload object and may either mutate it and return
 * undefined, or return a replacement payload. Stages run sequentially in
 * plugin registration order.
 */
export function createHooks() {
  const listeners = new Map();

  return {
    on(stage, handler) {
      if (typeof stage !== "string" || !stage) {
        throw new TypeError("Hook stage name must be a non-empty string.");
      }
      if (typeof handler !== "function") {
        throw new TypeError(`Hook handler for "${stage}" must be a function.`);
      }
      if (!listeners.has(stage)) listeners.set(stage, []);
      const list = listeners.get(stage);
      list.push(handler);
      return () => {
        const index = list.indexOf(handler);
        if (index !== -1) list.splice(index, 1);
      };
    },

    async run(stage, payload) {
      const handlers = listeners.get(stage) || [];
      let value = payload;
      for (const handler of handlers) {
        const result = await handler(value);
        if (result !== undefined) value = result;
      }
      return value;
    },

    stages() {
      return [...listeners.keys()];
    },
  };
}
