// ==========================================
// KALKULASI & PENYUSUNAN LAPORAN LENGKAP (Report.gs)
// ==========================================

var GARIS_ = "──────────────────────────────";

function padRight_(str, len) {
  str = String(str || "");
  while (str.length < len) str += " ";
  return str.substring(0, len);
}

function padLeft_(str, len) {
  str = String(str || "");
  while (str.length < len) str = " " + str;
  return str;
}

// Angka format Indonesia: 1500000 -> "1.500.000"
function rp_(n) {
  return Number(n).toLocaleString('id-ID');
}

function pad2_(n) { return (n < 10 ? "0" : "") + n; }

function parseTanggalDDMMYYYY_(str) {
  var m = String(str).trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (!m) return null;
  return { day: parseInt(m[1], 10), month: parseInt(m[2], 10), year: parseInt(m[3], 10) };
}

function monthYearRange_(str) {
  var p = String(str).split("-");
  var mm = parseInt(p[0], 10), yyyy = parseInt(p[1], 10);
  if (!mm || !yyyy) return null;
  return { mm: mm, yyyy: yyyy };
}

// Transaksi milik pemanggil saja, kecuali laporan global (admin).
function milik_(rows, caller, isGlobal) {
  if (isGlobal) return rows;
  return rows.filter(function (r) { return String(r.chatId) === String(caller.ChatID); });
}

// Total masuk/keluar keseluruhan dan per dompet.
// Pindah dompet ikut mengubah angka per dompet, tetapi tidak masuk total masuk/keluar.
function hitungPerDompet_(rows) {
  var hasil = { masuk: 0, keluar: 0, perDompet: {} };
  rows.forEach(function (r) {
    var d = normalizeDompet_(r.dompet);
    if (!hasil.perDompet[d]) hasil.perDompet[d] = { masuk: 0, keluar: 0 };
    if (r.jenis === "masuk") {
      if (!r.pindah) hasil.masuk += r.nominal;
      hasil.perDompet[d].masuk += r.nominal;
    } else {
      if (!r.pindah) hasil.keluar += r.nominal;
      hasil.perDompet[d].keluar += r.nominal;
    }
  });
  return hasil;
}

// Satu baris transaksi di laporan detail. `tambahan` = teks setelah kategori (mis. nama user di laporan global).
function barisDetail_(r, tambahan) {
  var judulItem = (r.detail && r.detail !== "-") ? r.detail : (r.kategori || "Transaksi");
  if (judulItem.length > 20) judulItem = judulItem.substring(0, 18) + "..";
  var tglShort = r.tanggalRaw ? r.tanggalRaw.substring(0, 5) : "";
  var kodeTx = r.token || r.id; // baris lama mungkin belum punya token

  return (r.pindah ? "🔁" : r.jenis === "masuk" ? "🟢" : "🔴") + " <b>" + esc_(judulItem) + "</b>: Rp " + rp_(r.nominal) + "\n" +
    "   └ 🏷️ <code>" + esc_(kodeTx) + "</code> • <i>" + tglShort + " • " +
    esc_(normalizeDompet_(r.dompet) + " • " + (r.kategori || "Umum") + (tambahan || "")) + "</i>";
}

// Tabel arus per dompet (monospace).
function tabelDompet_(perDompet, labelSisa) {
  var body = "<pre>";
  body += padRight_("DOMPET", 7) + padLeft_("IN / OUT", 11) + padLeft_(labelSisa, 12) + "\n";
  body += GARIS_ + "\n";

  var keys = Object.keys(perDompet).sort();
  keys.forEach(function (d, idx) {
    var inNom = perDompet[d].masuk || 0;
    var outNom = perDompet[d].keluar || 0;
    body += padRight_(d, 7) + padLeft_("+" + rp_(inNom), 11) + padLeft_(rp_(inNom - outNom), 12) + "\n";
    body += padRight_("", 7) + padLeft_("-" + rp_(outNom), 11) + padLeft_("", 12) + "\n";
    if (idx < keys.length - 1) body += "\n";
  });

  return body + GARIS_ + "\n</pre>\n";
}

