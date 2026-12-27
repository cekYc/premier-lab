# Geliştirme notları

Bu dosya, depoda kod yazan yapay zekâ araçları ve yeni katkıcılar içindir.

- Next.js sürümü yenidir; bildiğiniz kurallar değişmiş olabilir. Kod yazmadan önce
  `node_modules/next/dist/docs/` altındaki ilgili sayfayı okuyun.
- Hesaplamalar `lib/analysis` içindedir ve saftır: dosya okumaz, saat ya da ağ kullanmaz.
- Bilinmeyen veri `undefined` ya da `null` kalır, hiçbir zaman 0 yazılmaz.
- Ortalamalar ve metrik açıklamaları yalnızca `lib/analysis/benchmarks.ts` içinde durur.
- Ajan, harita ve küme listeleri yalnızca `lib/domain/game.ts` içinde durur.
- HenrikDev çevirisi değişirse `IMPORT_VERSION` artırılır; eski maçlar yeniden hesaplanır.
- Arayüz metinleri Türkçedir, kısa ve düz cümlelerle yazılır.
- Göndermeden önce `npm run check` geçmelidir.
