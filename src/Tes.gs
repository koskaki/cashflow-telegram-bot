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
  resetBaris_();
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

// Batch 3: tidak menulis ke sheet.
function tesBatch3() {
  // Semua perintah & tombol lama masih punya rute.
  var perintahLama = ["/ringkasanhariini", "/hariini", "/ringkasanmingguini", "/mingguini", "/ringkasanbulanini", "/bulanini",
    "/detailhariini", "/detailmingguini", "/detailbulanini", "btn_ringkasan_hariini", "btn_ringkasan_mingguini",
    "btn_ringkasan_bulanini", "btn_ringkasan_semua", "btn_detail_hariini", "btn_detail_mingguini", "btn_detail_bulanini"];
  cek_("rute laporan lengkap", perintahLama.every(function (c) { return !!RUTE_LAPORAN[c]; }));
  var evaluasiLama = ["btn_eval_kemarin", "btn_eval_minggulalu", "btn_eval_bulanlalu", "btn_evaluasi_ai",
    "/evaluasikemarin", "/evaluasimingguini", "/evaluasiminggulalu", "/evaluasibulanlalu"];
  cek_("rute evaluasi lengkap", evaluasiLama.every(function (c) { return !!LABEL_EVALUASI[RUTE_EVALUASI[c]]; }));

  // Rentang evaluasi. Rabu 2 Des 2026.
  var rabu = new Date(2026, 11, 2, 10);
  var k = rentang_("kemarin", rabu);
  cek_("kemarin = 1 Des", k.awal.getDate() === 1 && k.akhir.getDate() === 1 && k.awal.getMonth() === 11);
  var m = rentang_("minggulalu", rabu);
  cek_("minggu lalu = Senin 23 Nov s/d Minggu 29 Nov", m.awal.getDate() === 23 && m.awal.getDay() === 1 && m.akhir.getDate() === 29);
  var mingguSore = rentang_("minggulalu", new Date(2026, 11, 6, 20)); // hari Minggu
  cek_("dari hari Minggu: minggu lalu = 23-29 Nov", mingguSore.awal.getDate() === 23 && mingguSore.akhir.getDate() === 29);
  var b = rentang_("bulanlalu", new Date(2026, 0, 15));
  cek_("bulan lalu dari Januari = Desember tahun lalu", b.awal.getFullYear() === 2025 && b.awal.getMonth() === 11 && b.akhir.getDate() === 31);

  cek_("isAdmin_ admin", isAdmin_({ Role: "Admin" }));
  cek_("isAdmin_ user", !isAdmin_({ Role: "user" }) && !isAdmin_(null));

  // Hitung per dompet + tabel.
  var rows = [
    { jenis: "masuk", nominal: 100000, dompet: "bca" },
    { jenis: "keluar", nominal: 25000, dompet: "BCA" },
    { jenis: "keluar", nominal: 5000, dompet: "cash" }
  ];
  var h = hitungPerDompet_(rows);
  cek_("total per dompet", h.masuk === 100000 && h.keluar === 30000 && h.perDompet.BCA.keluar === 25000 && h.perDompet.Cash.keluar === 5000);
  cek_("baris detail pakai token", barisDetail_({ jenis: "keluar", nominal: 5000, dompet: "cash", kategori: "Jajan", detail: "Cilok", token: "AB12C", tanggalRaw: "01/12/2026" }, "").indexOf("<code>AB12C</code>") !== -1);
  selesai_();
}

// Pindah dompet: fungsi murni.
function tesPindahDompet() {
  cek_("nominal 25rb", parseNominal_("25rb") === 25000);
  cek_("nominal 1,5jt", parseNominal_("1,5jt") === 1500000);
  cek_("nominal 1.500rb", parseNominal_("1.500rb") === 1500000);
  cek_("nominal 50.000", parseNominal_("50.000") === 50000);
  cek_("nominal Rp20k", parseNominal_("Rp20k") === 20000);
  cek_("bukan nominal", parseNominal_("bca") === 0 && parseNominal_("") === 0);
  cek_("parser sebaris pakai rb", parseInputTransaction_("keluar 25rb cash makan").Uang === "25000");

  var dompet = ["Cash", "BCA", "Jago"];
  var p = function (t) { return parsePindahDompet_(t, dompet); };
  var sama = function (h, n, dari, ke, biaya) { return !!h && h.nominal === n && h.dari === dari && h.ke === ke && h.biaya === (biaya || 0); };

  cek_("transfer bca ke gopay", sama(p("transfer 500rb bca ke gopay"), 500000, "BCA", "Gopay"));
  cek_("tf dari jago ke bri", sama(p("tf 100k dari jago ke bri"), 100000, "Jago", "BRI"));
  cek_("Transfer Rp 500 ribu", sama(p("Transfer Rp 500 ribu dari BCA ke Jago"), 500000, "BCA", "Jago"));
  cek_("tarik tunai", sama(p("tarik tunai 200rb bri"), 200000, "BRI", "Cash"));
  cek_("setor ke bca", sama(p("setor 300rb ke bca"), 300000, "Cash", "BCA"));
  cek_("topup + admin", sama(p("topup gopay 50rb dari bca admin 1000"), 50000, "BCA", "Gopay", 1000));
  cek_("biaya admin 2.500", sama(p("tf 1jt bca ke bri biaya admin 2.500"), 1000000, "BCA", "BRI", 2500));
  cek_("dompet milik user dikenali", sama(parsePindahDompet_("transfer 100rb bca ke tabunganku", ["Tabunganku"]), 100000, "BCA", "Tabunganku"));

  cek_("transfer ke orang = bukan pindah dompet", p("transfer 500rb bca ke ibu") === null);
  cek_("pindah kos = bukan pindah dompet", p("pindah kos bayar 500rb") === null);
  cek_("tanpa 'ke' = serahkan ke AI", p("tf 100rb bca gopay") === null);
  cek_("topup game = bukan pindah dompet", p("topup game 50rb dari bca") === null);
  cek_("tanpa nominal", p("transfer bca ke gopay") === null);
  cek_("dompet sama", p("transfer 100rb bca ke bca") === null);
  cek_("tidak diawali kata kunci", p("tadi transfer 100rb bca ke gopay") === null);

  var rows = [
    { jenis: "keluar", nominal: 500000, dompet: "BCA", pindah: true, netral: true },
    { jenis: "masuk", nominal: 500000, dompet: "Gopay", pindah: true, netral: true },
    { jenis: "keluar", nominal: 2500, dompet: "BCA", pindah: false },
    { jenis: "keluar", nominal: 20000, dompet: "Gopay", pindah: false }
  ];
  var h = hitungPerDompet_(rows);
  cek_("total keluar tanpa pindah dompet", h.keluar === 22500 && h.masuk === 0);
  cek_("saldo per dompet ikut pindah", h.perDompet.BCA.keluar === 502500 && h.perDompet.Gopay.masuk === 500000);
  cek_("ikon 🔁", barisDetail_({ jenis: "keluar", nominal: 1, dompet: "BCA", pindah: true, netral: true, token: "X", tanggalRaw: "01/12/2026" }, "").indexOf("🔁") === 0);
  selesai_();
}

