#!/usr/bin/env node
/**
 * Installs the versioned pre-push hook into .git/hooks and, when Cursor
 * owns core.hooksPath, best-effort creates a Cursor entrypoint that
 * delegates via .dispatcher → .git/hooks/pre-push.
 *
 * Never changes git config (local or global). Never edits @cursor-managed files.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const sourceHook = path.join(repoRoot, "scripts", "git-hooks", "pre-push");
const gitDir = path.join(repoRoot, ".git");
const destHook = path.join(gitDir, "hooks", "pre-push");

function runGit(args) {
  const r = spawnSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    shell: false,
  });
  return {
    status: r.status ?? 1,
    stdout: (r.stdout || "").trim(),
    stderr: (r.stderr || "").trim(),
  };
}

function chmodBestEffort(filePath) {
  try {
    fs.chmodSync(filePath, 0o755);
    return true;
  } catch {
    return false;
  }
}

function normalizePath(p) {
  return path.resolve(p.replace(/\//g, path.sep));
}

function pathsEqual(a, b) {
  const na = normalizePath(a).toLowerCase();
  const nb = normalizePath(b).toLowerCase();
  return na === nb;
}

if (!fs.existsSync(sourceHook)) {
  console.error(`[hooks:install] Missing source hook: ${sourceHook}`);
  process.exit(1);
}

if (!fs.existsSync(gitDir) || !fs.statSync(gitDir).isDirectory()) {
  console.error(`[hooks:install] Not a git repo (missing .git): ${repoRoot}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(destHook), { recursive: true });
fs.copyFileSync(sourceHook, destHook);
const chmodOk = chmodBestEffort(destHook);
console.log(`[hooks:install] Installed ${destHook}${chmodOk ? " (+x)" : " (chmod skipped)"}`);

const hooksPathResult = runGit(["config", "--get", "core.hooksPath"]);
const hooksPath =
  hooksPathResult.status === 0 && hooksPathResult.stdout
    ? hooksPathResult.stdout
    : "";

let cursorEntrypoint = "no";
let cursorEntrypointPath = "";

if (!hooksPath) {
  console.log("[hooks:install] core.hooksPath unset — git will use .git/hooks/pre-push.");
} else {
  const resolvedHooksPath = path.isAbsolute(hooksPath)
    ? hooksPath
    : path.resolve(repoRoot, hooksPath);
  console.log(`[hooks:install] core.hooksPath → ${resolvedHooksPath}`);

  const originalMarker = path.join(resolvedHooksPath, ".cursor-original-hooks-path");
  const dispatcher = path.join(resolvedHooksPath, ".dispatcher");
  const defaultHooks = path.join(gitDir, "hooks");

  if (
    fs.existsSync(dispatcher) &&
    fs.existsSync(originalMarker)
  ) {
    const originalRaw = fs.readFileSync(originalMarker, "utf8").trim();
    if (pathsEqual(originalRaw, defaultHooks)) {
      cursorEntrypointPath = path.join(resolvedHooksPath, "pre-push");
      fs.copyFileSync(dispatcher, cursorEntrypointPath);
      chmodBestEffort(cursorEntrypointPath);
      cursorEntrypoint = "yes";
      console.log(
        `[hooks:install] Cursor entrypoint created (copy of .dispatcher): ${cursorEntrypointPath}`,
      );
      console.log(
        "[hooks:install] Best-effort only: if Cursor regenerates agent-hooks, re-run npm run hooks:install.",
      );
    } else {
      console.log(
        `[hooks:install] Cursor original hooks path is not .git/hooks (${originalRaw}); skipped entrypoint.`,
      );
    }
  } else {
    console.log(
      "[hooks:install] hooksPath is set but Cursor dispatcher/original marker not found; left as-is.",
    );
  }
}

console.log("");
console.log("[hooks:install] Summary");
console.log(`  repo hook:           ${destHook}`);
console.log(`  Cursor entrypoint:   ${cursorEntrypoint}${cursorEntrypointPath ? ` (${cursorEntrypointPath})` : ""}`);
console.log("  manual backup:       npm run verify:push");
console.log("  note:                did not change git config");
