# Premier Lab

Valorant Premier takımları için **karar verdiren** analiz platformu. Feel-good dashboard değil: her metrik "bu sayı ne anlatıyor ve ne yapmam gerekiyor?" sorusuna cevap verir — cevabı olmayan metrik arayüze girmez.

## Çalıştırma

En kolayı: **`baslat.bat`** dosyasına çift tıklayın. Gerekirse bağımlılıkları kurar,
derler, tarayıcıyı açar ve telefon erişimi için yerel IP'nizi gösterir (aynı Wi-Fi'daki
oyuncular `http://<IPv4-adresiniz>:3000` ile raporlara bakabilir).

Geliştirici yolu:

```bash
npm install
npm run dev        # http://localhost:3000
```

İlk açılışta **"Demo verisiyle dene"** butonu, bilinçli zayıflıklar gömülü örnek veri yükler — teşhis motorunun ne ürettiğini görmek için en hızlı yol. Kendi takımınıza başlarken Takım sayfasındaki **"Temiz başlangıç"** ile silersiniz (otomatik yedeklenir).

## Takımınla haftalık kullanım

1. **Bir kez**: Takım sayfasında kadroyu kur (isim + rol; roller analizde kullanılır).
2. **Her maçtan sonra (~3-4 dk)**: Maç ekle → skor, round özeti (pistol/taraf/plant), maç sonu ekranından oyuncu satırları. Bilmediğini boş bırak. Yanlış girdiysen maç detayından **Düzenle**.
3. **VOD'lu maçlarda**: maç detayına VOD linkini yapıştır, izlerken önemli anları etiketle (trade, retake, pistol...). Rapordaki bulgu ile aynı etiket = kanıt anları hazır.
4. **Antrenman öncesi**: Rapor sayfası → "Öncelikli Aksiyonlar"daki ilk 1-2 maddeyi o haftanın odağı yap. 3-5 maçtan önce motor konuşmaz; ~8 maçta güven "yüksek"e çıkar.
5. **Maç haftası**: rakip belliyse Scouting'e ekle, 3-4 maçını gir → veto önerisi + oyun planı.
6. **Ayda bir**: Takım sayfası → "Yedeği indir" (veriler `data/db.json`'da; yıkıcı işlemler öncesi `data/backups/` altına otomatik yedek alınır).

## MVP kapsamı (çalışır durumda)

- **Zayıflık teşhis motoru** (`lib/analysis/weaknesses.ts`): ~15 kural; her bulgu = kanıt (sayılarla) + somut antrenman aksiyonu + örneklem güveni (düşük/orta/yüksek). Örneklem < 6 round ise kural hiç konuşmaz — küçük veriden büyük laf çıkmaz.
- **Takım metrikleri**: pistol/eco/force/full-buy WR, attack–defense split (harita bazlı), post-plant & retake dönüşümü, trade verimi, FK→round dönüşümü, pistol-sonrası bonus round, site dağılımı + **okunabilirlik skoru** (rakip sizi ne kadar kolay okur), form eğrisi.
- **Oyuncu metrikleri**: ACS/ADR/HS%/KAST/FK-FD/takas edilebilirlik/clutch/multikill/ekonomi verimi + **Mekanik ↔ Oyun Bilgisi ayrımı** (yüksek HS% her zaman aim demek değildir; hangisi darboğazsa antrenman oraya). Rol bazlı beklentiler: duelist'in FD'si tolere edilir, sentinel'inki edilmez.
- **Veri girişi**: manuel maç girişi — maç sonu ekranı + istenirse VOD'dan sayılan detaylar (takas edilen ölüm, 1vX). Boş bırakılan alan = "veri yok", asla 0 sayılmaz; analiz yalnızca elindeki veriyle konuşur.
- **Rakip scouting** (`/scouting`): rakibin Premier takım adını yaz → **Otomatik çek** takımı bulur, maç geçmişini round detayıyla indirir, kadro+rollerini ajanlardan tahmin eder → "Böyle Yenersiniz" oyun planı + iki takımın harita metriklerini karşılaştıran **veto önerisi** (PICK/BAN/NÖTR, gerekçeli, güven seviyeli) hazır. Karşılaştığınız rakipler tek tıklık çip olarak önerilir; API'de olmayan rakipler için manuel giriş de var.
- **Momentum kartı**: dashboard'da son yarı vs önceki yarı (round/attack/defense/pistol WR deltaları) — form yükselişte mi düşüşte mi.
- **Dizilim önerisi** (`/roster`): oyuncu metriklerinden rol-uyum puanı (rol başına farklı ağırlıklar: duelist'te entry/mekanik, sentinel'de disiplin/clutch) + takım toplamını maksimize eden 5'li dizilim. Rol-uyum matrisi, mevcut dizilimle puan karşılaştırması, rol değişikliği rozetleri ve ajan havuzu uyarıları. Bireysel en iyi rol ile takım optimali ayrışabilir — motor bunu gerekçesiyle söyler.
- **VOD tagging** (`/matches/[id]`): maç başına VOD linki + zaman damgalı, kategorili notlar (trade, retake, pistol...). Zaman damgaları YouTube/Twitch linkine `t=` olarak eklenir — nota tıkla, VOD'da o ana git. Etiketler bulgu kategorileriyle aynı dili konuşur: rapor "retake başarısız" diyorsa, VOD'daki retake anlarını filtreleyip arka arkaya izlersiniz. Round dökümü ve maç içi oyuncu istatistikleri de bu sayfada.
- **Çoklu takım workspace** (`/team`): birden fazla kendi takımı (ana kadro + academy), tek tıkla geçiş (cookie tabanlı aktif takım) — tüm sayfalar aktif takımı gösterir. Auth'un yerel temeli; giriş/davet katmanı deploy kararıyla birlikte eklenir.

## Veri katmanı stratejisi

**Birincil yol: otomatik senkron (HenrikDev).** Tek seferlik kurulum — [docs.henrikdev.xyz](https://docs.henrikdev.xyz) üzerinden ücretsiz API anahtarı (~2 dk) + Takım sayfasına Premier takım adı#tag — sonrası tek tık: **"Otomatik çek"** Premier maç geçmişini bulur, yeni maçları round-round detayla (FK/FD, trade, KAST, clutch, ekonomi kill timeline'ından türetilir) içe aktarır, aynı maçı iki kez almaz. Kadro boşsa ilk maçtan otomatik kurulur (rolleri sonra siz atarsınız). Anahtar `data/settings.json`'da yalnızca bu bilgisayarda durur; yedek dışa aktarımına girmez.

**Fallback: manuel giriş.** Unofficial API bir gün kapanırsa ya da scrim/turnuva gibi API'de olmayan maçlar için: maç sonu ekranından form doldurmak maç başına ~3-4 dakika. Boş alan = "veri yok", asla 0 sayılmaz.

Diğer kaynaklar: Riot resmi API production key istiyor (Premier kapsam dışı; GRID/VDP pro takımlara özel), tracker.gg scraping ToS ihlali — ikisi de kullanılmıyor. Kanonik model (`lib/types.ts`) kaynak-agnostik: kaynak ölürse UI ölmez, metrikler "veri yok" gösterir.

## Mimari

```
lib/types.ts              kanonik veri modeli (kaynak-agnostik)
lib/store.ts              JSON dosya deposu — repository arayüzü sabit,
                          PostgreSQL'e geçişte yalnızca bu dosya değişir
lib/analysis/metrics.ts   metrik motoru (coverage takipli)
lib/analysis/weaknesses.ts teşhis kuralları + benchmark eşikleri
lib/analysis/scouting.ts  rakip sömürü planı + veto (pick/ban) motoru
lib/analysis/roster.ts    rol-uyum puanlama + dizilim optimizasyonu
app/                      Next.js App Router (mobil uyumlu, koyu tema)
```

Benchmark eşikleri `lib/analysis/weaknesses.ts` içindeki `BENCHMARKS` sabitinde — takım kendi lig seviyesine göre ayarlayabilir.

## Manuel giriş akışı

1. **Takım** sayfasında kadroyu tanımla (rol seçimi analizde kullanılır: duelist ile sentinel aynı kefeye konmaz).
2. Maç bitince **Maç ekle**: skor + round özeti (pistol/eco/force/full, attack/defense, plant/retake, site dağılımı) + oyuncu satırları.
3. Yalnızca bildiğini doldur; kalanı boş bırak. 3-5 maç sonra teşhis motoru konuşmaya başlar, ~8 maçta güven "yüksek"e çıkar.

## Yol haritası

1. ~~Rakip scouting + veto önerisi~~ ✔ (`/scouting`)
2. ~~Trend/momentum kartı~~ ✔ (dashboard)
3. ~~Roster & rol öneri motoru~~ ✔ (`/roster`)
4. ~~VOD tagging~~ ✔ (`/matches/[id]`)
5. ~~Çoklu takım workspace~~ ✔ (`/team` — cookie tabanlı geçiş)
6. **Auth + oyuncu davetleri**: deploy kararıyla birlikte (nereye host edileceği belli olunca giriş katmanı eklenir; workspace modeli hazır).
7. **PostgreSQL + Drizzle**: deploy ile birlikte — `lib/store.ts` arayüzü sabit, yerelde JSON yeterli ve sıfır kurulum.
8. **Division ilerleme tahmini**: bilinçli beklemede — Premier puan sistemi verisi olmadan tahmin astroloji olur; "karar verdirmeyen metrik girmez" ilkesine takılıyor.
