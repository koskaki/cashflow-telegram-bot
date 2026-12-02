# Rancangan Pengembangan Bot Meri Si Pencatat Keuangan

Dokumen ini membagi pengembangan menjadi **batch** yang diurutkan dari yang paling urgent. Setiap batch bisa dikerjakan, dites, dan di-commit sendiri sebelum lanjut ke batch berikutnya.

Isi dokumen:

1. Kondisi saat ini
2. Cara testing (berlaku untuk semua batch)
3. Peta batch
4. Detail batch 1–14
5. Lampiran spesifikasi (bug, kode, UX, AI & kepribadian Meri, fitur)
6. Kemungkinan fitur tambahan

---

## 1. Kondisi Saat Ini

### Arsitektur

```
Telegram ──webhook──> doPost (Main.gs)
                        ├─ callback tombol  -> laporan / evaluasi / admin / struk
                        ├─ foto             -> Gemini Vision (OCR struk) -> pilih jenis -> pilih dompet -> simpan
                        ├─ perintah /...    -> laporan, edit, hapus, user
                        ├─ format baku      -> parseInputTransaction_ -> simpan
                        └─ teks bebas       -> Gemini (transaksi atau obrolan)
                                                │
                                       Google Sheets (Transaksi, Users)
```

| File | Baris | Isi |
|------|------:|-----|
| `Config.gs` | 17 | Script Properties (token, API key, URL sheet) |
| `Main.gs` | 923 | Router `doPost` (±650 baris if-else), parser input, edit/hapus, tambah user |
| `TelegramAPI.gs` | 596 | Kirim pesan, menu, OCR Gemini, chat Gemini, evaluasi Gemini, ekspor CSV, **salinan** `simpanBaris_` |
| `Database.gs` | 464 | Baca/tulis sheet, user, rekap evaluasi, **salinan** fungsi dari Main |
| `Report.gs` | 447 | Laporan ringkasan/detail, laporan khusus admin |

### Struktur sheet `Transaksi`

`ID | Token | Tanggal | Jenis | Dompet | Uang | Kategori | Detail | ChatID | Username | Nama`

---

## 2. Cara Testing (Berlaku untuk Semua Batch)

### 2.1 Lingkungan uji

Saat ini bot hanya dipakai satu orang, jadi pengujian dilakukan **langsung di bot dan spreadsheet asli**, dengan cadangan:

1. Sebelum setiap batch, buat cadangan spreadsheet (File > Buat salinan, atau beri nama versi di File > Histori versi).
2. Tes yang menulis ke sheet memakai ChatID `TES` dan selalu menghapus barisnya lagi, walaupun tes gagal di tengah.
3. Jika bot bermasalah setelah deploy, kembalikan ke versi sebelumnya lewat **Deploy > Kelola deployment > Edit > Versi**.
4. Untuk uji hak akses (admin/user), pinjam satu akun teman atau keluarga sebentar, lalu kembalikan role-nya.

Jika nanti pengguna bertambah, pakai lingkungan uji terpisah: salinan spreadsheet, bot Telegram kedua dari @BotFather, dan deployment Apps Script dengan Script Properties milik lingkungan uji.

### 2.2 Tes otomatis di editor Apps Script

Buat file `src/Tes.gs`. Isinya fungsi `tesBatchN()` yang bisa dijalankan dari tombol **Run** di editor. Hasilnya dibaca di **Execution log**.

```js
var GAGAL_ = 0;
function cek_(nama, kondisi) {
  if (!kondisi) GAGAL_++;
  Logger.log((kondisi ? "✅ " : "❌ ") + nama);
}
function selesai_() {
  Logger.log(GAGAL_ ? "❌ " + GAGAL_ + " tes gagal" : "✅ Semua tes lolos");
  GAGAL_ = 0;
}

// Kirim update palsu ke doPost, seolah-olah dari Telegram.
// Balasan bot benar-benar terkirim ke chat penguji.
function kirimPalsu_(teks, chatId) {
  var id = Number(chatId || BOOTSTRAP_SUPERADMIN_IDS[0]);
  doPost({ postData: { contents: JSON.stringify({
    update_id: Date.now(),
    message: { chat: { id: id }, from: { id: id, first_name: "Penguji" }, text: teks }
  }) } });
}
```

Aturan:
- Fungsi murni (parser, normalisasi, hitung periode, hitung budget) **wajib** punya tes otomatis.
- Fungsi yang menulis ke sheet memakai ChatID `TES`. Baris uji dihapus lagi oleh fungsi tes itu sendiri, di dalam blok `finally`.
- Panggilan Gemini tidak dites otomatis karena hasilnya berubah-ubah. Fitur AI dites manual memakai daftar kalimat uji.

### 2.3 Tes manual di Telegram

Setiap batch punya **checklist manual**. Kerjakan di bot asli, lalu centang satu per satu.

### 2.4 Alur per batch

1. Buat branch `batch-N-nama`.
2. Kerjakan isi batch.
3. Jalankan `tesBatchN()` dan **semua tes batch sebelumnya** (regresi).
4. Kerjakan checklist manual.
5. Commit, merge ke `main`, lalu deploy ulang **versi baru** di deployment produksi.
6. Pantau bot asli 1–2 hari sebelum mulai batch berikutnya.

---

## 3. Peta Batch

| Batch | Nama | Urgensi | Alasan |
|:-----:|------|:-------:|--------|
| 1 | Data & keamanan | 🔴 Kritis | Ada data yang salah tercatat dan celah hak akses |
| 2 | Tombol & pesan yang gagal diam-diam | 🔴 Tinggi | Fitur yang sudah ada kadang tidak berfungsi tanpa kabar |
| 3 | Penyederhanaan kode | 🟠 Tinggi | Fondasi semua fitur baru; perilaku tidak berubah |
| 3B | Pindah dompet (transfer, tarik/setor tunai, top up) | 🟠 Tinggi | Transfer tercatat sebagai pengeluaran membuat laporan dan saldo salah |
| 4 | Tampilan + kepribadian Meri | 🟠 Sedang | Bot terasa lebih enak dipakai dan lebih manusiawi |
| 5 | Struk & input AI lebih pintar | 🟡 Sedang | Memperbaiki fitur harian yang sudah ada |
| 6 | Cari transaksi + pembanding | 🟡 Sedang | Fitur baru pertama; fungsinya dipakai batch 7–8 |
| 7 | Budget + Meri cerewet + peringatan | 🟢 Normal | Memakai fungsi dari batch 6 |
| 8 | Tanya Meri "beli nggak ya?" | 🟢 Normal | Memakai rekap dari batch 6–7 |
| 9 | AI cadangan (Groq, OpenRouter) | 🟠 Tinggi | Bot tetap jalan saat Gemini error atau kena limit |
| 10 | Akun: ganti username/nama & pindah akun | 🟠 Tinggi | Ganti akun Telegram = ChatID baru, semua data tertinggal di akun lama; perintah admin `@username` gagal setelah ganti username |
| 11 | Pengingat harian + streak mencatat | 🟡 Sedang | Lupa mencatat membuat semua laporan, budget, dan konsultasi salah |
| 12 | Transaksi rutin (tagihan & gaji) | 🟡 Sedang | Tagihan tetap tidak terlewat; kebutuhan sampai gajian di konsultasi jadi lebih akurat |
| 13 | Rekap otomatis mingguan & bulanan | 🟢 Normal | Evaluasi sudah bisa diminta manual; ini kenyamanan |
| 14 | Hutang & piutang | 🟢 Normal | Butuh model data baru; paling besar pekerjaannya |

**Dibatalkan:** input & balasan voice note (sebelumnya Batch 9–10). Kode input voice note yang sempat dibuat disimpan sebagai patch di luar repo (`/tmp/meri-batch9-voice.patch`) dan tidak dipasang.

---

## 4. Detail Batch

### Batch 1 — Data & Keamanan 🔴

**Tujuan:** tidak ada lagi data yang salah tercatat, tertimpa, atau dihapus oleh orang yang tidak berhak.

**Isi** (detail di Lampiran A)
- A-1: Hapus fungsi ganda. Pertahankan versi yang benar:
  - `handleHapusTransaksi_` versi `Main.gs` (cocok token/ID, pemilik di kolom `[8]`),
  - `handleTambahUser_` versi `Main.gs` (username tanpa `@`, isi baris kosong),
  - `simpanBaris_` dan `generateTokenTransaksi_` cukup di `Database.gs`,
  - `notifikasiPendaftaranToAdmin_` versi `TelegramAPI.gs` (punya cek daftar admin kosong).
- A-2: `normalizeJenis_` mencocokkan kata utuh.
- A-3: Aturan hak akses: admin hanya boleh mengelola user ber-role `user`.
- A-7: Satu fungsi `getSpreadsheet_()` yang memakai `SS_URL`.
- A-8: `LockService` di `simpanBaris_`, edit, hapus, dan perubahan user.
- A-11: Header `ensureSheets_` diberi kolom `Token`.

**File:** `Main.gs`, `Database.gs`, `TelegramAPI.gs`, `Tes.gs` (baru)

**Tes otomatis `tesBatch1()`**
```js
cek_("bensin bukan Masuk",  normalizeJenis_("bensin") === null);
cek_("kemarin bukan Masuk", normalizeJenis_("kemarin") === null);
cek_("masuk = Masuk",       normalizeJenis_("Masuk") === "Masuk");
cek_("out = Keluar",        normalizeJenis_("out") === "Keluar");
cek_("parser sebaris",      parseInputTransaction_("keluar 25000 cash makan nasi").Uang === "25000");
cek_("parser teks bebas lolos ke AI", parseInputTransaction_("bensin 30000 cash") === null);
cek_("admin tak bisa ubah superadmin", !bolehKelola_({Role:"admin"}, {Role:"superadmin"}));
cek_("admin bisa ubah user",           bolehKelola_({Role:"admin"}, {Role:"user"}));
cek_("superadmin bisa ubah admin",     bolehKelola_({Role:"superadmin"}, {Role:"admin"}));
// simpan 5 baris berturut-turut ke sheet uji -> 5 ID & token unik, lalu hapus lagi
```

**Tes manual**
- [ ] Akun **user** menghapus transaksinya sendiri lewat tombol 🗑️ → berhasil.
- [ ] Akun **user** menjalankan `/hapus <token milik orang lain>` → ditolak.
- [ ] Akun **admin** membuka panel pengguna, memilih superadmin, lalu menekan "Set sbg User" → ditolak.
- [ ] Akun **admin** menjalankan `/hapususer <superadmin>` → ditolak.
- [ ] Ketik `bensin 30000 cash` → tercatat **Keluar** (lewat AI), bukan Masuk.
- [ ] Kirim 5 transaksi secepat mungkin → muncul 5 baris di sheet, tidak ada yang tertimpa atau ber-ID kembar.

**Selesai jika:** `tesBatch1()` lolos, semua checklist tercentang, dan tidak ada lagi nama fungsi ganda. Cek dengan:
`grep -ho "^function [A-Za-z_]*" src/*.gs | sort | uniq -d` → hasilnya kosong.

---

### Batch 2 — Tombol & Pesan yang Gagal Diam-diam 🔴

**Tujuan:** setiap tombol dan pesan benar-benar sampai ke user. Jika gagal, ada kabar.

**Isi** (detail di Lampiran A)
- A-4: `callback_data` maksimal 64 byte. Data struk dan pendaftaran disimpan di `CacheService`; tombol hanya membawa ID pendek.
- A-5: `/users` menampilkan panel tombol, bukan `[object Object]`.
- A-6: `garis` di laporan khusus dideklarasikan sebelum dipakai.
- A-9: Fungsi `esc_()` untuk semua teks dari user dan AI yang masuk ke pesan HTML.
- A-10: Selalu panggil `answerCallbackQuery`. Tangani `cancel_struk`.
- A-12: Tanda selisih evaluasi disamakan (`masuk - keluar`).
- Tambahan: jika Telegram membalas `ok: false`, catat ke `Logger` (tidak lagi diam total).

**File:** `Main.gs`, `TelegramAPI.gs`, `Report.gs`, `Database.gs`, `Tes.gs`

**Tes otomatis** (sudah ada di `src/Tes.gs`)
- `tesBatch2()`: `esc_`, `teksPolos_`, semua `callback_data` struk dan pendaftaran ≤ 64 byte, cache simpan/ambil, dan kirim ulang sebagai teks biasa jika Telegram menolak HTML.
- `tesBatch2Sheet()`: tanda selisih evaluasi `masuk - keluar` (menulis baris ChatID `TES`, lalu menghapusnya).

