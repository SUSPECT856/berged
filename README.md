# ChessVision

ChessVision is a lightweight browser-based chess analysis workspace.

## Stack
- Next.js + React + TypeScript
- Browser screen-capture API (permission-based preview)
- chess.js for legal chess position handling
- Stockfish integration planned for review and training workflows

## Run locally
```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Screen preview
Use **Choose a window to share** and select a window or screen in the browser permission dialog. Sharing begins only after explicit permission and can be stopped at any time.

## Roadmap
- [x] Initial responsive workspace
- [x] Permission-based screen preview
- [ ] FEN / PGN import and position review
- [ ] Chess rules and position validation
- [ ] Stockfish analysis for study and post-game review
- [ ] Optimized image processing and accessibility improvements