// Pindah dompet: menulis ke sheet asli dengan ChatID "TES", lalu menghapusnya lagi.
function tesPindahDompetSheet() {
  try {
    var token = simpanPindahDompet_({ nominal: 500000, dari: "BCA", ke: "Gopay", biaya: 2500 }, "TES", "", "Penguji");
    var baris = getDashboardRows_().filter(function (r) { return r.chatId === "TES"; });
    cek_("3 baris bertoken sama", baris.length === 3 && baris.every(function (r) { return r.token === token; }));
    cek_("2 baris pindah dompet + 1 biaya admin", baris.filter(function (r) { return r.pindah; }).length === 2);
    var total = hitungPerDompet_(baris);
    cek_("hanya biaya admin dihitung keluar", total.keluar === 2500 && total.masuk === 0);

    // Evaluasi melihat periode lalu, jadi pakai baris bertanggal bulan lalu.
    var bl = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 15);
    var tglBl = "15/" + pad2_(bl.getMonth() + 1) + "/" + bl.getFullYear();
    simpanBaris_(tglBl, "Keluar", "BCA", 100000, KATEGORI_PINDAH, "BCA → Cash", "TES", "", "Penguji");
    simpanBaris_(tglBl, "Masuk", "Cash", 100000, KATEGORI_PINDAH, "BCA → Cash", "TES", "", "Penguji");
    simpanBaris_(tglBl, "Keluar", "Cash", 20000, "Makan", "Bakso", "TES", "", "Penguji");
    var rekap = getRekapPeriodeEvaluasi_("TES", "bulanlalu");
    cek_("evaluasi tidak menghitung pindah dompet", rekap.pengeluaran === 20000 && rekap.pemasukan === 0);

    var hasil = handleEditTransaksi_("/edit " + token + " keluar 1000 cash", { Role: "user", ChatID: "TES" });
    cek_("pindah dompet tidak bisa di-edit", hasil.indexOf("tidak bisa di-edit") !== -1);
    handleHapusTransaksi_("/hapus " + token, { Role: "user", ChatID: "TES" });
    cek_("hapus token menghapus semua baris", getDashboardRows_().filter(function (r) { return r.token === token; }).length === 0);
  } finally {
    hapusBarisTes_();
  }
  selesai_();
}

// Batch 4: tampilan & kepribadian Meri (fungsi murni).
function tesBatch4() {
  cek_("setiap template punya >= 3 variasi", Object.keys(TEMPLATE_).every(function (k) { return TEMPLATE_[k].length >= 3; }));
  var semua = Object.keys(TEMPLATE_).map(function (k) { return TEMPLATE_[k].join(" "); }).join(" ");
  cek_("tidak ada pesan bergaya sistem", !/Berhasil Disimpan|Terjadi error|Format salah|Berhasil Dicatat/.test(semua));
  cek_("pilih_ mengisi {kunci}", pilih_("pindah", { nominal: "Rp 1", dari: "A", ke: "B" }).indexOf("{") === -1);
  cek_("sapaan pagi", sapaanWaktu_(new Date(2026, 0, 1, 7)) === "pagi");
  cek_("sapaan malam (jam 2)", sapaanWaktu_(new Date(2026, 0, 1, 2)) === "malam");
  cek_("nama depan di-escape", namaDepan_("<Budi> Santoso") === "&lt;Budi&gt;");
  // Panggil sekali saja: kalimatnya dipilih acak, dua panggilan bisa memberi kalimat berbeda.
  var defisit = kalimatLaporan_(100, 200);
  cek_("kalimat laporan defisit", /defisit|Pengeluaran lebih besar/.test(defisit));
  var surplus = kalimatLaporan_(200, 100);
  cek_("kalimat laporan surplus", /surplus|pemasukan lebih besar/.test(surplus));
  cek_("kalimat laporan kosong jika tidak ada mutasi", kalimatLaporan_(0, 0) === "");
  cek_("tombol Kembali menuju submenu asal", tombolKembali_("btn_detail_bulanini")[0][0].callback_data === "menu_detail");
  cek_("laporan tanpa submenu: hanya tombol Menu", tombolKembali_("btn_ringkasan_semua")[0][0].callback_data === "menu_utama");
  cek_("pesan panjang dipotong < 4096", potong_(new Array(3000).join("baris\n")).length < 4096);
  cek_("pesan pendek tidak diubah", potong_("halo") === "halo");

  var tombol = [].concat.apply([], tombolTx_("ABCDE").concat(tombolPilihDompet_(new Array(25).join("x,").split(","), "gdset_ABCDE_")));
  cek_("callback tombol transaksi <= 64 byte", tombol.every(function (t) { return bytes_(t.callback_data) <= 64; }));
  var pesan = pesanTersimpan_("Oke", { jenis: "keluar", nominal: 25000, dompet: "bca", kategori: "Makan", detail: "-" }, "ABCDE");
  cek_("pesan tersimpan ringkas", pesan.indexOf("<b>Keluar Rp 25.000</b> • BCA") !== -1 && pesan.indexOf(" — ") === -1);
  selesai_();
}

