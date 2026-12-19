import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const destination = join(process.cwd(), "public", "engine");
await mkdir(destination, { recursive: true });
const base = "https://cdn.jsdelivr.net/npm/stockfish@19.0.2/bin/";
for (const file of ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"]) {
  const response = await fetch(base + file);
  if (!response.ok) throw new Error(`Could not download ${file}: HTTP ${response.status}`);
  await writeFile(join(destination, file), Buffer.from(await response.arrayBuffer()));
}
console.log("Downloaded the pinned Stockfish 19.0.2 lite single-threaded browser engine.");
