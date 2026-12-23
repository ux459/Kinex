import { KinexError } from "../errors.js";

export default {
  id: "command-check",
  name: "check command",
  contract: "command",
  apply(ctx) {
    ctx.command({
      name: "check",
      description:
        "Render the site in memory and validate content contracts without writing dist/",
      configure(cmd) {
        cmd.action(async () => {
          const result = await ctx.kernel.check();
          const findings = result.findings || [];
          if (findings.length > 0) {
            for (const finding of findings) {
              ctx.logger.error(`  ${finding.page}: ${finding.message}`);
            }
            throw new KinexError(
              `Check failed: ${findings.length} problem${
                findings.length === 1 ? "" : "s"
              } in ${result.pages.length} pages.`,
            );
          }
          if (!result.validators || result.validators.length === 0) {
            ctx.logger.info(
              `Checked ${result.pages.length} pages: no check validators enabled.`,
            );
            return;
          }
          ctx.logger.info(
            `Checked ${result.pages.length} pages: no problems found.`,
          );
        });
      },
    });
  },
};
