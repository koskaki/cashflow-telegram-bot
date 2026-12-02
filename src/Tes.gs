// ==========================================
// TES OTOMATIS (Tes.gs)
// Jalankan dari editor Apps Script: pilih fungsi tesBatchN, klik Run, lihat Execution log.
// ==========================================

var GAGAL_ = 0;

function cek_(nama, kondisi) {
  if (!kondisi) GAGAL_++;
  Logger.log((kondisi ? "✅ " : "❌ ") + nama);
}

function selesai_() {
  Logger.log(GAGAL_ ? "❌ " + GAGAL_ + " tes gagal" : "✅ Semua tes lolos");
  GAGAL_ = 0;
}

function jumlahUnik_(arr) {
  return arr.filter(function (v, i) { return arr.indexOf(v) === i; }).length;
}

// Batch 1: fungsi murni, aman dijalankan di mana saja.
function tesBatch1() {
  cek_("'bensin' bukan jenis", normalizeJenis_("bensin") === null);
  cek_("'kemarin' bukan jenis", normalizeJenis_("kemarin") === null);
  cek_("'outfit' bukan jenis", normalizeJenis_("outfit") === null);
  cek_("' Masuk ' = Masuk", normalizeJenis_(" Masuk ") === "Masuk");
  cek_("'pemasukan' = Masuk", normalizeJenis_("pemasukan") === "Masuk");
  cek_("'out' = Keluar", normalizeJenis_("out") === "Keluar");

  var sebaris = parseInputTransaction_("keluar 25000 cash makan nasi");
  cek_("parser sebaris", !!sebaris && sebaris.Jenis === "Keluar" && sebaris.Uang === "25000" && sebaris.Detail === "nasi");
  cek_("'bensin 30000 cash' diteruskan ke AI", parseInputTransaction_("bensin 30000 cash") === null);
  var form = parseInputTransaction_("Jenis : Masuk\nDompet : Jago\nUang : 1.000.000");
  cek_("parser multiline", !!form && form.Jenis === "Masuk" && form.Uang === "1000000");

  cek_("admin tidak bisa kelola superadmin", !bolehKelola_({ Role: "admin" }, { Role: "superadmin" }));
  cek_("admin tidak bisa kelola admin", !bolehKelola_({ Role: "admin" }, { Role: "admin" }));
  cek_("admin bisa kelola user", bolehKelola_({ Role: "admin" }, { Role: "user" }));
  cek_("role di sheet 'User ' tetap dikenali", bolehKelola_({ Role: "admin" }, { Role: "User " }));
  cek_("superadmin bisa kelola admin", bolehKelola_({ Role: "superadmin" }, { Role: "admin" }));
  cek_("user tidak bisa kelola siapa pun", !bolehKelola_({ Role: "user" }, { Role: "user" }));
  selesai_();
}

// Batch 1: menulis ke sheet asli dengan ChatID "TES", lalu menghapusnya lagi.
function tesBatch1Sheet() {
  var tgl = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");
  var simpan = function (i) { return simpanBaris_(tgl, "Keluar", "Cash", 1000 + i, "Tes", "tesBatch1", "TES", "", "Penguji"); };

  try {
    var hasil = [0, 1, 2, 3, 4].map(simpan);
    var ids = hasil.map(function (h) { return h.id; });
    cek_("5 ID unik", jumlahUnik_(ids) === 5);
    cek_("5 token unik", jumlahUnik_(hasil.map(function (h) { return h.token; })) === 5);

    // Hapus transaksi pertama, lalu simpan lagi: ID baru tidak boleh sama dengan ID yang masih ada.
    handleHapusTransaksi_("/hapus " + hasil[0].token, { Role: "user", ChatID: "TES" });
    var baru = simpan(5);
    cek_("ID setelah hapus tidak kembar", ids.slice(1).indexOf(baru.id) === -1);
  } finally {
    hapusBarisTes_();
  }
  selesai_();
}

