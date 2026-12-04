// ==========================================
// SPREADSHEET READ / WRITE & USER STORE
// ==========================================

// Spreadsheet dibuka sekali per request.
var SS_CACHE_ = null;
function getSpreadsheet_() {
  if (!SS_CACHE_) SS_CACHE_ = SpreadsheetApp.openByUrl(SS_URL);
  return SS_CACHE_;
}

function isAdmin_(user) {
  var role = String((user && user.Role) || "").toLowerCase();
  return role === "admin" || role === "superadmin";
}

// Admin hanya boleh mengelola user ber-role "user"; superadmin boleh semua.
function bolehKelola_(pemanggil, target) {
  if (pemanggil.Role === "superadmin") return true;
  return pemanggil.Role === "admin" && String(target.Role || "user").trim().toLowerCase() === "user";
}

function getDashboardSheet_() {
  var ss = getSpreadsheet_();
  return ss.getSheetByName(SHEET_TRANSAKSI) || ss.getSheetByName("Dashboard");
}

function getUsersSheet_() {
  return getSpreadsheet_().getSheetByName(SHEET_USERS);
}

function ensureSheets_() {
  var ss = getSpreadsheet_();
  if (!ss.getSheetByName(SHEET_TRANSAKSI) && !ss.getSheetByName("Dashboard")) {
    ss.insertSheet(SHEET_TRANSAKSI).appendRow(["ID", "Token", "Tanggal", "Jenis", "Dompet", "Uang", "Kategori", "Detail", "ChatID", "Username", "Nama"]);
  }
  if (!ss.getSheetByName(SHEET_USERS)) {
    ss.insertSheet(SHEET_USERS).appendRow(["Username", "ChatID", "Nama", "Role", "TanggalDitambahkan"]);
  }
  if (!ss.getSheetByName(SHEET_BUDGET)) {
    ss.insertSheet(SHEET_BUDGET).appendRow(["ChatID", "Kategori", "Limit", "Periode"]);
  }
  if (!ss.getSheetByName(SHEET_HUTANG)) {
    ss.insertSheet(SHEET_HUTANG).appendRow(["ChatID", "ID", "Jenis", "Pihak", "Nominal", "Sisa", "Dompet", "Tanggal", "JatuhTempo", "Status", "Catatan"]);
  }
  if (!ss.getSheetByName(SHEET_RUTIN)) {
    ss.insertSheet(SHEET_RUTIN).appendRow(["ChatID", "Nama", "Jenis", "Nominal", "Dompet", "Kategori", "Tanggal", "Mode", "TerakhirDicatat"]);
  }
}

// ==========================================
// BUDGET PER KATEGORI (sheet "Budget")
// ==========================================

