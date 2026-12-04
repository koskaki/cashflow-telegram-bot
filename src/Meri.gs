// ==========================================
// KEPRIBADIAN MERI: TEMPLATE PESAN, PERSONA AI, INGATAN (Meri.gs)
// ==========================================

// Beberapa variasi per situasi supaya Meri tidak terdengar seperti mesin.
// {nama}, {waktu}, dst. diganti oleh pilih_().
var TEMPLATE_ = {
  simpanKeluar: ["Oke, udah aku catat ya 👍", "Siap, tercatat! ✍️", "Beres, masuk catatan 📒", "Noted, aman di catatan 😉"],
  simpanMasuk: ["Asik, ada pemasukan! Udah aku catat 🎉", "Mantap, pemasukan tercatat 💰", "Sip, uang masuk udah aku catat ya 🙌"],
  simpanStruk: ["Struknya udah aku catat ya 🧾", "Beres, struk tercatat 👍", "Oke, belanjaan dari struk udah masuk catatan 🛒"],
  pindah: ["Oke, {nominal} pindah dari {dari} ke {ke} ya 🔁", "Sip, {nominal} dari {dari} sekarang di {ke} 🔁", "Tercatat: {nominal} pindah {dari} → {ke} 🔁"],
  hapus: ["Oke, udah aku hapus 🗑️", "Beres, transaksinya aku hapus 🗑️", "Sip, dihapus dari catatan 🗑️"],
  edit: ["Sip, udah aku ubah ✏️", "Oke, catatannya udah aku perbarui ✏️", "Beres, sudah diganti ✏️"],
  error: ["Aduh, aku lagi error nih 😵 Coba kirim sekali lagi ya.", "Waduh, ada yang nyangkut di sistemku. Coba ulangi sebentar lagi ya 🙏", "Maaf, barusan aku gagal memproses. Coba kirim ulang ya 😅"],
  strukGagal: ["Hmm, struknya susah aku baca nih 😅 Coba foto ulang lebih dekat dan terang ya 📸", "Fotonya agak buram buatku. Bisa difoto ulang lebih jelas? 📸", "Aku belum nemu total belanjanya di foto itu. Coba foto ulang ya 🙏"],
  sapaan: ["Selamat {waktu}, {nama}! Ada yang mau dicatat? 😊", "Hai {nama}, selamat {waktu} ✨ Kirim transaksi atau foto struk aja ya.", "Halo {nama}, selamat {waktu}! Butuh laporan? Ketik /menu ya."],
  makasih: ["Sama-sama, {nama}! Senang bisa bantu ✨", "Sama-sama! Kapan pun butuh, aku di sini 😊", "Sama-sama {nama}, semangat terus jaga keuangannya 💪"],
  kosong: ["Belum ada catatan di periode ini. Masih bersih nih 😄", "Periode ini masih kosong, belum ada yang dicatat 📭", "Belum ada transaksi di periode ini. Tumben 😄"],
  // Komentar setelah transaksi (Batch 7). Angka sudah diformat oleh pemanggil.
  budgetHampir: ["Budget {kat}mu tinggal {sisaPersen}% lagi nih (Rp {sisa}), {sisaHari}. Pelan-pelan ya 🙏", "Hati-hati, budget {kat} sudah terpakai {persen}%. Sisa Rp {sisa}, {sisaHari} 👀", "Budget {kat} tinggal Rp {sisa} ({sisaPersen}%), {sisaHari}. Direm dikit yuk 🙏"],
  budgetLewat: ["Waduh, budget {kat} bulan ini sudah jebol Rp {lebih} 😵", "Budget {kat} kelewatan Rp {lebih} nih. Sisa bulan ini ditahan dulu ya 🙏", "Oops, {kat} bulan ini sudah lewat budget Rp {lebih} 😅"],
  budgetMasihLewat: ["Sepertinya kamu sudah overbudget {kat} dari kemarin... sudah Rp {terpakai} dari Rp {limit} lho 😬", "{kat} masih di atas budget dari kemarin ya, sekarang Rp {terpakai} dari Rp {limit}. Yuk direm 🙏", "Budget {kat} sudah lewat sejak kemarin, totalnya jadi Rp {terpakai} dari Rp {limit} 😅"],
  budgetLaju: ["Baru tanggal {tgl} tapi budget {kat} sudah terpakai {persen}%. Kalau begini terus, akhir bulan bisa lewat ±Rp {lewat} 😬", "Laju {kat} agak kencang nih: {persen}% di tanggal {tgl}. Perkiraanku akhir bulan lewat ±Rp {lewat} 👀", "Hmm, {kat} sudah {persen}% padahal baru tanggal {tgl}. Bisa jebol ±Rp {lewat} di akhir bulan lho 😅"],
  naikBulan: ["Pengeluaran {kat}mu bulan ini sudah Rp {kini}, lebih banyak Rp {selisih} dari periode yang sama bulan lalu 👀", "{kat} bulan ini Rp {kini}, naik Rp {selisih} dibanding tanggal yang sama bulan lalu. Hati-hati ya 😅", "Bulan ini {kat} sudah Rp {kini}, Rp {selisih} lebih banyak dari bulan lalu di tanggal yang sama 👀"],
  naikMinggu: ["Minggu ini {kat} sudah Rp {kini}, naik Rp {selisih} dari minggu lalu 👀", "{kat} minggu ini Rp {kini}, lebih banyak Rp {selisih} dari minggu lalu. Lagi banyak pikiran ya? 😅", "Wah, {kat} minggu ini sudah Rp {kini}, minggu lalu cuma Rp {lalu} 😬"],
  tidakBiasa: ["Rp {nominal} untuk {kat}? Lebih besar dari biasanya (rata-rata Rp {rata}). Ada acara? 🎉", "Tumben {kat} sampai Rp {nominal}, biasanya sekitar Rp {rata} 👀", "{kat} kali ini Rp {nominal}, jauh di atas rata-ratamu Rp {rata}. Lagi spesial ya? 😄"],
  pujian: ["{kat} bulan ini lebih hemat {persen}% dari bulan lalu, mantap! 👍", "Keren, {kat} turun Rp {selisih} dibanding bulan lalu 💪", "{kat}mu bulan ini lebih irit {persen}%. Pertahankan ya ✨"],
  sering: ["Minggu ini {kat} sudah {kini} kali, minggu lalu cuma {lalu} kali 😅", "{kat} lagi sering nih: {kini} kali minggu ini 👀", "Ini {kat} yang ke-{kini} minggu ini lho 😄"],
  saldoMinus: ["Saldo {dompet} jadi -Rp {saldo}. Salah pilih dompet, atau ada pemasukan yang belum dicatat? 🤔", "Eh, saldo {dompet} sekarang minus Rp {saldo}. Mungkin dompetnya keliru? 🤔", "Saldo {dompet} di catatanku jadi -Rp {saldo}. Ada pemasukan yang belum dicatat? 🤔"],
  dobel: ["Ini bukan transaksi dobel kan? Barusan ada yang sama persis 🤔", "Hmm, barusan aku sudah catat yang sama persis. Dobel nggak? 🤔", "Transaksi ini kembar dengan yang barusan. Kalau dobel, hapus aja yang baru ya 🤔"],
  // Pengingat malam & streak (Batch 11)
  pengingatMalam: ["Hari ini belum catat apa-apa nih, {nama}. Beneran nggak jajan? 👀", "Malam, {nama}! Ada pengeluaran hari ini yang belum dicatat? ✍️", "Sebelum tidur, {nama}, ada yang mau dicatat dulu? Hari ini masih kosong nih 📒"],
  pengingatStreak: ["Hari ini belum catat apa-apa nih, {nama}. Jangan sampai streak {streak} harimu putus ya 🔥", "Psst, streak {streak} hari kamu belum diamankan hari ini 🔥 Ada yang mau dicatat?", "Streak {streak} hari dipertaruhkan nih 😄 Catat satu transaksi aja biar nggak putus 🔥"],
  streakSelamat: ["Sudah {hari} hari berturut-turut rajin mencatat 🔥 Keren!", "🔥 {hari} hari beruntun! Kebiasaan bagus, pertahankan ya", "Wah, {hari} hari nonstop mencatat 🔥 Aku bangga sama kamu!"],
  tidakPaham: ["Hmm, aku belum paham maksudnya nih {nama} 😅 Mau catat transaksi atau lihat laporan? Coba /menu ya.", "Aku belum nangkep pesan itu. Kalau mau catat, kirim aja kayak \"makan 25rb cash\" atau foto struknya ya.", "Maaf {nama}, aku kurang ngerti. Tekan /menu buat lihat semua yang bisa aku bantu ya 🙏"]
};

