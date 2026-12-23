import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../src/", import.meta.url));
const registryPath = join(root, "components/icons/registry.ts");
const sourceExtensions = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);
const violations = [];
const files = [];
const counts = { lucide: 0, radix: 0, tabler: 0, duplicates: 0 };

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (sourceExtensions.has(extname(entry.name))) files.push(path);
  }
}

await walk(root);

for (const file of files) {
  const source = await readFile(file, "utf8");
  const displayPath = relative(process.cwd(), file);
  if (/(?:from\s*|import\s*\(|import\s*|require\()\s*["']lucide-react["']/.test(source)) {
    counts.lucide += 1;
    violations.push(`${displayPath}: imports lucide-react`);
  }
  if (/(?:from\s*|import\s*\(|import\s*|require\()\s*["']@radix-ui\/react-icons["']/.test(source)) {
    counts.radix += 1;
    violations.push(`${displayPath}: imports @radix-ui/react-icons`);
  }
  if (file !== registryPath && /(?:from\s*|import\s*\(|import\s*|require\()\s*["']@tabler\/icons-react["']/.test(source)) {
    counts.tabler += 1;
    violations.push(`${displayPath}: imports @tabler/icons-react outside the registry`);
  }
}

const registry = await readFile(registryPath, "utf8");
const entries = [...registry.matchAll(/^\s{2}(\w+):\s*(Icon\w+),?$/gm)];
const byComponent = new Map();
for (const [, name, component] of entries) {
  const previous = byComponent.get(component);
  if (previous) {
    counts.duplicates += 1;
    violations.push(`registry: ${previous} and ${name} both map to ${component}`);
  }
  else byComponent.set(component, name);
}

console.log(`Scanned ${files.length} source files; found ${violations.length} icon violation(s).`);
console.log(`Breakdown: lucide ${counts.lucide}, Radix ${counts.radix}, direct Tabler ${counts.tabler}, duplicate mappings ${counts.duplicates}.`);
if (violations.length) {
  for (const violation of violations) console.error(`- ${violation}`);
  process.exitCode = 1;
} else {
  console.log(`Validated ${entries.length} unique registry entries.`);
}
