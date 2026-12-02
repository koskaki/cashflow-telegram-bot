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
  if (user && Number(user.TglGajian) >= 1) return Number(user.TglGajian);
  var rentang = rentangEvaluasi_("bulanlalu", new Date());
  var terbesar = null;
  getDashboardRows_().forEach(function (r) {
    if (String(r.chatId) !== String(user && user.ChatID) || r.jenis !== "masuk" || r.pindah) return;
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
  var sheet = getUsersSheet_();
  if (!String(sheet.getRange(1, 6).getValue()).trim()) sheet.getRange(1, 6).setValue("TglGajian");
  sheet.getRange(ctx.user.rowIndex, 6).setValue(tgl);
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