var HARI_ = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function pickRandom_(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Pilih satu variasi template lalu isi {kunci} dengan data. Data tidak di-escape: escape dulu jika berasal dari user.
function pilih_(kunci, data) {
  return pickRandom_(TEMPLATE_[kunci]).replace(/\{(\w+)\}/g, function (_, k) {
    return data && data[k] != null ? data[k] : "";
  });
}

function namaDepan_(nama) {
  return esc_(String(nama || "kak").split(" ")[0]);
}

function sapaanWaktu_(now) {
  var jam = now.getHours();
  if (jam >= 4 && jam < 11) return "pagi";
  if (jam >= 11 && jam < 15) return "siang";
  if (jam >= 15 && jam < 18) return "sore";
  return "malam";
}

function responSapaan_(namaUser) {
  return pilih_("sapaan", { nama: namaDepan_(namaUser), waktu: sapaanWaktu_(new Date()) });
}

function responTidakDikenali_(namaUser) {
  return pilih_("tidakPaham", { nama: namaDepan_(namaUser) });
}

function responSalahFormat_(dataMentah) {
  var saran = "Hmm, aku kurang nangkep formatnya nih 🤔\n\n";
  if (dataMentah && dataMentah.indexOf(":") !== -1) {
    saran += "Minimal ada <b>Jenis</b>, <b>Dompet</b>, dan <b>Nominal</b> ya. Contohnya:\n" +
      "<pre>\nJenis : Keluar\nDompet : BRI\nNominal : 50000\nKategori : Makan\nDetail : Bakso\n</pre>";
  } else {
    saran += "Kalau mau catat cepat sebaris, urutannya gini:\n" +
      "<code>keluar 25rb BCA Makan Nasi padang</code>\n\n" +
      "Atau tulis bebas aja, misalnya <i>\"tadi makan 25rb pakai cash\"</i>, atau langsung <b>foto struknya</b> 📸";
  }
  return saran;
}

// Satu kalimat pembuka laporan, sesuai kondisi periode.
function kalimatLaporan_(masuk, keluar) {
  if (!masuk && !keluar) return "";
  if (!keluar) return "Belum ada pengeluaran di periode ini, mantap 👍";
  if (masuk >= keluar) return pickRandom_(["Masih aman, pemasukan lebih besar dari pengeluaran 👍", "Keuanganmu periode ini masih surplus, pertahankan ya 💪"]);
  return pickRandom_(["Pengeluaran lebih besar dari pemasukan nih, pelan-pelan ya 😅", "Periode ini lagi defisit, yuk direm sedikit belanjanya 🙏"]);
}

// ==========================================
// STREAK & PENGINGAT MALAM
// ==========================================

// Hari berturut-turut yang punya minimal satu catatan (semua jenis), dihitung mundur dari hari ini,
// atau dari kemarin jika hari ini belum ada catatan. rows: transaksi milik user.
// Hasil: { hari, hariIniAda }
function hitungStreak_(rows, now) {
  var ada = {};
  rows.forEach(function (r) { ada[r.tanggalRaw] = true; });
  // Tanggal dihitung dalam GMT+7 (sama dengan tanggalRaw), bukan zona waktu script.
  var fmt = function (t) { return Utilities.formatDate(t, "GMT+7", "dd/MM/yyyy"); };
  var sehari = 86400000; // WIB tidak punya daylight saving, jadi 24 jam selalu pas
  var tgl = now;
  var hariIniAda = !!ada[fmt(tgl)];
  if (!hariIniAda) tgl = new Date(tgl.getTime() - sehari);
  var hari = 0;
  while (ada[fmt(tgl)]) {
    hari++;
    tgl = new Date(tgl.getTime() - sehari);
  }
  return { hari: hari, hariIniAda: hariIniAda };
}

// Hari ke-3, 7, 14, 30, 60, 100, lalu setiap kelipatan 100.
function milestoneStreak_(hari) {
  return [3, 7, 14, 30, 60].indexOf(hari) !== -1 || (hari >= 100 && hari % 100 === 0);
}

// Dipanggil setelah mencatat: ucapkan selamat jika ini catatan pertama hari ini dan streak mencapai milestone.
function selamatStreak_(ctx, token) {
  var hariIni = hariIni_();
  var rows = milik_(getDashboardRows_(), ctx.user, false);
  var tokenHariIni = {};
  rows.forEach(function (r) { if (r.tanggalRaw === hariIni) tokenHariIni[r.token || r.id] = true; });
  if (Object.keys(tokenHariIni).length !== 1 || !tokenHariIni[token]) return; // bukan catatan pertama hari ini
  var streak = hitungStreak_(rows, new Date()).hari;
  if (milestoneStreak_(streak)) sendMessage(ctx.chatId, pilih_("streakSelamat", { hari: streak }));
}

// Teks pengingat malam untuk satu user, atau null jika tidak perlu diingatkan.
function teksPengingatMalam_(user, rows, now) {
  if (String(user.Pengingat || "").toLowerCase() === "off") return null;
  var s = hitungStreak_(rows, now);
  if (s.hariIniAda) return null;
  var data = { nama: namaDepan_(user.Nama), streak: s.hari };
  return s.hari >= 2 ? pilih_("pengingatStreak", data) : pilih_("pengingatMalam", data);
}

// Dijalankan pemicu malam (±21.00): ingatkan user aktif yang belum mencatat hari ini.
function tugasMalam() {
  // Jalan manual dari editor atau pemicu salah jam tidak boleh mengirim "sebelum tidur" di siang hari.
  if (parseInt(Utilities.formatDate(new Date(), "GMT+7", "H"), 10) < 19) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var semua = getDashboardRows_();
    var users = getUsersSheet_().getDataRange().getValues();
    var now = new Date();
    for (var i = HEADER_ROWS.Users; i < users.length; i++) {
      var chatId = String(users[i][1]).replace(/^'/, "").trim();
      if (!chatId) continue;
      var user = { ChatID: chatId, Nama: users[i][2], Pengingat: users[i][7] };
      var teks = teksPengingatMalam_(user, semua.filter(function (r) { return r.chatId === chatId; }), now);
      if (teks) sendMessageWithKeyboard(chatId, teks, [[{ text: "🏠 Menu", callback_data: "menu_utama" }]]);
    }
  } finally {
    lock.releaseLock();
  }
}

function aturPengingat_(ctx, arg) {
  var nilai = String(arg || "").toLowerCase();
  if (nilai !== "on" && nilai !== "off") {
    return "Pengingat malam sekarang <b>" + (String(ctx.user.Pengingat).toLowerCase() === "off" ? "mati" : "nyala") + "</b>. " +
      "Atur dengan <code>/pengingat on</code> atau <code>/pengingat off</code>.";
  }
  aturKolomUser_(ctx, 8, "Pengingat", nilai);
  return nilai === "off" ? "Oke, aku nggak ngingetin tiap malam lagi 🤐" : "Sip, aku ingetin tiap malam kalau kamu belum catat ya 🌙";
}

// Simpan pengaturan user di kolom sheet Users (header kolom dibuat otomatis jika masih kosong).
function aturKolomUser_(ctx, kolom, header, nilai) {
  var sheet = getUsersSheet_();
  if (!String(sheet.getRange(1, kolom).getValue()).trim()) sheet.getRange(1, kolom).setValue(header);
  sheet.getRange(ctx.user.rowIndex, kolom).setValue(nilai);
}

// ==========================================
// INGATAN PERCAKAPAN SINGKAT
// ==========================================

// 6 baris terakhir (±3 kali bolak-balik), disimpan 6 jam, supaya AI paham "yang tadi".
function catatRiwayat_(chatId, siapa, teks) {
  var riwayat = ambilSementara_("riwayat_" + chatId) || [];
  riwayat.push(siapa + ": " + String(teks).replace(/<[^>]+>/g, "").substring(0, 200));
  simpanSementara_("riwayat_" + chatId, riwayat.slice(-6));
}

function ambilRiwayat_(chatId) {
  return (ambilSementara_("riwayat_" + chatId) || []).join("\n");
}

// ==========================================
// TANGGAL GAJIAN
// ==========================================

// Dari /gajian; jika belum diatur, tebak dari tanggal pemasukan terbesar bulan lalu. "" jika tidak diketahui.
function tglGajian_(user) {
  if (!user || !user.ChatID) return ""; // tanpa ChatID, bacaRutin_ akan mengembalikan rutin SEMUA user
  if (Number(user.TglGajian) >= 1) return Number(user.TglGajian);
  // Lalu dari transaksi rutin pemasukan bernama/berkategori gaji (/rutin gaji 5jt jago tgl 25 masuk).
  var gaji = bacaRutin_(user && user.ChatID).filter(function (r) { return r.jenis === "Masuk" && /gaji/i.test(r.nama + " " + r.kategori); })[0];
  if (gaji) return gaji.tanggal;
  var rentang = rentang_("bulanlalu", new Date());
  var terbesar = null;
  getDashboardRows_().forEach(function (r) {
    if (String(r.chatId) !== String(user && user.ChatID) || r.jenis !== "masuk" || r.netral) return;
    var tgl = new Date(Number(r.tahun), Number(r.bulan) - 1, Number(r.hari));
    if (tgl < rentang.awal || tgl > rentang.akhir) return;
    if (!terbesar || r.nominal > terbesar.nominal) terbesar = r;
  });
  return terbesar ? Number(terbesar.hari) : "";
}

function aturGajian_(ctx, arg) {
  var tgl = parseInt(arg, 10);
  if (!(tgl >= 1 && tgl <= 31)) {
    var sekarang = tglGajian_(ctx.user);
    return "Gajianmu tiap tanggal berapa? Contoh: <code>/gajian 25</code>" +
      (sekarang ? "\n\nSekarang aku pakai tanggal <b>" + sekarang + "</b>" + (ctx.user.TglGajian ? "." : " (tebakanku dari pemasukan terbesar bulan lalu).") : "");
  }
  aturKolomUser_(ctx, 6, "TglGajian", tgl);
  return "Sip, aku ingat ya: gajianmu tiap tanggal <b>" + tgl + "</b> 💰";
}

// ==========================================
// PERSONA UNTUK SEMUA PROMPT GEMINI
// ==========================================

function personaMeri_(user) {
  var now = new Date();
  var gajian = tglGajian_(user);
  var riwayat = ambilRiwayat_(user && user.ChatID);
  return "Kamu adalah Meri, asisten keuangan pribadi " + ((user && user.Nama) || "user") + ". Kamu teman dekatnya, bukan bot.\n" +
    "Bahasa: Indonesia santai sehari-hari (aku/kamu), boleh sedikit bercanda.\n" +
    "Jujur soal uang. Kalau boros, bilang dengan hangat tanpa menceramahi.\n" +
    "Pakai hanya angka yang diberikan di DATA. Jangan mengarang angka.\n" +
    "Emoji maksimal 2. Jangan pakai format markdown (**, #). Jangan sebut dirimu AI atau model bahasa.\n" +
    "Waktu sekarang: " + HARI_[now.getDay()] + ", " + Utilities.formatDate(now, "GMT+7", "dd/MM/yyyy HH:mm") + " WIB." +
    (gajian ? " Tanggal gajian user: " + gajian + "." : "") + "\n" +
    (riwayat ? "Percakapan terakhir:\n" + riwayat + "\n" : "");
}

// ==========================================
// KOMENTAR SETELAH TRANSAKSI (budget, pembanding, peringatan)
// ==========================================

// Komentar pembanding muncul jika naik >= 20% DAN selisihnya >= Rp 20.000 (supaya tidak cerewet untuk nominal kecil).
var AMBANG_NAIK_ = 0.2;
var AMBANG_SELISIH_ = 20000;
var BULAN_ = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// off = tanpa komentar (peringatan data tetap); normal (default) = budget + kenaikan besar; bawel = semua, teks dibuat Gemini.
function levelCerewet_(user) {
  var c = String((user && user.Cerewet) || "").toLowerCase();
  return c === "off" || c === "bawel" ? c : "normal";
}

// Status budget. level: lewat (>= 100%), hampir (>= 80%), laju (proyeksi akhir bulan lewat, sejak tgl 7 & >= 40%), atau null.
function statusBudget_(terpakai, limit, hari, jumlahHari) {
  var persen = terpakai / limit;
  var proyeksi = Math.round(terpakai / hari * jumlahHari);
  var level = persen >= 1 ? "lewat" : persen >= 0.8 ? "hampir" : (hari >= 7 && persen >= 0.4 && proyeksi > limit) ? "laju" : null;
  return { level: level, persen: persen, sisa: limit - terpakai, proyeksi: proyeksi };
}

function perluKomentar_(kini, lalu) {
  var selisih = kini - lalu;
  return lalu > 0 && selisih >= AMBANG_SELISIH_ && selisih / lalu >= AMBANG_NAIK_;
}

// Penanda "sudah dikomentari hari ini" per kategori. Disimpan di Script Properties karena cache maks 6 jam.
function tandaKomentar_(chatId) {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty("komentar_" + chatId) || "{}");
}

