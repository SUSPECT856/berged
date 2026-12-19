"use client";

import { useEffect, useRef, useState } from "react";

export default function Home() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");

  async function startShare() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 8, max: 12 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setSharing(true);
      stream.getVideoTracks()[0]?.addEventListener("ended", stopShare, { once: true });
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setError(name === "NotAllowedError" ? "Screen sharing was cancelled or permission was denied." : "Could not start screen sharing. Try again in a supported browser.");
    }
  }

  function stopShare() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setSharing(false);
  }

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">C</span><span>chess<span className="brand-light">vision</span></span></a>
        <div className="top-meta"><span className="status-dot" /> LOCAL WORKSPACE <span className="version">BETA</span></div>
      </header>
      <section className="intro">
        <div className="eyebrow"><span /> CHESS ANALYSIS WORKSPACE</div>
        <h1>See the position.<br /><em>Understand the game.</em></h1>
        <p className="lede">A lightweight workspace for reviewing chess positions and learning from your games.</p>
      </section>
      <section className="workspace">
        <div className="panel capture-panel">
          <div className="panel-head"><div><span className="step">01</span><h2>Screen preview</h2></div><span className={sharing ? "live-pill active" : "live-pill"}><i />{sharing ? "SHARING" : "NOT CONNECTED"}</span></div>
          <div className="preview-wrap">
            <video ref={videoRef} className={sharing ? "preview-video visible" : "preview-video"} autoPlay muted playsInline />
            {!sharing && <div className="empty-preview"><div className="screen-icon"><span /><span /><span /></div><strong>No screen selected</strong><p>Choose a window or screen to preview it here.</p></div>}
          </div>
          <div className="capture-actions">
            <button className="primary-button" onClick={sharing ? stopShare : startShare}>{sharing ? "Stop sharing" : "Choose a window to share"} <span>↗</span></button>
            <p className="privacy-note"><span>◈</span> Sharing starts only after you grant browser permission.</p>
            {error && <p className="error-message">{error}</p>}
          </div>
        </div>
        <aside className="panel analysis-panel">
          <div className="panel-head"><div><span className="step">02</span><h2>Position review</h2></div><span className="muted-label">READY WHEN YOU ARE</span></div>
          <div className="analysis-empty"><div className="analysis-glyph">⌘</div><strong>Analysis space</strong><p>Import a PGN or set up a position to review it with the chess engine.</p></div>
          <div className="engine-row"><span className="engine-indicator" /><div><strong>Engine</strong><small>Not started</small></div><span className="engine-tag">STOCKFISH · PLANNED</span></div>
        </aside>
      </section>
      <footer><span>CHESSVISION <b>© 2026</b></span><span>Screen capture is permission-based. You control when sharing starts and stops.</span></footer>
    </main>
  );
}
