# 🤖 Meri Si Pencatat Keuangan

**Meri** adalah bot Telegram untuk mencatat keuangan pribadi maupun kelompok kecil, berjalan di **Google Apps Script** dengan **Google Sheets** sebagai database. Meri dibantu AI (Google Gemini, dengan cadangan Groq/OpenRouter) untuk memahami bahasa sehari-hari, membaca struk, dan memberi saran keuangan, dengan gaya bicara seperti asisten pribadi, bukan bot.

---

## ✨ Fitur

### Mencatat
- **Bahasa sehari-hari:** *"tadi beli bensin 30rb cash"*, *"gajian 5jt masuk bca"*, *"kopi 20rb sama roti 15rb kemarin pake bri"* (beberapa transaksi & tanggal relatif sekaligus).
- **Format cepat:** `keluar 25rb bca makan nasi padang` atau form multiline (`Jenis : Keluar` …).
- **Struk / nota / bukti transfer:** kirim foto, file gambar, atau PDF. Caption (mis. *"pake BRI"*) ikut dibaca; dompet ditebak dari metode bayar (⭐), tanggal diambil dari struk.
- **Pindah dompet** (bukan pemasukan/pengeluaran): `transfer 500rb bca ke gopay`, `tarik tunai 200rb bri`, `setor 300rb ke bca`, `topup gopay 50rb dari bca admin 1000`.
- **Ubah & hapus:** tombol ✏️ Edit / 💳 Ganti Dompet / 🗑️ Hapus di setiap transaksi, `/edit`, `/hapus`, atau cukup reply pesan transaksi: *"ubah jadi 30rb"*, *"yang tadi pakai BRI deh"*.
- **Samakan saldo:** `/saldo bca 2,5jt` menyesuaikan saldo tercatat dengan saldo asli (tidak dihitung pemasukan/pengeluaran).
- **Transaksi rutin:** `/rutin kos 1,5jt bca tgl 1`, `/rutin gaji 6jt bca tgl 25 masuk`, tambahkan `otomatis` agar langsung dicatat. Meri mengingatkan H-1 dan bertanya di hari H.
- **Hutang & piutang:** *"Andi pinjam 100rb cash"*, *"pinjam ke Budi 200rb masuk bca, bayar tgl 30"*, *"Andi bayar 50rb"*; daftar & pelunasan di `/hutang`.

### Melihat & bertanya
- **Laporan** harian/mingguan/bulanan (ringkasan & detail) + saldo per dompet, lewat menu bertingkat yang mengedit pesan yang sama.
- **Cari + pembanding:** `/cari makan kemarin` atau *"bulan ini habis kopi berapa?"* → total dan perbandingan dengan periode sebelumnya.
- **Evaluasi Meri** untuk kemarin / minggu lalu / bulan lalu.
- **Tanya sebelum beli:** *"aku beli sepatu 800rb nggak ya?"* → Meri menghitung **uang aman sampai gajian** (saldo − kebutuhan harian − tagihan rutin & hutang yang jatuh tempo) lalu menjawab ✅ gas / 🤔 tunda / ❌ jangan.
- **Ekspor CSV** seluruh transaksi.

### Meri yang menemani
- **Budget per kategori** (`/budget makan 1,5jt`): peringatan saat hampir habis, jebol, atau lajunya terlalu cepat.
- **Komentar setelah mencatat:** kenaikan pengeluaran, transaksi tidak biasa, saldo dompet jadi minus, kemungkinan transaksi dobel. Atur dengan `/cerewet off | normal | bawel`.
- **Pengingat malam** jika hari itu belum mencatat, **streak** hari beruntun 🔥, dan **rekap otomatis** setiap Senin (minggu lalu) & tanggal 1 (bulan lalu).
- **Ingatan percakapan singkat** dan **tanggal gajian** (`/gajian 25`, atau diambil dari rutin gaji).