**Tes manual**
- [ ] Foto struk → pilih jenis → pilih dompet → tersimpan, untuk dompet bernama panjang.
- [ ] Tekan ❌ Batalkan saat konfirmasi struk → muncul pesan "dibatalkan", dan tombol tidak berputar terus.
- [ ] Daftar memakai akun yang username-nya mengandung `_` dan nama panjang → admin bisa menyetujui, dan data di sheet benar.
- [ ] `/users` → muncul panel tombol.
- [ ] `/detailkhusus @user` → tidak ada teks "undefined".
- [ ] Catat transaksi dengan detail `beli <kabel> & charger` → pesan sukses tampil normal.
- [ ] Setiap tombol yang ditekan → ikon loading langsung berhenti.

**Selesai jika:** `tesBatch1()` dan `tesBatch2()` lolos, dan semua checklist tercentang.

---

### Batch 3 — Penyederhanaan Kode 🟠

**Tujuan:** kode lebih pendek dan mudah dipahami. **Perilaku tidak berubah sama sekali.**

**Isi (sudah dikerjakan):**
- File baru `Gemini.gs`: satu helper `gemini_()` untuk OCR struk, teks bebas, dan evaluasi (sebelumnya 3 salinan kode fetch).
- `Main.gs`: if-else ±650 baris diganti tabel `RUTE_LAPORAN` & `RUTE_EVALUASI` + fungsi kecil per tombol (`tombolSetRole_`, `tombolSimpanStruk_`, dll.).
- Satu `catatDanKirim_()` untuk pesan sukses (manual, AI, struk), satu `kirimEvaluasi_()`, satu `cariTransaksiMilik_()` untuk hapus & edit, satu `cariUser_()` & `isiBarisUser_()` untuk sheet Users.
- `Report.gs`: helper bersama `hitungPerDompet_`, `barisDetail_`, `tabelDompet_`, `milik_` dipakai laporan biasa dan laporan khusus.
- `isAdmin_()` menggantikan semua cek role manual.
- Spreadsheet dibuka sekali dan sheet Transaksi dibaca sekali per request (`getSpreadsheet_` & `getDashboardRows_` di-cache, direset oleh `resetBaris_()` setiap kali sheet ditulis).
- `getRekapPeriodeEvaluasi_`: satu loop + `rentangEvaluasi_()`.

**Perubahan perilaku yang disengaja:**
- Contoh `/edit` di pesan sukses memakai nama dompet yang sudah dirapikan (`bca` menjadi `BCA`).
- Pesan tunggu evaluasi lewat perintah sekarang sama dengan lewat tombol ("menganalisis keuangan ...").
- `/detailkhusus` sekarang menampilkan token tiap transaksi (sebelumnya menyuruh "salin token di atas" padahal tokennya tidak ada).

**File:** semua `src/*.gs` + file baru `src/Gemini.gs`. Di Apps Script: buat file `Gemini`, lalu ganti seluruh isi file lainnya.

**Tes otomatis:** `tesBatch1()`, `tesBatch1Sheet()`, `tesBatch2()`, `tesBatch2Sheet()`, dan `tesBatch3()` (rute lengkap, rentang evaluasi termasuk hari Minggu dan pergantian tahun, `isAdmin_`, hitung per dompet).
Selain itu, ±60 skenario (perintah, tombol, struk, AI, 3 role, user tak terdaftar) dijalankan di Node terhadap kode lama dan kode baru. Semua pesan dan isi sheet akhirnya dibandingkan; yang berbeda hanya 3 perubahan di atas.

**Tes manual (regresi penuh)**
- [ ] Semua tombol di `/menu` dicoba satu per satu.
- [ ] Catat lewat format sebaris, format multiline, bahasa bebas, dan foto struk.
- [ ] `/edit`, `/hapus`, dan tombol 🗑️.
- [ ] Evaluasi kemarin, minggu lalu, dan bulan lalu.
- [ ] Ekspor CSV.
- [ ] Alur pendaftaran user baru sampai disetujui.

**Selesai jika:** semua tes lolos dan checklist tercentang. (Hasil: 2.356 → 1.916 baris tanpa `Tes.gs`, turun ±19%. Sisanya sebagian besar teks pesan, yang akan dirombak di Batch 4.)

---

### Batch 3B — Pindah Dompet 🟠 (sudah dikerjakan)

**Tujuan:** perpindahan uang antar dompet sendiri (transfer, tarik tunai, setor tunai, top up) mengubah saldo per dompet, tetapi **tidak** dihitung sebagai pemasukan atau pengeluaran.

**Isi:** Lampiran E-7.

**File:** `Main.gs` (`parseNominal_`, `parsePindahDompet_`, `simpanPindahDompet_`, `catatPindahDompet_`, hapus per token), `Database.gs` (`KATEGORI_PINDAH`, `DOMPET_UMUM`, kolom `pindah`, parameter `token` di `simpanBaris_`), `Report.gs` (total & ikon 🔁), `Gemini.gs` (tipe `transfer`), `TelegramAPI.gs` (panduan).

**Tes otomatis**
- `tesPindahDompet()`: `parseNominal_` (25rb, 1,5jt, 1.500rb, 50.000, Rp20k), 8 cara menulis pindah dompet, 7 kasus yang **bukan** pindah dompet (transfer ke orang, "pindah kos", topup game, tanpa "ke", tanpa nominal, dompet sama, tidak diawali kata kunci), total per dompet, ikon 🔁.
- `tesPindahDompetSheet()`: 3 baris bertoken sama, hanya biaya admin yang dihitung keluar, evaluasi bulan lalu tidak menghitung pindah dompet, edit ditolak, hapus menghapus semua baris.
- Simulasi alur lengkap di Node (pesan, laporan, saldo, edit, tombol hapus, jalur AI) dan pembandingan regresi: hasil lama tidak berubah kecuali teks panduan.

**Tes manual**
- [ ] `transfer 500rb bca ke gopay` → pesan 🔁, `/ringkasan bulanini`: total keluar tidak bertambah, saldo BCA turun & Gopay naik.
- [ ] `tarik tunai 200rb bri` → saldo Cash naik.
- [ ] `topup gopay 50rb dari bca admin 1000` → biaya admin muncul sebagai pengeluaran.
- [ ] `transfer 500rb bca ke ibu` → dicatat sebagai **pengeluaran** (lewat AI), bukan pindah dompet.
- [ ] Kalimat bebas, mis. "barusan mindahin cepek dari jago ke dana" → dikenali AI sebagai pindah dompet.
- [ ] Tombol 🗑️ di pesan pindah dompet → semua barisnya terhapus.
- [ ] `/edit <token pindah dompet> ...` → ditolak dengan saran hapus lalu catat ulang.
- [ ] `keluar 25rb cash makan` → tercatat Rp 25.000 (sebelumnya terbaca Rp 25).

**Selesai jika:** semua tes lolos dan checklist tercentang.

---

### Batch 4 — Tampilan + Kepribadian Meri 🟠 (sudah dikerjakan)

**Tujuan:** bot lebih enak dipakai, dan setiap pesan terasa ditulis asisten pribadi, bukan sistem.

**Isi (sudah dikerjakan)**
- **Menu bertingkat** yang mengedit pesan yang sama (`tampilkan_` → `editMessageText`):
  `🏠 Menu` → `📊 Ringkasan` / `📝 Detail` / `💡 Evaluasi Meri` → Hari ini / Minggu ini / Bulan ini (atau Kemarin / Minggu lalu / Bulan lalu) → hasil laporan dengan tombol `🔙 Kembali` dan `🏠 Menu`. Perintah teks (`/hariini`, dll.) tetap mengirim pesan baru.
- **Tombol setelah simpan:** `✏️ Edit` (mengirim perintah `/edit` berisi data sekarang, tinggal disalin dan diubah), `💳 Ganti Dompet` (pilihan dompet muncul di pesan yang sama), `🗑️ Hapus` (pesan transaksi diganti konfirmasi hapus).
- **Pesan sukses ringkas:** kalimat Meri + `Keluar Rp 25.000 • BCA` + kategori — detail + token.
- **`Meri.gs` (baru):** `TEMPLATE_` (3–4 variasi per situasi: simpan, struk, pindah dompet, hapus, edit, error, sapaan, makasih, laporan kosong, tidak paham), `pilih_()`, sapaan sesuai waktu (pagi/siang/sore/malam), kalimat pembuka laporan (surplus/defisit).
- **`personaMeri_()`** dipakai di prompt obrolan dan evaluasi: nama, hari & jam, tanggal gajian, dan riwayat percakapan.
- **Ingatan percakapan:** 6 baris terakhir (±3 kali bolak-balik) per user di `CacheService`, berlaku 6 jam.
- **`/gajian 25`** disimpan di kolom F sheet `Users` (header `TglGajian` dibuat otomatis). Tanpa angka: Meri menampilkan tanggal yang dipakai; jika belum diatur, ditebak dari pemasukan terbesar bulan lalu.
- **Indikator "mengetik..."** (`sendChatAction`) menggantikan pesan "⏳ sedang menganalisis..." / "sedang membaca struk..." / "sedang menyiapkan...".
- **Error ramah:** detail teknis hanya masuk Execution log; user melihat kalimat Meri.
- **Pesan terlalu panjang** (> 4.000 karakter, mis. detail bulanan yang ramai) dipotong di batas baris dengan saran `/ekspor`. Sebelumnya pesan seperti ini gagal terkirim tanpa kabar.
- **Daftar perintah Telegram:** jalankan `pasangDaftarPerintah()` sekali dari editor Apps Script.

**Dipindah ke Batch 5:** "yang tadi pakai BRI deh" (mengubah transaksi terakhir lewat kalimat bebas). Ini butuh tipe AI baru untuk mengedit, jadi digabung dengan "edit lewat balasan" di Batch 5. Ingatan percakapan yang dibutuhkannya sudah tersedia.

**File:** `Meri.gs` (baru), `Main.gs`, `TelegramAPI.gs`, `Gemini.gs`, `Report.gs`, `Database.gs`, `Tes.gs`.

**Tes otomatis**
- `tesBatch4()`: variasi template, tidak ada pesan bergaya sistem, `pilih_`, sapaan pagi/malam, escape nama, kalimat laporan, tombol Kembali, potong pesan, callback ≤ 64 byte, format pesan tersimpan.
- Simulasi di Node: navigasi menu (edit pesan yang sama), submenu, laporan + Kembali, evaluasi (mengetik + persona di prompt), Ganti Dompet (sheet berubah), Edit, Hapus berhasil/gagal, `/gajian` (tebakan & simpan), riwayat masuk prompt.
- Regresi: ±60 skenario lama → isi sheet akhir sama persis; tidak ada `undefined`, `NaN`, `[object Object]`, atau pesan gaya sistem.

**Tes manual**
- [ ] Jalankan `pasangDaftarPerintah()` sekali, lalu ketik `/` → daftar perintah muncul.
- [ ] `/menu` → Ringkasan → Bulan ini → 🔙 Kembali → 🏠 Menu. Semuanya di **satu pesan yang sama**.
- [ ] Catat transaksi 3 kali → kalimat konfirmasinya tidak selalu sama.
- [ ] Tombol 💳 Ganti Dompet → dompet berubah di sheet dan di pesan.
- [ ] Tombol ✏️ Edit → muncul perintah `/edit` siap disalin.
- [ ] Minta evaluasi → muncul indikator "mengetik...", bukan pesan tunggu.
- [ ] `/gajian 25`, lalu ngobrol "kapan ya aku gajian?" → Meri tahu tanggal 25.
- [ ] Minta 2–3 orang mencoba, lalu tanya: "terasa bot atau teman?"

**Selesai jika:** checklist tercentang dan tidak ada lagi pesan berbahasa sistem.

---

### Batch 5 — Struk & Input AI Lebih Pintar 🟡 (sudah dikerjakan)

**Tujuan:** fitur yang paling sering dipakai (struk dan bahasa bebas) jadi lebih akurat dan lebih sedikit langkah.

**Isi (sudah dikerjakan)**
- **`responseSchema`** untuk teks bebas (`SKEMA_PESAN_`: tipe `transaksi` / `transfer` / `ubah` / `chat`) dan struk (`SKEMA_STRUK_`). Hasil AI divalidasi di `rapikanHasilAi_()` (nominal `"15rb"` dibaca 15000, nominal 0 dibuang, field kosong jadi obrolan). Jika model tetap menjawab teks biasa, jawabannya dikirim sebagai obrolan.
- **Data user di prompt:** daftar dompet dan kategori yang paling sering dipakai (`kategoriUser_`, maks 15).
- **Beberapa transaksi dalam satu pesan** → masing-masing dicatat dan mendapat pesan + tombolnya sendiri.
- **Tanggal relatif** ("kemarin", "senin lalu") dihitung AI. `tanggalTransaksi_()` menolak tanggal tidak valid atau di masa depan (jadi hari ini). Tanggal selain hari ini ditampilkan `📅` di pesan.
- **Ubah lewat kalimat bebas** (tipe `ubah`, hanya field yang berubah):
  - Reply pesan transaksi + "ubah jadi 30rb" → transaksi yang di-reply (token diambil dari `🔖`, atau `Token:` di pesan lama). Isi transaksinya ikut dikirim ke AI sebagai konteks.
  - Tanpa reply ("yang tadi pakai BRI deh") → transaksi terakhir yang dicatat (disimpan di cache `terakhir_<chatId>`).
  - Pindah dompet tidak bisa diubah; tanpa transaksi terakhir, Meri bertanya yang mana.