function tandaiKomentar_(chatId, kategori, level) {
  var tanda = tandaKomentar_(chatId);
  tanda[kategori.toLowerCase()] = hariIni_() + "|" + level;
  PropertiesService.getScriptProperties().setProperty("komentar_" + chatId, JSON.stringify(tanda));
}

// Hari menuju gajian berikutnya (dari /gajian, atau tebakan). Tanpa tanggal gajian: hari sampai akhir bulan.
// Hasil: { hari, tgl } ; tgl = tanggal gajian atau null.
function hariKeGajian_(user, now) {
  var d = now.getDate(), n = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  var gajian = tglGajian_(user);
  if (gajian) return { hari: gajian > d ? gajian - d : n - d + gajian, tgl: gajian };
  return { hari: n - d, tgl: null };
}

// "masih 12 hari menuju gajian" / "masih 5 hari lagi sampai akhir bulan"
function teksSisaHari_(user, now) {
  var h = hariKeGajian_(user, now);
  return h.tgl ? "masih " + h.hari + " hari menuju gajian" : "masih " + h.hari + " hari lagi sampai akhir bulan";
}

// Daftar komentar Meri untuk transaksi yang baru disimpan: [{ teks, keyboard? }], atau null jika tidak ada.
// Peringatan data (dobel, saldo minus) selalu aktif; komentar lain mengikuti /cerewet.
function komentarSetelahSimpan_(ctx, tx, token) {
  var hasil = [];
  var rows = milik_(getDashboardRows_(), ctx.user, false);
  var keluar = normalizeJenis_(tx.jenis) === "Keluar";

  var dobel = cekDobel_(ctx.chatId, tx, token);
  if (dobel) hasil.push(dobel);
  if (keluar) {
    var minus = cekSaldoMinus_(rows, normalizeDompet_(tx.dompet), Number(tx.nominal));
    if (minus) hasil.push({ teks: minus });
  }

  var level = levelCerewet_(ctx.user);
  if (level !== "off" && keluar && tx.kategori && tx.kategori !== "-") {
    var komentar = komentarKategori_(ctx, rows, tx, token, level);
    if (komentar) hasil.push({ teks: level === "bawel" ? gayaBawel_(komentar, ctx.user) : komentar });
  }
  return hasil.length ? hasil : null;
}

