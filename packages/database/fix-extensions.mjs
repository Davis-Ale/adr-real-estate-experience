import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), "src", "generated");

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(full);
      continue;
    }
    if (!entry.name.endsWith(".ts")) {
      continue;
    }
    const source = await readFile(full, "utf8");
    const next = source.replaceAll(/from (["'])(\.{1,2}\/[^"']+)\.ts\1/g, "from $1$2.js$1");
    if (next !== source) {
      await writeFile(full, next);
    }
  }
}

await walk(root);
