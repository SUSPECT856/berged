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
  resolveOrientation: (placement: string) => { placement: string; orientation: "white" | "black" };
  placementToFen: (placement: string, turn: Turn) => string;
};

const PIECE_NAMES: Record<string, string> = {
  p: "piyonu", n: "atı", b: "fili", r: "kaleyi", q: "veziri", k: "şahı",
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
      if (/^[1-8]$/.test(char)) file += Number(char);
      else {
        squares.push({ piece: char, file, rank: 7 - rowIndex });
        file += 1;
      }
    }
  });
  return squares;
}

function opposite(color: Turn): Turn {
  return color === "w" ? "b" : "w";
}

function suggestionFromUci(positionFen: string, uci: string): MoveSuggestion | null {
  if (!uci || uci.length < 4) return null;
  const game = new Chess(positionFen);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const movingPiece = game.get(from as never);
  if (!movingPiece) return null;
  const move = game.move({ from, to, promotion: uci[4] || "q" });
  if (!move) return null;
  const pieceName = PIECE_NAMES[movingPiece.type] ?? "taşı";
  return {
    from,
    to,
    san: move.san,
    piece: pieceName,
    instruction: `${pieceName.charAt(0).toLocaleUpperCase("tr-TR")}${pieceName.slice(1)} ${from} karesinden ${to} karesine taşı.`
  };
}

/** Önceki ve yeni tahta arasında tek yasal hamle arar; hangi rengin
 *  hamle yaptığını böylece saat/arayüz OCR'sına ihtiyaç duymadan bulur. */