- **`perbaruiTransaksi_()`** dipakai bersama oleh `/edit`, 💳 Ganti Dompet, dan ubah lewat AI.
- **Struk:**
  - Caption dibaca. Jika dompet disebut di caption ("pake BRI"), langsung tercatat tanpa memilih.
  - Foto yang dikirim sebagai **file** dan **PDF** diterima (mime asli dikirim ke Gemini). Dokumen lain diabaikan.
  - Screenshot bukti transfer / m-banking: AI menentukan jenis (uang diterima = Masuk).
  - **Satu langkah:** langsung pilih dompet; tebakan dari metode bayar ditaruh paling depan dengan ⭐; tombol `🔄 Ini uang masuk/keluar` untuk membalik jenis di pesan yang sama.
  - Tanggal tercetak di struk dipakai.
  - Bukan struk / nominal tidak terbaca → kalimat Meri yang ramah.

**Tidak dikerjakan:** "pecah per item" (opsional di Lampiran E-6). Butuh alur tombol tersendiri; bisa ditambahkan nanti jika sering dibutuhkan.

**File:** `Gemini.gs`, `Main.gs`, `TelegramAPI.gs` (`kategoriUser_`), `Tes.gs`.

**Tes otomatis**
- `tesBatch5()`: `tanggalTransaksi_` (valid, pemisah `-`, kosong, 31 Feb, masa depan), `ambilTokenBalasan_` (format baru & lama), `rapikanHasilAi_` (multi transaksi, nominal 0, transfer tidak lengkap/valid, ubah parsial/kosong, obrolan), skema, panjang callback.
- Simulasi di Node (Gemini tiruan): 2 transaksi + tanggal kemarin, tanggal masa depan ditolak, prompt berisi dompet & kategori, ubah transaksi terakhir, ubah lewat reply (format baru & lama), ubah tanpa token, jawaban non-JSON, struk + caption langsung tersimpan, PDF + ⭐ + balik jenis, dokumen zip diabaikan, bukan struk.
- Regresi: skenario lama → isi sheet sama, kecuali dompet struk (alur pilih dompet berubah).

**Tes manual: kalimat dan gambar uji** (simpan sebagai daftar tetap, ulangi setiap ada perubahan prompt)
- [ ] `kopi 20rb sama roti 15rb pake bri` → 2 transaksi, keduanya BRI.
- [ ] `kemarin isi bensin 50rb` → tanggal kemarin (ada 📅).
- [ ] `gajian 5jt masuk jago` → Masuk, Jago.
- [ ] `tadi jajan boba 20k` → Keluar, Cash.
- [ ] Reply pesan transaksi dengan `ubah jadi 30rb` → nominal transaksi itu berubah.
- [ ] Setelah mencatat, ketik `yang tadi pakai BRI deh` → dompet transaksi terakhir jadi BRI.
- [ ] Foto struk Indomaret → total benar, tebakan dompet ⭐ sesuai metode bayar.
- [ ] Foto struk + caption `pake BRI` → langsung tersimpan ke BRI.
- [ ] Struk dikirim sebagai **file** → terbaca.
- [ ] Screenshot bukti transfer masuk → jenis Masuk.
- [ ] PDF invoice → terbaca.
- [ ] Foto bukan struk (misalnya foto kucing) → Meri menjawab ramah, tanpa error teknis.

Target: minimal 10 dari 12 kasus benar.

**Selesai jika:** `tesBatch5()` lolos dan target kasus manual tercapai.

---

### Batch 6 — Cari Transaksi + Pembanding 🟡 (sudah dikerjakan)

**Tujuan:** user bisa bertanya "kemarin habis makan berapa?" dan mendapat total beserta pembandingnya.

**Isi (sudah dikerjakan):** Lampiran E-1.
- `/cari <kata> [periode]`. Kata boleh lebih dari satu kata (`/cari nasi padang kemarin`); tanpa periode = bulan ini.
- AI tipe `cari` (`{ kata, periode }`) untuk pertanyaan bebas; periode yang tidak dikenal jadi bulan ini. Perhitungannya memakai fungsi yang sama dengan `/cari`.
- Hasil: daftar transaksi (maks 15, sisanya diringkas), total pengeluaran (atau pemasukan jika yang dicari pemasukan), pembanding periode sebelumnya, dan 📈/📉 + persen.
- Tombol `Minggu ini` / `Bulan ini` / `Bulan lalu` mengganti periode di pesan yang sama (kata kunci disimpan di cache, tombol membawa ID pendek).
- Tombol `🔍 Cari` di menu utama, perintah `/cari` di daftar perintah, dan contoh di panduan.
- **Fungsi inti untuk Batch 7–8** (di `Report.gs`):
  - `rentang_(periode, now)`: hariini, kemarin, mingguini, minggulalu, bulanini, bulanlalu, DD-MM-YYYY, MM-YYYY. Menggantikan `rentangEvaluasi_`.
  - `periodeSebelumnya_(rentang)`: hari → hari sebelumnya; minggu → mundur 7 hari; bulan → bulan lalu s/d tanggal yang sama (31 Maret → 28 Februari).
  - `hitungPeriode_(rows, kata, rentang)`: tanpa pindah dompet; kata dicocokkan ke kategori + detail.
  - `getRekapPeriodeEvaluasi_` sekarang memakai `rentang_` + `hitungPeriode_`.

**File:** `Report.gs`, `Database.gs`, `Main.gs`, `Gemini.gs` (tipe `cari`), `TelegramAPI.gs` (menu, perintah, panduan), `Meri.gs`, `Tes.gs`.

**Tes otomatis**
- `tesBatch6()`: total per kata kunci, cocok ke detail, huruf besar/kecil, pindah dompet tidak ikut, pembanding hari/minggu/bulan (termasuk 31 Maret dan pergantian tahun), periode tertentu, periode tidak valid, komentar naik/turun, panjang callback.
- Simulasi di Node: `/cari` dengan berbagai periode, data user lain & pindah dompet tidak ikut, tombol ganti periode, pemasukan, tanpa hasil, tanpa kata kunci, AI tipe `cari`, tombol kedaluwarsa, tombol 🔍 Cari.
- Regresi: rekap evaluasi lama vs baru identik di 12 kombinasi tanggal/periode (termasuk hari Minggu dan awal tahun); isi sheet skenario lama sama.

**Tes manual**
- [ ] `/cari makan kemarin`, `/cari kopi mingguini`, `/cari bensin 11-2026`, dan `/cari makan 01-11-2026` → total dan pembanding benar (cocokkan dengan filter manual di sheet).
- [ ] Ketik "kemarin habis makan berapa?" → hasilnya sama dengan `/cari makan kemarin`.
- [ ] Tombol `[Minggu ini] [Bulan ini] [Bulan lalu]` di hasil pencarian → periode berganti di pesan yang sama.
- [ ] Kata kunci yang tidak ada → Meri menjawab ramah.
- [ ] Menu → 🔍 Cari → muncul contoh pemakaian.

**Selesai jika:** `tesBatch6()` lolos dan angka manual cocok dengan sheet.

---

### Batch 7 — Budget + Meri Cerewet + Peringatan 🟢 (sudah dikerjakan)

**Tujuan:** Meri memperingatkan sebelum dan sesudah overbudget, dan berkomentar saat pengeluaran naik, walaupun budget tidak diatur.

**Isi (sudah dikerjakan):** Lampiran E-2, E-3, E-4.
- **Sheet `Budget`** (dibuat otomatis): `ChatID | Kategori | Limit | Periode` (bulanan).
  - `/budget` → daftar + progress bar (⚠️ jika lewat) + sisa hari. Juga lewat tombol 💰 Budget di menu.
  - `/budget kopi 300rb`, `/budget makan siang 1,5jt` → atur/perbarui (nama kategori tidak membedakan huruf besar/kecil).
  - `/budget hapus kopi`.
  - Tombol per kategori di daftar budget: `✏️ Kopi` (mengirim `/budget Kopi 250000` siap disalin & diubah) dan `🗑️ Kopi` (hapus, daftar diperbarui di pesan yang sama). Nama kategori disimpan di cache; tombol membawa nomor urut.
  - Mengganti nama kategori: hapus lalu buat baru.
  - Pemakaian budget dihitung dengan `hitungPeriode_` bulan ini: kategori **atau** detail transaksi mengandung nama budget.
- **Komentar setelah transaksi** (`komentarSetelahSimpan_` di `Meri.gs`, dikirim sebagai pesan terpisah setelah konfirmasi):
  1. Budget: `hampir` (≥ 80%, plus sisa hari menuju gajian/akhir bulan), `lewat` (≥ 100%), "sudah overbudget **dari kemarin**" (lewat lagi di hari berikutnya), `laju` (sejak tgl 7, ≥ 40%, proyeksi akhir bulan melewati budget).
  2. Transaksi tidak biasa: > 3× rata-rata kategori (minimal 3 transaksi sebelumnya).
  3. Kenaikan bulan ini / minggu ini vs periode yang sama sebelumnya (≥ 20% **dan** ≥ Rp 20.000).
  4. Mode bawel: frekuensi ("kopi ke-5 minggu ini") dan pujian saat lebih hemat; teks ditulis ulang Gemini (fallback ke template).
  - Maksimal **1 komentar per kategori per hari**. Penanda disimpan di Script Properties (`komentar_<chatId>`), karena cache maksimal 6 jam.
- **Peringatan data (selalu aktif, juga di mode off):**
  - Kemungkinan dobel: jenis, nominal, dompet, dan kategori sama dalam 10 menit → tombol `🗑️ Hapus yang baru`.
  - Saldo dompet jadi minus: hanya saat transaksi itu membuat saldo melewati nol (tidak diulang tiap transaksi). Berlaku juga untuk pindah dompet.
- **`/cerewet off | normal | bawel`** disimpan di kolom G sheet `Users` (header dibuat otomatis). Tanpa argumen: tampilkan mode sekarang.
- **Pesan sambutan untuk user baru** (`kirimSambutan_`): cara pakai singkat + tombol `❓ Panduan lengkap` dan `🏠 Menu`. Dikirim saat pendaftaran disetujui, saat ditambahkan lewat `/tambahuser`, dan saat superadmin pertama terdaftar.
- Panduan (`/panduan`, judul baru "📖 Panduan Meri") ditambah bagian budget, cerewet, dan perintah lain. Daftar perintah ditambah `/budget`, `/cerewet`, `/panduan`.

**File:** `Meri.gs`, `Database.gs` (sheet `Budget`, kolom `Cerewet`), `Config.gs` (`SHEET_BUDGET`), `Main.gs`, `TelegramAPI.gs`, `Tes.gs`.

**Tes otomatis**
- `tesBatch7()`: status budget (hampir, lewat, laju, awal bulan, aman), ambang komentar, level cerewet, progress bar, sisa hari ke gajian, saldo minus (melewati nol / sudah minus / positif).
- `tesBatch7Sheet()`: budget tersimpan, komentar 85%, sekali per hari, mode off, hapus budget (ChatID `TES`, dibersihkan di akhir).
- Simulasi di Node lintas hari (21 skenario): atur/ubah/hapus budget, laju → hampir → lewat → "dari kemarin", progress bar, tidak biasa, naik bulan, mode off, dobel + tombol hapus, saldo minus (sekali), pindah dompet minus, bawel via Gemini, tombol 💰 Budget.
- Regresi: isi sheet skenario lama sama; sambutan terkirim ke user yang disetujui.