### Pengguna & akun
- **Multi-user** dengan role `user`, `admin`, `superadmin`; pendaftaran lewat tombol persetujuan admin; pesan sambutan + panduan untuk user baru.
- **Ganti username** Telegram tersinkron otomatis; **nama panggilan** lewat `/nama`.
- **Pindah ke akun Telegram lain** tanpa kehilangan data: `/pindahakun` di akun lama → `/klaim KODE` di akun baru (atau oleh admin bila akun lama hilang).

### Keandalan
- **AI cadangan:** jika Gemini error/kena limit, otomatis mencoba Groq lalu OpenRouter (opsional).
- **Aman dipakai bersamaan:** semua request memakai `LockService`; tombol dirancang tidak membuat catatan dobel.
- **Tes otomatis** per fitur di `Tes.gs`.

---

## 📁 Struktur Kode (`src/`)

| File | Isi |
|------|-----|
| `Config.gs` | Script Properties & nama sheet |
| `Main.gs` | Webhook `doPost`, router pesan & tombol, parser input, edit/hapus, akun |
| `TelegramAPI.gs` | Kirim/edit pesan, menu, panduan, daftar perintah, ekspor CSV |
| `Gemini.gs` | Panggilan AI (Gemini + cadangan Groq/OpenRouter), struk, teks bebas, evaluasi |
| `Database.gs` | Baca/tulis sheet, user, budget, pindah akun |
| `Report.gs` | Laporan, rentang periode, cari transaksi, rekap otomatis |
| `Meri.gs` | Kepribadian Meri: template pesan, komentar, budget, streak, pengingat malam |
| `Konsultasi.gs` | "Beli nggak ya?", pemicu harian pagi |
| `Rutin.gs` | Transaksi rutin (tagihan & gaji) |
| `Hutang.gs` | Hutang & piutang |
| `Tes.gs` | Tes otomatis (`tesBatch1` … `tesBatch14`) |

---

## 🚀 Instalasi

