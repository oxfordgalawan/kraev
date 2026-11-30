import { createWriteStream, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const HF = "https://huggingface.co/rhasspy/piper-voices/resolve/main";

/** Default voices — extend to match src/lib/voice/piperVoices.ts */
const MODEL_IDS = process.env.PIPER_MODELS?.split(",").filter(Boolean) ?? [
  "en_US-hfc_female-medium",
  "en_US-hfc_male-medium",
];

function voicePath(modelId) {
  const [locale, name, quality] = modelId.split("-");
  return [locale.split("_")[0], locale, name, quality];
}

async function downloadFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const body = res.body;
  if (!body) throw new Error(`Empty body for ${url}`);
  const part = `${dest}.part`;
  await pipeline(Readable.fromWeb(body), createWriteStream(part));
  renameSync(part, dest);
}

for (const modelId of MODEL_IDS) {
  const relDir = join("piper", "models", ...voicePath(modelId));
  const destDir = join(root, "public", relDir);
  mkdirSync(destDir, { recursive: true });
  const hfPath = voicePath(modelId).join("/");

  for (const ext of [".onnx.json", ".onnx"]) {
    const name = `${modelId}${ext}`;
    const dest = join(destDir, name);
    if (existsSync(dest)) {
      console.log(`Already present: ${relDir}/${name}`);
      continue;
    }
    const url = `${HF}/${hfPath}/${name}`;
    console.log(`Downloading ${name}…`);
    await downloadFile(url, dest);
    console.log(`Saved public/${relDir.replaceAll("\\", "/")}/${name}`);
  }
}