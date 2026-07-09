#!/usr/bin/env node

/**
 * Syncs the red-flag rules YAML and the stub triage-tree manifest JSON from
 * app/assets/ (source of truth) to gateway/rules/ (byte-for-byte copy), and
 * generates TypeScript string-constant modules under app/src/triage/ so the
 * Expo app (Metro cannot import .yaml, and we want a single source of truth
 * rather than duplicating the content by hand) can read the same content.
 *
 * Run with: npm run sync-rules  (from app/), or `node scripts/sync-rules.mjs`
 * from anywhere — all paths are resolved relative to this file, not cwd.
 *
 * CI (.github/workflows/rules-sync.yml) re-runs this script and then does a
 * `git diff --exit-code` against the generated files: if a human edits
 * app/assets/rules/redflags.v1.yaml (or the manifest) without re-running
 * this script, the copies in gateway/rules/ and app/src/triage/ drift out of
 * sync and CI fails.
 */

import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(appRoot, "..");

const sourceYamlPath = path.join(appRoot, "assets", "rules", "redflags.v1.yaml");
const sourceManifestPath = path.join(
  appRoot,
  "assets",
  "models",
  "triage-tree.stub-manifest.v1.json"
);

const gatewayRulesDir = path.join(repoRoot, "gateway", "rules");
const gatewayYamlPath = path.join(gatewayRulesDir, "redflags.v1.yaml");
const gatewayManifestPath = path.join(gatewayRulesDir, "triage-tree.stub-manifest.v1.json");

const triageDir = path.join(appRoot, "src", "triage");
const redflagsGeneratedPath = path.join(triageDir, "redflags.generated.ts");
const manifestGeneratedPath = path.join(triageDir, "manifest.generated.ts");

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function printSha256(label, filePath) {
  const buffer = fs.readFileSync(filePath);
  console.log(`sha256  ${sha256(buffer)}  ${path.relative(repoRoot, filePath)}`);
  return buffer;
}

function writeGeneratedModule(destPath, { sourceLabel, constName, contents }) {
  const banner = [
    "// GENERATED FILE - DO NOT EDIT BY HAND.",
    `// Source: ${sourceLabel}`,
    "// Regenerate with: npm run sync-rules (from app/)",
    "",
    "",
  ].join("\n");
  const body = `export const ${constName} = ${JSON.stringify(contents)};\n`;
  fs.writeFileSync(destPath, banner + body);
}

function main() {
  fs.mkdirSync(gatewayRulesDir, { recursive: true });
  fs.mkdirSync(triageDir, { recursive: true });

  // Byte-for-byte copies into gateway/rules/ (no text-mode transform, so
  // CRLF/LF are preserved exactly as authored in app/assets/).
  fs.copyFileSync(sourceYamlPath, gatewayYamlPath);
  fs.copyFileSync(sourceManifestPath, gatewayManifestPath);

  // Generated TS string constants for the Expo app (Metro can't import
  // .yaml, and we don't want to hand-duplicate the rules content).
  const yamlText = fs.readFileSync(sourceYamlPath, "utf8");
  const manifestText = fs.readFileSync(sourceManifestPath, "utf8");

  writeGeneratedModule(redflagsGeneratedPath, {
    sourceLabel: "app/assets/rules/redflags.v1.yaml",
    constName: "REDFLAGS_YAML",
    contents: yamlText,
  });
  writeGeneratedModule(manifestGeneratedPath, {
    sourceLabel: "app/assets/models/triage-tree.stub-manifest.v1.json",
    constName: "TRIAGE_TREE_STUB_MANIFEST_JSON",
    contents: manifestText,
  });

  console.log("Synced rules and generated TS constants:");
  printSha256("gateway redflags", gatewayYamlPath);
  printSha256("gateway manifest", gatewayManifestPath);
  printSha256("generated redflags.ts", redflagsGeneratedPath);
  printSha256("generated manifest.ts", manifestGeneratedPath);
}

main();
