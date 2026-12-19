# ChessVision

Türkçe satranç çalışma ve pozisyon analizi arayüzü.

## Özellikler
- Kullanıcının açık izniyle ayrı bir tarayıcı penceresini paylaşma.
- Tarayıcı içinde çalışan Fenshot + ONNX Runtime ile 2D satranç tahtasını ve taşları tanıma.
- Güven seviyesi düşük sonuçlarda pozisyonu otomatik kabul etmeme.
- Pozisyonu FEN'e çevirme ve Stockfish 19 Lite ile yerel analiz.
- En iyi hamleyi Türkçe taş adı ve kare koordinatlarıyla gösterme: ör. "Atı g1 karesinden f3 karesine taşı."
- Tarama aralığını düşük tutma; Stockfish tek iş parçacıklı Web Worker'da çalışır.

## Yerel geliştirme
```bash
npm install
npm run dev
```
Uygulama `http://localhost:3000` adresinde açılır.

## Derleme varlıkları
`npm run build` öncesinde `scripts/copy-engine.mjs`, Stockfish Lite motor dosyalarını, Fenshot ONNX modelini ve ONNX Runtime WebAssembly dosyalarını `public/` altına kopyalar. İlk tanıma isteğine kadar model/runtime indirilmez.

## Önemli notlar
- Ekran paylaşımı tarayıcı izin penceresiyle başlatılır. Kullanıcı satranç penceresini seçmelidir.
- Görüntü ve tanıma yerel tarayıcıda işlenir; ekran görüntüsü uygulama sunucusuna gönderilmez.
- Otomatik hamle sırası takibi ilk taramada seçilen renge dayanır; her doğrulanmış yeni tahta konumunda sıra değiştirilir. Kullanıcı gerekirse rengi elle düzeltebilir.
- Tanıma 2D, düz ekran görüntüleri için tasarlanmıştır; 3D/perspektifli tahtalarda sonuç vermeyebilir.
- Hamle önerisi bir analiz çıktısıdır; taşları otomatik oynatmaz.

## Lisanslar
- ChessVision uygulama kodu: proje lisansı ayrıca tanımlanmadı.
- Stockfish.js: GPL-3.0.
- Fenshot: MIT.
- ONNX Runtime Web: MIT.