**Tes manual**
- [ ] `/budget kopi 300rb` → `/budget` menampilkan progress bar.
- [ ] Di daftar budget, tombol ✏️ → perintah siap salin; tombol 🗑️ → budget hilang dari daftar.
- [ ] Catat kopi sampai melewati 80% → peringatan "tinggal ...%".
- [ ] Catat kopi sampai melewati 100% → "budget kopi jebol".
- [ ] Besoknya catat kopi lagi → "sudah overbudget dari kemarin...".
- [ ] Tanpa budget, kategori naik ≥ 20% dibanding bulan lalu → komentar pembanding muncul **sekali** dalam sehari.
- [ ] `/cerewet off` → tidak ada komentar, tapi transaksi kembar tetap diperingatkan.
- [ ] Catat pengeluaran dari dompet yang saldonya kurang → peringatan saldo minus.
- [ ] Catat transaksi yang sama 2 kali dalam 10 menit → muncul tanya "dobel?" + tombol hapus.
- [ ] Setujui user baru → user itu menerima pesan sambutan + tombol Panduan.
- [ ] Jalankan ulang `pasangDaftarPerintah()` → `/budget`, `/cerewet`, `/panduan` muncul.

**Selesai jika:** semua tes lolos, checklist tercentang, dan Meri tidak terasa spam setelah dipakai 3 hari.

---

### Batch 8 — Tanya Meri "Beli Nggak Ya?" 🟢 (sudah dikerjakan)

**Tujuan:** Meri memberi saran beli/tunda/jangan berdasarkan data keuangan user.

**Isi (sudah dikerjakan):** Lampiran E-5, di file baru `Konsultasi.gs`.
- AI tipe `konsultasi` (`{ barang, harga, kategori, rutin }`). Harga tidak disebut → Meri menanyakan harga; jawaban berikutnya ("800rb") disambung lewat ingatan percakapan.
- **Model "uang aman sampai gajian"** (diubah setelah uji coba; lihat catatan di bawah). `faktaKeuangan_()` (kode, bukan AI):
  - **Saldo sekarang** = jumlah saldo semua dompet yang tercatat.
  - **Kebutuhan sampai gajian** = rata-rata pengeluaran harian × sisa hari menuju gajian (`/gajian`, atau tebakan dari pemasukan terbesar bulan lalu). Tanpa tanggal gajian: sampai akhir bulan. Gaji pasti datang di tanggal itu, jadi pemasukan tidak perlu ditebak.
  - Rata-rata harian dari gabungan 3 bulan penuh terakhir + bulan ini (belanja awal bulan tidak dikalikan sebulan). Catatan < 7 hari: kebutuhan dianggap 0 (murni saldo sekarang).
  - **Uang aman** = saldo − kebutuhan. Ditambah budget kategori terkait dan 3 kategori terbesar bulan ini (untuk Gemini).
- `vonis_()`: harga > uang aman → **jangan**; budget terkait lewat → **tunda**; harga ≤ 20% uang aman → **gas**; selain itu **tunda**. Langganan: harga per bulan.
- **`/saldo`** (baru): `/saldo` menampilkan saldo tercatat per dompet; `/saldo bca 2,5jt` menyamakan saldo tercatat dengan saldo asli. Selisihnya dicatat dengan kategori **`Penyesuaian Saldo`** yang netral (seperti pindah dompet): mengubah saldo dompet, tapi tidak dihitung pemasukan/pengeluaran, ikon ⚖️ di laporan detail. Total saldo laporan sekarang dihitung dari jumlah per dompet (`totalSaldo_`).
- Jika saldo belum pernah disamakan atau minus, jawaban Meri ditambah saran `/saldo`. Pesan sambutan user baru juga mengajak mencatat saldo asli lebih dulu.
- **Catatan uji coba:** model awal (rata-rata surplus 3 bulan + perkiraan pemasukan + perkiraan saldo akhir bulan) dilaporkan aneh: tgl 2, saldo Rp 1 juta, belanja Rp 310 ribu dalam 2 hari → "saldo akhir bulan minus 4 juta" (310rb ÷ 2 × 29 hari). Diganti model di atas yang lebih mudah dipahami: "uangku cukup nggak sampai gajian?". Diagnosa angka: jalankan `cekFaktaSaya()` di editor.
- Gemini menerima vonis + alasan + DATA dan hanya menuliskannya (2–4 kalimat, satu saran konkret). Gagal → alasan dari template (`alasanVonis_`): saldo, kebutuhan sampai gajian, uang aman, dan saran (tunggu gajian, atau menabung per minggu lewat `nabungMingguan_`).
- Pesan: judul vonis (✅ Gas / 🤔 Tunda / ❌ No no yaa) + teks Meri + "Saran Meri berdasarkan catatanmu di bot ini saja."
- Tombol `✅ Jadi beli, catat` → pilih dompet → tercatat sebagai pengeluaran (detail = nama barang; klik dua kali tidak dobel).
- Tombol `⏰ Ingatkan minggu depan` → disimpan di Script Properties (`ingat_<chatId>`). `kirimPengingat()` dijalankan **pemicu harian** (pasang sekali dengan `pasangPemicuHarian()`, ±jam 9 pagi) dan mengirim ulang konsultasi dengan data terbaru.
- Contoh ditambahkan di panduan dan pesan sambutan.

**Tidak dikerjakan:** tombol `🎯 Jadikan target tabungan` (fitur target tabungan belum ada; lihat bagian 6).

**File:** `Konsultasi.gs` (baru), `Gemini.gs` (tipe `konsultasi`), `Main.gs` (`/saldo`), `Database.gs` (`KATEGORI_PENYESUAIAN`, penanda `netral`), `Report.gs` (`totalSaldo_`, ikon ⚖️), `Meri.gs` (`hariKeGajian_`, sambutan), `TelegramAPI.gs` (panduan, perintah), `Tes.gs`.

**Tes otomatis**
- `tesBatch8()`: 5 aturan vonis, tabungan mingguan, kasus nyata tgl 2 (saldo, laju harian, kebutuhan sampai gajian, vonis + alasan menyebut gajian), catatan < 7 hari, penyesuaian saldo (ikut saldo, tidak ikut pemasukan, tanda sudah disamakan), saldo asli 5 juta → tunda/gas, budget terkait.
- Simulasi di Node (27 skenario): gas/tunda/jangan/tunda-karena-budget, isi prompt (vonis, saldo, hari ke gajian, uang aman), saran `/saldo`, Gemini gagal → template, tanya harga lalu dijawab, jadi beli → pilih dompet → tercatat (tidak dobel), pengingat +7 hari, `/saldo` (lihat, samakan, nilai sama, ke 0, tanpa nominal), penyesuaian tidak ikut total masuk tapi ikut saldo, pemicu harian tidak dobel.
- Regresi: TOTAL SALDO di 22 laporan skenario lama tetap sama.

**Tes manual**
- [ ] "aku beli sepatu 800rb nggak ya?" dengan data boros → "No no yaa" / "Tunda" + angka asli dari sheet.
- [ ] "langganan netflix 54rb boleh?" dengan saldo cukup → "Gas".
- [ ] "beli hp nggak ya?" (tanpa harga) → Meri menanyakan harga; jawab "3jt" → konsultasi jalan.
- [ ] Angka di jawaban dicocokkan dengan sheet → tidak ada angka karangan.
- [ ] `/saldo` → saldo per dompet; `/saldo bca <saldo asli>` → saldo BCA tercatat sama dengan aplikasi bank, dan total masuk/keluar di `/ringkasan` tidak berubah.
- [ ] Tombol `✅ Jadi beli, catat` → pilih dompet → transaksi tersimpan.
- [ ] Jalankan `pasangPemicuHarian()` sekali (izinkan akses saat diminta). Tekan `⏰ Ingatkan minggu depan` → 7 hari kemudian Meri bertanya lagi.

**Selesai jika:** tes lolos dan 5 kali percobaan tidak ada angka yang dikarang.

---

### Batch 9 — AI Cadangan 🟠 (sudah dikerjakan)

**Tujuan:** jika Gemini error atau kena limit, bot otomatis memakai AI cadangan yang gratis, tanpa user menyadarinya.

**Isi**
- `gemini_(parts, config)` tetap menjadi satu-satunya pintu ke AI, tetapi di dalamnya mencoba berurutan: **Gemini → Groq → OpenRouter** (model `:free`). Pemanggil (struk, teks bebas, evaluasi, konsultasi, mode bawel) tidak berubah.
- Satu fungsi `openaiCompat_(url, key, model, parts, config)` untuk Groq dan OpenRouter (format API sama, gaya OpenAI):
  - Teks → `messages`; gambar struk → `image_url` berisi `data:<mime>;base64,...`.
  - `response_schema` Gemini → `response_format: { type: "json_object" }` + skema ditulis di prompt; hasilnya tetap divalidasi `rapikanHasilAi_`.
  - **PDF tidak didukung** penyedia cadangan → jika Gemini gagal untuk PDF, Meri minta kirim foto/screenshot.
- API key & model di Script Properties: `GROQ_API_KEY`, `GROQ_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`. Properti kosong = penyedia itu dilewati. Model gratis sering berganti, cukup ubah properti tanpa mengubah kode.
- Cadangan dipakai untuk **semua** error Gemini: kena limit (429), error server (5xx), waktu habis/koneksi putus, termasuk 400. Alasannya: API key salah juga menghasilkan 400, dan skema JSON yang ditolak Gemini justru tertolong oleh cadangan yang tidak memakai skema itu. (Rancangan awal tidak melempar 400; diubah saat implementasi.)
- Error jaringan & respons Gemini yang tidak terbaca sekarang dikembalikan sebagai `{ error }` (sebelumnya bisa melempar exception dan melewati cadangan).
- Log: penyedia yang akhirnya menjawab dicatat di Execution log; jika semua gagal, Meri menjawab dengan template ramah seperti sekarang.
- Opsional nanti: Mistral (paket Experiment, perlu verifikasi HP) sebagai lapis ketiga.

**Catatan privasi:** sebagian model gratis OpenRouter dan Mistral Experiment memakai prompt untuk melatih model, termasuk foto struk. Pilih model yang penyedianya tidak melatih dari data, atau isi Groq saja.

**File:** `Gemini.gs` (`gemini_` berurutan, `panggilGemini_`, `penyediaCadangan_`, `permintaanOpenai_`, `openaiCompat_`), `Main.gs` (pesan khusus PDF), `README.md` (properti opsional), `Tes.gs`.

**Tes otomatis**
- `tesBatch9()` (tanpa panggilan API sungguhan): format permintaan gaya OpenAI (gambar → `image_url`, mode JSON + skema di prompt, temperature/max_tokens, PDF ditolak), urutan cadangan (sehat, Groq, OpenRouter, semua gagal, tanpa penyedia).
- Simulasi di Node dengan server tiruan (14 skenario): Gemini sehat, 429 → Groq, 400 + Groq 503 → OpenRouter, waktu habis → Groq, semua gagal, jawaban non-JSON, struk foto lewat cadangan, PDF saat Gemini gagal, evaluasi lewat cadangan, properti kosong.
- Regresi: isi sheet dan semua teks pesan skenario lama sama persis saat Gemini sehat.

**Tes manual**
- [ ] Isi `GEMINI_API_KEY` dengan nilai salah sementara → catat transaksi, kirim struk, minta evaluasi → tetap dijawab (lewat Groq/OpenRouter). Kembalikan key setelahnya.
- [ ] Execution log menunjukkan penyedia yang menjawab.

**Selesai jika:** semua fitur AI tetap berjalan saat Gemini dimatikan.

---

### Batch 10 — Akun: Ganti Username/Nama & Pindah Akun 🟠 (sudah dikerjakan)

**Tujuan:** user tetap aman saat mengganti username/nama Telegram atau pindah ke akun Telegram lain, tanpa kehilangan data.

**Kondisi sekarang**
- Bot mengenali user lewat **ChatID**, jadi ganti username/nama **tidak** mengunci user. Tapi username di sheet `Users` jadi basi, sehingga perintah admin yang memakai `@username` (`/ringkasankhusus`, `/detailkhusus`, `/hapususer`) tidak menemukan user itu.
- Pindah ke akun Telegram lain = **ChatID baru**. Semua data tertinggal di ChatID lama: transaksi (kolom I), budget (sheet `Budget` kolom A), pengingat konsultasi (`ingat_<chatId>`), penanda komentar (`komentar_<chatId>`).

**Isi**
1. **Sinkron username otomatis.** Setiap pesan/tombol, jika `from.username` berbeda dengan kolom A di `Users`, kolom A diperbarui (tanpa `@`). Kolom J/K di transaksi lama dibiarkan sebagai riwayat; laporan khusus sudah mencocokkan lewat ChatID lebih dulu.
2. **Nama panggilan.** Kolom C `Users` tidak ditimpa nama Telegram (bisa saja diatur admin). User mengubahnya sendiri dengan `/nama Budi`; Meri memakai nama ini.
3. **Pindah akun mandiri** (akun lama masih bisa dipakai):
   - Di akun lama: `/pindahakun` → Meri mengirim kode 6 karakter (berlaku 30 menit, `CacheService`) + peringatan bahwa akun lama akan kehilangan akses.
   - Di akun baru: `/klaim KODE`. Perintah ini boleh dipakai walau akun baru belum terdaftar (diproses sebelum cek registrasi).
   - Bot memindahkan: ChatID di `Users` (role, nama, gajian, cerewet tetap), kolom I semua transaksi, kolom A `Budget`, Script Properties `ingat_` & `komentar_`. Data pendaftaran yang tertunda (`daftar_<chatId baru>`) dihapus.
   - Kedua akun mendapat konfirmasi; akun lama tidak lagi punya akses.
