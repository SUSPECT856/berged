"use client";

import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";

type Turn = "w" | "b";
type Line = { depth: number; score: string; pv: string };
type MoveSuggestion = {
  from: string;
  to: string;
  san: string;
  instruction: string;
  piece: string;
};
type BoardScanResult = {
  placement: string;
  meanConfidence: number;
  minConfidence: number;
  reliable: boolean;
};
type BoardRecognizer = {
  warmUp: () => void;
  recognize: (source: ImageBitmap) => Promise<BoardScanResult | null>;
};
type FenshotModule = {
  createRecognizer: (options: { modelUrl: string; wasmPaths: string }) => BoardRecognizer;
  resolveOrientation: (placement: string) => { placement: string };
  placementToFen: (placement: string, turn: Turn) => string;
};

const PIECE_NAMES: Record<string, string> = {
  p: "piyonu",
  n: "atı",
  b: "fili",
  r: "kaleyi",
  q: "veziri",
  k: "şahı",
};
const PIECE_GLYPHS: Record<string, string> = {
  P: "♙", N: "♘", B: "♗", R: "♖", Q: "♕", K: "♔",
  p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚",
};

function placementToSquares(placement: string) {
  const ranks = placement.split("/");
  const squares: Array<{ piece: string; file: number; rank: number }> = [];
  ranks.forEach((row, rowIndex) => {
    let file = 0;
    for (const char of row) {
      if (/^[1-8]$/.test(char)) {
        file += Number(char);
      } else {
        squares.push({ piece: char, file, rank: 7 - rowIndex });
        file += 1;
      }
    }
  });
  return squares;
}