function inferMover(previous: string, next: string, module: FenshotModule): Turn | null {
  const matches = new Set<Turn>();
  for (const color of ["w", "b"] as const) {
    try {
      const game = new Chess(module.placementToFen(previous, color));
      const legalMoves = game.moves({ verbose: true });
      for (const candidate of legalMoves) {
        game.move({
          from: candidate.from,
          to: candidate.to,
          promotion: candidate.promotion
        });
        const reached = game.fen().split(" ")[0] === next;
        game.undo();
        if (reached) {
          matches.add(color);
          break;
        }
      }
    } catch {
      // Eksik hamle geçmişi veya özel bir konum varsa güvenli biçimde eşleşme yok sayılır.
    }
    if (matches.size > 1) return null;
  }
  return matches.size === 1 ? [...matches][0] : null;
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
  const analyzingFenRef = useRef("");
  const analysisActiveRef = useRef(false);
  const suppressNextBestMoveRef = useRef(false);
  const pendingAnalysisFenRef = useRef("");
  const lastPlacementRef = useRef("");
  const candidatePlacementRef = useRef("");
  const candidateCountRef = useRef(0);
  const playerColorRef = useRef<Turn | null>(null);
  const turnRef = useRef<Turn | null>(null);
  const autoAnalyzeRef = useRef(true);
  const searchMsRef = useRef(850);

  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");
  const [ready, setReady] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [searchMs, setSearchMs] = useState(850);
  const [playerColor, setPlayerColor] = useState<Turn | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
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
        worker.postMessage("setoption name Hash value 32");
        worker.postMessage("setoption name MultiPV value 1");
        worker.postMessage("isready");
      }
      if (msg === "readyok") setReady(true);

      if (msg.startsWith("info ")) {
        if (!analyzingFenRef.current || analyzingFenRef.current !== currentFenRef.current ||
            turnRef.current !== playerColorRef.current) return;
        const d = msg.match(/\bdepth (\d+)/);
        const cp = msg.match(/\bscore cp (-?\d+)/);
        const mate = msg.match(/\bscore mate (-?\d+)/);
        const pv = msg.match(/\bpv (.+)$/);
        if (d && (cp || mate) && pv) {
          const value = cp ? (Number(cp[1]) / 100).toFixed(2) : `Mat ${mate?.[1]}`;
          setScore(value);
          setLines(old => [
            { depth: Number(d[1]), score: value, pv: pv[1] },
            ...old.filter(x => x.depth !== Number(d[1]))
          ].slice(0, 3));
          // Motor arama bitmeden ilk geçerli varyantı gösterir; arama derinleştikçe yeniler.
          const firstUci = pv[1].trim().split(/\s+/)[0];
          const quickSuggestion = suggestionFromUci(analyzingFenRef.current, firstUci);
          if (quickSuggestion) setBestMove(quickSuggestion);
        }
      }

      if (msg.startsWith("bestmove ")) {
        const uci = msg.split(" ")[1];
        if (suppressNextBestMoveRef.current) {
          suppressNextBestMoveRef.current = false;
          analysisActiveRef.current = false;
          analyzingFenRef.current = "";
          setThinking(false);
          const queuedFen = pendingAnalysisFenRef.current;
          pendingAnalysisFenRef.current = "";
          if (queuedFen && turnRef.current === playerColorRef.current && playerColorRef.current) {
            currentFenRef.current = queuedFen;
            analyzingFenRef.current = queuedFen;
            analysisActiveRef.current = true;
            setThinking(true);
            worker.postMessage(`position fen ${queuedFen}`);
            worker.postMessage(`go movetime ${searchMsRef.current}`);
          }
          return;
        }
        analysisActiveRef.current = false;
        setThinking(false);
        if (!uci || uci === "0000" || uci === "(none)" ||
            !analyzingFenRef.current || analyzingFenRef.current !== currentFenRef.current ||
            turnRef.current !== playerColorRef.current) return;
        try {
          const finalSuggestion = suggestionFromUci(analyzingFenRef.current, uci);
          if (finalSuggestion) setBestMove(finalSuggestion);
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
    if (!playerColorRef.current || turnRef.current !== playerColorRef.current) {
      setEngineError("Hamle önerisi yalnızca senin sıran geldiğinde açılır.");
      return;
    }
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
      const validFen = game.fen();
      currentFenRef.current = validFen;
      if (analysisActiveRef.current) {
        pendingAnalysisFenRef.current = validFen;
        suppressNextBestMoveRef.current = true;
        analyzingFenRef.current = "";
        setThinking(true);
        workerRef.current.postMessage("stop");
        return;
      }
      pendingAnalysisFenRef.current = "";
      analyzingFenRef.current = validFen;
      analysisActiveRef.current = true;
      setThinking(true);
      workerRef.current.postMessage(`position fen ${validFen}`);
      workerRef.current.postMessage(`go movetime ${searchMsRef.current}`);
    } catch {
      setEngineError("Pozisyon geçersiz. Tahta yeniden taranmalı.");
      setThinking(false);
    }
  }

  function cancelCurrentAnalysis() {
    pendingAnalysisFenRef.current = "";
    analyzingFenRef.current = "";
    if (analysisActiveRef.current) {
      suppressNextBestMoveRef.current = true;
      workerRef.current?.postMessage("stop");
    }
    setBestMove(null);
    setThinking(false);
    setScore("—");
    setLines([]);
  }

  function acceptInitialTurn(choice: "me" | "opponent") {
    const module = fenshotModuleRef.current;
    const placement = lastPlacementRef.current;
    const myColor = playerColorRef.current;
    if (!module || !placement || !myColor) return;
    const nextTurn = choice === "me" ? myColor : opposite(myColor);
    const nextFen = module.placementToFen(placement, nextTurn);
    turnRef.current = nextTurn;
    setTurn(nextTurn);
    setFen(nextFen);
    currentFenRef.current = nextFen;
    if (nextTurn === myColor) {
      setScanStatus("Senin sıran · hızlı analiz başlıyor");
      if (autoAnalyzeRef.current) runAnalysis(nextFen);
    } else {
      cancelCurrentAnalysis();
      setScanStatus("Rakibin sırası · sana ait hamle bekleniyor");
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
        video: { frameRate: { ideal: 5, max: 5 } },
        audio: false
      });
      streamRef.current = stream;
      lastPlacementRef.current = "";
      candidatePlacementRef.current = "";
      candidateCountRef.current = 0;
      playerColorRef.current = null;
      turnRef.current = null;
      analyzingFenRef.current = "";
      analysisActiveRef.current = false;
      suppressNextBestMoveRef.current = false;
      setPlayerColor(null);
      setTurn(null);
      setFen("");
      setBestMove(null);
      setScore("—");
      setLines([]);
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
    playerColorRef.current = null;
    turnRef.current = null;
    analyzingFenRef.current = "";
    pendingAnalysisFenRef.current = "";
    if (analysisActiveRef.current) {
      suppressNextBestMoveRef.current = true;
      workerRef.current?.postMessage("stop");
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setSharing(false);
    setPlayerColor(null);
    setTurn(null);
    setBestMove(null);
    setThinking(false);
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
        // Isınma ile tanımayı aynı döngüde başlat; ilk tam turu bekleme.
      }
      const recognizer = recognizerRef.current;
      if (!recognizer) return;
      setScanStatus("Tahta taranıyor…");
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
        result = await recognizer.recognize(frame);
      } finally {
        frame.close();
      }
      setLastScanAt(new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      if (!result) {
        setScanStatus("Tahta bulunamadı · paylaşımda satranç tahtasının tamamı görünsün");
        return;
      }
      setScanConfidence(Math.round(result.minConfidence * 100));
      if (!result.reliable) {
        setScanStatus("Tahta bulundu ancak tanıma güveni düşük · yanlış hamle göstermemek için bekliyorum");
        return;
      }
      const module = fenshotModuleRef.current;
      if (!module) throw new Error("Tahta tanıma modülü hazır değil");
      const orientation = module.resolveOrientation(result.placement);
      const placement = orientation.placement;
      const detectedPlayerColor: Turn = orientation.orientation === "black" ? "b" : "w";
      if (playerColorRef.current === null) {
        playerColorRef.current = detectedPlayerColor;
        setPlayerColor(detectedPlayerColor);
      }

      if (placement === candidatePlacementRef.current) candidateCountRef.current += 1;
      else {
        candidatePlacementRef.current = placement;
        candidateCountRef.current = 1;
      }
      const requiredReads = result.minConfidence >= 0.9 ? 1 : 2;
      if (candidateCountRef.current < requiredReads) {
        setScanStatus("Pozisyon doğrulanıyor…");
        return;
      }

      if (!lastPlacementRef.current) {
        lastPlacementRef.current = placement;
        const myColor = playerColorRef.current ?? detectedPlayerColor;
        const standardStart = new Chess().fen().split(" ")[0];
        const firstTurn: Turn | null = placement === standardStart ? "w" : null;
        turnRef.current = firstTurn;
        setTurn(firstTurn);
        const displayFen = module.placementToFen(placement, firstTurn ?? myColor);
        currentFenRef.current = displayFen;
        setFen(displayFen);
        if (firstTurn === myColor) {
          setScanStatus("Alt taraftaki taşların senin · sıra sende, analiz başlıyor");
          if (autoAnalyzeRef.current) runAnalysis(displayFen);
        } else if (firstTurn) {
          setScanStatus("Alt taraftaki taşların senin · rakibin ilk hamlesi bekleniyor");
        } else {
          setScanStatus("Tahta ve tarafın algılandı · oyun ortasında bağlandıysan sırayı bir kez doğrula");
        }
      } else if (lastPlacementRef.current !== placement) {
        const previousPlacement = lastPlacementRef.current;
        lastPlacementRef.current = placement;
        const mover = inferMover(previousPlacement, placement, module);
        if (!mover) {
          turnRef.current = null;
          setTurn(null);
          cancelCurrentAnalysis();
          const safeFen = module.placementToFen(placement, playerColorRef.current ?? "w");
          currentFenRef.current = safeFen;
          setFen(safeFen);
          setScanStatus("Birden fazla hamle veya sıra dışı değişiklik algılandı · sırayı yeniden doğrula");
          return;
        }
        const nextTurn = opposite(mover);
        turnRef.current = nextTurn;
        setTurn(nextTurn);
        const nextFen = module.placementToFen(placement, nextTurn);
        currentFenRef.current = nextFen;
        setFen(nextFen);
        if (nextTurn === playerColorRef.current) {
          setScanStatus("Senin sıran · hamle hesaplanıyor");
          if (autoAnalyzeRef.current) runAnalysis(nextFen);
          else setScanStatus("Senin sıran · otomatik analiz kapalı");
        } else {
          cancelCurrentAnalysis();
          setScanStatus("Rakibin sırası · rakip için öneri gösterilmiyor");
        }
      } else {
        if (turnRef.current === playerColorRef.current) {
          setScanStatus(thinking ? "Senin hamlen hesaplanıyor…" : "Senin sıran · öneri hazır");
        } else if (turnRef.current) {
          setScanStatus("Rakibin sırası · hamle bekleniyor");
        }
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
    const timer = window.setInterval(() => void scanFrameRef.current(), 1000);
    void scanFrameRef.current();
    return () => window.clearInterval(timer);
  }, [sharing, autoScan]);

  function toggleAutoAnalyze() {
    const next = !autoAnalyze;
    autoAnalyzeRef.current = next;
    setAutoAnalyze(next);
    if (next && turnRef.current && turnRef.current === playerColorRef.current && fen) runAnalysis(fen);
  }

  function changeSearchTime(value: number) {
    searchMsRef.current = value;
    setSearchMs(value);
  }

  const boardSquares = fen ? placementToSquares(fen.split(" ")[0]) : [];
  const moveFrom = bestMove?.from;
  const moveTo = bestMove?.to;
  const canAnalyze = !!fen && !!playerColor && !!turn && turn === playerColor && ready && !thinking;
  const turnLabel = !turn ? "SIRA BELİRLENİYOR" : turn === playerColor ? "SENİN SIRAN" : "RAKİBİN SIRASI";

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
          <div><div className="eyebrow"><span/> CHESSVISION ANALİZ</div><h1>Tahtayı gör. <em>Hamleyi bul.</em></h1><p>Alt taraftaki rengini otomatik tanır; yalnızca senin sıranda en iyi hamleyi gösterir.</p></div>
          <div className="welcome-mark" aria-hidden="true">♞</div>
        </section>

        <section className="quick-stats">
          <div className="stat-card"><span className="stat-icon purple">♟</span><div><small>ANALİZ MOTORU</small><strong>{ready ? "Hazır" : "Başlatılıyor"}</strong></div><i className={ready ? "stat-dot on" : "stat-dot"}/></div>
          <div className="stat-card"><span className="stat-icon pink">▣</span><div><small>EKRAN DURUMU</small><strong>{sharing ? "Paylaşım açık" : "Bağlantı yok"}</strong></div><i className={sharing ? "stat-dot on" : "stat-dot"}/></div>
          <div className="stat-card"><span className="stat-icon blue">◷</span><div><small>ALT TARAFTAKİ RENK</small><strong>{playerColor ? (playerColor === "w" ? "Beyaz · Sen" : "Siyah · Sen") : "Bekleniyor"}</strong></div><span className="stat-hint">{scanConfidence === null ? "—" : `Güven %${scanConfidence}`}</span></div>
        </section>

        <div className="section-heading"><div><span className="section-kicker">CANLI ANALİZ</span><h2>Satranç ekranın</h2></div><span className="local-badge"><i/> Görüntü sunucuya yüklenmez</span></div>
        <section className="workspace">
          <div className="panel screen-panel" id="ekran">
            <div className="panel-head"><div className="panel-title"><span className="panel-icon">▣</span><div><h3>Ekran paylaşımı</h3><p>Satranç penceresini paylaş</p></div></div><span className={sharing ? "status-pill active" : "status-pill"}><i/>{sharing ? "BAĞLI" : "BAĞLI DEĞİL"}</span></div>
            <div className="preview-wrap"><video ref={videoRef} className={sharing ? "preview-video visible" : "preview-video"} autoPlay muted playsInline/>{!sharing && <div className="empty-preview"><div className="screen-illustration"><span/><i/><i/><i/></div><strong>Henüz ekran paylaşılmıyor</strong><p>Paylaşım penceresinden satranç ekranını seç.</p></div>}</div>
            <div className="capture-actions">
              <button className={sharing ? "secondary-button" : "primary-button"} onClick={sharing ? stopShare : startShare}>{sharing ? "Paylaşımı durdur" : "Satranç penceresini bağla"} <span>{sharing ? "×" : "↗"}</span></button>
              <p className="privacy-note"><span>⌑</span> Paylaşım penceresinden satranç tahtasının bulunduğu pencereyi seç.</p>
              <div className="scan-controls"><div><i className={sharing ? "scan-live-dot active" : "scan-live-dot"}/><span>{scanStatus}</span></div><button onClick={() => void scanFrameRef.current()} disabled={!sharing || !ready}>Şimdi tara</button></div>
              {lastScanAt && <p className="last-scan">Son tarama: {lastScanAt}</p>}
              {shareError && <p className="error-message">{shareError}</p>}
              {scanError && <p className="error-message">{scanError}</p>}
              <div className="settings-row"><label className="switch-label"><input type="checkbox" checked={autoScan} onChange={e => setAutoScan(e.target.checked)}/><span>Otomatik tahta takibi</span></label><label className="switch-label"><input type="checkbox" checked={autoAnalyze} onChange={toggleAutoAnalyze}/><span>Benim sıramda otomatik analiz</span></label></div>
            </div>
          </div>

          <aside className="panel analysis-panel" id="analiz">
            <div className="panel-head"><div className="panel-title"><span className="panel-icon pink-icon">♟</span><div><h3>Sana özel hamle</h3><p>Rakip sırasındayken öneri gösterilmez</p></div></div><span className="engine-state"><i className={ready ? "on" : ""}/>{ready ? "HAZIR" : "YÜKLENİYOR"}</span></div>
            <div className="analysis-body">
              <div className="turn-status-row">
                <div><small>ALT TARAFTAKİ RENK</small><strong>{playerColor ? (playerColor === "w" ? "Beyaz · Sen" : "Siyah · Sen") : "Tahta bekleniyor"}</strong></div>
                <span className={turn === playerColor && playerColor ? "turn-indicator mine" : "turn-indicator"}>{turnLabel}</span>
              </div>
              {playerColor && fen && turn === null && <div className="turn-confirm"><p>Oyun ortasında bağlandıysan, ekrandaki sırayı bir kez doğrula:</p><div><button onClick={() => acceptInitialTurn("me")}>Sıra bende</button><button onClick={() => acceptInitialTurn("opponent")}>Rakipte</button></div></div>}
              <div className={`board-preview ${playerColor === "b" ? "black-view" : ""}`} aria-label="Tanınan satranç tahtası">
                {Array.from({ length: 64 }, (_, index) => {
                  const displayFile = index % 8;
                  const displayRow = Math.floor(index / 8);
                  const file = playerColor === "b" ? 7 - displayFile : displayFile;
                  const rank = playerColor === "b" ? displayRow : 7 - displayRow;
                  const square = `${"abcdefgh"[file]}${rank + 1}`;
                  const piece = boardSquares.find(item => item.file === file && item.rank === rank)?.piece;
                  const isLight = (file + rank) % 2 === 1;
                  const highlight = square === moveFrom ? " from" : square === moveTo ? " to" : "";
                  return <div key={square} className={`board-square ${isLight ? "light" : "dark"}${highlight}`} title={square}>{piece ? <span className={piece === piece.toUpperCase() ? "white-piece" : "black-piece"}>{PIECE_GLYPHS[piece]}</span> : null}{displayFile === 0 && <small>{rank + 1}</small>}{displayRow === 7 && <em>{"abcdefgh"[file]}</em>}</div>;
                })}
                {!fen && <div className="board-empty-overlay">Tahta algılandığında burada görünecek</div>}
              </div>
              <div className="result-block">
                <div className="result-top"><span>EN İYİ HAMLE</span><span className="result-live"><i/>{thinking ? (bestMove ? "İYİLEŞTİRİLİYOR" : "HESAPLANIYOR") : bestMove ? "ÖNERİ HAZIR" : turn === playerColor && playerColor ? "SIRA SENDE" : "BEKLEMEDE"}</span></div>
                <div className="best-move-label">Yapman gereken hamle</div>
                <strong className="best-move">{bestMove?.instruction ?? (thinking ? "İlk hamle hesaplanıyor…" : turn === playerColor && playerColor ? "Sıra sende · analiz başlıyor." : "Senin sıran geldiğinde burada gösterilecek.")}</strong>
                {thinking && bestMove && <p className="refining-note">İlk öneri hazır · motor daha güçlü devamı kontrol ediyor.</p>}
                {bestMove && <div className="move-coordinates"><span>{bestMove.from.toUpperCase()}</span><b>→</b><span>{bestMove.to.toUpperCase()}</span><em>{bestMove.san}</em></div>}
                <div className="score-line"><span>Pozisyon değerlendirmesi</span><b>{score}</b></div>
              </div>
              {lines.length > 0 && <div className="lines"><div className="lines-title">EN İYİ DEVAM</div>{lines.map(line => <div className="line-item" key={line.depth}><span>{line.depth}. seviye</span><b>{line.score}</b><small>{line.pv}</small></div>)}</div>}
              {engineError && <p className="error-message">{engineError}</p>}
              <div className="depth-row"><label htmlFor="searchTime">HIZ / ANALİZ SÜRESİ</label><span>{(searchMs / 1000).toFixed(1)} sn</span></div>
              <input id="searchTime" type="range" min="400" max="1800" step="100" value={searchMs} onChange={e => changeSearchTime(Number(e.target.value))}/>
              <button className="primary-button analyze-button" onClick={() => fen && runAnalysis(fen)} disabled={!canAnalyze}>Hamleyi yeniden hesapla <span>→</span></button>
            </div>
            <div className="engine-row"><span className={ready ? "engine-indicator ready" : "engine-indicator"}/><div><strong>Stockfish 19 · Lite</strong><small>{ready ? "Yerel motor · anlık varyant güncellemesi" : "Motor hazırlanıyor…"}</small></div><span className="engine-tag">WASM</span></div>
          </aside>
        </section>
        <div className="info-note"><span>✦</span><p><b>Akıllı taraf takibi:</b> Tahtanın alt kenarından hangi renkle oynadığını algılar. Oyun başındaki ilk hamle otomatik bilinir; oyun devam ederken bağlandıysan sırayı bir kez onaylaman istenir. Sonraki hamlelerde hangi rengin oynadığını yasal hamlelerle doğrular ve yalnızca senin sıranda analiz yapar.</p></div>
        <footer><span>+ ChessVision <b>2026</b></span><span>Görüntü tanıma ve analiz cihazında çalışır.</span></footer>
      </div>
    </section>
  </main>;
}