4. **Pindah akun oleh admin** (akun lama hilang/terhapus): `/pindahakun <chatId lama> <chatId baru>`. Superadmin untuk semua role; admin hanya untuk role `user` (`bolehKelola_`). Chat ID baru terlihat di notifikasi pendaftaran saat akun baru mengetik `/daftar`.
5. **Pengaman**
   - Akun baru yang sudah terdaftar **dan** sudah punya transaksi → ditolak (menggabungkan dua akun di luar cakupan).
   - Kode salah/kedaluwarsa → ditolak; kode sekali pakai.
   - Semua penulisan di dalam `LockService` (sudah ada di `doPost`).

**Catatan implementasi**
- Username dihapus di Telegram → kolom A dibiarkan (bukan dikosongkan).
- Kode klaim tidak membedakan huruf besar/kecil; disimpan di cache dengan kunci `pindah_<KODE>`.
- Pindah ke akun yang sudah terdaftar tapi **kosong**: baris Users akun baru dihapus, baris akun lama dipakai (role, nama, gajian, cerewet dari akun lama).
- Kolom transaksi & budget ditulis sekaligus per kolom (satu `setValues`), bukan per baris.
- Panduan & daftar perintah ditambah `/nama` dan `/pindahakun`; penomoran panduan dirapikan (Saldo 9️⃣, Akun 🔟, Lainnya 📌).

**File:** `Main.gs` (`sinkronUsername_`, `aturNama_`, `perintahPindahAkun_`, `klaimAkun_`), `Database.gs` (`pindahkanDataAkun_`), `TelegramAPI.gs` (panduan, perintah), `Tes.gs`.

**Tes otomatis**
- `tesBatch10()` (sheet asli, Chat ID tiruan negatif, dibersihkan di akhir): tujuan sudah berisi → ditolak, user biasa tidak lolos cek admin, jumlah transaksi & budget yang pindah, jumlah baris tetap, transaksi/budget/pengingat pindah, user dikenali dari ChatID baru, akun lama tidak bisa dipindah ulang.
- Simulasi di Node (27 skenario): sinkron username + `/ringkasankhusus @baru`, username dihapus, `/nama` (ubah, sapaan, tampilkan), kode 6 karakter, kode salah/dari akun sama/huruf kecil/sekali pakai/kedaluwarsa, klaim dari akun belum terdaftar (transaksi, budget, properti, baris Users, akses akun lama, saldo sama), tujuan sudah berisi, user biasa/admin/superadmin lewat `/pindahakun <lama> <baru>`, ID tidak terdaftar/bukan angka.
- Regresi: isi sheet skenario lama sama.

**Tes manual**
- [ ] Ganti username Telegram → kirim pesan apa saja → `/ringkasankhusus @username_baru` (dari akun admin) berhasil.
- [ ] `/nama Budi` → sapaan Meri memakai "Budi".
- [ ] Akun lama `/pindahakun` → akun baru `/klaim KODE` → `/saldo`, `/budget`, `/ringkasan` di akun baru sama dengan sebelumnya; akun lama mendapat "akses ditolak".
- [ ] Admin `/pindahakun <lama> <baru>` untuk akun yang hilang.

**Selesai jika:** semua tes lolos dan tidak ada transaksi yang hilang (jumlah baris sebelum = sesudah).

---

### Batch 11 — Pengingat Harian + Streak Mencatat 🟡 (sudah dikerjakan)

**Tujuan:** user tidak lupa mencatat, dan termotivasi menjaga kebiasaan.

**Isi**
- **Pemicu malam** `tugasMalam()` jam ±21.00 (dipasang oleh `pasangPemicuHarian()`, bersama pemicu pagi yang sudah ada).
  - User aktif yang **belum mencatat apa pun hari ini** → pesan Meri (3+ variasi), mis. "Hari ini belum catat apa-apa nih, beneran nggak jajan? 👀". Jika punya streak ≥ 2: "Jangan sampai streak 13 harimu putus ya 🔥".
  - User yang sudah mencatat tidak diganggu.
- **Streak** = jumlah hari berturut-turut (sampai hari ini atau kemarin) yang punya minimal satu catatan (termasuk pindah dompet/penyesuaian).
  - Setelah catatan **pertama** hari itu, jika streak mencapai 3, 7, 14, 30, 60, 100, ... → Meri memberi selamat ("Sudah 14 hari berturut-turut rajin mencatat 🔥").
  - Streak ditampilkan di menu utama (mis. "🔥 Streak 14 hari").
- **`/pengingat on|off`** (default on), disimpan di kolom H `Users` (header otomatis). Terpisah dari `/cerewet`.
- Tanpa sheet baru; streak dihitung dari sheet `Transaksi`.

**Catatan implementasi**
- `hitungStreak_` memakai tanggal transaksi; transaksi bertanggal mundur ("kemarin isi bensin") ikut mengisi hari itu.
- "Catatan pertama hari ini" dihitung per token, jadi pindah dompet (beberapa baris, satu token) tetap dihitung satu catatan.
- `teksPengingatMalam_` dipisah dari `tugasMalam` supaya bisa dites tanpa mengirim pesan. Pesan pengingat membawa tombol 🏠 Menu.
- `pasangPemicuHarian()` memakai daftar `PEMICU_HARIAN_` (`kirimPengingat` jam 9, `tugasMalam` jam 21); dijalankan ulang tidak membuat pemicu ganda.
- Semua variasi kalimat pengingat menyebut nama depan user.

**File:** `Meri.gs` (`hitungStreak_`, `milestoneStreak_`, `selamatStreak_`, `teksPengingatMalam_`, `tugasMalam`, `aturPengingat_`, template), `Konsultasi.gs` (`pasangPemicuHarian`), `Main.gs` (`/pengingat`, ucapan streak setelah catat & pindah dompet), `Database.gs` (kolom `Pengingat`), `TelegramAPI.gs` (menu, perintah, panduan), `Tes.gs`.

**Tes otomatis**
- `tesBatch11()`: streak sampai kemarin / termasuk hari ini / putus / kosong / lintas bulan / catatan dobel di hari sama, milestone, pengingat (sudah catat, off, menyebut streak & nama depan, user baru), daftar pemicu.
- Simulasi di Node (17 skenario, lintas tanggal): pengingat malam per user (belum catat, off, sudah catat, streak, belum pernah catat, tombol Menu), ucapan streak 7 hari di catatan pertama saja, menu menampilkan streak, pindah dompet sebagai catatan pertama, hari bukan milestone, streak putus, `/pengingat off/on` + header kolom H.
- Pemicu pagi & malam terpasang tanpa dobel (simulasi konsultasi).
- Regresi: isi sheet skenario lama sama.

**Tes manual**
- [ ] Jalankan ulang `pasangPemicuHarian()`.
- [ ] Hari tanpa catatan → jam ±21.00 Meri mengingatkan.
- [ ] Catat 3 hari berturut-turut → muncul ucapan streak 3 hari.
- [ ] `/pengingat off` → malam berikutnya tidak diingatkan.

**Selesai jika:** tes lolos dan pengingat terasa membantu, bukan mengganggu, setelah 1 minggu.

---

### Batch 12 — Transaksi Rutin (Tagihan & Gaji) 🟡 (sudah dikerjakan)

**Tujuan:** tagihan tetap (kos, listrik, langganan) dan pemasukan tetap (gaji) tidak terlewat, dan perhitungan konsultasi memasukkan tagihan yang belum dibayar.

**Isi**
- **Sheet baru `Rutin`** (dibuat otomatis): `ChatID | Nama | Jenis | Nominal | Dompet | Kategori | Tanggal (1–31) | Mode | TerakhirDicatat (MM-YYYY)`.
- **Perintah**
  - `/rutin` → daftar + tombol ✏️/🗑️ per item (pola sama dengan budget).
  - `/rutin kos 1,5jt bca tgl 1` → tagihan bulanan (Keluar).
  - `/rutin gaji 5jt jago tgl 25 masuk` → pemasukan bulanan.
  - Mode default `tanya`; `... otomatis` di akhir → langsung dicatat tanpa konfirmasi.
- **Pemicu pagi** (`tugasPagi()`, menggantikan `kirimPengingat` dan menjalankannya juga):
  - H-1: "Besok bayar kos Rp 1.500.000 dari BCA ya 🏠".
  - Hari H, mode `tanya`: pesan + tombol `[✅ Sudah dibayar, catat] [⏭️ Lewati bulan ini]`. Mode `otomatis`: langsung dicatat + kabar.
  - `TerakhirDicatat` mencegah tercatat dua kali di bulan yang sama.
  - Tanggal 29–31 di bulan pendek → hari terakhir bulan itu.
- **Konsultasi (Batch 8):** kebutuhan sampai gajian ditambah tagihan rutin yang jatuh tempo sebelum gajian dan belum dicatat bulan ini (menutup keterbatasan "bayar kos tgl 1 belum ikut dihitung").
- **Tanggal gajian:** jika `/gajian` belum diatur, pakai tanggal rutin `masuk` berkategori Gaji sebelum menebak dari data.

**Catatan implementasi**
- Kategori transaksi rutin = nama rutin (mis. "Kos"); detail transaksi = "Kos (rutin)".
- Tombol (✏️/🗑️ di daftar, catat/lewati di hari H) membawa **kode pendek dari nama rutin** (hash), bukan ID di cache: cache maks 6 jam, padahal pesan jam 9 pagi bisa baru ditekan malam. Tombol hari H membawa bulannya, jadi ditekan dua kali atau ditekan setelah dicatat otomatis tidak membuat dobel.
- `TerakhirDicatat` ditulis dengan awalan `'` agar Sheets tidak mengubah `12-2026` menjadi tanggal.
- Pemicu pagi sekarang `tugasPagi()` (konsultasi + rutin). `kirimPengingat()` tetap ada dan memanggil `tugasPagi()`, untuk pemicu lama yang belum dipasang ulang; `pasangPemicuHarian()` menghapus pemicu lama itu.
- Konsultasi: pengeluaran berkategori tagihan rutin **dikeluarkan dari rata-rata harian**, lalu tagihan yang jatuh tempo sebelum gajian ditambahkan terpisah (tidak terhitung dua kali). Tagihan yang sudah dicatat untuk bulan jatuh temponya tidak ikut.
- Hari H yang terlewat (mis. pemicu gagal jalan) tidak dikejar di hari berikutnya.
- Menu utama ditambah tombol 🔁 Rutin; panduan & daftar perintah ditambah `/rutin`.

**File:** `Rutin.gs` (baru: penyimpanan, `/rutin`, tombol, `prosesRutinHarian_`, `tagihanSampai_`), `Config.gs` (`SHEET_RUTIN`), `Database.gs` (sheet `Rutin`), `Konsultasi.gs` (`tugasPagi`, kebutuhan + tagihan), `Meri.gs` (`tglGajian_`), `Main.gs` (perintah & tombol), `TelegramAPI.gs` (menu, perintah, panduan), `Tes.gs`.

**Tes otomatis**
- `tesBatch12()`: parser (tagihan, pemasukan otomatis, nama 2 kata, tanpa dompet, format salah), jatuh tempo tgl 31 di Februari/April, kunci bulan, kode rutin, tagihan sebelum gajian (termasuk bulan berikutnya, yang sudah dicatat, pemasukan bukan tagihan), laju harian tanpa kategori rutin, kebutuhan + tagihan.
- Simulasi di Node lintas tanggal (28 skenario): tambah/perbarui/format salah/tgl 32, daftar + tombol ✏️/🗑️, tanggal gajian dari rutin gaji, konsultasi (tagihan sesudah vs sebelum gajian, rata-rata tanpa kos, alasan menyebut tagihan), H-1, hari H otomatis, pemicu jalan dua kali, hari H tanya + tombol ditekan malam hari, tombol dua kali, tgl 31 di Februari (H-1 & hari H), lewati, hapus (perintah & tombol), tombol rutin yang sudah dihapus, user lain.
- Regresi: isi sheet skenario lama sama; pemicu pagi = `tugasPagi`.

