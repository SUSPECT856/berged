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
    worker.onerror = () => setEngineError("Satranç motoru yüklenemedi. Sayfayı yenileyip tekrar deneyebilirsin.");
    worker.postMessage("uci");
    return () => { worker.postMessage("quit"); worker.terminate(); workerRef.current = null; };
  }, []);

  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);

  async function startShare() {
    setShareError("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 2, max: 4 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setSharing(true);
      stream.getVideoTracks()[0]?.addEventListener("ended", stopShare, { once: true });
    } catch (err) {
      setShareError(err instanceof Error && err.name === "NotAllowedError" ? "Ekran paylaşımı iptal edildi veya izin verilmedi." : "Ekran paylaşımı başlatılamadı. Chrome ya da Edge ile tekrar dene.");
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
      if (game.isGameOver()) { setEngineError("Bu pozisyon sona ermiş. Başka bir pozisyon deneyebilirsin."); return; }
      if (!ready || !workerRef.current) { setEngineError("Satranç motoru henüz hazırlanıyor."); return; }
      fenRef.current = game.fen();
      setThinking(true);
      workerRef.current.postMessage("stop");
      workerRef.current.postMessage(`position fen ${game.fen()}`);
      workerRef.current.postMessage(`go depth ${depth}`);
    } catch { setEngineError("FEN biçimi geçersiz. Pozisyon bilgisini kontrol et."); }
  }

  return <main className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" aria-label="ChessVision ana sayfa"><span className="brand-symbol">+</span><span className="brand-name">Chess<span>Vision</span></span></a>
      <div className="side-caption">ÇALIŞMA ALANI</div>
      <nav className="side-nav">
        <a className="nav-link active" href="#genel"><span className="nav-icon">⌂</span><span>Genel Bakış</span></a>
        <a className="nav-link" href="#ekran"><span className="nav-icon">▣</span><span>Ekran Önizleme</span></a>
        <a className="nav-link" href="#analiz"><span className="nav-icon">♟</span><span>Pozisyon Analizi</span></a>
      </nav>
      <div className="sidebar-bottom"><div className="engine-mini"><i className={ready ? "online" : ""}/><span><b>Stockfish</b><small>{ready ? "Hazır" : "Yükleniyor"}</small></span></div><div className="side-version">CHESSVISION <span>·</span> BETA</div></div>
    </aside>

    <section className="main-area" id="genel">
      <header className="topbar"><div className="breadcrumb">Çalışma Alanı <span>/</span> <b>Genel Bakış</b></div><div className="topbar-right"><span className="secure-label"><i/> Tarayıcı içinde çalışır</span><span className="avatar">CV</span></div></header>
      <div className="page-content">
        <section className="welcome">
          <div><div className="eyebrow"><span/> SATRANÇ ÇALIŞMA ALANI</div><h1>Oyunu daha iyi <em>anla.</em></h1><p>Tahtanı görüntüle, pozisyonlarını incele ve hamlelerini Stockfish ile analiz et.</p></div>
          <div className="welcome-mark" aria-hidden="true">♞</div>
        </section>

        <section className="quick-stats">
          <div className="stat-card"><span className="stat-icon purple">♟</span><div><small>ANALİZ MOTORU</small><strong>{ready ? "Hazır" : "Başlatılıyor"}</strong></div><i className={ready ? "stat-dot on" : "stat-dot"}/></div>
          <div className="stat-card"><span className="stat-icon pink">▣</span><div><small>EKRAN DURUMU</small><strong>{sharing ? "Paylaşım açık" : "Bağlantı yok"}</strong></div><i className={sharing ? "stat-dot on" : "stat-dot"}/></div>
          <div className="stat-card"><span className="stat-icon blue">◷</span><div><small>İŞLEM YÜKÜ</small><strong>Yerel analiz</strong></div><span className="stat-hint">Web Worker</span></div>
        </section>

        <div className="section-heading"><div><span className="section-kicker">ÇALIŞMA MASASI</span><h2>Analiz alanı</h2></div><span className="local-badge"><i/> Veriler tarayıcında kalır</span></div>
        <section className="workspace">
          <div className="panel screen-panel" id="ekran">
            <div className="panel-head"><div className="panel-title"><span className="panel-icon">▣</span><div><h3>Ekran önizleme</h3><p>Paylaşmak istediğin pencereyi seç</p></div></div><span className={sharing ? "status-pill active" : "status-pill"}><i/>{sharing ? "PAYLAŞILIYOR" : "BAĞLI DEĞİL"}</span></div>
            <div className="preview-wrap"><video ref={videoRef} className={sharing ? "preview-video visible" : "preview-video"} autoPlay muted playsInline/>{!sharing && <div className="empty-preview"><div className="screen-illustration"><span/><i/><i/><i/></div><strong>Henüz bir pencere seçilmedi</strong><p>Önizlemeyi başlatmak için ekran paylaşımını aç.</p></div>}</div>
            <div className="capture-actions"><button className={sharing ? "secondary-button" : "primary-button"} onClick={sharing ? stopShare : startShare}>{sharing ? "Paylaşımı durdur" : "Pencere seç ve paylaş"} <span>{sharing ? "×" : "↗"}</span></button><p className="privacy-note"><span>⌑</span> Paylaşımı istediğin zaman durdurabilirsin.</p>{shareError && <p className="error-message">{shareError}</p>}</div>
          </div>

          <aside className="panel analysis-panel" id="analiz">
            <div className="panel-head"><div className="panel-title"><span className="panel-icon pink-icon">♟</span><div><h3>Pozisyon analizi</h3><p>Bir pozisyonu FEN ile içe aktar</p></div></div><span className="engine-state"><i className={ready ? "on" : ""}/>{ready ? "HAZIR" : "YÜKLENİYOR"}</span></div>
            <div className="analysis-body"><label htmlFor="fen">POZİSYON (FEN)</label><textarea id="fen" value={fen} onChange={e => { setFen(e.target.value); fenRef.current = e.target.value; }} spellCheck={false}/>
              <div className="depth-row"><label htmlFor="depth">ANALİZ DERİNLİĞİ</label><span>{depth}</span></div><input id="depth" type="range" min="8" max="20" value={depth} onChange={e => setDepth(Number(e.target.value))}/>
              <button className="primary-button analyze-button" onClick={analyze} disabled={!ready || thinking}>{thinking ? "Pozisyon inceleniyor…" : "Pozisyonu analiz et"} <span>→</span></button>
              {engineError && <p className="error-message">{engineError}</p>}
              <div className="result-block"><div className="result-top"><span>ANALİZ SONUCU</span><span className="result-live"><i/>{thinking ? "HESAPLANIYOR" : "BEKLEMEDE"}</span></div><div className="best-move-label">En iyi hamle</div><strong className="best-move">{thinking && bestMove === "—" ? "Hesaplanıyor…" : bestMove}</strong><div className="score-line"><span>Pozisyon değerlendirmesi</span><b>{score}</b></div></div>
              {lines.length > 0 && <div className="lines"><div className="lines-title">MOTOR VARYANTLARI</div>{lines.map(line => <div className="line-item" key={line.depth}><span>{line.depth}. seviye</span><b>{line.score}</b><small>{line.pv}</small></div>)}</div>}
            </div>
            <div className="engine-row"><span className={ready ? "engine-indicator ready" : "engine-indicator"}/><div><strong>Stockfish 19 · Lite</strong><small>{ready ? "Tarayıcında yerel olarak çalışıyor" : "Motor hazırlanıyor…"}</small></div><span className="engine-tag">WASM</span></div>
          </aside>
        </section>
        <div className="info-note"><span>✦</span><p><b>Bilgi:</b> Ekran önizlemesi şu anda yalnızca görüntüleme içindir. Pozisyon analizi FEN üzerinden çalışır; otomatik tahta ve taş tanıma henüz eklenmedi.</p></div>
        <footer><span>+ ChessVision <b>2026</b></span><span>Sade, odaklı satranç çalışması.</span></footer>
      </div>
    </section>
  </main>;
}