function routerRingkasanDanDetail_(msgText, caller, isDetail) {
  var parts = msgText.split(" ").filter(Boolean);

  var isGlobal = false;
  var filterIndex = parts.indexOf("semua");
  if (filterIndex !== -1) {
    if (!isAdmin_(caller)) {
      return "❌ Hanya admin yang dapat melihat laporan seluruh pengguna.";
    }
    isGlobal = true;
    parts.splice(filterIndex, 1);
  }
  var arg = (parts[1] || "").toLowerCase();

  // 1. Hari Ini
  if (arg === "hariini" || arg === "harian") {
    var todaySlash = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");
    return generateLaporanByTanggal_(caller, todaySlash, isDetail, isGlobal);
  }

  // 2. Minggu Ini
  if (arg === "mingguini" || arg === "mingguan") {
    return generateLaporanMingguIni_(caller, isDetail, isGlobal);
  }

  // 3. Bulan Ini
  if (arg === "bulanini" || arg === "bulanan") {
    var thisMonth = Utilities.formatDate(new Date(), "GMT+7", "MM-yyyy");
    return generateLaporanByBulan_(caller, thisMonth, isDetail, isGlobal);
  }

  // 4. Tanggal Khusus (DD-MM-YYYY)
  if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(arg)) {
    var p = parseTanggalDDMMYYYY_(arg);
    return generateLaporanByTanggal_(caller, pad2_(p.day) + "/" + pad2_(p.month) + "/" + p.year, isDetail, isGlobal);
  }

  // 5. Bulan Khusus (MM-YYYY)
  if (/^\d{1,2}-\d{4}$/.test(arg)) {
    var pM = monthYearRange_(arg);
    return generateLaporanByBulan_(caller, pad2_(pM.mm) + "-" + pM.yyyy, isDetail, isGlobal);
  }

  // 6. Default: Semua Akumulasi
  return generateLaporanSemua_(caller, isDetail, isGlobal);
}