**Tes manual**
- [ ] `/rutin kos 1,5jt bca tgl <besok>` → besok pagi muncul pengingat H-1, lusa muncul tombol catat.
- [ ] Mode otomatis → tercatat sendiri di hari H.
- [ ] Tanya "beli sepatu 500rb nggak ya?" sebelum tanggal kos → kebutuhan sampai gajian ikut menghitung kos.

**Selesai jika:** tes lolos dan tagihan satu bulan penuh tercatat tanpa dobel.

---

### Batch 13 — Rekap Otomatis Mingguan & Bulanan 🟢 (sudah dikerjakan)

**Tujuan:** user mendapat ringkasan tanpa harus meminta.

**Isi**
- Dijalankan oleh `tugasPagi()`:
  - **Senin pagi:** rekap minggu lalu: total masuk/keluar (tanpa yang netral), 3 kategori terbesar, dibanding minggu sebelumnya (`periodeSebelumnya_`), streak, dan 1–2 kalimat evaluasi Meri (memakai `generateAnalisisKeuanganGemini_`).
  - **Tanggal 1:** rekap bulan lalu + status akhir setiap budget (✅ aman / ⚠️ lewat) + tombol `[📝 Detail bulan lalu] [💡 Evaluasi lengkap]`.
  - Periode tanpa transaksi → tidak dikirim.
- **`/rekap on|off`** (default on), kolom I `Users` (header otomatis).

**Catatan implementasi**
- Angka rekap memakai `hitungPeriode_` (sama dengan `/ringkasan`): transaksi netral (pindah dompet, penyesuaian saldo, pinjam-meminjam) tidak ikut.
- Kalimat evaluasi memakai prompt pendek sendiri (`evaluasiSingkat_`, 1–2 kalimat), bukan evaluasi lengkap; jika AI gagal, rekap tetap terkirim tanpa evaluasi.
- Tombol `📝 Detail bulan lalu` membawa bulannya (`rkpd_MM-YYYY`), jadi tetap benar walau ditekan di bulan berikutnya.
- Pengaturan per user (`/gajian`, `/cerewet`, `/pengingat`, `/rekap`) sekarang memakai satu helper `aturKolomUser_`.

**File:** `Report.gs` (`teksRekap_`, `evaluasiSingkat_`, `kirimRekapOtomatis_`, `aturRekap_`), `Konsultasi.gs` (`tugasPagi`), `Meri.gs` (`aturKolomUser_`), `Database.gs` (kolom `Rekap`), `Main.gs` (`/rekap`, tombol), `TelegramAPI.gs` (perintah, panduan), `Tes.gs`.

**Tes otomatis**
- `tesBatch13()`: masuk/keluar tanpa yang netral, pembanding minggu sebelumnya, kategori terbesar, periode kosong, status budget bulanan.
- Simulasi di Node (17 skenario): Senin → rekap mingguan (angka, pembanding, kategori, evaluasi, tombol), `/rekap off`, periode kosong, hari biasa, tanggal 1 → bulanan + budget + tombol detail/evaluasi, Gemini gagal, `/rekap` on/off/status, Senin tanggal 1 → dua rekap.

**Tes manual**
- [ ] Senin pagi menerima rekap minggu lalu; angkanya cocok dengan `/ringkasan` minggu lalu.
- [ ] Tanggal 1 menerima rekap bulan lalu + status budget.

**Selesai jika:** tes lolos dan rekap 1 minggu + 1 bulan cocok dengan laporan manual.

---

### Batch 14 — Hutang & Piutang 🟢 (sudah dikerjakan)

**Tujuan:** mencatat uang yang dipinjam/dipinjamkan, mengingatkan sampai lunas, tanpa merusak laporan pemasukan/pengeluaran.

**Isi**
- **Sheet baru `Hutang`**: `ChatID | ID | Jenis (hutang/piutang) | Pihak | Nominal | Sisa | Tanggal | JatuhTempo | Status | Catatan`.
- **Input bahasa bebas** (AI tipe baru `hutang`):
  - "Andi pinjam 100rb cash" → **piutang** (uang keluar dari Cash).
  - "pinjam ke Budi 200rb masuk bca, bayar tgl 30" → **hutang** + jatuh tempo.
  - "Andi bayar 50rb" / "bayar hutang Budi 200rb" → mengurangi `Sisa`; nol → `lunas`.
- **Efek ke saldo:** dicatat juga di `Transaksi` dengan kategori **netral** baru (`Piutang`, `Hutang`), sehingga saldo dompet benar tetapi tidak dihitung pemasukan/pengeluaran (pola sama dengan pindah dompet & penyesuaian saldo).
- **`/hutang`** → daftar yang belum lunas: total piutang & total hutang, per pihak, + tombol `💸 Catat bayar` / `✅ Lunas`.
- **Pengingat** (oleh `tugasPagi()`): H-1 dan hari H jatuh tempo; piutang tanpa jatuh tempo diingatkan setiap 2 minggu.
- **Konsultasi:** hutang yang jatuh tempo sebelum gajian ditambahkan ke kebutuhan.

**Perubahan dari rancangan**
- Kategori netral di sheet Transaksi adalah **`Pinjam-Meminjam`** (satu kategori, ikon 🤝), bukan `Hutang`/`Piutang`: supaya kategori pengeluaran lama bernama "Hutang" tidak tiba-tiba ikut menjadi netral.
- Sheet `Hutang` ditambah kolom **`Dompet`** (dipakai tombol ✅ Lunas dan pembayaran tanpa dompet).
- Transaksi pinjam-meminjam **tidak bisa** di-`/hapus`/`/edit`/ganti dompet/ubah lewat AI (diarahkan ke `/hutang`), supaya sheet Hutang & Transaksi tetap sama. Pinjaman yang salah catat (belum ada pembayaran) bisa dibatalkan dengan tombol **🗑️ Batalkan** di pesan pinjaman: baris Hutang + transaksinya dihapus. Token transaksi pinjaman = ID hutang.
- Pembayaran dibagi ke pinjaman tertua dulu; bayar melebihi sisa ditolak (lunasi lewat ✅ Lunas).
- Hutang tanpa jatuh tempo tidak diingatkan (hanya piutang tanpa jatuh tempo, tiap 14 hari sejak tanggal pinjam).

**File:** `Hutang.gs` (baru), `Config.gs` (`SHEET_HUTANG`), `Database.gs` (sheet `Hutang`, `KATEGORI_PINJAMAN` netral), `Gemini.gs` (tipe `hutang`), `Konsultasi.gs` (kebutuhan + `tugasPagi`), `Main.gs` (`/hutang`, tombol, penjaga hapus/edit), `Report.gs` (ikon 🤝), `TelegramAPI.gs` (menu, perintah, panduan), `Tes.gs`.

**Tes otomatis**
- `tesBatch14()`: jatuh tempo masa depan/tidak valid, kode pihak, hasil AI dirapikan/ditanya, skema, hutang sebelum gajian untuk konsultasi, nama kategori netral.
- Simulasi di Node (28 skenario): piutang & hutang (baris Hutang, transaksi netral, saldo, total keluar tetap, ikon 🤝), pinjam kedua + total per pihak, bayar tertua dulu, bayar melebihi sisa, bayar tanpa catatan, `/hutang` + tombol 💸/✅ Lunas, `/hapus` & `/edit` ditolak, 🗑️ Batalkan (berhasil & ditolak setelah dibayar), AI tidak lengkap, konsultasi menghitung hutang, pengingat H-1/hari H, piutang tanpa jatuh tempo (13 vs 14 hari), tombol menu.
- Regresi: isi sheet skenario lama sama.

**Tes manual**
- [ ] "Andi pinjam 100rb cash" → `/hutang` menampilkan piutang Andi; saldo Cash turun, `/ringkasan` total keluar tidak berubah.
- [ ] "Andi bayar 100rb" → lunas, saldo Cash kembali.
- [ ] Hutang dengan jatuh tempo besok → pagi ini diingatkan.

**Selesai jika:** tes lolos dan saldo dompet tetap cocok dengan saldo asli setelah beberapa pinjam/bayar.

---

## 5. Lampiran Spesifikasi

### Lampiran A — Daftar Bug

Urut dari dampak terbesar.

- **A-1. Fungsi ganda di beberapa file.** Apps Script menggabungkan semua `.gs` dalam satu namespace. Kalau ada dua fungsi bernama sama, yang dipakai adalah yang dimuat terakhir, dan urutannya tidak pasti. Fungsi ganda: `simpanBaris_`, `generateTokenTransaksi_` (3 kali), `handleHapusTransaksi_`, `handleTambahUser_`, `notifikasiPendaftaranToAdmin_`.
  - Versi `handleHapusTransaksi_` di `Database.gs` membaca pemilik dari kolom Detail (`raw[i][7]`), bukan ChatID (`[8]`), dan tidak mencocokkan token. Jika versi ini yang aktif, user biasa tidak bisa menghapus transaksinya sendiri.
- **A-2. Jenis transaksi salah terdeteksi.** `normalizeJenis_` mencari substring `"in"`/`"out"`. Akibatnya `bensin 30000 cash` atau `kemarin 25000 gopay` tercatat sebagai **Masuk**. Perbaikan: cocokkan kata utuh (`masuk`, `in`, `keluar`, `out`).
- **A-3. Celah hak akses.**
  - Admin bisa menurunkan Superadmin/Admin menjadi user lewat tombol `setr_`.
  - `/hapususer` oleh admin bisa menghapus Superadmin.
  - `reject_reg_` tidak memeriksa role pemanggil.
  - Aturan: admin hanya boleh mengubah/menghapus user yang role-nya `user`.
- **A-4. `callback_data` melebihi 64 byte.** Telegram menolak tombol jika datanya lebih dari 64 byte. Contoh: `save_struk_Keluar_<dompet>_<nominal>_<kategori>_<detail>` dan `appr_role_superadmin_<id>_<username>_<nama>`. Karena `muteHttpExceptions`, kegagalannya tidak terlihat. Selain itu `split("_")` salah memotong data jika username mengandung `_`.
  - Perbaikan: simpan data sementara di `CacheService` dan kirim ID pendek saja, misalnya `struk:K7X2`.
- **A-5. `/users` mengirim `[object Object]`.** `handleListUsers_` mengembalikan objek `{pesan, keyboard}`, tetapi perintah `/users` memanggil `sendMessage` biasa.
- **A-6. Laporan detail khusus menampilkan "undefined".** Di `Report.gs`, variabel `garis` dipakai sebelum dideklarasikan.
- **A-7. `getSpreadsheet_` tidak ada.** Kode jatuh ke `getActiveSpreadsheet()`, sedangkan bagian lain memakai `openByUrl(SS_URL)`. Jika script tidak terikat ke sheet, ini error.
- **A-8. Tidak ada `LockService`.** Dua pesan yang masuk hampir bersamaan bisa menulis ke baris kosong yang sama atau menghasilkan ID kembar.
- **A-9. Teks tidak di-escape untuk HTML.** Detail, nama, atau balasan AI yang mengandung `<`, `>`, `&` membuat pesan gagal terkirim tanpa kabar.
- **A-10. Tombol tidak dijawab.** `answerCallbackQuery` tidak pernah dipanggil, jadi ikon loading di tombol terus berputar. Tombol `cancel_struk` juga tidak ditangani.
- **A-11. Header `ensureSheets_` tidak cocok.** Header otomatis tidak memiliki kolom `Token`, padahal data ditulis 11 kolom.
- **A-12. Tanda selisih di evaluasi terbalik.** `getRekapPeriodeEvaluasi_` menghitung `selisih = keluar - masuk`, sedangkan laporan lain memakai `masuk - keluar`.

### Lampiran B — Penyederhanaan Kode

Target: ±2.500 baris menjadi ±1.200 baris dengan perilaku yang sama.

**Struktur file**

| File | Isi |
|------|-----|
| `Config.gs` | Script Properties dan nama sheet |
| `Main.gs` | `doPost`, tabel rute, handler pesan & tombol, parser input, hapus/edit transaksi, `/tambahuser` |
| `Gemini.gs` | `gemini_()` + OCR struk, teks bebas, evaluasi |
| `TelegramAPI.gs` | `postTelegram_`, `sendMessage`, `esc_`, cache tombol, menu, notifikasi pendaftaran, respon lokal, ekspor CSV |
| `Database.gs` | Baca/tulis sheet, user, `simpanBaris_`, rekap evaluasi |
| `Report.gs` | Laporan ringkasan/detail/khusus, rentang periode, cari transaksi |
| `Konsultasi.gs` | Tanya Meri "beli nggak ya?", pengingat & pemicu harian (Batch 8) |
| `Tes.gs` | Tes otomatis per batch |
| `Meri.gs` | Template pesan Meri, sapaan, persona AI, ingatan percakapan, tanggal gajian (Batch 4); komentar setelah transaksi (Batch 7) |

