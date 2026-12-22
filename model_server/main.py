import os
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel

BASE_MODEL = os.getenv("BASE_MODEL", "Qwen/Qwen3-0.6B")
ADAPTER_PATH = os.getenv("ADAPTER_PATH", "/models/PlusOnAI")
MODEL_TOKEN = os.getenv("MODEL_TOKEN", "")
device = "cuda" if torch.cuda.is_available() else "cpu"
dtype = torch.float16 if device == "cuda" else torch.float32

tokenizer = AutoTokenizer.from_pretrained(BASE_MODEL)
base = AutoModelForCausalLM.from_pretrained(BASE_MODEL, torch_dtype=dtype, device_map="auto" if device == "cuda" else None)
model = PeftModel.from_pretrained(base, ADAPTER_PATH)
model.eval()

app = FastAPI(title="Plus On Model API")

class ChatRequest(BaseModel):
    messages: list[dict[str, str]]

@app.get("/health")
def health():
    return {"ok": True, "device": device}

@app.post("/chat")
def chat(body: ChatRequest, authorization: str | None = Header(default=None)):
    if MODEL_TOKEN and authorization != f"Bearer {MODEL_TOKEN}":
        raise HTTPException(status_code=401, detail="Unauthorized")
    clean = []
    for msg in body.messages[-20:]:
        role = msg.get("role")
        content = msg.get("content", "")
        if role in ("user", "assistant") and isinstance(content, str):
            clean.append({"role": role, "content": content[:8000]})
    if not clean or clean[-1]["role"] != "user":
        raise HTTPException(status_code=400, detail="Son mesaj kullanıcı mesajı olmalı.")
    messages = [{"role": "system", "content": "Sen Plus On adında yardımcı, dürüst ve açık konuşan bir yapay zekâ asistanısın. Kullanıcı Türkçe yazıyorsa Türkçe yanıt ver. Bilmediğin şeyleri uydurma."}] + clean
    prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    inputs = tokenizer(prompt, return_tensors="pt").to(model.device)
    with torch.inference_mode():
        output = model.generate(**inputs, max_new_tokens=512, do_sample=True, temperature=0.7, top_p=0.9, repetition_penalty=1.08, pad_token_id=tokenizer.eos_token_id)
    generated = output[0][inputs["input_ids"].shape[-1]:]
    reply = tokenizer.decode(generated, skip_special_tokens=True).strip()
    return {"reply": reply or "Bu sefer yanıt oluşturamadım. Bir kez daha dener misin?"}
