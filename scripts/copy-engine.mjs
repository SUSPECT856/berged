import { mkdir, copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
const require = createRequire(import.meta.url);
const packageRoot = dirname(require.resolve("stockfish"));
const destination = join(process.cwd(), "public", "engine");
await mkdir(destination, { recursive: true });
for (const file of ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"]) {
  await copyFile(join(packageRoot, "bin", file), join(destination, file));
}
console.log("Stockfish 19 lite single-threaded engine copied.");
