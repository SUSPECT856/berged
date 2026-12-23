"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, Copy, Menu, MessageSquare, Plus, Trash2, X, Sparkles, Compass, PenLine, Lightbulb } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };
type Chat = { id: string; title: string; messages: Message[]; updatedAt: number };

const suggestions = [
  { label: "Bir konuyu keşfet", detail: "Karmaşık bir şeyi anlaşılır hale getir", prompt: "Merak ettiğim bir konuyu açık ve anlaşılır şekilde anlat.", icon: Compass },
  { label: "Bir fikir tasarla", detail: "Aklımdaki fikri birlikte geliştirelim", prompt: "Benimle yeni ve özgün bir proje fikri geliştirelim.", icon: Lightbulb },
  { label: "Kelimelere dök", detail: "Yaz, düzenle veya yeni bir başlangıç yap", prompt: "Bir metin oluşturmama veya düzenlememe yardım et.", icon: PenLine },
];

function makeChat(): Chat {
  return { id: crypto.randomUUID(), title: "Yeni sohbet", messages: [], updatedAt: Date.now() };
}

export default function Home() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [copied, setCopied] = useState(-1);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const active = chats.find((chat) => chat.id === activeId);
  const messages = active?.messages ?? [];

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("pluson-chats") || "[]") as Chat[];
      if (Array.isArray(saved) && saved.length) {
        const valid = saved.filter((chat) => chat && typeof chat.id === "string" && Array.isArray(chat.messages));
        if (valid.length) { setChats(valid); setActiveId(valid[0].id); setHydrated(true); return; }
      }
    } catch {}
    const first = makeChat(); setChats([first]); setActiveId(first.id); setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem("pluson-chats", JSON.stringify(chats)); } catch {}
  }, [chats, hydrated]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, busy]);

  function newChat() {
    const chat = makeChat(); setChats((current) => [chat, ...current]); setActiveId(chat.id);
    setInput(""); setMobileOpen(false); requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function updateMessages(id: string, next: Message[]) {
    setChats((current) => current.map((chat) => chat.id === id ? {
      ...chat, messages: next,
      title: chat.messages.length ? chat.title : (next.find((item) => item.role === "user")?.content.slice(0, 38) || "Yeni sohbet"),
      updatedAt: Date.now(),
    } : chat));
  }

  async function send(text = input) {
    const value = text.trim();
    if (!value || busy || !activeId) return;
    const id = activeId; const next = [...messages, { role: "user" as const, content: value }];
    updateMessages(id, next); setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setBusy(true);
    try {
      const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Bir hata oluştu.");
      if (typeof data.reply !== "string") throw new Error("Geçerli bir yanıt alınamadı.");
      updateMessages(id, [...next, { role: "assistant", content: data.reply }]);
    } catch (error) {
      updateMessages(id, [...next, { role: "assistant", content: "Yanıt alınamadı. " + (error instanceof Error ? error.message : "Lütfen yeniden dene.") }]);
    } finally { setBusy(false); }
  }

  function removeChat(id: string) {
    const remaining = chats.filter((chat) => chat.id !== id);
    if (!remaining.length) { const fresh = makeChat(); setChats([fresh]); setActiveId(fresh.id); }
    else { setChats(remaining); if (activeId === id) setActiveId(remaining[0].id); }
  }

  async function copyMessage(text: string, index: number) {
    try { await navigator.clipboard.writeText(text); setCopied(index); window.setTimeout(() => setCopied(-1), 1300); } catch {}
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : "sidebar-hidden"} ${mobileOpen ? "sidebar-mobile-open" : ""}`}>
        <div className="sidebar-head">
          <a className="wordmark" href="/" aria-label="Plus On ana sayfa"><span className="wordmark-plus">+</span><span>Plus On</span></a>
          <button className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat"><X size={18} /></button>
        </div>
        <button className="new-chat-button" onClick={newChat}><Plus size={17} /><span>Yeni sohbet</span></button>
        <div className="history-label">GEÇMİŞ</div>
        <div className="chat-history">
          {chats.slice().sort((a,b) => b.updatedAt-a.updatedAt).map((chat) => (
            <div className={`chat-row ${chat.id === activeId ? "chat-row-active" : ""}`} key={chat.id}>
              <button className="chat-open" onClick={() => { setActiveId(chat.id); setMobileOpen(false); }}><MessageSquare size={15} /><span>{chat.title}</span></button>
              <button className="chat-delete" onClick={() => removeChat(chat.id)} aria-label="Sohbeti sil" title="Sohbeti sil"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <div className="sidebar-foot"><span className="status-dot" /> Bu cihazda saklanır</div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setMobileOpen(true)} aria-label="Menüyü aç"><Menu size={21} /></button>
          {!sidebarOpen && <button className="icon-button desktop-menu-button" onClick={() => setSidebarOpen(true)} aria-label="Kenar çubuğunu aç"><Menu size={19} /></button>}
          <div className="topbar-title">{messages.length ? active?.title : "Yeni sohbet"}</div>
          <div className="topbar-context"><span className="context-pulse" /> DÜŞÜNCE ALANI <span className="context-divider">/</span> 01</div>
          <button className="icon-button topbar-action" onClick={newChat} aria-label="Yeni sohbet"><Plus size={20} /></button>
        </header>

        <div className="chat-scroll">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-copy">
                <div className="eyebrow"><Sparkles size={13} /> FİKRİNİN DEVAMINI GETİR</div>
                <h1>Her şey bir<br /><em>merakla</em> başlar<span className="heading-period">.</span></h1>
                <p>Aklındaki soruyu, yarım kalan fikri ya da yeni bir başlangıcı buraya bırak.</p>
                <div className="suggestions">
                  {suggestions.map((suggestion, index) => {
                    const Icon = suggestion.icon;
                    return <button key={suggestion.label} onClick={() => send(suggestion.prompt)}>
                      <span className="suggestion-icon"><Icon size={17} /></span>
                      <span className="suggestion-copy"><strong>{suggestion.label}</strong><small>{suggestion.detail}</small></span>
                      <span className="suggestion-number">0{index + 1}</span>
                    </button>;
                  })}
                </div>
              </div>
              <div className="orbit-art" aria-hidden="true">
                <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" />
                <div className="orbit-core"><span>+</span></div><i className="orbit-node node-one" /><i className="orbit-node node-two" /><i className="orbit-node node-three" />
                <span className="orbit-caption">IDEA / IN MOTION</span>
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message, index) => (
                <article className={`message message-${message.role}`} key={`${activeId}-${index}`}>
                  <div className="message-name">{message.role === "assistant" ? <><span className="assistant-mark">+</span> Plus On</> : "SEN"}</div>
                  <div className="message-content">{message.content}</div>
                  {message.role === "assistant" && <button className="copy-button" onClick={() => copyMessage(message.content,index)}>{copied === index ? <Check size={14} /> : <Copy size={14} />}{copied === index ? "Kopyalandı" : "Kopyala"}</button>}
                </article>
              ))}
              {busy && <article className="message message-assistant"><div className="message-name"><span className="assistant-mark">+</span> Plus On</div><div className="typing"><i /><i /><i /></div></article>}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="composer-area">
          <form className="composer" onSubmit={(event) => { event.preventDefault(); send(); }}>
            <span className="composer-plus">+</span>
            <textarea ref={textareaRef} value={input} rows={1} placeholder="Aklından geçenleri yaz..." aria-label="Mesaj yaz"
              onChange={(event) => { setInput(event.target.value); event.currentTarget.style.height = "auto"; event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 160)}px`; }}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} />
            <button className="send-button" disabled={!input.trim() || busy} aria-label="Gönder"><ArrowUp size={19} /></button>
          </form>
          <div className="composer-note">PLUS ON · Birlikte düşün, birlikte üret.</div>
        </div>
      </section>
      {mobileOpen && <button className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat" />}
    </main>
  );
}
