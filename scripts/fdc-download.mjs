#!/usr/bin/env node
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { spawn } from "node:child_process";

const args = process.argv.slice(2);

const getArg = (flag, shortFlag) => {
  const index = args.indexOf(flag);
  if (index !== -1 && args[index + 1]) return args[index + 1];
  if (shortFlag) {
    const shortIndex = args.indexOf(shortFlag);
    if (shortIndex !== -1 && args[shortIndex + 1]) return args[shortIndex + 1];
  }
  return null;
};

const hasFlag = (flag, shortFlag) =>
  args.includes(flag) || (shortFlag ? args.includes(shortFlag) : false);

const showHelp = () => {
  const message = `
Usage:
  node scripts/fdc-download.mjs --url <zip_url> [--out data/fdc] [--force]

Options:
  --url, -u    Direct download URL for the Foundation Foods CSV zip
  --out, -o    Output directory (default: data/fdc)
  --force, -f  Re-download and re-extract even if files exist

Example:
  node scripts/fdc-download.mjs --url "https://fdc.nal.usda.gov/fdc-datasets/<file>.zip"
`;
  console.log(message.trim());
};

if (hasFlag("--help", "-h")) {
  showHelp();
  process.exit(0);
}

const url = getArg("--url", "-u") || process.env.FDC_FOUNDATION_URL;
if (!url) {
  console.error("Missing --url (or FDC_FOUNDATION_URL).");
  showHelp();
  process.exit(1);
}

const outDir = path.resolve(getArg("--out", "-o") || "data/fdc");
const force = hasFlag("--force", "-f");

const urlPath = (() => {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
})();
const fileName = path.basename(urlPath || "foundation-foods.zip");
const zipPath = path.join(outDir, fileName);
const extractDir = path.join(outDir, fileName.replace(/\.zip$/i, ""));

const ensureDir = async (dir) => {
  await fsp.mkdir(dir, { recursive: true });
};

const downloadFile = async () => {
  if (!force && fs.existsSync(zipPath)) {
    console.log(`Zip already exists: ${zipPath}`);
    return;
  }

  console.log(`Downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`Download failed (${response.status}) ${response.statusText}`);
  }

  await ensureDir(outDir);
  const stream = Readable.fromWeb(response.body);
  await pipeline(stream, fs.createWriteStream(zipPath));
  console.log(`Saved ${zipPath}`);
};

const unzipFile = async () => {
  if (!force && fs.existsSync(extractDir)) {
    console.log(`Extracted data already exists: ${extractDir}`);
    return;
  }

  await ensureDir(extractDir);
  console.log(`Extracting to ${extractDir}`);

  await new Promise((resolve, reject) => {
    const child = spawn("unzip", ["-o", zipPath, "-d", extractDir], {
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`unzip failed with exit code ${code}`));
    });
  });
};

const run = async () => {
  try {
    await downloadFile();
    await unzipFile();
    console.log("Done.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
};

run();
