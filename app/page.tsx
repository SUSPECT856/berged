"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, Copy, Menu, MessageSquare, Plus, Trash2, X } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };
type Chat = { id: string; title: string; messages: Message[]; updatedAt: number };

const suggestions = [
  { label: "Bilgi edin", prompt: "Merak ettiğim bir konuyu açıkla." },
  { label: "Bir fikir geliştir", prompt: "Benimle yeni bir proje fikri geliştirelim." },
  { label: "Yaz veya düzenle", prompt: "Bir metin yazmama veya düzenlememe yardım et." },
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
        if (valid.length) {
          setChats(valid);
          setActiveId(valid[0].id);
          setHydrated(true);
          return;
        }
      }
    } catch {}
    const first = makeChat();
    setChats([first]);
    setActiveId(first.id);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem("pluson-chats", JSON.stringify(chats)); } catch {}
  }, [chats, hydrated]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy]);

  function newChat() {
    const chat = makeChat();
    setChats((current) => [chat, ...current]);
    setActiveId(chat.id);
    setInput("");
    setMobileOpen(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function updateMessages(id: string, next: Message[]) {
    setChats((current) => current.map((chat) => chat.id === id ? {
      ...chat,
      messages: next,
      title: chat.messages.length ? chat.title : (next.find((item) => item.role === "user")?.content.slice(0, 38) || "Yeni sohbet"),
      updatedAt: Date.now(),
    } : chat));
  }

  async function send(text = input) {
    const value = text.trim();
    if (!value || busy || !activeId) return;
    const id = activeId;
    const next = [...messages, { role: "user" as const, content: value }];
    updateMessages(id, next);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setBusy(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Bir hata oluştu.");
      if (typeof data.reply !== "string") throw new Error("Geçerli bir yanıt alınamadı.");
      updateMessages(id, [...next, { role: "assistant", content: data.reply }]);
    } catch (error) {
      updateMessages(id, [...next, {
        role: "assistant",
        content: "Yanıt alınamadı. " + (error instanceof Error ? error.message : "Lütfen yeniden dene."),
      }]);
    } finally {
      setBusy(false);
    }
  }

  function removeChat(id: string) {
    const remaining = chats.filter((chat) => chat.id !== id);
    if (!remaining.length) {
      const fresh = makeChat();
      setChats([fresh]);
      setActiveId(fresh.id);
    } else {
      setChats(remaining);
      if (activeId === id) setActiveId(remaining[0].id);
    }
  }

  async function copyMessage(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      window.setTimeout(() => setCopied(-1), 1300);
    } catch {}
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : "sidebar-hidden"} ${mobileOpen ? "sidebar-mobile-open" : ""}`}>
        <div className="sidebar-head">
          <a className="wordmark" href="/" aria-label="Plus On ana sayfa"><span className="wordmark-plus">+</span><span>Plus On</span></a>
          <button className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat"><X size={18} /></button>
        </div>
        <button className="new-chat-button" onClick={newChat}><Plus size={17} /><span>Yeni sohbet</span></button>
        <div className="history-label">SOHBETLER</div>
        <div className="chat-history">
          {chats.slice().sort((a,b) => b.updatedAt-a.updatedAt).map((chat) => (
            <div className={`chat-row ${chat.id === activeId ? "chat-row-active" : ""}`} key={chat.id}>
              <button className="chat-open" onClick={() => { setActiveId(chat.id); setMobileOpen(false); }}>
                <MessageSquare size={15} /><span>{chat.title}</span>
              </button>
              <button className="chat-delete" onClick={() => removeChat(chat.id)} aria-label="Sohbeti sil" title="Sohbeti sil"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <div className="sidebar-foot"><span className="status-dot" /> Sohbetlerin bu cihazda saklanır</div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setMobileOpen(true)} aria-label="Menüyü aç"><Menu size={21} /></button>
          {!sidebarOpen && <button className="icon-button desktop-menu-button" onClick={() => setSidebarOpen(true)} aria-label="Kenar çubuğunu aç"><Menu size={19} /></button>}
          <div className="topbar-title">{messages.length ? active?.title : "Yeni sohbet"}</div>
          <div className="topbar-wordmark"><span className="topbar-spark">✦</span> Plus On</div>
          <button className="icon-button topbar-action" onClick={newChat} aria-label="Yeni sohbet"><MessageSquare size={20} /></button>
        </header>

        <div className="chat-scroll">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-mark">+</div>
              <h1>Bugün ne yapmak istersin?</h1>
              <p>Bir şey sor. Bir fikir paylaş. Birlikte ilerleyelim.</p>
              <div className="suggestions">
                {suggestions.map((suggestion) => <button key={suggestion.label} onClick={() => send(suggestion.prompt)}>{suggestion.label}<span>↗</span></button>)}
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message, index) => (
                <article className={`message message-${message.role}`} key={`${activeId}-${index}`}>
                  <div className="message-name">{message.role === "assistant" ? <><span className="assistant-mark">+</span> Plus On</> : "Sen"}</div>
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
            <textarea
              ref={textareaRef}
              value={input}
              rows={1}
              placeholder="Plus On'a mesaj yaz..."
              aria-label="Mesaj yaz"
              onChange={(event) => {
                setInput(event.target.value);
                event.currentTarget.style.height = "auto";
                event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 160)}px`;
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); }
              }}
            />
            <button className="send-button" disabled={!input.trim() || busy} aria-label="Gönder"><ArrowUp size={19} /></button>
          </form>
          <div className="composer-note">Plus On bazen hata yapabilir. Önemli bilgileri kontrol et.</div>
        </div>
      </section>
      {mobileOpen && <button className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat" />}
    </main>
  );
}
