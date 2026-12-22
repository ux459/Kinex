#!/usr/bin/env node
import { runCli } from "../src/motion/cli.js";

try {
  process.exitCode = await runCli(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`error: ${error?.message ?? String(error)}\n`);
  process.exitCode = 2;
}
