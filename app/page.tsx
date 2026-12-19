"use client";
import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";

type Line = { depth: number; score: string; pv: string };

export default function Home() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const fenRef = useRef("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  const [fen, setFen] = useState(fenRef.current);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");
  const [ready, setReady] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [depth, setDepth] = useState(12);
  const [bestMove, setBestMove] = useState("—");
  const [score, setScore] = useState("—");
  const [lines, setLines] = useState<Line[]>([]);
  const [engineError, setEngineError] = useState("");

  useEffect(() => {
    const worker = new Worker("/engine/stockfish-19-lite-single.js");
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<string>) => {
      const msg = String(event.data ?? "");
      if (msg === "uciok") worker.postMessage("isready");
      if (msg === "readyok") setReady(true);
      if (msg.startsWith("info ")) {
        const d = msg.match(/\bdepth (\d+)/);
        const cp = msg.match(/\bscore cp (-?\d+)/);
        const mate = msg.match(/\bscore mate (-?\d+)/);
        const pv = msg.match(/\bpv (.+)$/);
        if (d && (cp || mate) && pv) {
          const value = cp ? (Number(cp[1]) / 100).toFixed(2) : `M${mate?.[1]}`;
          setScore(value);
          setLines(old => [{ depth: Number(d[1]), score: value, pv: pv[1] }, ...old.filter(x => x.depth !== Number(d[1]))].slice(0, 4));
        }
      }
      if (msg.startsWith("bestmove ")) {
        const uci = msg.split(" ")[1];
        try {
          const game = new Chess(fenRef.current);
          const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
          setBestMove(move ? `${move.san} · ${uci.slice(0, 2)} → ${uci.slice(2, 4)}` : uci);
        } catch { setBestMove(uci); }
        setThinking(false);
      }
    };
    worker.onerror = () => setEngineError("Motor yüklenemedi. Sayfayı yenileyip tekrar dene.");
    worker.postMessage("uci");
    return () => { worker.postMessage("quit"); worker.terminate(); workerRef.current = null; };
  }, []);

  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);

  async function startShare() {
    setShareError("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5, max: 8 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setSharing(true);
      stream.getVideoTracks()[0]?.addEventListener("ended", stopShare, { once: true });
    } catch (err) {
      setShareError(err instanceof Error && err.name === "NotAllowedError" ? "Ekran paylaşımına izin verilmedi veya seçim iptal edildi." : "Ekran paylaşımı başlatılamadı. Chrome veya Edge ile tekrar dene.");
    }
  }

  function stopShare() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setSharing(false);
  }

  function analyze() {
    setEngineError(""); setBestMove("—"); setScore("—"); setLines([]);
    try {
      const game = new Chess(fen.trim());
      if (game.isGameOver()) { setEngineError("Bu pozisyon sona ermiş. Başka bir pozisyon yükle."); return; }
      if (!ready || !workerRef.current) { setEngineError("Satranç motoru hâlâ hazırlanıyor."); return; }
      fenRef.current = game.fen();
      setThinking(true);
      workerRef.current.postMessage("stop");
      workerRef.current.postMessage(`position fen ${game.fen()}`);
      workerRef.current.postMessage(`go depth ${depth}`);
    } catch { setEngineError("FEN geçersiz. Pozisyon gösterimini kontrol et."); }
  }

  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">C</span><span>chess<span className="brand-light">vision</span></span></a><div className="top-meta"><span className="status-dot"/> ANALYSIS WORKSPACE <span className="version">BETA</span></div></header>
    <section className="intro"><div className="eyebrow"><span/> CHESS ANALYSIS WORKSPACE</div><h1>See the position.<br/><em>Understand the game.</em></h1><p className="lede">Share a window for a local preview and analyze positions with Stockfish running in your browser.</p></section>
    <section className="workspace">
      <div className="panel"><div className="panel-head"><div><span className="step">01</span><h2>Screen preview</h2></div><span className={sharing ? "live-pill active" : "live-pill"}><i/>{sharing ? "SHARING" : "NOT CONNECTED"}</span></div>
        <div className="preview-wrap"><video ref={videoRef} className={sharing ? "preview-video visible" : "preview-video"} autoPlay muted playsInline/>{!sharing && <div className="empty-preview"><div className="screen-icon"><span/><span/><span/></div><strong>No screen selected</strong><p>Choose the Chess.com window in the browser dialog.</p></div>}</div>
        <div className="capture-actions"><button className="primary-button" onClick={sharing ? stopShare : startShare}>{sharing ? "Stop sharing" : "Choose a window to share"} <span>↗</span></button><p className="privacy-note">◈ Preview remains in this browser tab. You control screen sharing.</p>{shareError && <p className="error-message">{shareError}</p>}</div>
      </div>
      <aside className="panel"><div className="panel-head"><div><span className="step">02</span><h2>Position analysis</h2></div><span className="muted-label">{ready ? "ENGINE READY" : "LOADING ENGINE"}</span></div>
        <div className="analysis-body"><label htmlFor="fen">FEN POSITION</label><textarea id="fen" value={fen} onChange={e => { setFen(e.target.value); fenRef.current = e.target.value; }} spellCheck={false}/>
          <div className="depth-row"><label htmlFor="depth">SEARCH DEPTH</label><span>{depth}</span></div><input id="depth" type="range" min="8" max="20" value={depth} onChange={e => setDepth(Number(e.target.value))}/>
          <button className="primary-button analyze-button" onClick={analyze} disabled={!ready || thinking}>{thinking ? "Analyzing…" : "Analyze position"} <span>→</span></button>
          {engineError && <p className="error-message">{engineError}</p>}
          <div className="result-block"><div className="result-label">BEST MOVE</div><strong>{thinking && bestMove === "—" ? "Calculating…" : bestMove}</strong><div className="score-line"><span>Evaluation</span><b>{score}</b></div></div>
          {lines.length > 0 && <div className="lines"><div className="result-label">ENGINE LINES</div>{lines.map(line => <div className="line-item" key={line.depth}><span>D{line.depth}</span><b>{line.score}</b><small>{line.pv}</small></div>)}</div>}
        </div>
        <div className="engine-row"><span className={ready ? "engine-indicator ready" : "engine-indicator"}/><div><strong>Stockfish 19 · Lite</strong><small>{ready ? "Running locally in a Web Worker" : "Preparing engine…"}</small></div><span className="engine-tag">WASM</span></div>
      </aside>
    </section>
    <div className="notice"><strong>Current stage:</strong> screen preview and Stockfish analysis are active. Automatic board and piece recognition from the shared image is the next stage; positions currently use FEN notation.</div>
    <footer><span>CHESSVISION <b>© 2026</b></span><span>Screen capture is permission-based. Analysis runs locally in your browser.</span></footer>
  </main>;
}
