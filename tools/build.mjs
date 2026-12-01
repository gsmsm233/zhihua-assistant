import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const root = process.cwd();
const tmp = path.join(root, ".build-tmp");
mkdirSync(tmp, { recursive: true });

const env = { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp };
const mode = process.argv[2] || "build";

function run(bin, args) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: root,
    env,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function cacheBustAssets() {
  const dist = path.join(root, "dist");
  const assetsDir = path.join(dist, "assets");
  if (!existsSync(assetsDir)) return;
  const tag =
    process.env.BUILD_CACHE_TAG ||
    `${Date.now().toString(36)}-${process.pid.toString(36)}`;
  const names = readdirSync(assetsDir).filter((name) =>
    /\.(?:js|css|json)$/.test(name),
  );
  const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let changed = 0;

  const htmlFiles = readdirSync(dist).filter((name) => name.endsWith(".html"));
  for (const file of htmlFiles) {
    const filePath = path.join(dist, file);
    let text = readFileSync(filePath, "utf8");
    for (const name of names) {
      const pattern = new RegExp(
        `((?:\\.\\/)?\\/assets\\/${escaped(name)})(?!\\?)`,
        "g",
      );
      const next = text.replace(pattern, `$1?v=${tag}`);
      if (next !== text) {
        text = next;
        changed += 1;
      }
    }
    writeFileSync(filePath, text);
  }

  for (const file of readdirSync(assetsDir)) {
    if (!file.endsWith(".js")) continue;
    const filePath = path.join(assetsDir, file);
    let text = readFileSync(filePath, "utf8");
    for (const name of names) {
      const pattern = new RegExp(
        `(["'\\\`])((?:\\.\\/|\\/assets\\/)${escaped(name)})(?!\\?)\\1`,
        "g",
      );
      const next = text.replace(pattern, `$1$2?v=${tag}$1`);
      if (next !== text) {
        text = next;
        changed += 1;
      }
    }
    writeFileSync(filePath, text);
  }

  if (changed) console.log(`Cache-busted ${changed} asset reference(s): ${tag}`);
}

if (mode === "dev") {
  run(path.join(root, "node_modules", "vite", "bin", "vite.js"), []);
} else {
  run(path.join(root, "node_modules", "typescript", "bin", "tsc"), ["--noEmit"]);
  run(path.join(root, "node_modules", "vite", "bin", "vite.js"), ["build"]);

  const customPatch = path.join(root, "patches", "apply-custom.py");
  if (existsSync(customPatch) && process.env.SKIP_CUSTOM_PATCH !== "1") {
    const python = process.platform === "win32" ? "python" : "python3";
    const result = spawnSync(
      python,
      [customPatch, "--dist", path.join(root, "dist")],
      { cwd: root, env, stdio: "inherit", windowsHide: true },
    );
    if (result.error) {
      console.warn("自定义前端补丁未执行：", result.error.message);
    } else if (result.status !== 0) {
      console.warn("自定义前端补丁执行失败，请检查 patches/apply-custom.py 的输出。");
    }
  }
  cacheBustAssets();
}
