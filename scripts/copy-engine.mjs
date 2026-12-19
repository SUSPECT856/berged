import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const tasks = [
  ["node_modules/stockfish/bin/stockfish-19-lite-single.js", "public/engine/stockfish-19-lite-single.js"],
  ["node_modules/stockfish/bin/stockfish-19-lite-single.wasm", "public/engine/stockfish-19-lite-single.wasm"],
  ["node_modules/@scoriiu/fenshot/model/chess-tiles-v2.onnx", "public/models/chess-tiles-v2.onnx"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs", "public/ort/ort-wasm-simd-threaded.mjs"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "public/ort/ort-wasm-simd-threaded.wasm"]
];

for (const [, target] of tasks) {
  await mkdir(join(root, target, ".."), { recursive: true });
}
for (const [source, target] of tasks) {
  await copyFile(join(root, source), join(root, target));
}
console.log("ChessVision engine and board-recognition assets are ready.");