// Hapus semua baris ber-ChatID "TES" (dari bawah supaya nomor baris tidak bergeser).
function hapusBarisTes_() {
  var sheet = getDashboardSheet_();
  var data = sheet.getDataRange().getValues();
  for (var r = data.length - 1; r >= 1; r--) {
    if (String(data[r][8]) === "TES") sheet.deleteRow(r + 1);
  }
}

function bytes_(s) {
  return Utilities.newBlob(s).getBytes().length;
}

// Batch 2: tidak menulis ke sheet.
function tesBatch2() {
  cek_("esc_ HTML", esc_("beli <kabel> & charger") === "beli &lt;kabel&gt; &amp; charger");
  cek_("esc_ null aman", esc_(null) === "");
  cek_("teksPolos_ buang tag & kembalikan entity", teksPolos_("<b>Detail:</b> &lt;jenis&gt; a<b") === "Detail: <jenis> a<b");

  // Semua callback_data struk <= 64 byte, walau nama dompet panjang.
  var dompet = ["Cash", "Bank Syariah Indonesia Tabungan", "GoPay", "ShopeePay Later Bulanan", "Jago"];
  var kb = tombolDompetStruk_("K7X2A", "Keluar", dompet);
  var semuaTombol = [].concat.apply([], kb);
  cek_("callback struk <= 64 byte", semuaTombol.every(function (t) { return bytes_(t.callback_data) <= 64; }));
  cek_("2 tombol per baris + baris batal", kb.length === 4 && kb[0].length === 2 && kb[3][0].callback_data === "cancel_struk");
  cek_("nomor urut menunjuk dompet yang benar", dompet[Number(kb[1][1].callback_data.split("_")[4])] === "ShopeePay Later Bulanan");
  cek_("callback pendaftaran <= 64 byte", bytes_("appr_role_superadmin_-1001234567890123") <= 64);

  // Data sementara bisa disimpan dan diambil lagi.
  simpanSementara_("tes_batch2", { nominal: 114800, detail: "H&M" });
  var balik = ambilSementara_("tes_batch2");
  cek_("cache simpan/ambil", !!balik && balik.nominal === 114800 && balik.detail === "H&M");
  CacheService.getScriptCache().remove("tes_batch2");
  cek_("pendaftar tak dikenal punya nilai bawaan", ambilPendaftar_("999").nama === "User 999");

  // Jika Telegram menolak HTML, pesan dikirim ulang sebagai teks biasa.
  var asli = postTelegram_;
  var kiriman = [];
  try {
    postTelegram_ = function (method, payload) {
      kiriman.push(JSON.parse(JSON.stringify(payload)));
      return kiriman.length === 1 ? { ok: false, description: "Bad Request: can't parse entities: x" } : { ok: true };
    };
    var hasil = sendMessage("1", "<b>Detail:</b> a<b");
    cek_("fallback teks biasa terkirim", hasil.ok && kiriman.length === 2);
    cek_("fallback tanpa parse_mode", !kiriman[1].parse_mode && kiriman[1].text === "Detail: a<b");
  } finally {
    postTelegram_ = asli;
  }
  selesai_();
}

// Batch 2: menulis ke sheet asli dengan ChatID "TES", lalu menghapusnya lagi.
function tesBatch2Sheet() {
  var now = new Date();
  var bulanLalu = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  var tgl = "15/" + pad2_(bulanLalu.getMonth() + 1) + "/" + bulanLalu.getFullYear();
  try {
    simpanBaris_(tgl, "Masuk", "Cash", 50000, "Tes", "tesBatch2", "TES", "", "Penguji");
    simpanBaris_(tgl, "Keluar", "Cash", 20000, "Tes", "tesBatch2", "TES", "", "Penguji");
    cek_("selisih = masuk - keluar", getRekapPeriodeEvaluasi_("TES", "bulanlalu").selisih === 30000);
  } finally {
    hapusBarisTes_();
  }
  selesai_();
}
