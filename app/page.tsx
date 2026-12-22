"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  Lightbulb,
  Menu,
  MessageSquare,
  PanelLeft,
  PanelLeftClose,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };
type Chat = { id: string; title: string; messages: Message[]; updatedAt: number };

const starterPrompts = [
  { label: "Bir fikir geliştirelim", description: "Aklındaki düşünceyi projeye dönüştür.", prompt: "Birlikte geliştirebileceğimiz özgün bir proje fikri bulalım.", icon: Lightbulb, tag: "FİKİR" },
  { label: "Yeni bir şey öğren", description: "Karmaşık konuları anlaşılır hâle getir.", prompt: "Bana bugün öğrenebileceğim ilginç bir konuyu basitçe anlat.", icon: BookOpen, tag: "KEŞFET" },
  { label: "Birlikte yazalım", description: "Metinlerini düzenle ve güçlendir.", prompt: "Bir metin yazmama ve onu daha iyi hâle getirmeme yardım et.", icon: PenLine, tag: "ÜRET" },
  { label: "Günü planlayalım", description: "Yapılacakları net bir plana dönüştür.", prompt: "Bugün için gerçekçi ve düzenli bir çalışma planı oluşturalım.", icon: Sparkles, tag: "PLANLA" },
];

function makeChat(): Chat {
  return { id: crypto.randomUUID(), title: "Yeni sohbet", messages: [], updatedAt: Date.now() };
}

function getChatGroup(timestamp: number): string {
  const now = new Date();
  const date = new Date(timestamp);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (day === today) return "Bugün";
  if (day === today - 86_400_000) return "Dün";
  return "Önceki sohbetler";
}