// Batch 5: struk & input AI (fungsi murni, tanpa memanggil Gemini).
function tesBatch5() {
  var hariIni = hariIni_();
  cek_("tanggal valid dipakai", tanggalTransaksi_("1/11/2024") === "01/11/2024");
  cek_("tanggal pakai tanda - juga", tanggalTransaksi_("05-11-2024") === "05/11/2024");
  cek_("tanggal kosong -> hari ini", tanggalTransaksi_("") === hariIni);
  cek_("tanggal ngawur -> hari ini", tanggalTransaksi_("31/02/2024") === hariIni && tanggalTransaksi_("kemarin") === hariIni);
  cek_("tanggal masa depan -> hari ini", tanggalTransaksi_("01/01/2999") === hariIni);

  cek_("token dari pesan baru (🔖)", ambilTokenBalasan_("Oke\n\nKeluar Rp 1 • Cash\n🔖 AB12C") === "AB12C");
  cek_("token dari pesan lama (Token:)", ambilTokenBalasan_("🏷️ Token: ZZ9KQ") === "ZZ9KQ");
  cek_("pesan tanpa token", ambilTokenBalasan_("Halo") === null && ambilTokenBalasan_(undefined) === null);

  var multi = rapikanHasilAi_({ tipe: "transaksi", transaksi: [
    { jenis: "keluar", nominal: "20rb", dompet: "bri", kategori: "Jajan", detail: "Kopi", tanggal: "" },
    { jenis: "Keluar", nominal: 0, dompet: "bri" }] }, "Budi");
  cek_("transaksi bernominal 0 dibuang", multi.tipe === "transaksi" && multi.transaksi.length === 1);
  cek_("nominal & jenis dirapikan", multi.transaksi[0].nominal === 20000 && multi.transaksi[0].jenis === "Keluar" && multi.transaksi[0].tanggal === hariIni);
  cek_("transaksi kosong -> obrolan", rapikanHasilAi_({ tipe: "transaksi", transaksi: [] }, "Budi").tipe === "chat");
  cek_("transfer tanpa dompet -> tanya", rapikanHasilAi_({ tipe: "transfer", transfer: { nominal: 100000, dari: "BCA" } }, "Budi").tipe === "chat");
  cek_("transfer valid", rapikanHasilAi_({ tipe: "transfer", transfer: { nominal: 100000, dari: "bca", ke: "gopay", biaya: 0 } }, "Budi").ke === "Gopay");
  var ubah = rapikanHasilAi_({ tipe: "ubah", ubah: { dompet: "BRI", nominal: 0 } }, "Budi");
  cek_("ubah hanya field yang terisi", ubah.tipe === "ubah" && ubah.ubah.dompet === "BRI" && !("nominal" in ubah.ubah));
  cek_("ubah kosong -> obrolan", rapikanHasilAi_({ tipe: "ubah", ubah: {} }, "Budi").tipe === "chat");
  cek_("obrolan memakai pesan AI", rapikanHasilAi_({ tipe: "chat", pesan: "Halo" }, "Budi").pesan === "Halo");
  cek_("skema AI punya tipe ubah", SKEMA_PESAN_.properties.tipe.enum.indexOf("ubah") !== -1);

  var kb = tombolDompetStruk_("K7X2A", "Masuk", ["Jago", "Cash"]);
  cek_("callback struk tetap <= 64 byte", [].concat.apply([], kb).every(function (t) { return bytes_(t.callback_data) <= 64; }) && bytes_("jenis_struk_K7X2A_Keluar") <= 64);
  selesai_();
}

// Batch 6: cari transaksi + pembanding (data palsu di memori, tidak perlu sheet).
function tesBatch6() {
  var rows = [
    { tanggalRaw: "01/12/2026", jenis: "keluar", nominal: 25000, kategori: "Makan", detail: "Nasi padang" },
    { tanggalRaw: "01/12/2026", jenis: "keluar", nominal: 22000, kategori: "Kopi", detail: "Kopi susu" },
    { tanggalRaw: "30/11/2026", jenis: "keluar", nominal: 40000, kategori: "Makan", detail: "Bakso" },
    { tanggalRaw: "01/12/2026", jenis: "keluar", nominal: 100000, kategori: KATEGORI_PINDAH, detail: "BCA → Cash", pindah: true, netral: true }
  ];
  var rabu = new Date(2026, 11, 2, 10);
  var kemarin = rentang_("kemarin", rabu);
  cek_("total makan kemarin", hitungPeriode_(rows, "makan", kemarin).total === 25000);
  cek_("kata dicocokkan ke detail juga", hitungPeriode_(rows, "bakso", rentang_("bulanlalu", rabu)).total === 40000);
  cek_("huruf besar/kecil diabaikan", hitungPeriode_(rows, "KOPI", kemarin).total === 22000);
  cek_("pindah dompet tidak ikut", hitungPeriode_(rows, "", kemarin).total === 47000);
  cek_("pembanding kemarin = hari sebelumnya", hitungPeriode_(rows, "makan", periodeSebelumnya_(kemarin)).total === 40000);

  cek_("minggu dimulai Senin", rentang_("mingguini", new Date(2026, 11, 3)).awal.getDay() === 1);
  var mingguIni = rentang_("mingguini", rabu);
  var sblmMinggu = periodeSebelumnya_(mingguIni);
  cek_("minggu ini vs hari yang sama minggu lalu", sblmMinggu.awal.getDate() === 23 && sblmMinggu.akhir.getDate() === 25);
  cek_("bulan ini vs tanggal yang sama bulan lalu", periodeSebelumnya_(rentang_("bulanini", new Date(2026, 11, 10))).akhir.getDate() === 10);
  cek_("31 Maret vs akhir Februari", periodeSebelumnya_(rentang_("bulanini", new Date(2026, 2, 31))).akhir.getDate() === 28);
  var sblmJan = periodeSebelumnya_(rentang_("bulanlalu", new Date(2026, 1, 5)));
  cek_("Januari penuh vs Desember tahun lalu penuh", sblmJan.awal.getFullYear() === 2025 && sblmJan.akhir.getDate() === 31);
  cek_("tanggal & bulan tertentu dikenali", rentang_("01-12-2026", rabu).satuan === "hari" && rentang_("11-2026", rabu).satuan === "bulan");
  cek_("periode tidak dikenal = null", rentang_("tahunlalu", rabu) === null && rentang_("31-02-2026", rabu) === null && rentang_("13-2026", rabu) === null);

  cek_("komentar naik + persen", komentarSelisih_(65000, 40000, "keluar").indexOf("Naik Rp 25.000 (+63%)") !== -1);
  cek_("komentar turun", komentarSelisih_(30000, 40000, "keluar").indexOf("Turun Rp 10.000 (-25%)") !== -1);
  cek_("komentar dari nol tanpa persen", komentarSelisih_(5000, 0, "keluar").indexOf("%") === -1);
  cek_("callback cari <= 64 byte", bytes_("cari_ABCDE_minggulalu") <= 64);
  selesai_();
}

