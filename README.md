# Premier Lab

Premier takımınızın maçlarını inceler ve **bu hafta ne çalışmanız gerektiğini** söyler. Her önerinin yanında kanıtı ve antrenmanda uygulanacak adımlar yazar. Kendi bilgisayarınızda çalışır, veriniz sizde kalır.

[English summary](#english)

![Özet sayfası: haftanın odağı](docs/ozet.png)

## Ne yapar?

- **Haftanın odağı.** Size en çok round kaybettiren üç konuyu seçer: pistol, takas, retake ya da bir oyuncunun çok sık ilk ölmesi gibi.
- **Az veriyle konuşmaz.** 16 pistolün 7'sini kazanmak zayıflık değildir, şansla da olur. Bir bulgu ancak şansla açıklanması zorsa gösterilir.
- **Rakip planı.** Rakibin maçlarından zayıf yanlarını çıkarır, playoff için hangi haritayı yasaklamanız gerektiğini söyler.
- **Dizilim önerisi.** Oyuncuların oyun tarzını rollerle karşılaştırıp en uygun beşliyi kurar.
- **VOD notları.** Maçtaki anları etiketlersiniz; bağlantı videoyu o saniyede açar.
- **Otomatik maç alma.** Premier maçlarınız round round iner, kadro kendiliğinden oluşur. İsterseniz elle de girebilirsiniz.

| Rakip planı | Maç ayrıntısı |
| --- | --- |
| ![Rakip sayfası](docs/rakip.png) | ![Maç sayfası](docs/mac.png) |

## Kurulum

[Node.js](https://nodejs.org) 22.12 ya da üstü gerekir.

**Windows:** Depoyu indirin ve `baslat.bat` dosyasına çift tıklayın. İlk açılış birkaç dakika sürebilir; hazır olunca tarayıcı kendiliğinden açılır.

**Diğer sistemler:**

```bash
git clone https://github.com/cekYc/valorant-premier.git
cd valorant-premier
npm install
npm run build
npm start
```

Ardından <http://localhost:3000> adresini açın. Önce göz atmak isterseniz **Örnek takımla dene** düğmesine basın; örnek takım kendi verinize dokunmaz.

### Maçları otomatik almak

1. [HenrikDev panelinden](https://api.henrikdev.xyz/dashboard/) Discord hesabınızla ücretsiz bir API anahtarı alın.
2. İlk ekranda anahtarı, takımınızın oyundaki Premier adını ve etiketini yazın.
3. Sonraki maçlardan sonra **Maçları güncelle** düğmesine basmanız yeter.

HenrikDev, verisi incelenen oyuncuların izin vermesini ister; buna rakipler de dahildir. [Kurallarına](https://github.com/Henrik-3/unofficial-valorant-api) uymayan anahtarlar kapatılabilir.

Otomatik alma yalnızca bu sezonu görür. Eski sezonlar için Ayarlar sayfasında, o takımda oynamış birinin Riot ID'sini yazabilirsiniz.

### Takım arkadaşlarına açmak

Uygulama normalde yalnızca kendi bilgisayarınızdan açılır. Aynı ağdaki telefon ve bilgisayarlardan da açılsın isterseniz `baslat-ag.bat` dosyasını çalıştırıp bir parola belirleyin. Diğer sistemlerde:

```bash
PREMIER_LAB_PASSWORD=parolaniz npm run start:lan
```

Bağlanırken yazdırılan IP adresini kullanın. Bilgisayar adı ya da alan adıyla bağlanacaksanız onu `PREMIER_LAB_ALLOWED_HOSTS` ayarına ekleyin. Güvenmediğiniz bir ağda kullanmayın; ayrıntılar [SECURITY.md](SECURITY.md) dosyasında.

## Veriniz

Takımlar ve maçlar `data/db.json` dosyasında durur. Maç ya da takım silmeden ve yedek geri yüklemeden önce `data/backups/` klasörüne otomatik yedek alınır. Ayarlar sayfasından yedeği indirebilir, başka bir bilgisayarda geri yükleyebilirsiniz. API anahtarı yedeğe yazılmaz.

Yeni sürüme geçerken `data` klasörünü koruyun. Eski sürümün verisi kendiliğinden dönüştürülür, dosyanın eski hâli de yedeklenir. İlk güncellemede, bu sezonun önceki sürümle indirilmiş maçları düzeltilmiş hesaplarla yenilenir.

## Sayılar nereden geliyor?

Ortalamalar, açık bir veri kümesinden ([valorant-random-matches-detailed](https://huggingface.co/datasets/slay048/valorant-random-matches-detailed), 4.800 dereceli maç, yaklaşık 100.000 round) ölçüldü ve 2023-26 profesyonel maçlarıyla karşılaştırıldı. Premier'a özel açık veri olmadığı için en yakın örnek budur. Değerler [`lib/analysis/benchmarks.ts`](lib/analysis/benchmarks.ts) dosyasında, açıklamaları uygulamanın Rehber sayfasındadır.

Ortalamanın altındaki her oran zayıflık sayılmaz. Farkın şansla açıklanıp açıklanamayacağı hesaplanır; aynı anda onlarca oran denetlendiği için eşik de denetim sayısına göre sıkılaştırılır (Benjamini-Hochberg yöntemi). Az maçta yalnızca büyük sorunlar kanıtlanabilir. Sıralama, sorunun maç başına tahminen kaç round kaybettirdiğine göredir.

## Geliştirme

```bash
npm run dev     # geliştirme sunucusu
npm run check   # lint, tip denetimi, testler ve derleme
```

| Klasör | İçerik |
| --- | --- |
| `app/` | Sayfalar ve API uçları (Next.js App Router) |
| `components/` | Arayüz parçaları |
| `lib/analysis/` | Hesaplamalar: oranlar, bulgular, rakip planı, dizilim |
| `lib/domain/` | Veri modeli, ajan ve harita listeleri |
| `lib/henrikdev/` | API istemcisi ve maç çevirici |
| `lib/server/` | Dosya deposu, doğrulama, senkron, erişim denetimi |
| `tests/` | Birim testleri |

Yeni bir ajan ya da harita çıktığında [`lib/domain/game.ts`](lib/domain/game.ts) dosyasını güncellemek yeterlidir.

Ayarlar için [`.env.example`](.env.example) dosyasına bakın. Hata ve önerilerinizi Issues bölümünden iletebilirsiniz.

## English

Premier Lab is a self-hosted match analysis tool for Premier teams. It imports your matches, compares your team with measured averages, and tells you which three things cost you the most rounds, with evidence and practice steps. Findings appear only when chance is an unlikely explanation. It also builds opponent game plans, map ban order and lineup suggestions. The interface is in Turkish.

Requires Node.js 22.12+. Run `npm install && npm run build && npm start`, then open <http://localhost:3000>. Automatic import needs a free [HenrikDev](https://api.henrikdev.xyz/dashboard/) API key.

## Yasal

Kod [MIT lisansı](LICENSE) ile paylaşılır. Maç verisi [HenrikDev'in resmi olmayan API'sinden](https://github.com/Henrik-3/unofficial-valorant-api) gelir; oyuncuların verisini incelemeden önce izinlerini alın.

Premier Lab isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Premier Lab was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.
