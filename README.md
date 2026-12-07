# WhatsApp HD Bot

Bot WhatsApp (Cloud API, rasmi Meta): user hantar video ke nombor bot,
bot enhance jadi HD 1080p + tajamkan, hantar balik. User post sendiri ke Status.

## Cara kerja

1. User hantar video (bawah 90 saat) ke nombor bot.
2. Meta hantar webhook ke server ni.
3. Server download video, enhance dengan ffmpeg
   (upscale ke 1920x1080 + unsharp), upload balik ke WhatsApp,
   hantar video HD ke user.
4. User post video tu ke Status sendiri.

## Fail

- `server.js` — webhook + Cloud API (terima/hantar mesej & media)
- `enhance.js` — pipeline ffmpeg (upscale 1080p, unsharp, had 15MB)
- `test-enhance.js` — test: video 480p -> 1080p (`npm run test-enhance`)

## Yang kena sediakan (user)

1. **Nombor spare untuk bot** — nombor yang didaftar di Cloud API tak boleh
   pakai WhatsApp app biasa serentak. Jangan guna nombor utama.
2. **Meta developer account (percuma)** — developers.facebook.com:
   buat app, tambah produk WhatsApp, dapatkan `PHONE_NUMBER_ID` dan
   token kekal (`WHATSAPP_TOKEN`), daftarkan nombor bot.
3. **Hosting 24/7 dengan URL HTTPS awam** — webhook Meta perlukan URL awam.
   Pilihan percuma: Render / Railway / Fly.io (free tier). Deploy repo ni,
   set env var, letak webhook URL di Meta dengan `VERIFY_TOKEN` yang sama.

## Jalankan

```bash
npm install
cp .env.example .env   # isi WHATSAPP_TOKEN, PHONE_NUMBER_ID, VERIFY_TOKEN
node server.js
```

## Had

- Video bawah 90 saat; output bawah 15MB (had WhatsApp Cloud API).
- Status WhatsApp akan compress video jugak — HD penuh tak dapat,
  tapi video kabur jadi lebih tajam dari asal.
- Enhance ni upscale + sharpen (ffmpeg), bukan AI upscaling sebenar.
