import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";

const rootDir = resolve(import.meta.dir, "..");
const packageJsonPath = resolve(rootDir, "package.json");
const manifestPath = resolve(rootDir, "gui/plugin.toml");
const schemaPath = resolve(
  rootDir,
  "node_modules/@opencode/plugin/gui-experimental/plugin.schema.json"
);

function fail(message: string): never {
  console.error(`[validate-manifest] FAIL: ${message}`);
  process.exit(1);
}

if (!existsSync(packageJsonPath)) {
  fail("Missing package.json");
}
if (!existsSync(manifestPath)) {
  fail("Missing gui/plugin.toml");
}
if (!existsSync(schemaPath)) {
  fail("Missing @opencode/plugin plugin.schema.json (run `bun install` first)");
}

const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8"));
const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
const manifestRaw = readFileSync(manifestPath, "utf8");
const manifest = Bun.TOML.parse(manifestRaw) as Record<string, unknown>;

// 1. Verify package.json exports "./gui-experimental"
const guiExport = pkg?.exports?.["./gui-experimental"];
if (guiExport !== "./gui/plugin.toml") {
  fail(`package.json exports["./gui-experimental"] must be "./gui/plugin.toml", got ${JSON.stringify(guiExport)}`);
}

// 2. Verify required fields from plugin.schema.json
const required: string[] = schema.required || [];
for (const key of required) {
  if (!(key in manifest) || manifest[key] === undefined || manifest[key] === null) {
    fail(`Missing required field "${key}" in gui/plugin.toml`);
  }
}

// 3. Disallow unknown top-level keys (schema.additionalProperties === false)
const allowedKeys = new Set(Object.keys(schema.properties || {}));
for (const key of Object.keys(manifest)) {
  if (!allowedKeys.has(key)) {
    fail(`Unknown field "${key}" in gui/plugin.toml (not allowed by plugin.schema.json)`);
  }
}

// 4. Validate string patterns from schema
for (const [key, propSchema] of Object.entries<any>(schema.properties || {})) {
  if (!(key in manifest)) continue;
  const val = manifest[key];
  if (propSchema.type === "string") {
    if (typeof val !== "string") {
      fail(`Field "${key}" must be a string`);
    }
    if (propSchema.pattern) {
      const re = new RegExp(propSchema.pattern);
      if (!re.test(val)) {
        fail(`Field "${key}" value "${val}" does not match pattern ${propSchema.pattern}`);
      }
    }
  }
}

// 5. Verify zero privileged capabilities
if (Array.isArray(manifest.capabilities) && manifest.capabilities.length > 0) {
  fail(`Expected zero privileged capabilities, found: ${manifest.capabilities.join(", ")}`);
}

// 6. Validate stores array items against schema
if (Array.isArray(manifest.stores)) {
  const storeProps = new Set(Object.keys(schema.properties.stores.items.properties));
  const storeScopes = new Set(schema.properties.stores.items.properties.scope.enum);
  for (const store of manifest.stores as Record<string, unknown>[]) {
    if (typeof store.name !== "string" || store.name.length === 0) {
      fail("Every [[stores]] entry must have a non-empty string name");
    }
    for (const key of Object.keys(store)) {
      if (!storeProps.has(key)) {
        fail(`Unknown key "${key}" in [[stores]] entry`);
      }
    }
    if (store.scope !== undefined && !storeScopes.has(store.scope)) {
      fail(`Invalid store scope "${String(store.scope)}"`);
    }
  }
}

// 7. Validate settings_search entries against schema
if (Array.isArray(manifest.settings_search)) {
  const searchProps = new Set(Object.keys(schema.properties.settings_search.items.properties));
  const searchReq: string[] = schema.properties.settings_search.items.required || [];
  for (const entry of manifest.settings_search as Record<string, unknown>[]) {
    for (const reqKey of searchReq) {
      if (typeof entry[reqKey] !== "string" || (entry[reqKey] as string).length === 0) {
        fail(`[[settings_search]] entry missing required string "${reqKey}"`);
      }
    }
    for (const key of Object.keys(entry)) {
      if (!searchProps.has(key)) {
        fail(`Unknown key "${key}" in [[settings_search]] entry`);
      }
    }
  }
}

// 8. Verify entry file exists
const entryRel = typeof manifest.entry === "string" ? manifest.entry : "init.js";
const entryAbs = resolve(dirname(manifestPath), entryRel);
if (!existsSync(entryAbs)) {
  fail(`Entry file "${entryRel}" does not exist at ${entryAbs}`);
}

// 9. Verify locale files exist
for (const localeFile of ["en.json", "zht.json", "zh.json"]) {
  const localeAbs = resolve(rootDir, "gui/locales", localeFile);
  if (!existsSync(localeAbs)) {
    fail(`Missing locale catalog gui/locales/${localeFile}`);
  }
}

console.log(
  `[validate-manifest] OK: ${manifest.id}@${manifest.version} (contract ${manifest.contract}, schema ${schema.title})`
);
