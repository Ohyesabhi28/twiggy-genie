// Loads <repo>/.env (git-ignored) into process.env. Real environment variables win over the file.
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
for (const p of [resolve(here, "../../.env"), resolve(here, "../.env")]) {
  if (existsSync(p)) {
    const before = { ...process.env };
    process.loadEnvFile(p);
    for (const k of Object.keys(before)) process.env[k] = before[k]; // shell values take precedence
    break;
  }
}