// Batch 7: budget, Meri cerewet, peringatan (fungsi murni).
function tesBatch7() {
  cek_("80% memicu 'hampir'", statusBudget_(1200000, 1500000, 15, 31).level === "hampir");
  cek_("lewat 100%", statusBudget_(1550000, 1500000, 20, 31).level === "lewat");
  cek_("proyeksi laju", statusBudget_(600000, 1500000, 10, 31).proyeksi === 1860000 && statusBudget_(600000, 1500000, 10, 31).level === "laju");
  cek_("awal bulan tidak langsung 'laju'", statusBudget_(300000, 1500000, 2, 31).level === null);
  cek_("aman = tanpa peringatan", statusBudget_(300000, 1500000, 15, 31).level === null);

  cek_("naik 20% & >= 20rb -> komentar", perluKomentar_(180000, 120000) === true);
  cek_("naik besar tapi nominal kecil -> diam", perluKomentar_(15000, 5000) === false);
  cek_("naik < 20% -> diam", perluKomentar_(110000, 100000) === false);
  cek_("periode lalu kosong -> diam", perluKomentar_(200000, 0) === false);

  cek_("level cerewet default normal", levelCerewet_({}) === "normal" && levelCerewet_({ Cerewet: "OFF" }) === "off" && levelCerewet_({ Cerewet: "ngawur" }) === "normal");
  cek_("progress bar", barProgres_(0) === "░░░░░░░░░░" && barProgres_(0.5) === "█████░░░░░" && barProgres_(1.2) === "██████████");
  cek_("sisa hari ke gajian", teksSisaHari_({ TglGajian: 25 }, new Date(2026, 11, 10)) === "masih 15 hari menuju gajian");
  cek_("gajian sudah lewat -> bulan depan", teksSisaHari_({ TglGajian: 5 }, new Date(2026, 11, 10)) === "masih 26 hari menuju gajian");

  var rows = [
    { jenis: "masuk", nominal: 20000, dompet: "Gopay" },
    { jenis: "keluar", nominal: 50000, dompet: "Gopay" }
  ];
  cek_("saldo jadi minus -> peringatan", /Gopay/.test(cekSaldoMinus_(rows, "Gopay", 50000) || ""));
  cek_("sudah minus sebelumnya -> tidak diulang", cekSaldoMinus_(rows.concat([{ jenis: "keluar", nominal: 5000, dompet: "Gopay" }]), "Gopay", 5000) === null);
  cek_("saldo masih positif -> diam", cekSaldoMinus_([{ jenis: "masuk", nominal: 100000, dompet: "Cash" }, { jenis: "keluar", nominal: 5000, dompet: "Cash" }], "Cash", 5000) === null);
  selesai_();
}

// Batch 7: menulis budget & transaksi ChatID "TES" ke sheet asli, lalu dibersihkan.
function tesBatch7Sheet() {
  ensureSheets_(); // buat sheet Budget jika belum ada (tes ini bisa dijalankan sebelum ada pesan ke bot)
  var props = PropertiesService.getScriptProperties();
  var ctx = { chatId: "TES", user: { ChatID: "TES", Nama: "Penguji", Cerewet: "" } };
  var tgl = hariIni_();
  try {
    simpanBaris_(tgl, "Masuk", "Cash", 1000000, "Saldo awal", "-", "TES", "", "Penguji"); // supaya saldo tidak minus
    simpanBudget_("TES", "Kopi", 100000);
    cek_("budget tersimpan", bacaBudget_("TES").length === 1 && bacaBudget_("TES")[0].limit === 100000);

    var tx1 = { jenis: "Keluar", nominal: 85000, dompet: "Cash", kategori: "Kopi", detail: "Kopi susu" };
    var t1 = simpanBaris_(tgl, "Keluar", "Cash", 85000, "Kopi", "Kopi susu", "TES", "", "Penguji").token;
    var k1 = komentarSetelahSimpan_(ctx, tx1, t1) || [];
    // Semua variasi kalimat menyebut sisa Rp 15.000 (persennya bisa "tinggal 15%" atau "terpakai 85%").
    cek_("85% -> komentar budget hampir habis", k1.length === 1 && /Kopi/.test(k1[0].teks) && /Rp 15\.000/.test(k1[0].teks));

    var tx2 = { jenis: "Keluar", nominal: 30000, dompet: "Cash", kategori: "Kopi", detail: "Kopi hitam" };
    var t2 = simpanBaris_(tgl, "Keluar", "Cash", 30000, "Kopi", "Kopi hitam", "TES", "", "Penguji").token;
    cek_("komentar kategori sama hanya sekali per hari", komentarSetelahSimpan_(ctx, tx2, t2) === null);

    ctx.user.Cerewet = "off";
    props.deleteProperty("komentar_TES");
    var tx3 = { jenis: "Keluar", nominal: 1000, dompet: "Cash", kategori: "Kopi", detail: "-" };
    var t3 = simpanBaris_(tgl, "Keluar", "Cash", 1000, "Kopi", "-", "TES", "", "Penguji").token;
    cek_("cerewet off -> tanpa komentar", komentarSetelahSimpan_(ctx, tx3, t3) === null);

    cek_("hapus budget", hapusBudget_("TES", "kopi") && bacaBudget_("TES").length === 0);
  } finally {
    hapusBarisTes_();
    hapusBudget_("TES", "Kopi");
    props.deleteProperty("komentar_TES");
    CacheService.getScriptCache().remove("baru_TES");
  }
  selesai_();
}