export default function Home() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copied, setCopied] = useState(-1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const active = chats.find((chat) => chat.id === activeId);
  const messages = active?.messages ?? [];

  useEffect(() => {
    try {
      const raw = localStorage.getItem("pluson-chats");
      if (raw) {
        const saved = JSON.parse(raw) as Chat[];
        const valid = Array.isArray(saved)
          ? saved.filter((chat) => chat && typeof chat.id === "string" && Array.isArray(chat.messages))
          : [];
        if (valid.length) {
          setChats(valid);
          setActiveId(valid[0].id);
          setHydrated(true);
          return;
        }
      }
    } catch {
      // Corrupt local history is ignored; a fresh conversation is created below.
    }
    const first = makeChat();
    setChats([first]);
    setActiveId(first.id);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("pluson-chats", JSON.stringify(chats));
    } catch {
      // The app remains usable even when browser storage is unavailable.
    }
  }, [chats, hydrated]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy]);

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  const groupedChats = useMemo(() => {
    const query = historySearch.trim().toLocaleLowerCase("tr");
    const sorted = [...chats]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((chat) => !query || chat.title.toLocaleLowerCase("tr").includes(query));
    const order = ["Bugün", "Dün", "Önceki sohbetler"];
    return order
      .map((label) => ({ label, items: sorted.filter((chat) => getChatGroup(chat.updatedAt) === label) }))
      .filter((group) => group.items.length > 0);
  }, [chats, historySearch]);

  function newChat() {
    const chat = makeChat();
    setChats((current) => [chat, ...current]);
    setActiveId(chat.id);
    setInput("");
    setHistorySearch("");
    setMobileOpen(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function updateMessages(id: string, next: Message[]) {
    setChats((current) =>
      current.map((chat) =>
        chat.id === id
          ? {
              ...chat,
              messages: next,
              title: chat.messages.length
                ? chat.title
                : next.find((message) => message.role === "user")?.content.slice(0, 36) || "Yeni sohbet",
              updatedAt: Date.now(),
            }
          : chat,
      ),
    );
  }

  async function send(text = input) {
    const value = text.trim();
    if (!value || busy || !activeId) return;

    const id = activeId;
    const next: Message[] = [...messages, { role: "user", content: value }];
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
      if (typeof data.reply !== "string") throw new Error("Asistandan geçerli bir yanıt alınamadı.");
      updateMessages(id, [...next, { role: "assistant", content: data.reply }]);
    } catch (error) {
      updateMessages(id, [
        ...next,
        {
          role: "assistant",
          content: "Yanıt alınamadı. " + (error instanceof Error ? error.message : "Lütfen yeniden dene."),
        },
      ]);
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
      return;
    }
    setChats(remaining);
    if (activeId === id) setActiveId(remaining[0].id);
  }

  async function copyMessage(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      window.setTimeout(() => setCopied(-1), 1500);
    } catch {
      setCopied(-1);
    }
  }

  return (
    <main className="shell">
      <aside className={`sidebar ${sidebarOpen ? "open" : "closed"} ${mobileOpen ? "mobile-show" : ""}`}>
        <div className="sidebar-top">
          <div className="brand-row">
            <div className="brand-symbol" aria-hidden="true"><span /></div>
            <span className="brand-name">Plus On</span>
            <button
              className="icon-btn sidebar-toggle"
              onClick={() => setSidebarOpen(false)}
              aria-label="Kenar çubuğunu daralt"
              aria-expanded={sidebarOpen}
            >
              <PanelLeftClose size={18} />
            </button>
            <button className="icon-btn mobile-close" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat">
              <X size={19} />
            </button>
          </div>
          <button className="new-chat" onClick={newChat}>
            <span className="new-chat-icon"><Plus size={17} /></span>
            <span>Yeni sohbet</span>
            <span className="new-chat-shortcut">N</span>
          </button>
        </div>

        <div className="history-heading">
          <span>SOHBET GEÇMİŞİ</span>
        </div>
        <label className="history-search">
          <Search size={15} />
          <input
            value={historySearch}
            onChange={(event) => setHistorySearch(event.target.value)}
            placeholder="Sohbetlerde ara"
            aria-label="Sohbetlerde ara"
          />
          {historySearch && (
            <button type="button" onClick={() => setHistorySearch("")} aria-label="Aramayı temizle">
              <X size={14} />
            </button>
          )}
        </label>

        <div className="history-list">
          {!groupedChats.length ? (
            <div className="history-empty">
              {historySearch ? "Eşleşen sohbet bulunamadı." : "Henüz sohbet yok."}
            </div>
          ) : (
            groupedChats.map((group) => (
              <section className="history-group" key={group.label}>
                <div className="group-label">{group.label}</div>
                {group.items.map((chat) => (
                  <div key={chat.id} className={`history-item ${chat.id === activeId ? "selected" : ""}`}>
                    <button
                      className="history-select"
                      onClick={() => {
                        setActiveId(chat.id);
                        setMobileOpen(false);
                      }}
                      title={chat.title}
                    >
                      <MessageSquare size={15} />
                      <span>{chat.title}</span>
                    </button>
                    <button
                      className="delete-chat"
                      title="Sohbeti sil"
                      aria-label={`${chat.title} sohbetini sil`}
                      onClick={() => removeChat(chat.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </section>
            ))
          )}
        </div>

        <div className="sidebar-bottom">
          <div className="profile-avatar">+</div>
          <div className="profile-info">
            <strong>Plus On</strong>
            <span>Kişisel alanın</span>
          </div>
          <div className="storage-indicator" title="Sohbetler bu cihazda saklanır"><span /></div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setMobileOpen(true)} aria-label="Menüyü aç">
            <Menu size={20} />
          </button>
          {!sidebarOpen && (
            <button
              className="icon-btn desktop-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Kenar çubuğunu aç"
            >
              <PanelLeft size={19} />
            </button>
          )}
          <div className="top-context">
            <span className="top-kicker">PLUS ON</span>
            <strong>{active?.title || "Yeni sohbet"}</strong>
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-mark" aria-hidden="true"><span /></div>
        </header>

        <div className="conversation">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-emblem"><span /></div>
              <div className="welcome-eyebrow"><span /> BİRLİKTE ÜRETELİM</div>
              <h1>Düşüncelerini<br /><em>birlikte şekillendirelim.</em></h1>
              <p>Merak ettiklerini sor, fikirlerini geliştir, aklındakileri hayata geçir.</p>
              <div className="prompt-grid">
                {starterPrompts.map((prompt) => {
                  const Icon = prompt.icon;
                  return (
                    <button key={prompt.tag} className="prompt-card" onClick={() => send(prompt.prompt)}>
                      <span className="prompt-icon"><Icon size={18} /></span>
                      <span className="prompt-copy">
                        <span className="prompt-tag">{prompt.tag}</span>
                        <strong>{prompt.label}</strong>
                        <small>{prompt.description}</small>
                      </span>
                      <ArrowUpRight className="prompt-arrow" size={17} />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="message-list">
              {messages.map((message, index) => (
                <article className={`message ${message.role}`} key={`${activeId}-${index}`}>
                  <div className="message-avatar">
                    {message.role === "assistant" ? <span>+</span> : <UserRound size={16} />}
                  </div>
                  <div className="message-body">
                    <div className="message-author">{message.role === "assistant" ? "Plus On" : "Sen"}</div>
                    <div className="message-text">{message.content}</div>
                    {message.role === "assistant" && (
                      <button className="copy-btn" onClick={() => copyMessage(message.content, index)}>
                        {copied === index ? <Check size={14} /> : <Copy size={14} />}
                        {copied === index ? "Kopyalandı" : "Kopyala"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {busy && (
                <article className="message assistant">
                  <div className="message-avatar"><span>+</span></div>
                  <div className="message-body">
                    <div className="message-author">Plus On</div>
                    <div className="typing" aria-label="Yanıt hazırlanıyor"><i /><i /><i /></div>
                  </div>
                </article>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="composer-wrap">
          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                event.currentTarget.style.height = "auto";
                event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 160)}px`;
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              placeholder="Plus On'a bir şey sor..."
              rows={1}
              aria-label="Mesajını yaz"
            />
            <button className="send-btn" disabled={!input.trim() || busy} aria-label="Mesajı gönder">
              <ArrowUp size={19} />
            </button>
          </form>
          <div className="composer-meta">
            <span>Yanıtlar bazen hatalı olabilir; önemli bilgileri kontrol et.</span>
            <span className="keyboard-hint">Göndermek için <kbd>Enter</kbd></span>
          </div>
        </div>
      </section>

      {mobileOpen && (
        <button className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat" />
      )}
    </main>
  );
}