// Laporan Minggu Ini (Senin s/d Minggu)
function generateLaporanMingguIni_(caller, isDetail, isGlobal) {
  var now = new Date();
  var monday = new Date(now);
  monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
  monday.setHours(0, 0, 0, 0);

  var endOfWeek = new Date(monday);
  endOfWeek.setDate(monday.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  var tglAwalStr = Utilities.formatDate(monday, "GMT+7", "dd/MM/yyyy");
  var tglAkhirStr = Utilities.formatDate(endOfWeek, "GMT+7", "dd/MM/yyyy");

  var txRows = milik_(getDashboardRows_(), caller, isGlobal).filter(function (r) {
    var rowDate = new Date(Number(r.tahun), Number(r.bulan) - 1, Number(r.hari), 12, 0, 0);
    return rowDate >= monday && rowDate <= endOfWeek;
  });

  if (txRows.length === 0) {
    return pilih_("kosong") + "\n<i>Minggu ini: " + tglAwalStr + " s/d " + tglAkhirStr + "</i>";
  }

  return formatOutputLaporan_("MINGGU INI (" + tglAwalStr + " - " + tglAkhirStr + ")", caller, txRows, isDetail, isGlobal);
}

// Laporan Tanggal Tertentu
function generateLaporanByTanggal_(caller, tglSlash, isDetail, isGlobal) {
  var rows = milik_(getDashboardRows_(), caller, isGlobal).filter(function (r) { return r.tanggalRaw === tglSlash; });

  if (rows.length === 0) {
    return pilih_("kosong") + "\n<i>Tanggal " + tglSlash + (isGlobal ? ", semua pengguna" : "") + "</i>";
  }

  return formatOutputLaporan_("HARIAN (" + tglSlash + ")", caller, rows, isDetail, isGlobal);
}

// Laporan Bulan Tertentu + perbandingan dengan bulan sebelumnya
function generateLaporanByBulan_(caller, blnPad, isDetail, isGlobal) {
  var allRows = milik_(getDashboardRows_(), caller, isGlobal);
  var txRows = allRows.filter(function (r) { return r.bulanTahun === blnPad; });
  if (txRows.length === 0) {
    return pilih_("kosong") + "\n<i>Bulan " + blnPad + (isGlobal ? ", semua pengguna" : "") + "</i>";
  }

  var msg = formatOutputLaporan_("BULANAN (" + blnPad + ")", caller, txRows, isDetail, isGlobal);

  var parts = blnPad.split("-");
  var curMM = parseInt(parts[0], 10), curYYYY = parseInt(parts[1], 10);
  var prevBlnPad = curMM === 1 ? "12-" + (curYYYY - 1) : pad2_(curMM - 1) + "-" + curYYYY;

  var prevTxRows = allRows.filter(function (r) { return r.bulanTahun === prevBlnPad; });
  if (prevTxRows.length > 0) {
    var selisih = hitungPerDompet_(txRows).keluar - hitungPerDompet_(prevTxRows).keluar;

    msg += "\n💡 <b>EVALUASI DENGAN BULAN SEBELUMNYA (" + prevBlnPad + "):</b>\n";
    if (selisih > 0) {
      msg += "⚠️ Pengeluaran naik Rp " + rp_(selisih) + ". Lebih hemat lagi yuk! 💸";
    } else if (selisih < 0) {
      msg += "🎉 Lebih hemat Rp " + rp_(Math.abs(selisih)) + ". Mantap, pertahankan! 👍";
    } else {
      msg += "⚖️ Pengeluaran sama persis dengan bulan lalu.";
    }
  }

  return msg;
}

// Laporan Seluruh Transaksi (Akumulasi Total)
function generateLaporanSemua_(caller, isDetail, isGlobal) {
  var rows = milik_(getDashboardRows_(), caller, isGlobal);
  if (rows.length === 0) {
    return "Belum ada catatan sama sekali nih 📭 Yuk mulai catat, misalnya <i>\"makan siang 25rb cash\"</i>.";
  }
  return formatOutputLaporan_("KESELURUHAN (TOTAL SEMUA)", caller, rows, isDetail, isGlobal);
}

// Format laporan: mutasi periode + saldo real-time semua dompet
function formatOutputLaporan_(judulPeriode, caller, rows, isDetail, isGlobal) {
  var periode = hitungPerDompet_(rows);

  // Saldo nyata dihitung dari seluruh transaksi sejak awal, bukan hanya periode ini.
  var saldo = hitungPerDompet_(milik_(getDashboardRows_(), caller, isGlobal));

  var namaDisplay = (caller.Nama && caller.Nama.trim() !== ".") ? caller.Nama : (caller.Username ? "@" + caller.Username : "User");
  var scope = isGlobal ? "🌐 Pengguna: <b>Seluruh Pengguna</b>" : "👤 Akun: <b>" + esc_(namaDisplay) + "</b>";
  var header = (isDetail ? "📝 <b>DETAIL " : "📊 <b>RINGKASAN ") + judulPeriode + "</b>\n" + scope + "\n" + GARIS_ + "\n";

  var body = isDetail
    ? rows.map(function (r) { return barisDetail_(r, isGlobal ? " • " + (r.nama || "User") : ""); }).join("\n\n") + "\n" + GARIS_ + "\n"
    : tabelDompet_(periode.perDompet, "SELISIH");

  var footerPeriode = "📥 <b>Total Masuk  :</b> Rp " + rp_(periode.masuk) + "\n" +
    "📤 <b>Total Keluar :</b> Rp " + rp_(periode.keluar) + "\n" +
    "⚖️ <b>Arus Kas Net :</b> <b>Rp " + rp_(periode.masuk - periode.keluar) + "</b>\n" +
    GARIS_ + "\n";

  var footerSaldo = "💼 <b>SISA SALDO DOMPET SEKARANG:</b>\n<pre>";
  Object.keys(saldo.perDompet).sort().forEach(function (d) {
    var s = saldo.perDompet[d];
    footerSaldo += padRight_(d, 12) + ": Rp " + padLeft_(rp_(s.masuk - s.keluar), 13) + "\n";
  });
  footerSaldo += GARIS_ + "\n";
  footerSaldo += padRight_("TOTAL SALDO", 12) + ": Rp " + padLeft_(rp_(saldo.masuk - saldo.keluar), 13) + "\n";
  footerSaldo += "</pre>";

  // Satu kalimat Meri di atas laporan pribadi (laporan global admin tidak perlu).
  var pembuka = isGlobal ? "" : kalimatLaporan_(periode.masuk, periode.keluar);
  return (pembuka ? pembuka + "\n\n" : "") + header + body + footerPeriode + footerSaldo;
}

// ==========================================
// LAPORAN KHUSUS OTORITAS ATAS (RINGKASAN & DETAIL)
// ==========================================
function handleLaporanKhusus_(msgText, caller, isDetail) {
  if (!isAdmin_(caller)) {
    return "❌ Akses ditolak. Perintah ini hanya untuk Admin atau Superadmin.";
  }

  var parts = msgText.split(" ").filter(Boolean);
  var cmdName = isDetail ? "/detailkhusus" : "/ringkasankhusus";

  if (parts.length < 2) {
    return "Formatnya begini ya:\n" +
      "• <code>" + cmdName + " @username</code>\n" +
      "• <code>" + cmdName + " @username hariini</code>\n" +
      "• <code>" + cmdName + " @username bulanini</code>\n" +
      "• <code>" + cmdName + " @username 06-11-2026</code>";
  }

  var targetUsername = normalizeUsername_(parts[1]);
  var targetUser = getUserByUsername_(targetUsername);

  if (!targetUser) {
    return "⚠️ Pengguna @" + esc_(targetUsername) + " tidak ditemukan di daftar Users.";
  }

  var targetRole = (targetUser.Role || "user").toLowerCase();

  // Hirarki Otoritas: Admin biasa tidak boleh melihat data sesama Admin atau Superadmin
  if (!bolehKelola_(caller, targetUser)) {
    return "❌ Akses ditolak. Admin hanya diperbolehkan melihat transaksi pengguna dengan role 'user'.";
  }

  var userRows = getDashboardRows_().filter(function (r) {
    var matchChatId = targetUser.ChatID && String(r.chatId) === String(targetUser.ChatID);
    var matchUsername = r.username && normalizeUsername_(r.username) === targetUsername;
    return matchChatId || matchUsername;
  });

  if (userRows.length === 0) {
    return "📭 Belum ada riwayat transaksi yang dicatat oleh @" + esc_(targetUsername) + ".";
  }

  // Filter Periode Waktu
  var filterWaktu = (parts[2] || "").toLowerCase();
  var judulPeriode = "KESELURUHAN (TOTAL SEMUA)";

  if (filterWaktu === "hariini") {
    var todaySlash = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");
    userRows = userRows.filter(function (r) { return r.tanggalRaw === todaySlash; });
    judulPeriode = "HARI INI (" + todaySlash + ")";
  } else if (filterWaktu === "bulanini") {
    var thisMonth = Utilities.formatDate(new Date(), "GMT+7", "MM-yyyy");
    userRows = userRows.filter(function (r) { return r.bulanTahun === thisMonth; });
    judulPeriode = "BULAN INI (" + thisMonth + ")";
  } else if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(filterWaktu)) {
    var p = parseTanggalDDMMYYYY_(filterWaktu);
    var tglSlash = pad2_(p.day) + "/" + pad2_(p.month) + "/" + p.year;
    userRows = userRows.filter(function (r) { return r.tanggalRaw === tglSlash; });
    judulPeriode = "TANGGAL (" + tglSlash + ")";
  } else if (/^\d{1,2}-\d{4}$/.test(filterWaktu)) {
    var pM = monthYearRange_(filterWaktu);
    var blnPad = pad2_(pM.mm) + "-" + pM.yyyy;
    userRows = userRows.filter(function (r) { return r.bulanTahun === blnPad; });
    judulPeriode = "BULAN (" + blnPad + ")";
  }

  if (userRows.length === 0) {
    return "📭 Tidak ada data transaksi @" + esc_(targetUsername) + " pada periode " + judulPeriode + ".";
  }

  var total = hitungPerDompet_(userRows);
  var targetNameDisplay = targetUser.Nama ? targetUser.Nama + " (@" + targetUsername + ")" : "@" + targetUsername;
  var header = (isDetail ? "🔍 <b>DETAIL KHUSUS: " : "📊 <b>RINGKASAN KHUSUS: ") + esc_(targetNameDisplay) + "</b>\n" +
    "🛡️ Role: <b>" + targetRole + "</b> | Periode: " + judulPeriode + "\n" +
    "--------------------------------\n";

  var body = isDetail
    ? userRows.map(function (r) { return barisDetail_(r, ""); }).join("\n\n") + "\n" + GARIS_ + "\n" +
      "💡 <i>Salin token di atas lalu ketik:</i>\n" +
      "• <code>/hapus &lt;Token&gt;</code> untuk menghapus\n" +
      "• <code>/edit &lt;Token&gt; ...</code> untuk mengubah\n" + GARIS_ + "\n"
    : tabelDompet_(total.perDompet, "SISA");

  var footer = "📥 <b>Total Masuk  :</b> Rp " + rp_(total.masuk) + "\n" +
    "📤 <b>Total Keluar :</b> Rp " + rp_(total.keluar) + "\n" +
    "💰 <b>Sisa Bersih  :</b> <b>Rp " + rp_(total.masuk - total.keluar) + "</b>";

  return header + body + footer;
}
