# Güvenlik

Premier Lab kişisel bilgisayarda çalışmak üzere tasarlandı.

- Varsayılan olarak yalnızca kendi bilgisayarınızdan erişilir (`127.0.0.1`).
- `baslat-ag.bat` ya da `npm run start:lan` uygulamayı aynı ağdaki cihazlara açar.
  Parola olmadan açılmaz. Parola HTTP üzerinden
  gider; güvenmediğiniz bir ağda kullanmayın.
- İnternete doğrudan açmayın. Gerekirse HTTPS sağlayan bir ters vekil sunucu
  arkasına koyun ve `PREMIER_LAB_ALLOWED_HOSTS` ile alan adınızı tanımlayın.
- API anahtarı `data/settings.json` dosyasında düz metin durur; yedek dosyasına
  yazılmaz ve arayüze yalnızca son dört karakteri gönderilir.

Bir açık bulursanız herkese açık bir kayıt oluşturmak yerine GitHub'daki
"Report a vulnerability" düğmesiyle bildirin.
