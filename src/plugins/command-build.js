export default {
  id: "command-build",
  name: "build command",
  contract: "command",
  apply(ctx) {
    ctx.command({
      name: "build",
      description: "Generate the static site into dist/",
      configure(cmd) {
        cmd.action(async () => {
          const result = await ctx.kernel.build();
          ctx.logger.info(
            `Built ${result.pages.length} page${result.pages.length === 1 ? "" : "s"} into ${result.distDir} (${result.durationMs}ms)`,
          );
        });
      },
    });
  },
};
