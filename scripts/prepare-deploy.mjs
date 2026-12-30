// Makes a clean copy of the app in ../deploy for the Vercel upload.
// Run: npm run deploy:pack
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(project, "..", "deploy");

// Things the site never loads.
const skip = new Set(["for-chatgpt", "for-chatgpt.zip", ".DS_Store", "Thumbs.db"]);
const filter = (src) => !skip.has(path.basename(src));

const files = [
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
  ".vercelignore",
];
const folders = ["src", "public", "scripts"];

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const file of files) {
  await cp(path.join(project, file), path.join(out, file));
}
for (const folder of folders) {
  await cp(path.join(project, folder), path.join(out, folder), { recursive: true, filter });
}

console.log(`Deploy folder ready: ${out}`);
