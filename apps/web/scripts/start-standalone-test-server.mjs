import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(scriptDir, "..");
const standaloneRoot = path.join(webRoot, ".next", "standalone", "apps", "web");
const serverPath = path.join(standaloneRoot, "server.js");
const sourceStatic = path.join(webRoot, ".next", "static");
const sourcePublic = path.join(webRoot, "public");
const targetStatic = path.join(standaloneRoot, ".next", "static");
const targetPublic = path.join(standaloneRoot, "public");

if (!existsSync(serverPath)) {
  throw new Error(
    "Missing .next/standalone production output. Run pnpm --dir apps/web build first.",
  );
}
if (!existsSync(sourceStatic) || !existsSync(sourcePublic)) {
  throw new Error("Missing production static/public assets for standalone server.");
}

mkdirSync(path.dirname(targetStatic), { recursive: true });
rmSync(targetStatic, { recursive: true, force: true });
rmSync(targetPublic, { recursive: true, force: true });
cpSync(sourceStatic, targetStatic, { recursive: true });
cpSync(sourcePublic, targetPublic, { recursive: true });

process.env.HOSTNAME = "127.0.0.1";
process.env.PORT ??= "3100";
process.chdir(standaloneRoot);

await import(pathToFileURL(serverPath).href);