export default function Home() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const recognizerRef = useRef<BoardRecognizer | null>(null);
  const fenshotModuleRef = useRef<FenshotModule | null>(null);
  const scanBusyRef = useRef(false);
  const scanFrameRef = useRef<() => Promise<void>>(async () => undefined);
  const currentFenRef = useRef("");
  const pendingAnalysisFenRef = useRef("");
  const lastPlacementRef = useRef("");
  const candidatePlacementRef = useRef("");
  const candidateCountRef = useRef(0);
  const turnRef = useRef<Turn>("w");
  const autoAnalyzeRef = useRef(true);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");
  const [ready, setReady] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [depth, setDepth] = useState(13);
  const [turn, setTurn] = useState<Turn>("w");
  const [autoScan, setAutoScan] = useState(true);
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [scanStatus, setScanStatus] = useState("Henüz tahta taranmadı");
  const [scanConfidence, setScanConfidence] = useState<number | null>(null);
  const [fen, setFen] = useState("");
  const [bestMove, setBestMove] = useState<MoveSuggestion | null>(null);
  const [score, setScore] = useState("—");
  const [lines, setLines] = useState<Line[]>([]);
  const [engineError, setEngineError] = useState("");
  const [scanError, setScanError] = useState("");
  const [lastScanAt, setLastScanAt] = useState("");

  useEffect(() => {
    const worker = new Worker("/engine/stockfish-19-lite-single.js");
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<string>) => {
      const msg = String(event.data ?? "");
      if (msg === "uciok") {
        worker.postMessage("setoption name Threads value 1");
        worker.postMessage("setoption name Hash value 32");
        worker.postMessage("isready");
      }
      if (msg === "readyok") setReady(true);
      if (msg.startsWith("info ")) {
        const d = msg.match(/\bdepth (\d+)/);
        const cp = msg.match(/\bscore cp (-?\d+)/);
        const mate = msg.match(/\bscore mate (-?\d+)/);
        const pv = msg.match(/\bpv (.+)$/);
        if (d && (cp || mate) && pv) {
          const value = cp ? (Number(cp[1]) / 100).toFixed(2) : `M${mate?.[1]}`;
          setScore(value);
          setLines(old => [
            { depth: Number(d[1]), score: value, pv: pv[1] },
            ...old.filter(x => x.depth !== Number(d[1]))
          ].slice(0, 3));
        }
      }
      if (msg.startsWith("bestmove ")) {
        const uci = msg.split(" ")[1];
        setThinking(false);
        if (!uci || uci === "0000" || uci === "(none)" || !currentFenRef.current) return;
        try {
          const game = new Chess(currentFenRef.current);
          const from = uci.slice(0, 2);
          const to = uci.slice(2, 4);
          const movingPiece = game.get(from as never);
          if (!movingPiece) throw new Error("Hamle başlangıç karesinde taş bulunamadı");
          const move = game.move({ from, to, promotion: uci[4] || "q" });
          if (!move) return;
          const pieceName = PIECE_NAMES[movingPiece.type] ?? "taşı";
          const source = from;
          const destination = to;
          setBestMove({
            from,
            to,
            san: move.san,
            piece: pieceName,
            instruction: `${pieceName.charAt(0).toLocaleUpperCase("tr-TR")}${pieceName.slice(1)} ${source} karesinden ${destination} karesine taşı.`
          });
        } catch {
          setEngineError("Hamle sonucu okunamadı. Pozisyonu yeniden tarayabilirsin.");
        }
      }
    };
    worker.onerror = () => setEngineError("Satranç motoru yüklenemedi. Sayfayı yenileyip tekrar dene.");
    worker.postMessage("uci");
    return () => {
      worker.postMessage("quit");
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !pendingAnalysisFenRef.current) return;
    const queuedFen = pendingAnalysisFenRef.current;
    pendingAnalysisFenRef.current = "";
    runAnalysis(queuedFen);
  }, [ready]);

  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);

  function runAnalysis(positionFen: string) {
    setEngineError("");
    setBestMove(null);
    setScore("—");
    setLines([]);
    if (!ready || !workerRef.current) {
      pendingAnalysisFenRef.current = positionFen;
      setEngineError("Satranç motoru hazırlanıyor. Hazır olduğunda analiz otomatik başlayacak.");
      return;
    }
    try {
      const game = new Chess(positionFen);
      if (game.isGameOver()) {
        setEngineError("Bu pozisyonda oyun sona ermiş görünüyor.");
        return;
      }
      currentFenRef.current = game.fen();
      setThinking(true);
      workerRef.current.postMessage("stop");
      workerRef.current.postMessage(`position fen ${game.fen()}`);
      workerRef.current.postMessage(`go movetime ${Math.max(900, depth * 105)}`);
    } catch {
      setEngineError("Pozisyon geçersiz. Tahta yeniden taranmalı.");
      setThinking(false);
    }
  }

  function applyDetectedPosition(placement: string, nextTurn: Turn, shouldAnalyze: boolean) {
    try {
      const module = fenshotModuleRef.current;
      if (!module) throw new Error("Tanıma modülü hazır değil");
      const nextFen = module.placementToFen(placement, nextTurn);
      const game = new Chess(nextFen);
      const validFen = game.fen();
      turnRef.current = nextTurn;
      setTurn(nextTurn);
      setFen(validFen);
      currentFenRef.current = validFen;
      if (shouldAnalyze && autoAnalyzeRef.current) runAnalysis(validFen);
    } catch {
      setScanError("Tahta okundu ancak geçerli bir satranç pozisyonuna dönüştürülemedi.");
    }
  }

  async function startShare() {
    setShareError("");
    setScanError("");
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setShareError("Bu tarayıcı ekran paylaşımını desteklemiyor. Güncel Chrome veya Edge kullan.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 2, max: 3 } },
        audio: false
      });
      streamRef.current = stream;
      lastPlacementRef.current = "";
      candidatePlacementRef.current = "";
      candidateCountRef.current = 0;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setSharing(true);
      setScanStatus("Ekran bağlı · tahta aranıyor");
      stream.getVideoTracks()[0]?.addEventListener("ended", stopShare, { once: true });
    } catch (err) {
      setShareError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Ekran paylaşımı iptal edildi veya izin verilmedi."
          : "Ekran paylaşımı başlatılamadı. Chrome veya Edge ile tekrar dene."
      );
    }
  }

  function stopShare() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    recognizerRef.current = null;
    scanBusyRef.current = false;
    lastPlacementRef.current = "";
    candidatePlacementRef.current = "";
    candidateCountRef.current = 0;
    if (videoRef.current) videoRef.current.srcObject = null;
    setSharing(false);
    setScanStatus("Ekran paylaşımı durduruldu");
  }

  scanFrameRef.current = async () => {
    const video = videoRef.current;
    if (!sharing || !video || video.readyState < 2 || scanBusyRef.current) return;
    scanBusyRef.current = true;
    setScanError("");
    try {
      if (!recognizerRef.current) {
        setScanStatus("Taş tanıma modeli hazırlanıyor…");
        const module = await import("@scoriiu/fenshot");
        fenshotModuleRef.current = module;
        const recognizer = module.createRecognizer({
          modelUrl: "/models/chess-tiles-v2.onnx",
          wasmPaths: "/ort/"
        });
        recognizerRef.current = recognizer;
        recognizer.warmUp();
        return;
      }
      setScanStatus("Satranç tahtası taranıyor…");
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) return;
      const scale = Math.min(1, 1280 / width);
      const frame = await createImageBitmap(video, {
        resizeWidth: Math.max(1, Math.round(width * scale)),
        resizeHeight: Math.max(1, Math.round(height * scale)),
        resizeQuality: "medium"
      });
      let result: BoardScanResult | null = null;
      try {
        result = await recognizerRef.current.recognize(frame);
      } finally {
        frame.close();
      }
      setLastScanAt(new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      if (!result) {
        setScanStatus("Tahta bulunamadı · paylaşımda satranç tahtası göründüğünden emin ol");
        return;
      }
      setScanConfidence(Math.round(result.minConfidence * 100));
      if (!result.reliable) {
        setScanStatus("Tahta bulundu ancak taş tanıma güveni düşük · görüntüyü netleştir");
        return;
      }
      const module = fenshotModuleRef.current;
      if (!module) throw new Error("Tahta tanıma modülü hazır değil");
      const placement = module.resolveOrientation(result.placement).placement;
      if (placement === candidatePlacementRef.current) {
        candidateCountRef.current += 1;
      } else {
        candidatePlacementRef.current = placement;
        candidateCountRef.current = 1;
      }
      if (candidateCountRef.current < 2) {
        setScanStatus("Pozisyon doğrulanıyor…");
        return;
      }

      if (!lastPlacementRef.current) {
        lastPlacementRef.current = placement;
        setScanStatus("Tahta tanındı · ilk hamle sırasını seç");
        const initialFen = module.placementToFen(placement, turnRef.current);
        setFen(initialFen);
        currentFenRef.current = initialFen;
        if (autoAnalyzeRef.current) runAnalysis(initialFen);
      } else if (lastPlacementRef.current !== placement) {
        lastPlacementRef.current = placement;
        const nextTurn: Turn = turnRef.current === "w" ? "b" : "w";
        setScanStatus("Yeni hamle algılandı · pozisyon güncellendi");
        applyDetectedPosition(placement, nextTurn, true);
      } else {
        setScanStatus("Tahta güncel · yeni hamle bekleniyor");
      }
    } catch (err) {
      console.error("ChessVision scan error:", err);
      setScanError("Tahta tanıma başlatılamadı. Sayfayı yenileyip tekrar dene.");
      setScanStatus("Tarama hatası");
    } finally {
      scanBusyRef.current = false;
    }
  };

  useEffect(() => {
    if (!sharing || !autoScan) return;
    const timer = window.setInterval(() => void scanFrameRef.current(), 2400);
    void scanFrameRef.current();
    return () => window.clearInterval(timer);
  }, [sharing, autoScan]);

  function chooseTurn(next: Turn) {
    turnRef.current = next;
    setTurn(next);
    if (lastPlacementRef.current) {
      try {
        const module = fenshotModuleRef.current;
        if (!module) throw new Error("Tahta tanıma modülü hazır değil");
        const nextFen = module.placementToFen(lastPlacementRef.current, next);
        setFen(nextFen);
        currentFenRef.current = nextFen;
        if (autoAnalyze) runAnalysis(nextFen);
      } catch {
        setScanError("Hamle sırası değiştirildi ancak pozisyon yenilenemedi.");
      }
    }
  }

  function toggleAutoAnalyze() {
    const next = !autoAnalyze;
    autoAnalyzeRef.current = next;
    setAutoAnalyze(next);
  }

  const boardSquares = fen ? placementToSquares(fen.split(" ")[0]) : [];
  const moveFrom = bestMove?.from;
  const moveTo = bestMove?.to;

  return <main className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" aria-label="ChessVision ana sayfa"><span className="brand-symbol">+</span><span className="brand-name">Chess<span>Vision</span></span></a>
      <div className="side-caption">ÇALIŞMA ALANI</div>
      <nav className="side-nav">
        <a className="nav-link active" href="#genel"><span className="nav-icon">⌂</span><span>Genel Bakış</span></a>
        <a className="nav-link" href="#ekran"><span className="nav-icon">▣</span><span>Ekran Paylaşımı</span></a>
        <a className="nav-link" href="#analiz"><span className="nav-icon">♟</span><span>Hamle Önerisi</span></a>
      </nav>
      <div className="sidebar-bottom"><div className="engine-mini"><i className={ready ? "online" : ""}/><span><b>Stockfish 19</b><small>{ready ? "Hazır" : "Yükleniyor"}</small></span></div><div className="side-version">CHESSVISION <span>·</span> BETA</div></div>
    </aside>

    <section className="main-area" id="genel">
      <header className="topbar"><div className="breadcrumb">Çalışma Alanı <span>/</span> <b>Canlı tahta analizi</b></div><div className="topbar-right"><span className="secure-label"><i/> Görüntü cihazında işlenir</span><span className="avatar">CV</span></div></header>
      <div className="page-content">
        <section className="welcome">
          <div><div className="eyebrow"><span/> CHESSVISION ANALİZ</div><h1>Tahtayı gör. <em>Hamleyi bul.</em></h1><p>Ekranını paylaş; ChessVision tahtayı tanısın, pozisyonu hesaplasın ve hamleyi kare kare göstersin.</p></div>
          <div className="welcome-mark" aria-hidden="true">♞</div>
        </section>

        <section className="quick-stats">
          <div className="stat-card"><span className="stat-icon purple">♟</span><div><small>ANALİZ MOTORU</small><strong>{ready ? "Hazır" : "Başlatılıyor"}</strong></div><i className={ready ? "stat-dot on" : "stat-dot"}/></div>
          <div className="stat-card"><span className="stat-icon pink">▣</span><div><small>EKRAN DURUMU</small><strong>{sharing ? "Paylaşım açık" : "Bağlantı yok"}</strong></div><i className={sharing ? "stat-dot on" : "stat-dot"}/></div>
          <div className="stat-card"><span className="stat-icon blue">◷</span><div><small>TAHTA TARAMA</small><strong>{scanConfidence === null ? "Beklemede" : `Güven %${scanConfidence}`}</strong></div><span className="stat-hint">2,4 sn aralık</span></div>
        </section>

        <div className="section-heading"><div><span className="section-kicker">CANLI ANALİZ</span><h2>Satranç ekranın</h2></div><span className="local-badge"><i/> Görüntü sunucuya yüklenmez</span></div>
        <section className="workspace">
          <div className="panel screen-panel" id="ekran">
            <div className="panel-head"><div className="panel-title"><span className="panel-icon">▣</span><div><h3>Ekran paylaşımı</h3><p>Chess.com penceresini paylaşabilirsin</p></div></div><span className={sharing ? "status-pill active" : "status-pill"}><i/>{sharing ? "BAĞLI" : "BAĞLI DEĞİL"}</span></div>
            <div className="preview-wrap"><video ref={videoRef} className={sharing ? "preview-video visible" : "preview-video"} autoPlay muted playsInline/>{!sharing && <div className="empty-preview"><div className="screen-illustration"><span/><i/><i/><i/></div><strong>Henüz ekran paylaşılmıyor</strong><p>Paylaşım penceresinden satranç ekranını seç.</p></div>}</div>
            <div className="capture-actions">
              <button className={sharing ? "secondary-button" : "primary-button"} onClick={sharing ? stopShare : startShare}>{sharing ? "Paylaşımı durdur" : "Satranç penceresini bağla"} <span>{sharing ? "×" : "↗"}</span></button>
              <p className="privacy-note"><span>⌑</span> Tarayıcı izin penceresinden Chess.com penceresini seç. Ses paylaşımı kapalıdır.</p>
              <div className="scan-controls"><div><i className={sharing ? "scan-live-dot active" : "scan-live-dot"}/><span>{scanStatus}</span></div><button onClick={() => void scanFrameRef.current()} disabled={!sharing || !ready}>Şimdi tara</button></div>
              {lastScanAt && <p className="last-scan">Son tarama: {lastScanAt}</p>}
              {shareError && <p className="error-message">{shareError}</p>}
              {scanError && <p className="error-message">{scanError}</p>}
              <div className="settings-row"><label className="switch-label"><input type="checkbox" checked={autoScan} onChange={e => setAutoScan(e.target.checked)}/><span>Otomatik tahta takibi</span></label><label className="switch-label"><input type="checkbox" checked={autoAnalyze} onChange={toggleAutoAnalyze}/><span>Yeni pozisyonu otomatik analiz et</span></label></div>
            </div>
          </div>

          <aside className="panel analysis-panel" id="analiz">
            <div className="panel-head"><div className="panel-title"><span className="panel-icon pink-icon">♟</span><div><h3>Önerilen hamle</h3><p>Stockfish pozisyon değerlendirmesi</p></div></div><span className="engine-state"><i className={ready ? "on" : ""}/>{ready ? "HAZIR" : "YÜKLENİYOR"}</span></div>
            <div className="analysis-body">
              <div className="turn-selector"><span>İlk taramada sıra kimde?</span><div><button className={turn === "w" ? "turn-button selected" : "turn-button"} onClick={() => chooseTurn("w")}>Beyaz</button><button className={turn === "b" ? "turn-button selected" : "turn-button"} onClick={() => chooseTurn("b")}>Siyah</button></div></div>
              <div className="board-preview" aria-label="Tanınan satranç tahtası">
                {Array.from({ length: 64 }, (_, index) => {
                  const file = index % 8;
                  const rank = 7 - Math.floor(index / 8);
                  const square = `${"abcdefgh"[file]}${rank + 1}`;
                  const piece = boardSquares.find(item => item.file === file && item.rank === rank)?.piece;
                  const isLight = (file + rank) % 2 === 1;
                  const highlight = square === moveFrom ? " from" : square === moveTo ? " to" : "";
                  return <div key={square} className={`board-square ${isLight ? "light" : "dark"}${highlight}`} title={square}>{piece ? <span className={piece === piece.toUpperCase() ? "white-piece" : "black-piece"}>{PIECE_GLYPHS[piece]}</span> : null}{file === 0 && <small>{rank + 1}</small>}{rank === 0 && <em>{"abcdefgh"[file]}</em>}</div>;
                })}
                {!fen && <div className="board-empty-overlay">Tahta algılandığında burada görünecek</div>}
              </div>
              <div className="result-block">
                <div className="result-top"><span>EN GÜÇLÜ DEVAM</span><span className="result-live"><i/>{thinking ? "HESAPLANIYOR" : bestMove ? "ÖNERİ HAZIR" : "POZİSYON BEKLENİYOR"}</span></div>
                <div className="best-move-label">Yapman gereken hamle</div>
                <strong className="best-move">{thinking ? "En iyi hamle hesaplanıyor…" : bestMove?.instruction ?? "Ekranı paylaş ve tahtayı tara."}</strong>
                {bestMove && <div className="move-coordinates"><span>{bestMove.from.toUpperCase()}</span><b>→</b><span>{bestMove.to.toUpperCase()}</span><em>{bestMove.san}</em></div>}
                <div className="score-line"><span>Değerlendirme · oynayan taraf açısından</span><b>{score}</b></div>
              </div>
              {lines.length > 0 && <div className="lines"><div className="lines-title">HESAPLANAN DEVAMLAR</div>{lines.map(line => <div className="line-item" key={line.depth}><span>{line.depth}. seviye</span><b>{line.score}</b><small>{line.pv}</small></div>)}</div>}
              {engineError && <p className="error-message">{engineError}</p>}
              <div className="depth-row"><label htmlFor="depth">ANALİZ SÜRESİ</label><span>{(Math.max(900, depth * 105) / 1000).toFixed(1)} sn</span></div>
              <input id="depth" type="range" min="9" max="20" value={depth} onChange={e => setDepth(Number(e.target.value))}/>
              <button className="primary-button analyze-button" onClick={() => fen && runAnalysis(fen)} disabled={!ready || !fen || thinking}>Bu pozisyonu yeniden analiz et <span>→</span></button>
            </div>
            <div className="engine-row"><span className={ready ? "engine-indicator ready" : "engine-indicator"}/><div><strong>Stockfish 19 · Lite</strong><small>{ready ? "Bilgisayarında yerel olarak çalışıyor" : "Motor hazırlanıyor…"}</small></div><span className="engine-tag">WASM</span></div>
          </aside>
        </section>
        <div className="info-note"><span>✦</span><p><b>Nasıl çalışır?</b> Paylaşılan görüntü tarayıcında işlenir. Tahta iki ardışık taramada doğrulanmadan pozisyon güncellenmez; güven düşükse yanlış hamle üretmek yerine uyarı gösterilir. İlk taramada hamle sırasını seç, sonraki tahta değişikliklerinde sıra otomatik ilerler.</p></div>
        <footer><span>+ ChessVision <b>2026</b></span><span>Görüntü tanıma ve analiz cihazında çalışır.</span></footer>
      </div>
    </section>
  </main>;
}