// Batch 8: Tanya Meri "beli nggak ya?" — uang aman sampai gajian (vonis pasti, tanpa AI).
function tesBatch8() {
  cek_("harga > uang aman -> jangan", vonis_({ harga: 800000, uangAman: 500000 }) === "jangan");
  cek_("uang aman minus -> jangan", vonis_({ harga: 1000, uangAman: -200000 }) === "jangan");
  cek_("budget terkait lewat -> tunda", vonis_({ harga: 50000, uangAman: 3000000, budgetLewat: true }) === "tunda");
  cek_("<= 35% uang aman -> gas", vonis_({ harga: 350000, uangAman: 1000000 }) === "gas");
  cek_("> 35% uang aman -> tunda", vonis_({ harga: 360000, uangAman: 1000000 }) === "tunda");
  cek_("harga > uang aman -> jangan", vonis_({ harga: 1100000, uangAman: 1000000 }) === "jangan");
  cek_("mesin cuci 2,2 juta, uang aman 8,19 juta -> gas", vonis_({ harga: 2200000, uangAman: 8193951 }) === "gas");
  var fTunda = { harga: 2200000, uangAman: 3560721, saldo: 13882191, kebutuhan: 10321470, hariKeGajian: 30, tglGajian: 6, tagihanRutin: [] };
  cek_("tunda menyebut kekurangan", alasanVonis_(fTunda, "tunda", { barang: "mesin cuci" }).indexOf("kurang Rp") !== -1);
  cek_("nabung mingguan dibulatkan ke atas", nabungMingguan_(800000) === 200000 && nabungMingguan_(54000) === 14000);

  var r = function (tgl, jenis, nominal, kategori, dompet) {
    return { tanggalRaw: tgl, jenis: jenis, nominal: nominal, kategori: kategori, detail: "-", dompet: dompet || "BCA",
             pindah: kategori === KATEGORI_PINDAH, netral: kategori === KATEGORI_PINDAH || kategori === KATEGORI_PENYESUAIAN };
  };
  // Kasus nyata: tgl 2, saldo Rp 1 juta, belanja Rp 310 ribu dalam 2 hari, gajian tgl 25.
  // Rumus lama (laju bulan ini x sisa bulan, tanpa gaji) memberi "saldo akhir bulan minus 4 juta".
  var rows = [r("05/11/2026", "masuk", 5310000, "Gaji"), r("20/11/2026", "keluar", 4000000, "Belanja"), r("01/12/2026", "keluar", 310000, "Makan")];
  var f = faktaKeuangan_(rows, [], "Belanja", new Date(2026, 11, 2, 10), { hari: 23, tgl: 25 });
  cek_("saldo sekarang", f.saldo === 1000000);
  cek_("laju harian dari 1 bulan + bulan ini", f.lajuHarian === Math.round(4310000 / 32));
  cek_("kebutuhan = laju x hari menuju gajian", f.kebutuhan === f.lajuHarian * 23 && f.uangAman === 1000000 - f.kebutuhan);
  f.harga = 500000;
  cek_("sepatu 500rb: kurang -> jangan, alasan menyebut gajian", vonis_(f) === "jangan" && alasanVonis_(f, "jangan", { barang: "Sepatu" }).indexOf("gajian tanggal 25") !== -1);

  cek_("catatan < 7 hari: murni saldo sekarang",
    faktaKeuangan_([r("01/12/2026", "masuk", 2000000, "Gaji"), r("01/12/2026", "keluar", 300000, "Makan")], [], "", new Date(2026, 11, 2), { hari: 29, tgl: null }).uangAman === 1700000);

  // Penyesuaian saldo: ikut saldo, tidak ikut pemasukan/pengeluaran, menandai saldo sudah disamakan.
  var dgnSaldo = rows.concat([r("02/12/2026", "masuk", 4000000, KATEGORI_PENYESUAIAN)]);
  var fs = faktaKeuangan_(dgnSaldo, [], "", new Date(2026, 11, 2, 10), { hari: 23, tgl: 25 });
  cek_("penyesuaian menambah saldo", fs.saldo === 5000000 && fs.disesuaikan === true && f.disesuaikan === false);
  fs.harga = 500000;
  cek_("saldo asli 5 juta: sepatu 500rb -> tunda", vonis_(fs) === "tunda");
  fs.harga = 30000;
  cek_("saldo asli 5 juta: barang kecil -> gas", vonis_(fs) === "gas");
  cek_("penyesuaian tidak dihitung pemasukan", hitungPerDompet_(dgnSaldo).masuk === 5310000 && totalSaldo_(hitungPerDompet_(dgnSaldo).perDompet) === 5000000);
  cek_("budget kategori terkait", faktaKeuangan_(rows, [{ kategori: "Belanja", limit: 1000000 }], "belanja", new Date(2026, 11, 2), { hari: 23, tgl: 25 }).budget.kategori === "Belanja");
  selesai_();
}

// Diagnosa: tampilkan angka yang dipakai Meri untuk konsultasi "beli nggak ya?" milik superadmin (lihat Execution log).
function cekFaktaSaya() {
  var chatId = BOOTSTRAP_SUPERADMIN_IDS[0];
  var user = resolveUser_(chatId, "", "");
  if (!user) return Logger.log("Superadmin (SUPERADMIN_ID) tidak ada di sheet Users, jadi tidak ada data untuk dicek.");
  // Sama dengan perhitungan di bot: termasuk tagihan rutin dan hutang yang jatuh tempo.
  var f = faktaKeuangan_(milik_(getDashboardRows_(), user, false), bacaBudget_(chatId), "", new Date(), hariKeGajian_(user, new Date()), bacaRutin_(chatId), bacaHutang_(chatId));
  delete f.perDompet;
  Logger.log(JSON.stringify(f, null, 2));
}