Rencana awal memecah lagi menjadi `Router.gs` dan `Telegram.gs`, tetapi tidak dilakukan: setiap file baru menambah langkah salin-tempel di Apps Script, dan memindah fungsi antar file berisiko meninggalkan fungsi ganda.

**Langkah utama**

1. Hapus semua fungsi ganda. Satu fungsi, satu tempat.
2. Satu helper `gemini_()` menggantikan 3 salinan kode `UrlFetchApp` ke Gemini.
3. Satu helper `tg_()` menggantikan `sendMessage`, `sendMessageWithKeyboard`, `sendTelegramDocument`.
4. Routing pakai tabel, contoh:
   ```js
   var LAPORAN = {
     btn_ringkasan_hariini: ["hariini", false],
     btn_detail_bulanini:   ["bulanini", true],
     "/hariini":            ["hariini", false]
   };
   ```
5. Satu `pesanTersimpan_(tx)` untuk pesan sukses (sekarang ada 3 salinan: manual, AI, struk).
6. Satu `kirimEvaluasi_(chatId, user, periode)` (sekarang ada 6 salinan: 3 tombol + 3 perintah).
7. Helper `isAdmin_(user)` dan `bolehKelola_(pemanggil, target)` untuk semua cek role.
8. `getRekapPeriodeEvaluasi_`: hitung rentang tanggal dulu, lalu satu loop (sekarang ada 3 loop yang hampir sama).
9. `handleLaporanKhusus_` memakai `formatLaporan_` yang sama.
10. Baca sheet sekali per request, lalu teruskan hasilnya (sekarang `getDashboardRows_` dipanggil 2–3 kali per laporan).

### Lampiran C — Perbaikan Tampilan (UX)

- **Edit pesan yang sama.** Tombol menu memakai `editMessageText`, sehingga chat tidak dipenuhi pesan baru.
- **Menu bertingkat.** Menu utama cukup beberapa tombol:
  ```
  [📊 Laporan]   [💡 Evaluasi]
  [🔍 Cari]      [💰 Budget]
  [📥 Ekspor]    [❓ Panduan]
  [👥 Admin]     (khusus admin)
  ```
  Setiap tombol membuka submenu (Hari ini / Minggu ini / Bulan ini) dengan tombol `🔙 Kembali`. Tombol Cari dan Budget baru aktif setelah batch 6 dan 7.
- **Daftar perintah resmi.** Panggil `setMyCommands` sekali, supaya daftar perintah muncul saat user mengetik `/`.
- **Tombol setelah simpan:** `[✏️ Edit] [🗑️ Hapus] [💳 Ganti Dompet]`. Ganti dompet tidak perlu mengetik ulang.
- **Pesan sukses lebih ringkas:**
  ```
  ✅ Keluar Rp 25.000 • Cash
  🍜 Makan — Nasi padang
  🏷️ A7X9K
  ```
  Format `/edit ...` panjang cukup muncul jika user menekan tombol Edit.
- **Tombol loading selesai.** Selalu panggil `answerCallbackQuery`.

### Lampiran D — AI (Gemini) & Kepribadian Meri

#### D.1 Pemanfaatan AI

