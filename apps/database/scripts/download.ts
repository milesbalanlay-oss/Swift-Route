import { createWriteStream, existsSync, chmodSync, unlinkSync } from "fs";
import { join } from "path";
import { pipeline } from "stream/promises";
import { createGunzip } from "zlib";

const POCKETBASE_VERSION =
  process.env.POCKETBASE_VERSION ?? "0.25.2";

const BINARY_DIR = join(__dirname, "..");
const BINARY_NAME =
  process.platform === "win32" ? "pocketbase.exe" : "pocketbase";
const BINARY_PATH = join(BINARY_DIR, BINARY_NAME);

function resolveSlug(): string {
  const platform = process.platform;
  const arch = process.arch;

  if (platform === "darwin" && arch === "arm64") return "darwin_arm64";
  if (platform === "darwin" && arch === "x64") return "darwin_amd64";
  if (platform === "linux" && arch === "x64") return "linux_amd64";
  if (platform === "linux" && arch === "arm64") return "linux_arm64";
  if (platform === "win32" && arch === "x64") return "windows_amd64";

  throw new Error(
    `Unsupported platform/arch: ${platform}/${arch}. ` +
      "Supported combinations: darwin/arm64, darwin/x64, linux/x64, linux/arm64, win32/x64"
  );
}

async function downloadBinary(): Promise<void> {
  if (existsSync(BINARY_PATH)) {
    console.log(`PocketBase binary already exists at ${BINARY_PATH} — skipping download.`);
    return;
  }

  const slug = resolveSlug();
  const fileName = `pocketbase_${POCKETBASE_VERSION}_${slug}.zip`;
  const url = `https://github.com/pocketbase/pocketbase/releases/download/v${POCKETBASE_VERSION}/${fileName}`;

  console.log(`Detected platform: ${process.platform}/${process.arch} → ${slug}`);
  console.log(`Downloading PocketBase v${POCKETBASE_VERSION} from:\n  ${url}`);

  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download PocketBase: HTTP ${response.status} ${response.statusText}`);
  }

  const zipPath = join(BINARY_DIR, fileName);

  // Write zip to disk
  const fileStream = createWriteStream(zipPath);
  // @ts-ignore — ReadableStream to Node stream
  const nodeStream = require("stream").Readable.fromWeb(response.body);
  await pipeline(nodeStream, fileStream);

  console.log("Extracting zip...");
  await extractBinary(zipPath);

  unlinkSync(zipPath);

  if (process.platform !== "win32") {
    chmodSync(BINARY_PATH, 0o755);
  }

  console.log(`PocketBase binary ready at: ${BINARY_PATH}`);
}

async function extractBinary(zipPath: string): Promise<void> {
  // Use Node's built-in unzip via child_process for simplicity
  const { execSync } = require("child_process");

  if (process.platform === "win32") {
    execSync(
      `powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${BINARY_DIR}' -Force"`,
      { stdio: "inherit" }
    );
  } else {
    execSync(`unzip -o "${zipPath}" -d "${BINARY_DIR}"`, { stdio: "inherit" });
  }
}

downloadBinary().catch((err) => {
  console.error("Download failed:", err.message);
  process.exit(1);
});

export { downloadBinary, BINARY_PATH, BINARY_NAME };
