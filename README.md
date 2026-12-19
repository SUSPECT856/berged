# ChessVision

A browser-based chess analysis workspace. Screen preview is permission-based and remains in the browser. Stockfish analysis runs locally in a single-threaded Web Worker.

## Stack
- Next.js 15, React 19, TypeScript
- chess.js for FEN validation and move notation
- Stockfish.js 19 lite single-threaded WebAssembly engine
- Browser Screen Capture API

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Engine assets
The prebuild script copies the unmodified Stockfish 19 lite single-threaded JS and WASM files from the npm package into `public/engine`. The engine runs in the browser worker and does not consume server CPU. Stockfish.js is GPL-3.0; see https://github.com/nmrugg/stockfish.js for source and license details.

## Current features
- Permission-based screen/window preview
- FEN position input and validation
- Local Stockfish analysis with adjustable search depth
- Best move, evaluation and principal variation display

## Roadmap
- [ ] Board region selection and calibration
- [ ] Automatic board and piece recognition from captured frames
- [ ] Position change detection with low-frequency sampling
- [ ] PGN import and game review