// Budget milik user: [{ row (1-indexed), kategori, limit }]. Periode saat ini selalu bulanan.
function bacaBudget_(chatId) {
  var sheet = getSpreadsheet_().getSheetByName(SHEET_BUDGET);
  if (!sheet) return [];
  return sheet.getDataRange().getValues().map(function (r, i) {
    // "'" di depan = penanda teks Sheets (dipakai saat menulis Chat ID); abaikan jika ikut terbaca.
    return { row: i + 1, chatId: String(r[0]).replace(/^'/, "").trim(), kategori: String(r[1] || "").trim(), limit: Number(r[2]) || 0 };
  }).filter(function (b, i) { return i > 0 && b.chatId === String(chatId) && b.kategori && b.limit > 0; });
}

// Tambah atau perbarui budget kategori (nama kategori tidak membedakan huruf besar/kecil).
function simpanBudget_(chatId, kategori, limit) {
  var sheet = getSpreadsheet_().getSheetByName(SHEET_BUDGET);
  var ada = bacaBudget_(chatId).filter(function (b) { return b.kategori.toLowerCase() === kategori.toLowerCase(); })[0];
  if (ada) sheet.getRange(ada.row, 2, 1, 2).setValues([[aman_(kategori), limit]]);
  else sheet.appendRow(["'" + chatId, aman_(kategori), limit, "bulanan"]);
}

// Hasil: true jika ada yang dihapus.
function hapusBudget_(chatId, kategori) {
  var ada = bacaBudget_(chatId).filter(function (b) { return b.kategori.toLowerCase() === kategori.toLowerCase(); })[0];
  if (ada) getSpreadsheet_().getSheetByName(SHEET_BUDGET).deleteRow(ada.row);
  return !!ada;
}

// Kategori untuk perpindahan uang antar dompet sendiri (transfer, tarik/setor tunai, top up).
// Baris berkategori ini mengubah saldo per dompet, tetapi tidak dihitung sebagai pemasukan/pengeluaran.
var KATEGORI_PINDAH = "Pindah Dompet";

// Kategori untuk menyamakan saldo tercatat dengan saldo nyata (/saldo bca 2,5jt). Juga netral: bukan pemasukan/pengeluaran.
var KATEGORI_PENYESUAIAN = "Penyesuaian Saldo";

// Kategori untuk pinjam-meminjam dengan orang lain (Batch 14). Juga netral. Sengaja bukan "Hutang"/"Piutang"
// supaya kategori pengeluaran lama bernama "Hutang" tidak ikut berubah jadi netral.
var KATEGORI_PINJAMAN = "Pinjam-Meminjam";

// Nama dompet umum, dipakai untuk membedakan "transfer ke BCA" (pindah dompet) dari "transfer ke ibu" (pengeluaran).
var DOMPET_UMUM = ["Cash", "BCA", "BRI", "BNI", "BSI", "CIMB", "Mandiri", "Permata", "BTN", "Jago", "Blu", "Seabank",
  "Jenius", "Livin", "Gopay", "Ovo", "Dana", "Shopeepay", "Linkaja", "Flip"];

// Menyeragamkan penulisan dompet (CASH, cash, Cash -> Cash; bri -> BRI, dll.)
function normalizeDompet_(str) {
  var s = String(str || "Cash").trim();
  if (!s) return "Cash";
  var lower = s.toLowerCase();
  if (lower === "bri" || lower === "bca" || lower === "bni" || lower === "bsi" || lower === "cimb") {
    return lower.toUpperCase();
  }
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

// Teks dari user yang ditulis ke sheet: diberi "'" supaya tidak dibaca sebagai rumus (=IMAGE, =HYPERLINK, dst).
function aman_(teks) {
  var s = String(teks == null ? "" : teks);
  return /^[=+\-@]/.test(s) && s !== "-" ? "'" + s : s;
}

// Data transaksi dibaca sekali per request. Setiap fungsi yang menulis ke sheet Transaksi wajib memanggil resetBaris_().
var BARIS_CACHE_ = null;
function getDashboardRows_() {
  if (!BARIS_CACHE_) BARIS_CACHE_ = bacaBarisTransaksi_();
  return BARIS_CACHE_;
}

function resetBaris_() {
  BARIS_CACHE_ = null;
}

function bacaBarisTransaksi_() {
  var sheet = getDashboardSheet_();
  if (!sheet) return [];
  var raw = sheet.getDataRange().getValues();
  var out = [];
  var startRow = HEADER_ROWS.Transaksi || 2;

  for (var i = startRow; i < raw.length; i++) {
    var row = raw[i];
    var valTgl = row[2]; // Kolom C: Tanggal
    var tanggalRaw = "";

    if (valTgl instanceof Date) {
      tanggalRaw = Utilities.formatDate(valTgl, "GMT+7", "dd/MM/yyyy");
    } else if (valTgl) {
      tanggalRaw = String(valTgl).trim();
    }

    if (!tanggalRaw || tanggalRaw.indexOf("/") === -1) continue;

    var dp = tanggalRaw.split("/");
    if (dp.length !== 3) continue;

    var dd = parseInt(dp[0], 10);
    var mm = parseInt(dp[1], 10);
    var yyyy = parseInt(dp[2], 10);
    if (isNaN(dd) || isNaN(mm) || isNaN(yyyy)) continue;

    var jenisRaw = String(row[3] || "").toLowerCase().trim(); // Kolom D: Jenis
    var nominal = (typeof row[5] === 'number')                // Kolom F: Uang
      ? row[5]
      : Number(String(row[5] || "").replace(/[^0-9]/g, '')) || 0;

    out.push({
      id: String(row[0] || ""),             // Kolom A: ID
      token: String(row[1] || ""),          // Kolom B: Token
      tanggalRaw: pad2_(dd) + "/" + pad2_(mm) + "/" + yyyy,
      hari: pad2_(dd),
      bulan: pad2_(mm),
      tahun: String(yyyy),
      bulanTahun: pad2_(mm) + "-" + yyyy,
      jenis: jenisRaw.indexOf("masuk") !== -1 ? "masuk" : "keluar",
      dompet: normalizeDompet_(row[4]),     // Kolom E: Dompet
      nominal: nominal,
      kategori: String(row[6] || "-"),     // Kolom G: Kategori
      pindah: String(row[6] || "").trim().toLowerCase() === KATEGORI_PINDAH.toLowerCase(),
      // netral = mengubah saldo dompet, tapi tidak dihitung pemasukan/pengeluaran (pindah dompet & penyesuaian saldo)
      netral: [KATEGORI_PINDAH, KATEGORI_PENYESUAIAN, KATEGORI_PINJAMAN].map(function (k) { return k.toLowerCase(); })
        .indexOf(String(row[6] || "").trim().toLowerCase()) !== -1,
      detail: String(row[7] || "-"),       // Kolom H: Detail
      chatId: String(row[8] || "").trim(), // Kolom I: ChatID
      username: String(row[9] || "").trim(), // Kolom J: Username
      nama: String(row[10] || "").trim()    // Kolom K: Nama
    });
  }
  return out;
}

function generateCustomId_(tanggalSlash, jenis, dompet) {
  var dp = tanggalSlash.split("/");
  var codeJ = (jenis.toLowerCase() === "masuk") ? "MS" : "KL";
  var codeD = dompet.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().substring(0, 2) || "XX";
  var suffix = codeJ + codeD + dp[0] + dp[1] + dp[2].substring(2);
  var rows = getDashboardRows_();
  // Pakai nomor terbesar + 1, bukan jumlah baris: setelah ada yang dihapus, jumlah bisa menghasilkan ID kembar.
  var max = 0;
  rows.forEach(function (r) {
    if (r.id.indexOf(suffix) !== -1) max = Math.max(max, parseInt(r.id, 10) || 0);
  });
  return (max + 1) + suffix;
}

// Generator Token 5 Karakter Acak (Huruf Besar & Angka)
function generateTokenTransaksi_() {
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var token = "";
  for (var i = 0; i < 5; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

// `token` opsional: baris-baris pindah dompet memakai token yang sama supaya terhapus bersama.
function simpanBaris_(tanggal, jenis, dompet, uang, kategori, detail, chatId, username, nama, token) {
  var sheet = getDashboardSheet_();
  var rows = sheet.getDataRange().getValues();

  jenis = (jenis.toLowerCase() === "masuk" || jenis.toLowerCase() === "in") ? "Masuk" : "Keluar";
  dompet = normalizeDompet_(dompet);
  var uangNum = parseInt(String(uang).replace(/[^0-9]/g, ""), 10) || 0;
  var userRef = username ? String(username).replace(/^@+/, "").trim() : (nama || "User");
  var tglStr = String(tanggal);

  var sysId = generateCustomId_(tglStr, jenis, dompet);
  var tokenTx = token || generateTokenTransaksi_();

  // Urutan kolom: 
  // [0] ID, [1] Token, [2] Tanggal, [3] Jenis, [4] Dompet, [5] Uang, 
  // [6] Kategori, [7] Detail, [8] ChatID, [9] Username, [10] Nama
  var newRowData = [
    sysId,
    tokenTx,
    tglStr,
    jenis,
    aman_(dompet),
    uangNum,
    aman_(kategori || "Umum"),
    aman_(detail || "-"),
    String(chatId),
    userRef,
    aman_(nama || "-")
  ];

  // Cari baris kosong di tengah sebelum appendRow
  var targetRow = -1;
  var startRow = HEADER_ROWS.Transaksi || 2;
  for (var i = startRow; i < rows.length; i++) {
    if (!rows[i][0] || String(rows[i][0]).trim() === "") {
      targetRow = i + 1;
      break;
    }
  }

  if (targetRow !== -1) {
    sheet.getRange(targetRow, 1, 1, newRowData.length).setValues([newRowData]);
  } else {
    sheet.appendRow(newRowData);
    targetRow = sheet.getLastRow();
  }

  // Format rupiah di Kolom F (kolom ke-6)
  sheet.getRange(targetRow, 6).setNumberFormat('"Rp"#,##0');
  resetBaris_();

  // Kembalikan ID sistem dan Token
  return { id: sysId, token: tokenTx };
}

function resolveUser_(chatId, username, nama) {
  var sheet = getUsersSheet_();
  if (!sheet) return null;
  var rows = sheet.getDataRange().getValues();
  var normUser = normalizeUsername_(username);

  for (var i = HEADER_ROWS.Users; i < rows.length; i++) {
    var uRow = normalizeUsername_(rows[i][0]);
    var cRow = String(rows[i][1] || "").trim();

    // Cocokkan ChatID terlebih dahulu
    if (cRow && cRow === String(chatId)) {
      return {
        rowIndex: i + 1,
        Username: rows[i][0],
        ChatID: String(chatId),
        Nama: rows[i][2] || nama,
        Role: (rows[i][3] || "user").toLowerCase(),
        TglGajian: rows[i][5] || "", // Kolom F (opsional), diatur lewat /gajian
        Cerewet: rows[i][6] || "",   // Kolom G (opsional), diatur lewat /cerewet
        Pengingat: rows[i][7] || "", // Kolom H (opsional), diatur lewat /pengingat
        Rekap: rows[i][8] || ""      // Kolom I (opsional), diatur lewat /rekap
      };
    }
  }
  return null;
}

// Pindahkan semua data dari ChatID lama ke ChatID baru: baris Users, transaksi (kolom I), budget (kolom A),
// pengingat konsultasi & penanda komentar (Script Properties).
// pemanggil: user admin (pindah oleh admin) atau null (klaim kode oleh pemilik). usernameBaru: username akun baru jika diketahui.
// Hasil: { transaksi, budget } atau string pesan penolakan.
function pindahkanDataAkun_(lama, baru, pemanggil, usernameBaru) {
  lama = String(lama).trim();
  baru = String(baru).trim();
  if (!/^-?\d+$/.test(lama) || !/^-?\d+$/.test(baru) || lama === baru) return "Chat ID lama dan baru harus angka dan berbeda.";

  var usersSheet = getUsersSheet_();
  var users = usersSheet.getDataRange().getValues();
  var barisLama = -1, barisBaru = -1;
  for (var i = HEADER_ROWS.Users; i < users.length; i++) {
    var id = String(users[i][1]).replace(/^'/, "").trim();
    if (id === lama) barisLama = i;
    if (id === baru) barisBaru = i;
  }
  if (barisLama === -1) return "Akun lama <code>" + esc_(lama) + "</code> tidak terdaftar.";
  if (pemanggil && !bolehKelola_(pemanggil, { Role: users[barisLama][3] })) return "❌ Admin hanya bisa memindahkan akun dengan role 'user'.";

  var trxSheet = getDashboardSheet_();
  var trx = trxSheet.getDataRange().getValues();
  var punyaTransaksi = function (chatId) {
    for (var t = HEADER_ROWS.Transaksi; t < trx.length; t++) if (String(trx[t][8]).trim() === chatId) return true;
    return false;
  };
  // Menggabungkan dua akun yang sama-sama berisi di luar cakupan.
  if (barisBaru !== -1 && punyaTransaksi(baru)) return "Akun baru sudah punya catatan sendiri, jadi tidak bisa menerima data akun lama. Hubungi admin ya 🙏";

  // Transaksi: kolom I, ditulis sekaligus satu kolom.
  var nTransaksi = 0;
  if (trx.length > HEADER_ROWS.Transaksi) {
    var kolomI = trx.slice(HEADER_ROWS.Transaksi).map(function (r) {
      if (String(r[8]).trim() !== lama) return [r[8]];
      nTransaksi++;
      return [baru];
    });
    if (nTransaksi) trxSheet.getRange(HEADER_ROWS.Transaksi + 1, 9, kolomI.length, 1).setValues(kolomI);
  }

  // Budget: kolom A.
  var nBudget = 0;
  var budgetSheet = getSpreadsheet_().getSheetByName(SHEET_BUDGET);
  if (budgetSheet) {
    var bud = budgetSheet.getDataRange().getValues();
    if (bud.length > 1) {
      var kolomA = bud.slice(1).map(function (r) {
        if (String(r[0]).replace(/^'/, "").trim() !== lama) return [r[0]];
        nBudget++;
        return ["'" + baru];
      });
      if (nBudget) budgetSheet.getRange(2, 1, kolomA.length, 1).setValues(kolomA);
    }
  }

  // Script Properties milik user.
  var props = PropertiesService.getScriptProperties();
  ["ingat_", "komentar_"].forEach(function (awalan) {
    var v = props.getProperty(awalan + lama);
    if (v) props.setProperty(awalan + baru, v);
    props.deleteProperty(awalan + lama);
  });
  props.deleteProperty("daftar_" + baru);

  // Users: baris lama dipakai akun baru (role, nama, gajian, cerewet tetap); baris akun baru yang kosong dihapus.
  usersSheet.getRange(barisLama + 1, 2).setValue("'" + baru);
  if (usernameBaru) usersSheet.getRange(barisLama + 1, 1).setValue(String(usernameBaru).replace(/^@+/, ""));
  if (barisBaru !== -1) usersSheet.deleteRow(barisBaru + 1);

  resetBaris_();
  return { transaksi: nTransaksi, budget: nBudget };
}

function addUserRow_(username, chatId, nama, role) {
  getUsersSheet_().appendRow([username || "", chatId ? String(chatId) : "", nama || "", role, new Date()]);
}

function countUsers_() {
  return Math.max(0, getUsersSheet_().getLastRow() - HEADER_ROWS.Users);
}

function normalizeUsername_(u) {
  return String(u || "").trim().replace(/^@/, "").toLowerCase();
}

function isBootstrapSuperAdmin_(chatId) {
  return BOOTSTRAP_SUPERADMIN_IDS.indexOf(String(chatId)) !== -1;
}

function handleHapusUser_(msgText, caller) {
  if (!isAdmin_(caller)) return "❌ Khusus admin/superadmin.";
  var p = msgText.split(" ").filter(Boolean);
  if (p.length < 2) return "⚠️ Format: <code>/hapususer @username</code>";
  var sheet = getUsersSheet_();
  var rows = sheet.getDataRange().getValues();
  var uTarget = normalizeUsername_(p[1]);
  for (var i = HEADER_ROWS.Users; i < rows.length; i++) {
    if (normalizeUsername_(rows[i][0]) === uTarget) {
      if (!bolehKelola_(caller, { Role: rows[i][3] })) return "❌ Admin hanya bisa menghapus pengguna dengan role 'user'.";
      sheet.deleteRow(i + 1);
      return "✅ @" + uTarget + " telah dihapus.";
    }
  }
  return "⚠️ User @" + uTarget + " tidak ditemukan.";
}

function handleListUsers_(caller) {
  if (!isAdmin_(caller)) {
    return "❌ Akses ditolak. Hanya Admin atau Superadmin yang dapat melihat daftar pengguna.";
  }

  var sheet = getUsersSheet_();
  if (!sheet) return "❌ Sheet 'Users' tidak ditemukan.";

  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return "📭 Belum ada pengguna yang terdaftar.";

  var keyboardUsers = [];

  for (var i = 1; i < data.length; i++) {
    var rawUser = String(data[i][0] || "").replace(/^@+/, "").trim();
    var cId = String(data[i][1] || "").trim();
    var dName = String(data[i][2] || "").trim();
    var role = String(data[i][3] || "user").trim();

    if (!cId && !rawUser) continue;

    // Normalisasi tampilan label tombol
    var labelNama = dName && dName !== "." ? dName : (rawUser ? "@" + rawUser : "ID: " + cId);
    var badgeRole = role === "superadmin" ? "👑" : (role === "admin" ? "🛡️" : "👤");

    keyboardUsers.push([
      {
        text: badgeRole + " " + labelNama + " (" + role + ")",
        callback_data: "mg_usr_" + cId
      }
    ]);
  }

  keyboardUsers.push([{ text: "🔙 Tutup Menu", callback_data: "cancel_appr" }]);

  return {
    pesan: "👥 <b>PANEL MANAJEMEN PENGGUNA</b>\n\nKlik nama pengguna di bawah untuk mengedit role atau menghapus akun:",
    keyboard: keyboardUsers
  };
}

function getUserByUsername_(username) {
  var norm = normalizeUsername_(username);
  if (!norm) return null;
  var sheet = getUsersSheet_();
  var rows = sheet.getDataRange().getValues();
  for (var i = HEADER_ROWS.Users; i < rows.length; i++) {
    if (normalizeUsername_(rows[i][0]) === norm) {
      return {
        rowIndex: i + 1,
        Username: rows[i][0],
        ChatID: String(rows[i][1] || "").trim(),
        Nama: rows[i][2] || "",
        Role: String(rows[i][3] || "user").toLowerCase()
      };
    }
  }
  return null;
}

// ==========================================
// HITUNG DATA KEUANGAN FLEKSIBEL UNTUK AI
// Periode: "kemarin", "minggulalu", "bulanlalu"
// ==========================================

function getRekapPeriodeEvaluasi_(chatId, periode) {
  var rentang = rentang_(periode, new Date());
  var h = hitungPeriode_(getDashboardRows_().filter(function (r) { return String(r.chatId) === String(chatId); }), "", rentang);
  var totalMasuk = h.masuk;
  var totalKeluar = h.keluar;
  var kategoriKeluar = {};
  h.list.forEach(function (r) {
    if (r.jenis !== "keluar") return;
    var kat = r.kategori || "Lain-lain";
    kategoriKeluar[kat] = (kategoriKeluar[kat] || 0) + r.nominal;
  });

  var labelPeriode = rentang.label;
  var katSorted = Object.keys(kategoriKeluar).map(function (k) {
    return { nama: k, total: kategoriKeluar[k] };
  }).sort(function (a, b) {
    return b.total - a.total;
  });

  return {
    label: labelPeriode,
    pemasukan: totalMasuk,
    pengeluaran: totalKeluar,
    selisih: totalMasuk - totalKeluar,
    topKategori: katSorted.slice(0, 3)
  };
}