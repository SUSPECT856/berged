# ChessVision

Türkçe satranç çalışma ve konum analizi arayüzü.

## Özellikler
- Kullanıcının açık izniyle ayrı bir tarayıcı penceresini paylaşma.
- Tarayıcı içinde Fenshot + ONNX Runtime ile 2D satranç tahtası ve taş tanıma.
- Tahtanın alt tarafından oyuncu rengini algılama; tanıma kütüphanesinin yön bilgisini kullanarak tahtayı oyuncunun bakış yönünde gösterme.
- Oyun standart başlangıç pozisyonundaysa ilk sırayı otomatik belirleme.
- Oyun ortasında bağlanıldığında mevcut sırayı tek seferlik onaylatma.
- Sonraki pozisyon değişikliklerinde yasal satranç hamlelerini karşılaştırarak hamleyi yapan rengi belirleme.
- Yalnızca algılanan oyuncunun sırası geldiğinde Stockfish önerisi gösterme; rakibin sırası geldiğinde önceki öneriyi temizleme.
- Stockfish Lite tek iş parçacıklı WASM motorundan ilk varyantları anlık gösterme ve arama ilerledikçe öneriyi güncelleme.
- 0,4–1,8 saniye arası ayarlanabilir analiz süresi.
- Güven seviyesi düşük görüntülerde pozisyonu otomatik kabul etmeme.

## Yerel geliştirme
```bash
npm install
npm run dev
```
Uygulama `http://localhost:3000` adresinde açılır.

## Derleme varlıkları
`npm run build` öncesinde `scripts/copy-engine.mjs`, Stockfish Lite motor dosyalarını, Fenshot ONNX modelini ve ONNX Runtime WebAssembly dosyalarını `public/` altına kopyalar.

## Önemli notlar
- Ekran paylaşımı tarayıcı izin penceresiyle başlatılır. Kullanıcı satranç penceresini seçmelidir.
- Görüntü ve tanıma yerel tarayıcıda işlenir; ekran görüntüsü uygulama sunucusuna gönderilmez.
- Hamle yönlendirmesi yalnızca analiz içindir; uygulama taşları otomatik oynatmaz.
- Ekran paylaşımı oyun ortasında açılırsa, tahtadan hangi rengin kullanıcıya ait olduğu bulunur; kimin sırası olduğu ise ilk konum değişikliğinde yasal hamle karşılaştırmasıyla öğrenilir. İlk hamle gelmeden öneri almak için sıranın bir kez onaylanması gerekir.
- Birden fazla hamle tek tarama aralığında gerçekleşirse sıra takibi belirsizleşebilir; uygulama yanlış öneri vermek yerine yeniden doğrulama ister.
- Tanıma 2D, düz ekran görüntülerine yöneliktir; 3D/perspektifli tahtalarda garanti vermez.

## Lisanslar
- Stockfish.js: GPL-3.0.
- Fenshot: MIT.
- ONNX Runtime Web: MIT.