### 1. Siapkan akun & API key
1. **Bot Telegram:** chat [@BotFather](https://t.me/BotFather) → `/newbot` → simpan token bot.
2. **Gemini API key:** buat di [Google AI Studio](https://aistudio.google.com/) (tersedia free tier).
3. **Google Sheets:** buat satu spreadsheet kosong. Sheet `Transaksi`, `Users`, `Budget`, `Rutin`, dan `Hutang` beserta header-nya **dibuat otomatis** saat bot pertama kali menerima pesan.

### 2. Pasang kode di Apps Script
1. Di spreadsheet, buka **Ekstensi → Apps Script**.
2. Buat file dengan nama yang sama seperti di folder `src/` (tanpa `.gs`, Apps Script menambahkannya), lalu salin isinya satu per satu.
3. Buka **Project Settings (⚙️)** → atur **Time zone** ke **Asia/Jakarta** (dipakai pemicu harian).

### 3. Isi Script Properties
**Project Settings → Script properties:**

| Properti | Isi |
|----------|-----|
| `TELEGRAM_BOT_TOKEN` | Token bot dari BotFather |
| `GEMINI_API_KEY` | API key Gemini |
| `SPREADSHEET_URL` | URL lengkap spreadsheet |
| `SUPERADMIN_ID` | Chat ID Telegram kamu (otomatis jadi superadmin pertama) |
| `GROQ_API_KEY`, `GROQ_MODEL` | *(Opsional)* AI cadangan dari [console.groq.com](https://console.groq.com) |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | *(Opsional)* AI cadangan dari [openrouter.ai](https://openrouter.ai), model berakhiran `:free` |

Untuk AI cadangan, pilih model yang **mendukung gambar** agar struk tetap terbaca. Penyedia yang key/model-nya kosong dilewati.

### 4. Deploy sebagai Web App
1. **Deploy → New deployment → Web app**.
2. *Execute as:* **Me** · *Who has access:* **Anyone**.
3. Salin URL Web App.

### 5. Hubungkan webhook Telegram
Buka di browser (ganti `<TOKEN_BOT>` dan `<URL_WEB_APP>`):

```text
https://api.telegram.org/bot<TOKEN_BOT>/setWebhook?url=<URL_WEB_APP>
```

### 6. Jalankan sekali dari editor Apps Script
| Fungsi | Gunanya |
|--------|---------|
| `pasangDaftarPerintah()` | Daftar perintah muncul saat mengetik `/` di Telegram |
| `pasangPemicuHarian()` | Pemicu pagi (±09.00: pengingat, rutin, rekap, hutang) & malam (±21.00: pengingat mencatat). Aman dijalankan ulang |
| `isiTokenLamaOtomatis()` | *(Opsional)* mengisi token untuk baris transaksi lama yang belum punya token |

Lalu kirim `/start` ke bot dari akun `SUPERADMIN_ID`.

> Setiap kali kode diperbarui: **Deploy → Manage deployments → Edit → Version: New version**, supaya webhook memakai kode terbaru. Jalankan ulang fungsi di langkah 6 jika daftar perintah atau pemicu berubah.

---

## 💬 Perintah

| Perintah | Fungsi |
|----------|--------|
| `/menu` | Menu utama |
| `/hariini`, `/mingguini`, `/bulanini` | Ringkasan periode |
| `/detail [periode]` | Detail transaksi (mis. `/detail bulanini`, `/detail 11-2026`) |
| `/evaluasi [kemarin\|minggulalu\|bulanlalu]` | Evaluasi Meri |
| `/cari <kata> [periode]` | Cari transaksi + pembanding |
| `/saldo [dompet nominal]` | Lihat / samakan saldo dompet |
| `/budget [kategori nominal]`, `/budget hapus <kategori>` | Budget bulanan |
| `/rutin [nama nominal dompet tgl N]`, `/rutin hapus <nama>` | Transaksi rutin |
| `/hutang` | Daftar hutang & piutang |
| `/edit <token> ...`, `/hapus <token>` | Ubah / hapus transaksi |
| `/gajian <tgl>`, `/nama <nama>` | Tanggal gajian, nama panggilan |
| `/cerewet off\|normal\|bawel`, `/pengingat on\|off`, `/rekap on\|off` | Atur komentar, pengingat malam, rekap otomatis |
| `/pindahakun`, `/klaim <kode>` | Pindah ke akun Telegram lain |
| `/ekspor` | Unduh CSV |
| `/panduan` | Panduan lengkap |

**Khusus admin/superadmin:** `/users` (kelola pengguna), `/tambahuser`, `/hapususer`, `/ringkasan semua`, `/ringkasankhusus @username`, `/detailkhusus @username`, `/pindahakun <chatId lama> <chatId baru>`.

---

## 🧪 Tes

Di editor Apps Script, pilih fungsi `tesBatch1` … `tesBatch14` lalu **Run**, hasilnya di **Execution log**. Tes yang menulis ke sheet (`tesBatch1Sheet`, `tesBatch2Sheet`, `tesPindahDompetSheet`, `tesBatch7Sheet`, `tesBatch10`) memakai data tiruan dan menghapusnya kembali. Untuk memeriksa angka konsultasi "beli nggak ya", jalankan `cekFaktaSaya()`.

---

## 🔒 Privasi

- Token & API key disimpan di Script Properties, tidak ada di kode.
- Ke AI hanya dikirim isi pesan/struk dan ringkasan angka yang diperlukan, bukan seluruh data transaksi.
- Sebagian model gratis OpenRouter dapat memakai prompt (termasuk foto struk) untuk pelatihan model. Jika keberatan, isi hanya Groq atau kosongkan AI cadangan.

---

### Sumber pembuatan
1. Youtube
2. Repositori Orang
3. AI (Gemini dan Claude)