// Batch 9: AI cadangan. Gemini & penyedia cadangan diganti sementara, tanpa panggilan API sungguhan.
function tesBatch9() {
  // Format permintaan gaya OpenAI (Groq/OpenRouter)
  var p = permintaanOpenai_("m", [{ text: "halo" }, { inline_data: { mime_type: "image/png", data: "QUJD" } }],
    { temperature: 0.1, maxOutputTokens: 50, response_mime_type: "application/json", response_schema: { type: "OBJECT" } });
  cek_("gambar -> image_url data URL", p.messages[0].content[1].image_url.url === "data:image/png;base64,QUJD");
  cek_("JSON -> mode json_object + skema di prompt", p.response_format.type === "json_object" && p.messages[0].content[2].text.indexOf("\"OBJECT\"") !== -1);
  cek_("temperature & max_tokens diteruskan", p.temperature === 0.1 && p.max_tokens === 50);
  cek_("PDF tidak didukung cadangan", !!permintaanOpenai_("m", [{ inline_data: { mime_type: "application/pdf", data: "x" } }], {}).error);
  cek_("teks biasa tanpa mode JSON", !permintaanOpenai_("m", [{ text: "x" }], { temperature: 0.4 }).response_format);

  var asli = { gemini: panggilGemini_, compat: openaiCompat_, penyedia: penyediaCadangan_ };
  var urutan = [];
  var atur = function (gemini, hasilCadangan, penyedia) {
    urutan = [];
    panggilGemini_ = function () { urutan.push("gemini"); return gemini; };
    openaiCompat_ = function (pv) { urutan.push(pv.nama); return hasilCadangan[pv.nama]; };
    penyediaCadangan_ = function () { return penyedia.map(function (n) { return { nama: n }; }); };
  };
  try {
    atur({ teks: "ok" }, {}, ["Groq", "OpenRouter"]);
    cek_("Gemini sehat -> cadangan tidak dipanggil", gemini_([], {}).teks === "ok" && urutan.join() === "gemini");

    atur({ error: "Google API (429)" }, { Groq: { teks: "dari groq" } }, ["Groq", "OpenRouter"]);
    cek_("Gemini gagal -> Groq", gemini_([], {}).teks === "dari groq" && urutan.join() === "gemini,Groq");

    atur({ error: "Google API (400)" }, { Groq: { error: "Groq (503)" }, OpenRouter: { teks: "dari openrouter" } }, ["Groq", "OpenRouter"]);
    cek_("Gemini & Groq gagal -> OpenRouter", gemini_([], {}).teks === "dari openrouter" && urutan.join() === "gemini,Groq,OpenRouter");

    atur({ error: "Google API (500)" }, { Groq: { error: "x" }, OpenRouter: { error: "y" } }, ["Groq", "OpenRouter"]);
    cek_("semua gagal -> error Gemini asli", gemini_([], {}).error === "Google API (500)");

    atur({ error: "Google API (429)" }, {}, []);
    cek_("tanpa penyedia cadangan -> error Gemini", gemini_([], {}).error === "Google API (429)" && urutan.join() === "gemini");
  } finally {
    panggilGemini_ = asli.gemini;
    openaiCompat_ = asli.compat;
    penyediaCadangan_ = asli.penyedia;
  }
  selesai_();
}

// Batch 10: pindah akun. Menulis ke sheet asli dengan Chat ID tiruan (negatif), lalu membersihkannya.
function tesBatch10() {
  ensureSheets_();
  var LAMA = "-990000001", BARU = "-990000002", ISI = "-990000003";
  var props = PropertiesService.getScriptProperties();
  var tgl = hariIni_();
  try {
    addUserRow_("tes_lama", LAMA, "Penguji Lama", "user");
    addUserRow_("tes_isi", ISI, "Penguji Isi", "user");
    simpanBaris_(tgl, "Masuk", "Cash", 100000, "Tes", "-", LAMA, "", "Penguji");
    simpanBaris_(tgl, "Keluar", "Cash", 20000, "Tes", "-", LAMA, "", "Penguji");
    simpanBaris_(tgl, "Keluar", "Cash", 5000, "Tes", "-", ISI, "", "Penguji");
    simpanBudget_(LAMA, "Tes", 50000);
    props.setProperty("ingat_" + LAMA, "[]");
    var jumlahBaris = getDashboardSheet_().getLastRow();

    cek_("akun tujuan sudah punya transaksi -> ditolak", typeof pindahkanDataAkun_(LAMA, ISI, null, "") === "string");
    cek_("user biasa tidak lolos cek admin", typeof pindahkanDataAkun_(LAMA, BARU, { Role: "user" }, "") === "string");
    var hasil = pindahkanDataAkun_(LAMA, BARU, null, "tes_baru");
    cek_("transaksi & budget terhitung", hasil.transaksi === 2 && hasil.budget === 1);
    cek_("jumlah baris transaksi tetap", getDashboardSheet_().getLastRow() === jumlahBaris);
    var rows = getDashboardRows_();
    cek_("transaksi pindah ke akun baru", rows.filter(function (r) { return r.chatId === BARU; }).length === 2 && !rows.some(function (r) { return r.chatId === LAMA; }));
    cek_("budget pindah", bacaBudget_(BARU).length === 1 && bacaBudget_(LAMA).length === 0);
    cek_("pengingat pindah", props.getProperty("ingat_" + BARU) === "[]" && !props.getProperty("ingat_" + LAMA));
    var u = resolveUser_(BARU, "", "");
    cek_("user dikenali dari ChatID baru, nama tetap", !!u && u.Nama === "Penguji Lama" && !resolveUser_(LAMA, "", ""));
    cek_("akun lama tidak terdaftar lagi -> pindah ulang ditolak", typeof pindahkanDataAkun_(LAMA, BARU, null, "") === "string");
  } finally {
    // Bersihkan: transaksi, budget, properti, dan baris Users milik Chat ID tiruan.
    var sheet = getDashboardSheet_();
    var data = sheet.getDataRange().getValues();
    for (var r = data.length - 1; r >= 1; r--) {
      if ([LAMA, BARU, ISI].indexOf(String(data[r][8]).trim()) !== -1) sheet.deleteRow(r + 1);
    }
    [LAMA, BARU].forEach(function (id) { hapusBudget_(id, "Tes"); props.deleteProperty("ingat_" + id); });
    [LAMA, BARU, ISI].forEach(function (id) { var x = cariUser_(id); if (x) x.sheet.deleteRow(x.row); });
    resetBaris_();
  }
  selesai_();
}