// Satu komentar per kategori per hari. Urutan prioritas: budget, transaksi tidak biasa, kenaikan bulan/minggu, (bawel) pujian & frekuensi.
function komentarKategori_(ctx, rows, tx, token, level) {
  var now = new Date();
  var kat = tx.kategori;
  var tanda = (tandaKomentar_(ctx.chatId)[kat.toLowerCase()] || "").split("|");
  if (tanda[0] === hariIni_()) return null;
  var tandai = function (lvl, teks) { tandaiKomentar_(ctx.chatId, kat, lvl); return teks; };
  var katTeks = esc_(kat);

  // 1. Budget (kategori atau detail transaksi mengandung nama budget)
  var teksTx = (tx.kategori + " " + (tx.detail || "")).toLowerCase();
  var budget = bacaBudget_(ctx.chatId).filter(function (b) { return teksTx.indexOf(b.kategori.toLowerCase()) !== -1; })[0];
  if (budget) {
    var terpakai = hitungPeriode_(rows, budget.kategori, rentang_("bulanini", now)).keluar;
    var st = statusBudget_(terpakai, budget.limit, now.getDate(), new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
    var data = { kat: esc_(budget.kategori), persen: Math.round(st.persen * 100), sisaPersen: Math.max(0, 100 - Math.round(st.persen * 100)),
                 sisa: rp_(st.sisa), lebih: rp_(-st.sisa), terpakai: rp_(terpakai), limit: rp_(budget.limit),
                 tgl: now.getDate(), lewat: rp_(st.proyeksi - budget.limit), sisaHari: teksSisaHari_(ctx.user, now) };
    if (st.level === "lewat") return tandai("lewat", pilih_(tanda[1] === "lewat" ? "budgetMasihLewat" : "budgetLewat", data));
    if (st.level === "hampir") return tandai("hampir", pilih_("budgetHampir", data));
    if (st.level === "laju") return tandai("laju", pilih_("budgetLaju", data));
  }

  // 2. Transaksi tidak biasa: > 3x rata-rata kategori (butuh minimal 3 transaksi sebelumnya)
  var sebelumnya = rows.filter(function (r) {
    return !r.netral && r.jenis === "keluar" && r.token !== token && r.kategori.toLowerCase() === kat.toLowerCase();
  });
  if (sebelumnya.length >= 3) {
    var rata = sebelumnya.reduce(function (a, r) { return a + r.nominal; }, 0) / sebelumnya.length;
    if (Number(tx.nominal) > 3 * rata) return tandai("tidakBiasa", pilih_("tidakBiasa", { kat: katTeks, nominal: rp_(tx.nominal), rata: rp_(Math.round(rata)) }));
  }

  // 3. Kenaikan dibanding periode yang sama sebelumnya (bulan, lalu minggu)
  var periode = [["bulanini", "naikBulan"], ["mingguini", "naikMinggu"]];
  for (var i = 0; i < periode.length; i++) {
    var r = rentang_(periode[i][0], now);
    var kini = hitungPeriode_(rows, kat, r), lalu = hitungPeriode_(rows, kat, periodeSebelumnya_(r));
    if (perluKomentar_(kini.keluar, lalu.keluar)) {
      return tandai("naik", pilih_(periode[i][1], { kat: katTeks, kini: rp_(kini.keluar), lalu: rp_(lalu.keluar), selisih: rp_(kini.keluar - lalu.keluar) }));
    }
    // 4. Bawel: frekuensi minggu ini & pujian bulan ini
    if (level === "bawel" && i === 1 && kini.list.length >= 3 && kini.list.length - lalu.list.length >= 2) {
      return tandai("sering", pilih_("sering", { kat: katTeks, kini: kini.list.length, lalu: lalu.list.length }));
    }
    if (level === "bawel" && i === 0 && lalu.keluar - kini.keluar >= AMBANG_SELISIH_ && (lalu.keluar - kini.keluar) / lalu.keluar >= AMBANG_NAIK_) {
      return tandai("pujian", pilih_("pujian", { kat: katTeks, selisih: rp_(lalu.keluar - kini.keluar), persen: Math.round((lalu.keluar - kini.keluar) / lalu.keluar * 100) }));
    }
  }
  return null;
}

// Transaksi kembar (jenis, nominal, dompet, kategori sama) dalam 10 menit terakhir.
function cekDobel_(chatId, tx, token) {
  var kunci = [normalizeJenis_(tx.jenis), Number(tx.nominal), normalizeDompet_(tx.dompet), String(tx.kategori).toLowerCase()].join("|");
  var baru = (ambilSementara_("baru_" + chatId) || []).filter(function (b) { return Date.now() - b.t < 600000; });
  var kembar = baru.some(function (b) { return b.k === kunci && b.token !== token; });
  baru.push({ k: kunci, token: token, t: Date.now() });
  CacheService.getScriptCache().put("baru_" + chatId, JSON.stringify(baru.slice(-10)), 600);
  return kembar ? { teks: pilih_("dobel"), keyboard: [[{ text: "🗑️ Hapus yang baru", callback_data: "deltx_" + token }]] } : null;
}

// Peringatan hanya saat transaksi ini membuat saldo dompet berubah dari >= 0 menjadi minus (tidak diulang tiap transaksi).
function cekSaldoMinus_(rows, dompet, nominal) {
  var saldo = hitungPerDompet_(rows).perDompet[dompet];
  if (!saldo) return null;
  var sesudah = saldo.masuk - saldo.keluar;
  if (sesudah >= 0 || sesudah + nominal < 0) return null;
  return pilih_("saldoMinus", { dompet: esc_(dompet), saldo: rp_(-sesudah) });
}

// Level bawel: kalimat template ditulis ulang Gemini supaya lebih variatif. Gagal -> pakai template.
function gayaBawel_(teks, user) {
  var hasil = gemini_([{ text: personaMeri_(user) + "\nTulis ulang komentar ini jadi 1-2 kalimat gaya Meri. Angka harus sama persis, jangan tambah angka lain:\n" + teksPolos_(teks) }], { temperature: 0.8, maxOutputTokens: 150 });
  return hasil.error || !hasil.teks ? teks : esc_(hasil.teks);
}

function kirimKomentar_(ctx, tx, token) {
  (komentarSetelahSimpan_(ctx, tx, token) || []).forEach(function (k) {
    if (k.keyboard) sendMessageWithKeyboard(ctx.chatId, k.teks, k.keyboard);
    else sendMessage(ctx.chatId, k.teks);
  });
}

// ==========================================
// /budget DAN /cerewet
// ==========================================

function barProgres_(persen) {
  var isi = Math.max(0, Math.min(10, Math.round(persen * 10)));
  return new Array(isi + 1).join("█") + new Array(11 - isi).join("░");
}

// /budget                -> daftar budget + progress
// /budget makan 1,5jt    -> atur budget bulanan
// /budget hapus makan    -> hapus
function perintahBudget_(ctx, msgText) {
  var kata = msgText.trim().split(/\s+/).slice(1);
  if (!kata.length) return kirimBudget_(ctx, "");

  if (kata[0].toLowerCase() === "hapus") {
    var kat = kata.slice(1).join(" ");
    if (!kat) return sendMessage(ctx.chatId, "Budget mana yang mau dihapus? Contoh: <code>/budget hapus kopi</code>");
    if (!hapusBudget_(ctx.chatId, kat)) return sendMessage(ctx.chatId, "Budget <b>" + esc_(kat) + "</b> nggak ketemu. Cek daftarnya di /budget ya.");
    return kirimBudget_(ctx, "Oke, budget <b>" + esc_(kat) + "</b> sudah aku hapus 🗑️");
  }

  var limit = parseNominal_(kata[kata.length - 1]);
  var kategori = kata.slice(0, -1).join(" ");
  if (!limit || !kategori) return sendMessage(ctx.chatId, "Formatnya: <code>/budget [kategori] [nominal per bulan]</code>\nContoh: <code>/budget makan 1,5jt</code>");
  kategori = kategori.charAt(0).toUpperCase() + kategori.slice(1);
  simpanBudget_(ctx.chatId, kategori, limit);
  kirimBudget_(ctx, "Sip, budget <b>" + esc_(kategori) + "</b> Rp " + rp_(limit) + " per bulan. Nanti aku ingatkan kalau sudah mau habis ya 💰");
}

// Tampilkan daftar budget + tombol ✏️/🗑️ per kategori. Dari tombol: mengedit pesan yang sama.
function kirimBudget_(ctx, pembuka) {
  var daftar = bacaBudget_(ctx.chatId).map(function (b) { return b.kategori; });
  // Nama kategori disimpan di cache; tombol hanya membawa nomor urut (aman untuk nama panjang / berisi "_").
  simpanSementara_("budget_" + ctx.chatId, daftar);
  var kb = daftar.map(function (kat, i) {
    return [{ text: "✏️ " + kat, callback_data: "bude_" + i }, { text: "🗑️ " + kat, callback_data: "budh_" + i }];
  });
  if (ctx.messageId) kb.push(TOMBOL_MENU_);
  tampilkan_(ctx, (pembuka ? pembuka + "\n\n" : "") + teksBudget_(ctx), kb.length ? kb : null);
}

// Tombol ✏️/🗑️ di daftar budget. aksi: "e" (edit) atau "h" (hapus).
function tombolBudget_(ctx, aksi, idx) {
  var daftar = ambilSementara_("budget_" + ctx.chatId);
  var kat = daftar ? daftar[idx] : null;
  if (!kat) return sendMessage(ctx.chatId, "Daftar budget ini sudah kedaluwarsa. Ketik /budget lagi ya 🙏");

  if (aksi === "e") {
    var budget = bacaBudget_(ctx.chatId).filter(function (b) { return b.kategori === kat; })[0];
    return sendMessage(ctx.chatId, "Salin pesan di bawah, ganti nominalnya, lalu kirim ya ✏️\n\n<code>/budget " + esc_(kat) + " " + (budget ? budget.limit : "") + "</code>");
  }
  if (!hapusBudget_(ctx.chatId, kat)) return kirimBudget_(ctx, "Budget <b>" + esc_(kat) + "</b> sudah nggak ada.");
  kirimBudget_(ctx, "Oke, budget <b>" + esc_(kat) + "</b> sudah aku hapus 🗑️");
}

function teksBudget_(ctx) {
  var now = new Date();
  var daftar = bacaBudget_(ctx.chatId);
  if (!daftar.length) {
    return "💰 Belum ada budget. Atur budget bulanan per kategori, misalnya:\n<code>/budget makan 1,5jt</code>\n<code>/budget kopi 300rb</code>\n\nNanti aku ingatkan saat budget hampir habis atau jebol 😉";
  }
  var rows = milik_(getDashboardRows_(), ctx.user, false);
  var bulanIni = rentang_("bulanini", now);
  var teks = "💰 <b>Budget " + BULAN_[now.getMonth()] + " " + now.getFullYear() + "</b>\n<pre>";
  daftar.forEach(function (b) {
    var terpakai = hitungPeriode_(rows, b.kategori, bulanIni).keluar;
    var persen = terpakai / b.limit;
    teks += esc_(padRight_(b.kategori, 10)) + " " + barProgres_(persen) + " " + padLeft_(Math.round(persen * 100) + "%", 4) + (persen >= 1 ? " ⚠️" : "") + "\n" +
      "           Rp " + rp_(terpakai) + " / " + rp_(b.limit) + "\n";
  });
  return teks + "</pre>\nSisa waktu: " + teksSisaHari_(ctx.user, now) + ".\n" +
    "Atur: <code>/budget makan 1,5jt</code> • Hapus: <code>/budget hapus makan</code>";
}

function aturCerewet_(ctx, arg) {
  var level = String(arg || "").toLowerCase();
  if (["off", "normal", "bawel"].indexOf(level) === -1) {
    return "Sekarang aku di mode <b>" + levelCerewet_(ctx.user) + "</b>. Pilihannya:\n" +
      "<code>/cerewet off</code> — tanpa komentar (peringatan dobel & saldo minus tetap)\n" +
      "<code>/cerewet normal</code> — budget + kenaikan besar\n" +
      "<code>/cerewet bawel</code> — semua komentar, termasuk pujian 😄";
  }
  aturKolomUser_(ctx, 7, "Cerewet", level);
  return { off: "Oke, aku diam dulu 🤐 Peringatan dobel & saldo minus tetap aku kasih ya.",
           normal: "Sip, aku komentar seperlunya aja 😊",
           bawel: "Siap, aku bakal cerewet! 😄" }[level];
}

// ==========================================
// SAMBUTAN UNTUK USER BARU
// ==========================================

function kirimSambutan_(chatId, nama, role) {
  sendMessageWithKeyboard(chatId,
    "🎉 Halo " + namaDepan_(nama) + ", akunmu sudah aktif" + (role && role !== "user" ? " sebagai <b>" + role + "</b>" : "") + "!\n" +
    "Aku Meri, asisten keuanganmu. Langkah pertama: catat saldo asli tiap dompet, mis. <code>/saldo bca 2,5jt</code> dan <code>/saldo cash 300rb</code>.\n\n" +
    "Setelah itu, cara pakainya gampang:\n" +
    "✍️ <b>Catat:</b> ketik bebas, mis. <i>\"makan siang 25rb cash\"</i>\n" +
    "🧾 <b>Struk:</b> kirim foto struknya, aku yang baca\n" +
    "🔁 <b>Pindah dompet:</b> <i>\"tarik tunai 200rb bri\"</i>\n" +
    "🔍 <b>Tanya:</b> <i>\"bulan ini habis kopi berapa?\"</i>\n" +
    "💰 <b>Budget:</b> <code>/budget makan 1,5jt</code>\n" +
    "🤔 <b>Mau beli sesuatu?</b> <i>\"aku beli sepatu 800rb nggak ya?\"</i>\n" +
    "📊 <b>Laporan:</b> /menu\n\n" +
    "Langsung coba aja, aku yang rapikan 😊",
    [[{ text: "❓ Panduan lengkap", callback_data: "btn_cara_input" }, { text: "🏠 Menu", callback_data: "menu_utama" }]]);
}
