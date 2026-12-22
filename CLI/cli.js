import fs from "node:fs/promises";
import { Command } from "commander";
import { createKernel } from "./kernel.js";
import { KinexError } from "./errors.js";

const pkg = JSON.parse(
  await fs.readFile(new URL("../package.json", import.meta.url), "utf8"),
);

export async function runCli(argv = process.argv) {
  const program = new Command();
  program
    .name("kinex")
    .description(
      "Static-first site builder with installable themes, a shared design system, and an everything-is-a-plugin architecture.",
    )
    .version(pkg.version, "-V, --version");

  const args = argv.slice(2);

  if (args.length === 1 && (args[0] === "--version" || args[0] === "-V")) {
    console.log(pkg.version);
    return;
  }

  let kernel;
  try {
    kernel = await createKernel({ cwd: process.cwd() });
  } catch (error) {
    if (
      error instanceof KinexError &&
      (args.length === 0 || args.includes("--help") || args.includes("-h"))
    ) {
      program.outputHelp();
      return;
    }
    throw error;
  }

  for (const definition of kernel.commands.values()) {
    const command = program
      .command(definition.name)
      .description(definition.description || "");
    if (definition.configure) {
      definition.configure(command, { kernel });
    } else {
      command.action(async () => {
        throw new KinexError(`Command "${definition.name}" has no action.`);
      });
    }
  }

  if (args.length === 0) {
    program.outputHelp();
    return;
  }

  await program.parseAsync(argv);
}
