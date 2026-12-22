"use client";

import { useEffect, useState } from "react";

type IntroPhase = "wordmark" | "transition" | "covered" | "done";

export function IntroAnimation() {
  const [phase, setPhase] = useState<IntroPhase>("wordmark");

  useEffect(() => {
    const key = "pluson-intro-shown";
    try {
      if (sessionStorage.getItem(key) === "true") {
        setPhase("done");
        return;
      }
    } catch {}

    let pageReady = document.readyState === "complete";
    let coverFinished = false;
    let completed = false;
    const finish = () => {
      if (!completed && pageReady && coverFinished) {
        completed = true;
        try { sessionStorage.setItem(key, "true"); } catch {}
        setPhase("done");
      }
    };
    const onLoad = () => { pageReady = true; finish(); };
    window.addEventListener("load", onLoad);
    const transitionTimer = window.setTimeout(() => setPhase("transition"), 1500);
    const coverTimer = window.setTimeout(() => {
      coverFinished = true;
      setPhase("covered");
      finish();
    }, 3380);
    const fallbackTimer = window.setTimeout(() => { pageReady = true; finish(); }, 4800);
    finish();
    return () => {
      window.clearTimeout(transitionTimer);
      window.clearTimeout(coverTimer);
      window.clearTimeout(fallbackTimer);
      window.removeEventListener("load", onLoad);
    };
  }, []);

  if (phase === "done") return null;
  return (
    <div className="intro-screen" aria-label="Plus On">
      <div className={`intro-wordmark ${phase === "wordmark" ? "intro-wordmark-enter" : "intro-wordmark-fade"}`} aria-hidden="true">
        <span>Plus</span><span>On</span>
      </div>
      {(phase === "transition" || phase === "covered") && <div className="intro-plus-wipe" aria-hidden="true" />}
    </div>
  );
}