// Batch 11: pengingat harian + streak (fungsi murni).
function tesBatch11() {
  var r = function (tgl) { return { tanggalRaw: tgl }; };
  var rabu = new Date(2026, 11, 10, 21);
  var beruntun = [r("05/12/2026"), r("06/12/2026"), r("07/12/2026"), r("08/12/2026"), r("09/12/2026")];
  cek_("streak sampai kemarin (hari ini belum catat)", hitungStreak_(beruntun, rabu).hari === 5 && !hitungStreak_(beruntun, rabu).hariIniAda);
  cek_("streak termasuk hari ini", hitungStreak_(beruntun.concat([r("10/12/2026")]), rabu).hari === 6);
  cek_("streak putus", hitungStreak_([r("01/12/2026"), r("02/12/2026")], rabu).hari === 0);
  cek_("tanpa catatan", hitungStreak_([], rabu).hari === 0);
  cek_("streak lewat pergantian bulan", hitungStreak_([r("30/11/2026"), r("01/12/2026")], new Date(2026, 11, 1)).hari === 2);
  cek_("catatan dobel di hari yang sama dihitung sekali", hitungStreak_([r("10/12/2026"), r("10/12/2026")], rabu).hari === 1);

  cek_("milestone 3, 7, 14, 30, 60, 100, 200", [3, 7, 14, 30, 60, 100, 200].every(milestoneStreak_));
  cek_("bukan milestone 1, 4, 99, 150", ![1, 4, 99, 150].some(milestoneStreak_));

  var user = { Nama: "Andi Saputra", Pengingat: "" };
  cek_("sudah catat hari ini -> tidak diingatkan", teksPengingatMalam_(user, [r("10/12/2026")], rabu) === null);
  cek_("pengingat off -> tidak diingatkan", teksPengingatMalam_({ Nama: "A", Pengingat: "OFF" }, [], rabu) === null);
  var t = teksPengingatMalam_(user, beruntun, rabu);
  cek_("belum catat + streak 5 -> pengingat menyebut streak & nama depan", /5/.test(t) && /streak/i.test(t) && t.indexOf("Saputra") === -1);
  cek_("belum pernah catat -> pengingat biasa", !/streak/i.test(teksPengingatMalam_(user, [], rabu)));
  cek_("pemicu harian pagi & malam terdaftar", PEMICU_HARIAN_.length === 2 && PEMICU_HARIAN_[1][0] === "tugasMalam");
  selesai_();
}

// Batch 12: transaksi rutin (fungsi murni).
function tesBatch12() {
  var kos = parseRutin_("kos 1,5jt bca tgl 1".split(" "));
  cek_("parser tagihan", kos.nama === "Kos" && kos.nominal === 1500000 && kos.dompet === "BCA" && kos.tanggal === 1 && kos.jenis === "Keluar" && kos.mode === "tanya");
  var gaji = parseRutin_("gaji kantor 5jt jago tanggal 25 masuk otomatis".split(" "));
  cek_("parser pemasukan otomatis, nama 2 kata", gaji.nama === "Gaji kantor" && gaji.jenis === "Masuk" && gaji.mode === "otomatis" && gaji.tanggal === 25);
  cek_("tanpa dompet -> Cash", parseRutin_("listrik 300rb tgl 5".split(" ")).dompet === "Cash");
  cek_("format salah ditolak", parseRutin_("kos bca tgl 1".split(" ")) === null && parseRutin_("kos 1jt bca tgl 0".split(" ")) === null &&
    parseRutin_("kos 1jt bca".split(" ")) === null && parseRutin_("kos 1jt bca lain tgl 1".split(" ")) === null);

  cek_("tgl 31 di Februari -> 28", jatuhTempo_(31, new Date(2026, 1, 10)) === 28);
  cek_("tgl 31 di April -> 30", jatuhTempo_(31, new Date(2026, 3, 1)) === 30);
  cek_("tgl biasa tetap", jatuhTempo_(15, new Date(2026, 1, 1)) === 15);
  cek_("kunci bulan", bulanKey_(new Date(2026, 0, 5)) === "01-2026");
  cek_("kode rutin tetap & tidak beda huruf besar/kecil", kodeRutin_("Kos") === kodeRutin_("kos") && kodeRutin_("Kos") !== kodeRutin_("Listrik"));

  var rutin = [
    { nama: "Kos", jenis: "Keluar", nominal: 1500000, tanggal: 1, kategori: "Kos", terakhir: "" },
    { nama: "Listrik", jenis: "Keluar", nominal: 300000, tanggal: 20, kategori: "Listrik", terakhir: "12-2026" },
    { nama: "Gaji", jenis: "Masuk", nominal: 5000000, tanggal: 25, kategori: "Gaji", terakhir: "" }
  ];
  var t = tagihanSampai_(rutin, new Date(2026, 11, 28), 28);
  // Listrik sudah dicatat bulan Desember, tapi tagihan 20 Januari (sebelum gajian 25 Jan) tetap dihitung.
  cek_("tagihan sebelum gajian: kos 1 Jan & listrik 20 Jan", t.length === 2 && t.some(function (x) { return x.nama === "Kos" && x.tgl === 1; }) && t.some(function (x) { return x.nama === "Listrik" && x.tgl === 20; }));
  cek_("tagihan sudah dicatat bulan ini tidak ikut", tagihanSampai_(rutin, new Date(2026, 11, 15), 10).length === 0);
  cek_("pemasukan rutin bukan tagihan", tagihanSampai_(rutin, new Date(2026, 11, 24), 2).length === 0);

  var r = function (tgl, jenis, nominal, kategori) { return { tanggalRaw: tgl, jenis: jenis, nominal: nominal, kategori: kategori, detail: "-", dompet: "BCA" }; };
  var rows = [r("01/11/2026", "masuk", 6000000, "Gaji"), r("01/11/2026", "keluar", 1500000, "Kos"), r("15/11/2026", "keluar", 1500000, "Makan"), r("01/12/2026", "keluar", 100000, "Makan")];
  var f = faktaKeuangan_(rows, [], "", new Date(2026, 11, 28), { hari: 28, tgl: 25 }, rutin);
  cek_("kategori rutin tidak ikut rata-rata harian", f.lajuHarian === Math.round(1600000 / 58));
  cek_("kebutuhan = laju x hari + tagihan rutin", f.kebutuhan === f.lajuHarian * 28 + 1500000 + 300000 && f.tagihanRutin.length === 2);
  cek_("tanpa rutin: tetap jalan", faktaKeuangan_(rows, [], "", new Date(2026, 11, 28), { hari: 28, tgl: 25 }).tagihanRutin.length === 0);
  selesai_();
}