- **JSON schema.** Pakai `responseSchema` agar output AI selalu valid. Hapus pembersihan ```` ```json ```` manual.
- **Konteks user di prompt.** Kirim daftar dompet dan kategori milik user. AI memilih dari daftar tersebut, sehingga nama tidak berbeda-beda (`gopay`, `Gopay`, `GoPay`).
- **Beberapa transaksi dalam satu pesan.** "kopi 20rb sama roti 15rb pake bri" menjadi 2 transaksi. Output AI berupa array.
- **Tanggal relatif.** "kemarin", "tadi malam", "senin lalu" diubah ke tanggal pasti.
- **Struk lebih pintar.** Lihat E-6.
- **Edit lewat balasan.** User membalas pesan transaksi dengan "ubah jadi 30rb" atau "itu pake bri". AI mengubah transaksi tersebut.
- **Pertanyaan data.** "kemarin habis makan berapa?" dideteksi AI sebagai pencarian. Lihat E-1.
- **Konsultasi belanja.** "aku beli ini nggak ya?" dijawab dari data keuangan user. Lihat E-5.
- **Privasi dan biaya.** AI hanya membaca maksud pesan. Perhitungan total tetap dilakukan di kode, bukan dengan mengirim seluruh data transaksi ke Gemini.

#### D.2 Kepribadian Meri: Asisten Pribadi, Bukan Bot

Prinsip utama: setiap pesan Meri harus terasa ditulis oleh teman yang paham keuangan dan kenal user. Pesan tidak boleh terdengar seperti keluaran sistem. Prinsip ini berlaku untuk semua fitur.

**Sifat Meri**

- Hangat, santai, dan sedikit jahil. Memanggil user dengan nama depannya.
- Jujur soal uang. Berani bilang "no no yaa", tapi tidak menghakimi atau menceramahi.
- Ikut senang saat user hemat, dan ikut prihatin saat user boros. Meri tidak hanya melapor angka.
- Ringkas. Satu pesan berisi satu inti, maksimal 3–4 kalimat, kecuali laporan.
- Emoji secukupnya, 1–2 per pesan, tidak di setiap kalimat.

**Hal yang dihindari**

| Gaya bot ❌ | Gaya Meri ✅ |
|-------------|--------------|
| "🎉 Catatan Berhasil Disimpan!" | "Oke, makan siang 25rb udah aku catat ya 🍜" |
| "❌ Terjadi error: Cannot read property..." | "Aduh, aku lagi error nih. Coba kirim sekali lagi ya?" |
| "⚠️ Format salah." | "Hmm, aku kurang nangkep. Maksudnya keluar 25rb pakai cash?" |
| "⏳ Meri sedang menganalisis..." (pesan baru) | Indikator *"Meri sedang mengetik..."* (`sendChatAction: typing`) |
| "📭 Belum ada data transaksi." | "Hari ini masih bersih nih, belum ada yang keluar. Tumben 😄" |
| Pesan yang persis sama setiap kali | Minimal 3–5 variasi kalimat per situasi |

**Sadar konteks**

- **Waktu.** Menyesuaikan sapaan dengan pagi, siang, atau malam. Tahu hari gajian, akhir bulan, dan akhir pekan. Contoh: "Udah tanggal 27, tahan dulu ya sampai gajian 💪"
- **Tanggal gajian.** Diatur dengan `/gajian 25` (disimpan di sheet `Users`, kolom baru `TglGajian`). Jika belum diatur, Meri menebak dari tanggal pemasukan terbesar bulan lalu.
- **Ingatan percakapan.** Simpan 6 baris terakhir (±3 kali bolak-balik) per user di `CacheService` (berlaku 6 jam). Dengan ini user bisa bilang "yang tadi pakai BRI deh" atau "jadi gimana, beli nggak?", dan Meri paham maksudnya.
- **Ingatan kebiasaan.** Meri tahu kategori favorit, dompet yang paling sering dipakai, dan rata-rata pengeluaran harian user. Data ini dihitung dari sheet, bukan dari ingatan AI. Contoh: "Kopi lagi? Ini yang ketiga minggu ini lho ☕"
- **Tidak mengulang.** Teguran yang sama tidak diulang di hari yang sama (lihat E-3).

**Inisiatif (Meri yang menyapa duluan)**

Meri menyapa duluan lewat trigger waktu. Semua inisiatif bisa dimatikan dengan `/cerewet off`.

- Pengingat malam jika belum ada catatan hari itu (Batch 11, diatur dengan `/pengingat`).
- "Selamat gajian! 🎉 Mau langsung sisihkan buat tabungan?" saat ada pemasukan besar (bagian 6).
- Rekap singkat setiap Senin pagi dan tanggal 1 (Batch 13, diatur dengan `/rekap`).

**Satu system prompt untuk semua panggilan Gemini**

Simpan di `Gemini.gs` sebagai `PERSONA_MERI` dan pakai di semua prompt (teks bebas, struk, evaluasi, konsultasi, komentar cerewet), supaya Meri tidak berganti kepribadian antar fitur:

```text
Kamu adalah Meri, asisten keuangan pribadi {nama}. Kamu teman dekatnya, bukan bot.
Bahasa: Indonesia santai sehari-hari (aku/kamu), boleh sedikit bercanda.
Jujur soal uang. Kalau boros, bilang dengan hangat tanpa menceramahi.
Pakai hanya angka yang diberikan di DATA. Jangan mengarang angka.
Jawab maksimal 4 kalimat kecuali diminta detail. Emoji maksimal 2.
Jangan pakai format markdown (**, #). Jangan sebut dirimu AI atau model bahasa.
Waktu sekarang: {hari}, {tanggal} {jam} WIB. Tanggal gajian user: {tgl_gajian}.
Percakapan terakhir: {riwayat_5_pesan}
```

**Template vs Gemini**

- Pesan cepat dan sering (konfirmasi simpan, hapus, error) memakai **template lokal dengan banyak variasi**. Ini instan dan gratis.
- Pesan yang butuh empati atau penalaran (evaluasi, konsultasi, curhat, level `bawel`) memakai **Gemini + `PERSONA_MERI`**.
- Laporan dan tabel tetap rapi dan ber-angka, tapi dibuka dengan satu kalimat Meri. Contoh: "Minggu ini lumayan terkendali, cuma Makan yang agak bengkak 👀"

### Lampiran E — Spesifikasi Fitur

#### E-1. Cari Transaksi (kategori / nama + periode + pembanding)

Tujuan: melihat total pengeluaran untuk satu kategori atau kata kunci pada periode tertentu, beserta pembanding dengan periode sebelumnya.

**Cara pakai**

```
/cari makan kemarin
/cari kopi mingguini
/cari indomaret bulanini
/cari bensin 11-2026
/cari makan 01-11-2026
```

Bahasa bebas juga bisa (via AI): *"kemarin habis makan berapa?"*, *"bulan ini jajan kopi berapa kali?"*

**Logika**

1. Kata kunci dicocokkan ke kolom **Kategori** atau **Detail** (huruf besar/kecil diabaikan).
2. Periode: `hariini`, `kemarin`, `mingguini`, `minggulalu`, `bulanini`, `bulanlalu`, `DD-MM-YYYY`, `MM-YYYY`. Tanpa periode berarti bulan ini.
3. Pembanding otomatis memakai periode sebelumnya dengan panjang yang sama:
   - kemarin dibandingkan dengan hari sebelumnya,
   - minggu ini (Senin sampai hari ini) dibandingkan dengan rentang hari yang sama minggu lalu,
   - bulan ini (tanggal 1 sampai hari ini) dibandingkan dengan tanggal 1 sampai tanggal yang sama bulan lalu.
4. Untuk AI: Gemini hanya mengeluarkan `{"tipe":"cari","kata":"makan","periode":"kemarin"}`. Perhitungan memakai fungsi yang sama dengan `/cari`.

**Contoh output**

```
🔍 "makan" • Kemarin (30/11/2026)
──────────────────────────
🔴 Nasi padang      Rp 25.000  • Cash
🔴 Bakso            Rp 18.000  • BRI
🔴 Kopi susu        Rp 22.000  • Gopay
──────────────────────────
Total : Rp 65.000 (3 transaksi)
Hari sebelumnya : Rp 40.000
📈 Naik Rp 25.000 (+62%)
```

Tombol di bawahnya: `[Minggu ini] [Bulan ini] [Bulan lalu]` untuk mengganti periode tanpa mengetik ulang.

#### E-2. Budget per Kategori + Peringatan Meri

**Sheet baru `Budget`:** `ChatID | Kategori | Limit | Periode`. Periode default: bulanan.

**Perintah**

```
/budget                  -> lihat semua budget + sisa + progress bar
/budget makan 1500000    -> set budget makan per bulan
/budget kopi 300rb       -> nominal gaya bebas diterima
/budget hapus kopi
```

**Tampilan `/budget`**

```
💰 BUDGET DESEMBER 2026
Makan  ████████░░  80%  Rp 1.200.000 / 1.500.000
Kopi   ██████████ 112%  Rp   336.000 /   300.000 ⚠️
Bensin ███░░░░░░░  30%  Rp   150.000 /   500.000
```

**Peringatan setelah input transaksi**

Setelah transaksi kategori X disimpan, hitung total kategori X bulan ini:

| Kondisi | Contoh pesan Meri |
|---------|-------------------|
| Mencapai 80% | "Budget makanmu tinggal 20% lagi nih, masih 12 hari menuju gajian. Pelan-pelan ya 🙏" |
| Lewat 100% (pertama kali) | "Waduh, budget kopi bulan ini sudah jebol Rp 36.000 😵" |
| Masih lewat, hari berikutnya | "Sepertinya kamu sudah overbudget kopi dari kemarin... sudah Rp 336.000 dari Rp 300.000 lho" |
| Laju terlalu cepat | "Baru tanggal 10 tapi budget makan sudah terpakai 60%. Kalau begini terus, akhir bulan bisa lewat ±Rp 800.000" |

Proyeksi laju: `terpakai / hari_berjalan × jumlah_hari_bulan`.

#### E-3. Pembanding Otomatis Tanpa Budget (Meri yang Cerewet)

Muncul setelah transaksi disimpan, walaupun user tidak mengatur budget.

**Aturan**

1. Bandingkan total kategori X **bulan ini (tanggal 1 sampai hari ini)** dengan **bulan lalu pada rentang tanggal yang sama**. Lakukan juga untuk minggu ini dengan minggu lalu.
2. Tampilkan komentar hanya jika:
   - kenaikan ≥ 20%, **dan**
   - selisihnya ≥ Rp 20.000 (supaya tidak cerewet untuk nominal kecil).
3. Maksimal satu komentar per kategori per hari. Simpan penanda di `CacheService` (kunci `cerewet:<chatId>:<kategori>`, berlaku 24 jam).
4. Jika budget kategori ada, peringatan budget (E-2) lebih diutamakan daripada pembanding.

**Contoh pesan**

- "Pengeluaran kopimu bulan ini sudah Rp 180.000, lebih banyak Rp 60.000 dari periode yang sama bulan lalu ☕"
- "Minggu ini jajan sudah 5 kali, minggu lalu cuma 2 kali. Lagi banyak pikiran ya? 😅"
- Bisa juga memuji: "Bensin bulan ini lebih hemat 30% dari bulan lalu, mantap! 👍"

**Teks pesan:** pakai template lokal dengan beberapa variasi acak (cepat dan gratis). Gemini hanya dipakai jika user memilih level `bawel`.

**Level kecerewetan** (disimpan per user di sheet `Users`, kolom baru `Cerewet`):

```
/cerewet off      -> tanpa komentar
/cerewet normal   -> hanya budget + kenaikan besar (default)
/cerewet bawel    -> semua komentar, teks dibuat Gemini agar lebih variatif
```

Angka ambang (20% dan Rp 20.000) adalah tebakan awal. Sesuaikan setelah batch 7 dipakai beberapa hari.

#### E-4. Peringatan Tambahan Setelah Input

Dipicu dengan cara yang sama seperti E-3:

- **Saldo dompet minus.** "Saldo Gopay jadi -Rp 15.000. Salah pilih dompet, atau ada pemasukan yang belum dicatat?" Ini juga membantu menemukan input yang salah.
- **Transaksi tidak biasa.** Nominal > 3× rata-rata kategori tersebut: "Rp 450.000 untuk makan? Lebih besar dari biasanya. Ada acara? 🎉"
- **Kemungkinan dobel.** Nominal, dompet, dan kategori sama dalam 10 menit: "Ini bukan transaksi dobel kan?" dengan tombol `[🗑️ Hapus yang baru]`.

#### E-5. Tanya Meri: "Aku beli ini nggak ya?"

User bertanya bebas, dan Meri menjawab **berdasarkan data keuangan user sendiri**, bukan saran umum.

**Contoh pertanyaan**

- "Menurutmu aku beli sepatu 800rb nggak ya dengan keuanganku sekarang?"
- "Boleh nggak aku langganan Netflix 54rb sebulan?"
- "Weekend ini mau staycation 1,5jt, aman nggak?"

**Alur**

1. Teks bebas masuk ke Gemini. AI mengenali tipe baru:
   `{"tipe":"konsultasi","barang":"sepatu","harga":800000,"kategori":"Belanja","rutin":false}`
   Jika harga tidak disebut, Meri bertanya dulu: "Harganya kira-kira berapa?"
2. Kode (bukan AI) menghitung fakta dari sheet milik user ("uangku cukup nggak sampai gajian?"):
   - saldo sekarang (jumlah saldo semua dompet; samakan dulu dengan `/saldo` jika beda),
   - rata-rata pengeluaran harian (3 bulan terakhir + bulan ini; catatan < 7 hari → 0),
   - sisa hari sampai gajian (atau akhir bulan) dan kebutuhan sampai saat itu,
   - uang aman = saldo − kebutuhan,
   - status budget kategori terkait (jika ada, dari E-2), 3 kategori pengeluaran terbesar bulan ini.
3. Kode menentukan **vonis** dengan aturan sederhana, supaya keputusan tidak dikarang AI:

   | Kondisi | Vonis |
   |---------|-------|
   | Harga > uang aman | ❌ Jangan dulu |
   | Budget kategori terkait sudah lewat | 🤔 Tunda |
   | Harga ≤ 20% uang aman | ✅ Gas |
   | Selain itu | 🤔 Tunda |

   Untuk langganan (`rutin: true`), harga dihitung per bulan.
4. Gemini menerima **ringkasan angka + vonis**, lalu menuliskannya dengan gaya Meri. Prompt mewajibkan Meri memakai vonis dari kode dan hanya menyebut angka yang diberikan.
5. Data yang dikirim ke Gemini hanya ringkasan angka di atas, **bukan** daftar transaksi mentah.

**Contoh jawaban**

> ❌ **No no yaa** 🙅‍♀️
> Pengeluaranmu bulan lalu Rp 4,8 juta, padahal pemasukan cuma Rp 4,5 juta. Bulan ini juga sudah Rp 3,2 juta padahal baru tanggal 18, terbanyak di Makan (Rp 1,4 juta, naik 35%).
> Kalau beli sepatu 800rb sekarang, saldo akhir bulanmu tinggal ±Rp 150.000.
> 💡 Coba sisihkan Rp 200.000 per minggu, bulan depan sepatunya bisa kebeli tanpa ngutang ke diri sendiri 😉

> ✅ **Gas, aman kok!**
> Uang amanmu sampai gajian tanggal 25 masih Rp 1,9 juta. Netflix 54rb/bulan cuma 3% dari itu.

**Tombol setelah jawaban**

```
[✅ Jadi beli, catat]  [⏰ Ingatkan minggu depan]  [🎯 Jadikan target tabungan]
```

- *Jadi beli, catat*: langsung menyimpan transaksi dengan nominal dan kategori dari pertanyaan.
- *Ingatkan minggu depan*: Meri menanyakan lagi lewat trigger harian, dengan data terbaru.
- *Jadikan target tabungan*: masuk ke fitur target tabungan (bagian 6). Tombol ini baru muncul setelah fitur tersebut dibuat.

**Catatan:** tambahkan satu baris kecil di bawah jawaban: "Saran Meri berdasarkan catatanmu di bot ini saja." Data yang tidak dicatat tidak ikut dihitung.

Angka ambang 20% di tabel vonis adalah tebakan awal. Sesuaikan setelah dicoba dengan data asli.

#### E-6. Struk Gambar: Lebih Lengkap dan Lebih Pintar

Bot **sudah bisa** membaca foto struk (OCR Gemini). Yang perlu ditingkatkan:

1. **Caption foto dibaca.** Saat ini caption diabaikan (`Main.gs` hanya membaca `update.message.photo`). Jika user mengirim foto dengan caption *"pake BRI, makan bareng kantor"*, caption ikut dikirim ke Gemini sebagai petunjuk dompet dan detail. Kalau dompet sudah jelas, langkah pilih dompet dilewati.
2. **Gambar yang dikirim sebagai file juga diterima.** Foto yang dikirim sebagai *file* (kualitas asli, lebih jelas untuk OCR) masuk sebagai `update.message.document`, bukan `photo`, sehingga sekarang tidak terbaca. Terima `document` dengan `mime_type` `image/*`.
3. **Struk digital & PDF.** Screenshot m-banking, bukti transfer, e-receipt Shopee/Tokopedia/Grab, dan invoice PDF juga dibaca. Gemini bisa membaca PDF langsung (`application/pdf`).
4. **Langsung pilih dompet dalam satu langkah.** Sekarang ada dua langkah (pilih jenis, lalu pilih dompet). Jenis bisa ditebak AI (struk belanja = Keluar, bukti transfer masuk = Masuk), jadi user cukup menekan satu tombol dompet. Dompet yang ditebak dari metode bayar ditaruh paling depan dengan tanda ⭐.
5. **Rincian item (opsional).** AI juga mengeluarkan daftar item. Pesan konfirmasi bisa menawarkan `[📋 Pecah per item]`, misalnya struk supermarket yang berisi belanja dapur dan jajan dipisah per kategori.
6. **Tanggal dari struk.** Pakai tanggal yang tercetak di struk, bukan tanggal hari ini. Ini berguna saat user mengirim struk kemarin.
7. **Foto buram atau bukan struk.** Meri tidak menampilkan error teknis. Dia bilang: "Fotonya agak buram nih, bisa difoto ulang lebih dekat? 📸"
8. **Komentar Meri setelah simpan.** Setelah batch 7, struk juga memicu budget dan pembanding (E-2 sampai E-4), sama seperti input teks.

Contoh konfirmasi baru:

```
🧾 Indomaret • 30/11/2026
Total Rp 114.800 (7 item) • Belanja
Kelihatannya bayar pakai QRIS BCA ya?

[⭐ BCA] [Cash] [Gopay]
[📋 Pecah per item] [❌ Batal]
```

---

#### E-7. Pindah Dompet (Transfer, Tarik/Setor Tunai, Top Up)

**Cara menulis** (tanpa AI, harus diawali kata kunci):

```
transfer 500rb bca ke gopay
tf 100k dari jago ke bri
tarik tunai 200rb bri          -> BRI ke Cash
setor 300rb ke bca             -> Cash ke BCA
topup gopay 50rb dari bca
tf 1jt bca ke bri admin 2500   -> biaya admin dicatat terpisah
```

Kalimat lain ("barusan mindahin cepek dari jago ke dana") dikenali Gemini sebagai tipe `transfer`.

**Pengaman:** dompet asal dan tujuan harus dompet yang sudah pernah dipakai user atau ada di daftar `DOMPET_UMUM` (Cash, BCA, BRI, Gopay, Dana, dll.). Jadi `transfer 500rb bca ke ibu` **bukan** pindah dompet. Pesan itu diteruskan ke AI dan dicatat sebagai pengeluaran. Kata kunci `transfer/tf/pindah` juga wajib memakai "ke", supaya "pindah kos bayar 500rb" tidak salah tangkap.

**Penyimpanan:** baris Keluar dari asal dan baris Masuk ke tujuan, kategori `Pindah Dompet`, detail `BCA → Gopay`. Biaya admin menjadi baris ketiga (Keluar, kategori `Biaya Admin`). **Semua baris memakai token yang sama.**

**Efek:**
- Saldo per dompet berubah sesuai perpindahan.
- Total Masuk, Total Keluar, Arus Kas, evaluasi AI, dan perbandingan bulanan tidak menghitung baris `Pindah Dompet`. Biaya admin tetap dihitung pengeluaran.
- Laporan detail memakai ikon 🔁.
- `/hapus <token>` atau tombol 🗑️ menghapus semua baris bertoken sama. Hapus lewat ID salah satu baris juga ikut menghapus pasangannya.
- `/edit` ditolak untuk pindah dompet. User diminta menghapus lalu mencatat ulang.

**Bonus perbaikan:** nominal sekarang dibaca oleh `parseNominal_`, sehingga `keluar 25rb cash makan` tercatat Rp 25.000 (sebelumnya Rp 25). Berlaku juga untuk format multiline dan `/edit`.

**Batasan:** transfer lama yang sudah tercatat sebagai pengeluaran tidak berubah otomatis. Ubah manual di sheet: ganti kategorinya menjadi `Pindah Dompet` dan tambahkan baris Masuk pasangannya dengan token yang sama.

---

## 6. Kemungkinan Fitur Tambahan

Belum masuk batch. Bisa dijadikan batch 15 dan seterusnya, dengan format yang sama.

- **Selamat gajian.** Saat pemasukan besar (gaji) tercatat: "Selamat gajian! 🎉 Mau langsung sisihkan buat tabungan?"
- **Target tabungan.** "Nabung HP 3 juta sampai Maret" dengan progress dan saran nominal per minggu.
- **Split bill.** Foto struk makan bareng, lalu dibagi per orang.
- **Grafik.** Gambar pie chart pengeluaran per kategori dikirim ke chat (perhatikan privasi jika memakai layanan grafik eksternal).
- **Ekspor per periode.** `/ekspor bulanini` atau dalam format PDF.
- **Migrasi Db ke supabase** apabila terjadi lonjakan tinggi (harus konfigurasi kode lagi tapi)