import { spawn } from "child_process";
import { existsSync } from "fs";
import { join } from "path";

const BINARY_DIR = join(__dirname, "..");
const BINARY_NAME =
  process.platform === "win32" ? "pocketbase.exe" : "pocketbase";
const BINARY_PATH = join(BINARY_DIR, BINARY_NAME);

const PB_HOST = process.env.PB_HOST ?? "127.0.0.1";
const PB_PORT = process.env.PB_PORT ?? "8090";

async function start(): Promise<void> {
  if (!existsSync(BINARY_PATH)) {
    console.log("PocketBase binary not found — downloading...");
    const { downloadBinary } = await import("./download");
    await downloadBinary();
  }

  console.log(`Starting PocketBase on ${PB_HOST}:${PB_PORT}...`);

  const pb = spawn(
    BINARY_PATH,
    ["serve", `--http=${PB_HOST}:${PB_PORT}`],
    { cwd: BINARY_DIR, stdio: "inherit" }
  );

  const forward = (signal: NodeJS.Signals) => {
    pb.kill(signal);
  };

  process.on("SIGINT", forward);
  process.on("SIGTERM", forward);

  pb.on("exit", (code, signal) => {
    process.off("SIGINT", forward);
    process.off("SIGTERM", forward);
    process.exit(code ?? (signal ? 1 : 0));
  });
}

start().catch((err) => {
  console.error("Failed to start PocketBase:", err.message);
  process.exit(1);
});
