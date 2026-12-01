import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const pkg = JSON.parse(
  readFileSync(path.join(ROOT, "package.json"), "utf8"),
);
const version = pkg.version || "0.0.0";
const JDK = process.env.JAVA_HOME || "D:\\Android\\jdk-21";
const SDK = process.env.ANDROID_HOME || "D:\\Android\\android-sdk";
const GRADLE_HOME =
  process.env.GRADLE_USER_HOME || "D:\\Android\\gradle-home";

if (!existsSync(JDK)) {
  console.error(
    `找不到 JDK 21：${JDK}\n请把 JAVA_HOME 指向 JDK 21，或安装到该目录。`,
  );
  process.exit(1);
}
if (!existsSync(SDK)) {
  console.error(
    `找不到 Android SDK：${SDK}\n请把 ANDROID_HOME 指向 SDK，或安装到该目录。`,
  );
  process.exit(1);
}

const env = {
  ...process.env,
  JAVA_HOME: JDK,
  ANDROID_HOME: SDK,
  ANDROID_SDK_ROOT: SDK,
  GRADLE_USER_HOME: GRADLE_HOME,
};

function run(command, args, cwd = ROOT) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    cwd,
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

run(process.execPath, [path.join(ROOT, "tools", "build.mjs")]);

run(process.execPath, [
  path.join(ROOT, "node_modules", "@capacitor", "cli", "bin", "capacitor"),
  "sync",
  "android",
]);

writeFileSync(
  path.join(ROOT, "android", "local.properties"),
  `sdk.dir=${SDK.replace(/\\/g, "/")}\n`,
);

const gradlew = process.env.ComSpec
  ? [process.env.ComSpec, ["/d", "/s", "/c", "gradlew.bat assembleDebug"]]
  : ["./gradlew", ["assembleDebug"]];

run(gradlew[0], gradlew[1], path.join(ROOT, "android"));

const source = path.join(
  ROOT,
  "android",
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk",
);
if (!existsSync(source)) {
  console.error("构建结束但没有找到 app-debug.apk。");
  process.exit(1);
}

const releaseDir = path.join(ROOT, "release");
mkdirSync(releaseDir, { recursive: true });
const target = path.join(releaseDir, `zhihua-v${version}-debug.apk`);
copyFileSync(source, target);
const friendly = path.join(
  releaseDir,
  `智化小助手-v${version}-debug.apk`,
);
copyFileSync(target, friendly);
console.log(
  `\nAPK 已生成：${target}\n中文文件名副本：${friendly}\n大小：${(
    statSync(target).size /
    1024 /
    1024
  ).toFixed(1)} MB`,
);
