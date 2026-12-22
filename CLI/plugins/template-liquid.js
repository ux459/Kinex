import { Liquid } from "liquidjs";

export default {
  id: "template-liquid",
  name: "Liquid templates",
  contract: "template-engine",
  apply(ctx) {
    ctx.provide("template-engine", {
      createRenderer({ root = [], partials = [] } = {}) {
        const engine = new Liquid({
          root,
          partials,
          extname: ".html",
          strictVariables: false,
          strictFilters: false,
        });
        return {
          renderFile(name, data) {
            return engine.renderFile(name, data);
          },
          renderString(source, data) {
            return engine.parseAndRender(source, data);
          },
        };
      },
    });
  },
};
