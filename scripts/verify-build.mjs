import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createUserscript } from "./build.mjs";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const committed = await readFile(resolve(projectRoot, "linuxdo-tui.user.js"), "utf8");
const first = await createUserscript();
const second = await createUserscript();
if (first !== second) throw new Error("Userscript build is not deterministic.");
if (committed !== first) throw new Error("linuxdo-tui.user.js is stale; run npm run build.");
console.log(`Verified reproducible userscript (${Buffer.byteLength(first)} bytes)`);
