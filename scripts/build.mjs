import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const styleFiles = [
  "tokens.css", "base.css", "shell.css", "list.css", "topic.css", "composer.css", "responsive.css"
];

export async function createUserscript() {
  const metadata = (await readFile(resolve(projectRoot, "src/userscript.meta.txt"), "utf8")).trim();
  const css = (await Promise.all(styleFiles.map((file) =>
    readFile(resolve(projectRoot, "src/styles", file), "utf8")
  ))).join("\n");
  const result = await build({
    entryPoints: [resolve(projectRoot, "src/main.js")],
    bundle: true,
    write: false,
    format: "iife",
    target: ["es2022"],
    charset: "utf8",
    legalComments: "none",
    define: { __TUI_CSS__: JSON.stringify(css) },
    banner: { js: metadata }
  });
  return `${result.outputFiles[0].text.replace(/\r\n/g, "\n").trimEnd()}\n//# sourceURL=linuxdo-tui.user.js\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = await createUserscript();
  await writeFile(resolve(projectRoot, "linuxdo-tui.user.js"), output, "utf8");
  console.log(`Built linuxdo-tui.user.js (${Buffer.byteLength(output)} bytes)`);
}
