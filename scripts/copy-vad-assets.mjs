// Copies the files the voice activity detector loads at run time into
// public/vad/, so the browser fetches them from this app and from nowhere
// else. They come from the installed packages and are not kept in git:
// run on `postinstall`, and again before `dev` and `build`.
//
//   @ricky0123/vad-web (ISC): the Silero VAD v5 model and the audio worklet
//   onnxruntime-web (MIT): the WebAssembly runtime that runs the model
//
// The Silero VAD model itself is published by Silero under the MIT licence.

import { copyFileSync, mkdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
// Each entry point named here sits in its package's dist folder, beside the
// files below. onnxruntime-web is the copy vad-web itself loads.
const vad = dirname(require.resolve("@ricky0123/vad-web"));
const ort = dirname(
  createRequire(join(vad, "index.js")).resolve("onnxruntime-web/wasm"),
);

const files = [
  [vad, "silero_vad_v5.onnx"],
  [vad, "vad.worklet.bundle.min.js"],
  [ort, "ort-wasm-simd-threaded.mjs"],
  [ort, "ort-wasm-simd-threaded.wasm"],
];

const out = join(root, "public", "vad");
mkdirSync(out, { recursive: true });
for (const [dir, name] of files) {
  const from = join(dir, name);
  const to = join(out, name);
  let fresh = false;
  try {
    const a = statSync(from);
    const b = statSync(to);
    fresh = a.size === b.size && a.mtimeMs <= b.mtimeMs;
  } catch {
    // Not copied yet.
  }
  if (!fresh) copyFileSync(from, to);
}
console.log(`Voice activity detection files are in public/vad (${files.length}).`);
