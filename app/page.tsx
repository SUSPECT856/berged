"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Plus, MessageSquare, PanelLeftClose, PanelLeft, Sparkles, Trash2, Copy, Check, Bot, UserRound, Menu, X } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };
type Chat = { id: string; title: string; messages: Message[]; updatedAt: number };

const starterPrompts = ["Bana yeni bir proje fikri bul", "Karmaşık bir konuyu basitçe anlat", "Bugün öğrenebileceğim ilginç bir şey söyle", "Bir metni birlikte geliştirelim"];

function makeChat(): Chat { return { id: crypto.randomUUID(), title: "Yeni sohbet", messages: [], updatedAt: Date.now() }; }

export default function Home() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copied, setCopied] = useState(-1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const active = chats.find(c => c.id === activeId);
  const messages = active?.messages ?? [];

  useEffect(() => {
    const raw = localStorage.getItem("pluson-chats");
    if (raw) {
      try { const saved = JSON.parse(raw) as Chat[]; if (saved.length) { setChats(saved); setActiveId(saved[0].id); return; } } catch {}
    }
    const first = makeChat(); setChats([first]); setActiveId(first.id);
  }, []);
  useEffect(() => { if (chats.length) localStorage.setItem("pluson-chats", JSON.stringify(chats)); }, [chats]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, busy]);

  const grouped = useMemo(() => {
    const sorted = [...chats].sort((a,b) => b.updatedAt-a.updatedAt);
    return [{ label: "Bugün", items: sorted }];
  }, [chats]);

  function newChat() { const c = makeChat(); setChats(prev => [c,...prev]); setActiveId(c.id); setInput(""); setMobileOpen(false); }
  function updateMessages(id: string, next: Message[]) { setChats(prev => prev.map(c => c.id === id ? { ...c, messages: next, title: c.messages.length ? c.title : (next.find(m=>m.role==="user")?.content.slice(0,34) || "Yeni sohbet"), updatedAt: Date.now() } : c)); }
  async function send(text = input) {
    const value = text.trim(); if (!value || busy || !activeId) return;
    const id = activeId; const next: Message[] = [...messages, { role: "user", content: value }];
    updateMessages(id, next); setInput(""); setBusy(true);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bir hata oluştu.");
      updateMessages(id, [...next, { role: "assistant", content: data.reply }]);
    } catch (e) {
      updateMessages(id, [...next, { role: "assistant", content: "Model bağlantısı kurulamadı. " + (e instanceof Error ? e.message : "Lütfen tekrar dene.") }]);
    } finally { setBusy(false); }
  }
  function removeChat(id: string) {
    const rest = chats.filter(c=>c.id!==id); if (!rest.length) { const c=makeChat(); setChats([c]); setActiveId(c.id); } else { setChats(rest); if (activeId===id) setActiveId(rest[0].id); }
  }
  async function copy(text: string, index: number) { await navigator.clipboard.writeText(text); setCopied(index); setTimeout(()=>setCopied(-1),1500); }

  return <main className="shell">
    <aside className={`sidebar ${sidebarOpen ? "open" : "closed"} ${mobileOpen ? "mobile-show" : ""}`}>
      <div className="brand-row"><div className="brand-mark">+</div><span className="brand-name">Plus On</span><button className="icon-btn sidebar-toggle" onClick={()=>setSidebarOpen(false)} aria-label="Menüyü daralt"><PanelLeftClose size={18}/></button><button className="icon-btn mobile-close" onClick={()=>setMobileOpen(false)} aria-label="Menüyü kapat"><X size={19}/></button></div>
      <button className="new-chat" onClick={newChat}><Plus size={18}/> Yeni sohbet</button>
      <div className="history-label">SOHBETLER</div>
      <div className="history-list">{grouped.map(group=><section key={group.label}><div className="group-label">{group.label}</div>{group.items.map(chat=><div key={chat.id} className={`history-item ${chat.id===activeId?"selected":""}`}><button className="history-select" onClick={()=>{setActiveId(chat.id);setMobileOpen(false)}}><MessageSquare size={16}/><span>{chat.title}</span></button><button className="delete-chat" title="Sohbeti sil" onClick={()=>removeChat(chat.id)}><Trash2 size={14}/></button></div>)}</section>)}</div>
      <div className="sidebar-bottom"><div className="profile-avatar">P</div><div className="profile-info"><strong>Plus On</strong><span>Kişisel asistan</span></div><span className="status-dot"/></div>
    </aside>
    <section className="main-panel">
      <header className="topbar"><button className="icon-btn menu-btn" onClick={()=>setMobileOpen(true)} aria-label="Menüyü aç"><Menu size={20}/></button>{!sidebarOpen && <button className="icon-btn desktop-menu" onClick={()=>setSidebarOpen(true)} aria-label="Kenar çubuğunu aç"><PanelLeft size={19}/></button>}<div className="top-title">Plus On <span>AI</span></div><div className="top-spacer"/><div className="model-pill"><span/> Plus On modeli</div></header>
      <div className="conversation">
        {messages.length===0 ? <div className="welcome"><div className="welcome-icon"><Sparkles size={25}/></div><div className="eyebrow">YENİ NESİL KİŞİSEL ASİSTAN</div><h1>Merhaba, bugün<br/><em>ne yapalım?</em></h1><p>Fikirlerini geliştirelim, sorularını çözelim ve birlikte üretelim.</p><div className="prompt-grid">{starterPrompts.map((p,i)=><button key={p} className="prompt-card" onClick={()=>send(p)}><span>{p}</span><ArrowUp size={16}/></button>)}</div></div> :
        <div className="message-list">{messages.map((m,i)=><article className={`message ${m.role}`} key={i}><div className="message-avatar">{m.role==="assistant"?<span>+</span>:<UserRound size={17}/>}</div><div className="message-body"><div className="message-author">{m.role==="assistant"?"Plus On":"Sen"}</div><div className="message-text">{m.content}</div>{m.role==="assistant"&&<button className="copy-btn" onClick={()=>copy(m.content,i)}>{copied===i?<Check size={14}/>:<Copy size={14}/>} {copied===i?"Kopyalandı":"Kopyala"}</button>}</div></article>)}{busy&&<article className="message assistant"><div className="message-avatar"><span>+</span></div><div className="message-body"><div className="message-author">Plus On</div><div className="typing"><i/><i/><i/></div></div></article>}<div ref={bottomRef}/></div>}
      </div>
      <div className="composer-wrap"><form className="composer" onSubmit={e=>{e.preventDefault();send()}}><textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send()}}} placeholder="Plus On'a bir şey sor..." rows={1}/><button className="send-btn" disabled={!input.trim()||busy} aria-label="Gönder"><ArrowUp size={19}/></button></form><div className="disclaimer">Plus On AI hata yapabilir. Önemli bilgileri kontrol et.</div></div>
    </section>
    {mobileOpen&&<button className="mobile-scrim" onClick={()=>setMobileOpen(false)} aria-label="Menüyü kapat"/>}
  </main>;
}
