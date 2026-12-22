import contentFiles from "./content-files.js";
import frontmatterYaml from "./frontmatter-yaml.js";
import markdownGfm from "./markdown-gfm.js";
import templateLiquid from "./template-liquid.js";
import designDefault from "./design-default.js";
import themeDefault from "./theme-default.js";
import assetCopy from "./asset-copy.js";
import explainMotion from "./explain-motion.js";
import checkExplainMotion from "./check-explain-motion.js";
import motionDirector from "./motion-director.js";
import devServer from "./dev-server.js";
import serveServer from "./serve-server.js";
import buildReport from "./build-report.js";
import adminUi from "./admin-ui.js";
import contentEditor from "./content-editor.js";
import engineConsole from "./engine-console.js";
import siteFeeds from "./site-feeds.js";
import commandBuild from "./command-build.js";
import commandDev from "./command-dev.js";
import commandServe from "./command-serve.js";
import commandTheme from "./command-theme.js";
import commandPlugin from "./command-plugin.js";
import commandCheck from "./command-check.js";

/**
 * Official plugins shipped inside the `kinex` package.
 * Every one of them talks to the kernel only through the same
 * manifest/contract/hook interface as a site plugin in plugins/<id>/.
 */
export const officialPlugins = [
  contentFiles,
  frontmatterYaml,
  markdownGfm,
  templateLiquid,
  designDefault,
  themeDefault,
  assetCopy,
  explainMotion,
  checkExplainMotion,
  motionDirector,
  devServer,
  serveServer,
  buildReport,
  contentEditor,
  engineConsole,
  siteFeeds,
  adminUi,
  commandBuild,
  commandDev,
  commandServe,
  commandTheme,
  commandPlugin,
  commandCheck,
];
