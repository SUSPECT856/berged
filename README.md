# Plus On AI

ChatGPT benzeri Plus On arayüzü. Next.js web uygulaması, kendi Qwen + LoRA model sunucusuna bağlanır.

## Yerel geliştirme

```bash
npm install
cp .env.example .env.local
npm run dev
```

Uygulama http://localhost:3000 adresinde açılır. Model sunucusu bağlanana kadar arayüz çalışır; gönderilen mesajlarda bağlantı uyarısı gösterir.

## Kendi modelini bağlama

Vercel yalnızca web arayüzünü çalıştırır. Qwen ağırlıkları ve LoRA adaptörü GPU bulunan ayrı bir Python sunucusunda çalışmalıdır. Sunucuda `model_server/` klasöründeki FastAPI uygulamasını çalıştırın. `PLUSON_MODEL_URL` değerini bu sunucunun herkese açık HTTPS adresi olarak ayarlayın. Sunucu URL'sinin sonuna `/chat` eklemeyin.

Model sunucusunda:

- `BASE_MODEL=Qwen/Qwen3-0.6B`
- `ADAPTER_PATH=/models/PlusOnAI` (LoRA dosyalarının bulunduğu klasör)
- `MODEL_TOKEN` (isteğe bağlı erişim anahtarı)

Vercel Environment Variables bölümüne `PLUSON_MODEL_URL` ve aynı token'ı `PLUSON_MODEL_TOKEN` olarak ekleyin.

> Colab kalıcı sunucu değildir; oturum kapandığında model bağlantısı kesilir. Kalıcı kullanım için GPU sunucusu gerekir. Model dosyalarını GitHub'a koymayın.
