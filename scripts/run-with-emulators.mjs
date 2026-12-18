import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);

function resolveEnvWithJava() {
  const env = { ...process.env };
  const probe = spawnSync("java", ["-version"], {
    env,
    stdio: "ignore",
    shell: false
  });
  if (probe.status === 0) {
    return env;
  }

  const portableJavaBin = path.join(
    os.homedir(),
    ".jdks",
    "temurin-21-jre",
    "bin"
  );
  const portableJavaExe = path.join(
    portableJavaBin,
    process.platform === "win32" ? "java.exe" : "java"
  );

  if (fs.existsSync(portableJavaExe)) {
    const pathKey =
      Object.keys(env).find((key) => key.toLowerCase() === "path") ?? "PATH";
    env[pathKey] = `${portableJavaBin}${path.delimiter}${env[pathKey] ?? ""}`;
    env.JAVA_HOME = path.dirname(portableJavaBin);
  }

  return env;
}

function resolveFirebaseBin() {
  const pkgJsonPath = require.resolve("firebase-tools/package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
  const binRel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.firebase;
  if (!binRel) {
    throw new Error("Could not resolve firebase binary from firebase-tools/package.json");
  }
  return path.resolve(path.dirname(pkgJsonPath), binRel);
}

const args = process.argv.slice(2);
const isStart = args.includes("--start");
const execIndex = args.indexOf("--exec");
const execCommand = execIndex >= 0 ? args[execIndex + 1] : undefined;

if (!isStart && !execCommand) {
  console.error(
    'Usage: node scripts/run-with-emulators.mjs --start | --exec "<command>"'
  );
  process.exit(1);
}

const env = resolveEnvWithJava();
const firebaseBin = resolveFirebaseBin();

const firebaseArgs = isStart
  ? ["emulators:start", "--only", "auth,firestore,storage", "--project", "demo-artforge-ai"]
  : [
      "emulators:exec",
      "--only",
      "auth,firestore,storage",
      "--project",
      "demo-artforge-ai",
      execCommand
    ];

const child = spawn(process.execPath, [firebaseBin, ...firebaseArgs], {
  env,
  stdio: "inherit",
  shell: false
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