// Batch 13: rekap otomatis (fungsi murni, data di memori).
function tesBatch13() {
  var r = function (tgl, jenis, nominal, kategori, netral) { return { tanggalRaw: tgl, jenis: jenis, nominal: nominal, kategori: kategori, detail: "-", dompet: "Cash", netral: !!netral }; };
  var rows = [
    r("24/11/2026", "keluar", 100000, "Makan"),
    r("01/12/2026", "keluar", 150000, "Makan"), r("02/12/2026", "keluar", 80000, "Kopi"), r("04/12/2026", "masuk", 200000, "Bonus"),
    r("02/12/2026", "keluar", 500000, "Pindah Dompet", true)
  ];
  var senin = new Date(2026, 11, 7, 9);
  var t = teksRekap_(rows, rentang_("minggulalu", senin), "minggu", [], senin);
  cek_("rekap mingguan: masuk & keluar tanpa yang netral", t.indexOf("Masuk: Rp 200.000") !== -1 && t.indexOf("Keluar: Rp 230.000") !== -1);
  cek_("rekap mingguan: dibanding minggu sebelumnya", t.indexOf("Naik Rp 130.000 (+130%)") !== -1);
  cek_("rekap mingguan: kategori terbesar", t.indexOf("Terbesar: Makan Rp 150.000, Kopi Rp 80.000") !== -1);
  cek_("periode kosong -> null", teksRekap_(rows, rentang_("minggulalu", new Date(2026, 9, 5)), "minggu", [], new Date(2026, 9, 5)) === null);
  var b = teksRekap_(rows, rentang_("bulanlalu", new Date(2027, 0, 1)), "bulan", [{ kategori: "Kopi", limit: 50000 }, { kategori: "Makan", limit: 500000 }], new Date(2027, 0, 1));
  cek_("rekap bulanan: status budget ⚠️/✅", b.indexOf("⚠️ Kopi 160%") !== -1 && b.indexOf("✅ Makan 30%") !== -1);
  selesai_();
}

// Batch 14: hutang & piutang (fungsi murni).
function tesBatch14() {
  cek_("jatuh tempo boleh di masa depan", tanggalJatuhTempo_("30/12/2099") === "30/12/2099" && tanggalJatuhTempo_("5-1-2027") === "05/01/2027");
  cek_("jatuh tempo tidak valid -> kosong", tanggalJatuhTempo_("31/02/2027") === "" && tanggalJatuhTempo_("besok") === "");
  cek_("kode pihak tidak beda huruf besar/kecil, beda jenis beda kode", kodePihak_("piutang", "Andi") === kodePihak_("piutang", "andi") && kodePihak_("piutang", "Andi") !== kodePihak_("hutang", "Andi"));

  var ai = rapikanHasilAi_({ tipe: "hutang", hutang: { aksi: "pinjam", jenis: "piutang", pihak: "andi", nominal: "100rb", dompet: "", jatuh_tempo: "20/12/2026" } }, "Budi");
  cek_("AI hutang dirapikan", ai.tipe === "hutang" && ai.pihak === "Andi" && ai.nominal === 100000 && ai.jatuhTempo === "20/12/2026" && ai.aksi === "pinjam");
  cek_("AI hutang tanpa pihak -> tanya", rapikanHasilAi_({ tipe: "hutang", hutang: { aksi: "pinjam", jenis: "piutang", pihak: "", nominal: 1000 } }, "Budi").tipe === "chat");
  cek_("skema AI punya tipe hutang", SKEMA_PESAN_.properties.tipe.enum.indexOf("hutang") !== -1);

  var hutang = [
    { jenis: "hutang", pihak: "Budi", sisa: 200000, status: "aktif", jatuhTempo: "15/12/2026" },
    { jenis: "hutang", pihak: "Eko", sisa: 300000, status: "aktif", jatuhTempo: "05/01/2027" },
    { jenis: "hutang", pihak: "Lunas", sisa: 0, status: "lunas", jatuhTempo: "12/12/2026" },
    { jenis: "piutang", pihak: "Andi", sisa: 50000, status: "aktif", jatuhTempo: "12/12/2026" },
    { jenis: "hutang", pihak: "Tanpa", sisa: 10000, status: "aktif", jatuhTempo: "" }
  ];
  var t = hutangSampai_(hutang, new Date(2026, 11, 10), 15);
  cek_("konsultasi: hanya hutang aktif yang jatuh tempo sebelum gajian", t.length === 1 && t[0].nama === "Hutang ke Budi" && t[0].nominal === 200000);
  cek_("kategori pinjam-meminjam netral & bukan nama 'Hutang'", KATEGORI_PINJAMAN === "Pinjam-Meminjam");
  selesai_();
}

// Perbaikan review: rumus dari user dinetralkan, tanggal gajian tanpa user aman, rutin tanpa "tgl" ditolak.
function tesPerbaikanReview() {
  cek_("rumus =IMAGE diberi awalan '", aman_("=IMAGE(\"http://x\")") === "'=IMAGE(\"http://x\")");
  cek_("+ dan @ juga diberi awalan", aman_("+62") === "'+62" && aman_("@x") === "'@x");
  cek_("teks biasa & '-' tidak diubah", aman_("bensin") === "bensin" && aman_("-") === "-");
  cek_("tglGajian_ tanpa user = kosong", tglGajian_(null) === "" && tglGajian_({}) === "");
  cek_("rutin tanpa 'tgl' ditolak", parseRutin_("kos 1jt bca".split(" ")) === null && parseRutin_("1 500rb bca".split(" ")) === null);
  cek_("perintah prototype bukan perintah", !Object.prototype.hasOwnProperty.call(RUTE_LAPORAN, "constructor") && ("constructor" in Object.prototype));
  selesai_();
}
