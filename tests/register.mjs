// Installs the TypeScript-aware resolution hooks for the whole process.
// Loaded with `--import` so it runs before the test runner resolves anything.
import { register } from "node:module";

register("./loader.mjs", import.meta.url);
