#!/usr/bin/env node
import { runCli } from "../src/cli.js";
import { KinexError } from "../src/errors.js";

try {
  await runCli(process.argv);
} catch (error) {
  if (error instanceof KinexError) {
    console.error(`Error: ${error.message}`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
}
