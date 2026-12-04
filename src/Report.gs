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
// Pindah dompet & penyesuaian saldo (netral) ikut mengubah angka per dompet, tetapi tidak masuk total masuk/keluar.
function hitungPerDompet_(rows) {
  var hasil = { masuk: 0, keluar: 0, perDompet: {} };
  rows.forEach(function (r) {
    var d = normalizeDompet_(r.dompet);
    if (!hasil.perDompet[d]) hasil.perDompet[d] = { masuk: 0, keluar: 0 };
    if (r.jenis === "masuk") {
      if (!r.netral) hasil.masuk += r.nominal;
      hasil.perDompet[d].masuk += r.nominal;
    } else {
      if (!r.netral) hasil.keluar += r.nominal;
      hasil.perDompet[d].keluar += r.nominal;
    }
  });
  return hasil;
}

// Jumlah saldo semua dompet. Dihitung dari angka per dompet karena total masuk/keluar tidak memuat baris netral.
function totalSaldo_(perDompet) {
  return Object.keys(perDompet).reduce(function (a, d) { return a + perDompet[d].masuk - perDompet[d].keluar; }, 0);
}

// Satu baris transaksi di laporan detail. `tambahan` = teks setelah kategori (mis. nama user di laporan global).
function barisDetail_(r, tambahan) {
  var judulItem = (r.detail && r.detail !== "-") ? r.detail : (r.kategori || "Transaksi");
  if (judulItem.length > 20) judulItem = judulItem.substring(0, 18) + "..";
  var tglShort = r.tanggalRaw ? r.tanggalRaw.substring(0, 5) : "";
  var kodeTx = r.token || r.id; // baris lama mungkin belum punya token

  return (r.pindah ? "🔁" : r.kategori === KATEGORI_PINJAMAN ? "🤝" : r.netral ? "⚖️" : r.jenis === "masuk" ? "🟢" : "🔴") + " <b>" + esc_(judulItem) + "</b>: Rp " + rp_(r.nominal) + "\n" +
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
  var parts = msgText.toLowerCase().split(" ").filter(Boolean); // "/ringkasan Semua" juga dikenali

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
  footerSaldo += padRight_("TOTAL SALDO", 12) + ": Rp " + padLeft_(rp_(totalSaldo_(saldo.perDompet)), 13) + "\n";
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

// ==========================================
// RENTANG PERIODE (dipakai evaluasi, cari, dan nanti budget)
// ==========================================

// Rentang tanggal (awal & akhir, jam 00:00) + label. `satuan` (hari/minggu/bulan) dipakai untuk mencari periode sebelumnya.
// periode: hariini, kemarin, mingguini, minggulalu, bulanini, bulanlalu, DD-MM-YYYY, MM-YYYY. Tidak dikenal -> null.
function rentang_(periode, now) {
  var p = String(periode || "").toLowerCase();
  var y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  var keSenin = (now.getDay() + 6) % 7; // jarak hari ini ke Senin (Minggu = 6)
  var fmt = function (t) { return Utilities.formatDate(t, "GMT+7", "dd/MM/yyyy"); };
  var hari = function (t, label) { return { awal: t, akhir: t, satuan: "hari", label: label + " (" + fmt(t) + ")" }; };
  var minggu = function (awal, akhir, label) { return { awal: awal, akhir: akhir, satuan: "minggu", label: label + " (" + fmt(awal) + " s/d " + fmt(akhir) + ")" }; };
  var bulan = function (th, bl, label) {
    var awal = new Date(th, bl, 1);
    return { awal: awal, akhir: new Date(th, bl + 1, 0), satuan: "bulan", label: label + " (" + pad2_(awal.getMonth() + 1) + "-" + awal.getFullYear() + ")" };
  };

  if (p === "hariini") return hari(new Date(y, m, d), "Hari ini");
  if (p === "kemarin") return hari(new Date(y, m, d - 1), "Kemarin");
  if (p === "mingguini") return minggu(new Date(y, m, d - keSenin), new Date(y, m, d), "Minggu ini");
  if (p === "minggulalu") return minggu(new Date(y, m, d - keSenin - 7), new Date(y, m, d - keSenin - 1), "Minggu Lalu");
  if (p === "bulanini") {
    return { awal: new Date(y, m, 1), akhir: new Date(y, m, d), satuan: "bulan", label: "Bulan ini (" + pad2_(m + 1) + "-" + y + ", s/d tgl " + d + ")" };
  }
  if (p === "bulanlalu") return bulan(y, m - 1, "Bulan Lalu");

  var t = parseTanggalDDMMYYYY_(p);
  if (t) {
    var tgl = new Date(t.year, t.month - 1, t.day);
    return tgl.getDate() === t.day && tgl.getMonth() === t.month - 1 ? hari(tgl, "Tanggal") : null;
  }
  var b = /^\d{1,2}-\d{4}$/.test(p) ? monthYearRange_(p) : null;
  return b && b.mm >= 1 && b.mm <= 12 ? bulan(b.yyyy, b.mm - 1, "Bulan") : null;
}

// Periode sebelumnya dengan panjang yang sama:
// hari -> hari sebelumnya; minggu -> mundur 7 hari; bulan -> bulan sebelumnya s/d tanggal yang sama
// (jadi "bulan ini s/d tgl 10" dibanding "bulan lalu tgl 1-10", bukan sebulan penuh).
function periodeSebelumnya_(r) {
  var a = r.awal, z = r.akhir;
  if (r.satuan === "hari") {
    var k = new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1);
    return { awal: k, akhir: k, satuan: "hari", label: "hari sebelumnya" };
  }
  if (r.satuan === "minggu") {
    return {
      awal: new Date(a.getFullYear(), a.getMonth(), a.getDate() - 7),
      akhir: new Date(z.getFullYear(), z.getMonth(), z.getDate() - 7),
      satuan: "minggu", label: "minggu sebelumnya"
    };
  }
  var hariTerakhirBulanLalu = new Date(a.getFullYear(), a.getMonth(), 0).getDate();
  var penuh = z.getDate() === new Date(z.getFullYear(), z.getMonth() + 1, 0).getDate();
  return {
    awal: new Date(a.getFullYear(), a.getMonth() - 1, 1),
    akhir: new Date(a.getFullYear(), a.getMonth() - 1, Math.min(z.getDate(), hariTerakhirBulanLalu)),
    satuan: "bulan", label: penuh ? "bulan sebelumnya" : "tanggal yang sama bulan lalu"
  };
}

function tanggalBaris_(r) {
  var p = r.tanggalRaw.split("/");
  return new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
}

// Transaksi (tanpa pindah dompet & penyesuaian saldo) dalam rentang r yang kategori/detailnya mengandung `kata` (kosong = semua).
// Hasil: { list, masuk, keluar, total } ; total = keluar jika ada, selain itu masuk.
function hitungPeriode_(rows, kata, r) {
  var k = String(kata || "").toLowerCase();
  var hasil = { list: [], masuk: 0, keluar: 0 };
  rows.forEach(function (x) {
    if (x.netral) return;
    var t = tanggalBaris_(x);
    if (t < r.awal || t > r.akhir) return;
    if (k && (x.kategori + " " + x.detail).toLowerCase().indexOf(k) === -1) return;
    hasil.list.push(x);
    if (x.jenis === "masuk") hasil.masuk += x.nominal;
    else hasil.keluar += x.nominal;
  });
  hasil.total = hasil.keluar || hasil.masuk;
  return hasil;
}

// "📈 Naik Rp 25.000 (+62%)" / "📉 Turun ..." / "⚖️ Sama persis"
function komentarSelisih_(kini, lalu, jenis) {
  var s = kini - lalu;
  if (!s) return "⚖️ Sama persis";
  var persen = lalu ? " (" + (s > 0 ? "+" : "-") + Math.round(Math.abs(s) / lalu * 100) + "%)" : "";
  var emoji = jenis === "keluar" ? (s > 0 ? " 😅" : " 👍") : "";
  return (s > 0 ? "📈 Naik Rp " : "📉 Turun Rp ") + rp_(Math.abs(s)) + persen + emoji;
}

// ==========================================
// CARI TRANSAKSI
// ==========================================

var TOMBOL_CARI_ = [["Minggu ini", "mingguini"], ["Bulan ini", "bulanini"], ["Bulan lalu", "bulanlalu"]];

function teksCari_(kata, r, h, sblm) {
  var teks = "🔍 \"" + esc_(kata) + "\" • " + r.label + "\n" + GARIS_ + "\n";
  if (!h.list.length) teks += "Belum ada transaksi \"" + esc_(kata) + "\" di periode ini.\n";
  h.list.slice(0, 15).forEach(function (x) {
    var judul = x.detail && x.detail !== "-" ? x.detail : x.kategori;
    teks += (x.jenis === "masuk" ? "🟢 " : "🔴 ") + esc_(judul) + " — Rp " + rp_(x.nominal) + " • " + esc_(x.dompet) + " • " + x.tanggalRaw.substring(0, 5) + "\n";
  });
  if (h.list.length > 15) teks += "… dan " + (h.list.length - 15) + " transaksi lainnya\n";

  var jenis = h.keluar || sblm.keluar ? "keluar" : "masuk";
  teks += GARIS_ + "\n" +
    "Total " + (jenis === "keluar" ? "pengeluaran" : "pemasukan") + ": <b>Rp " + rp_(h[jenis]) + "</b> (" + h.list.length + " transaksi)\n" +
    (jenis === "keluar" && h.masuk ? "Ada juga pemasukan Rp " + rp_(h.masuk) + "\n" : "") +
    "Dibanding " + sblm.label + ": Rp " + rp_(sblm[jenis]) + "\n" +
    komentarSelisih_(h[jenis], sblm[jenis], jenis);
  return teks;
}

// Cari transaksi milik user + pembanding periode sebelumnya. sid: ID pencarian yang sudah ada (saat ganti periode lewat tombol).
function cariTransaksi_(ctx, kata, periode, sid) {
  periode = String(periode || "bulanini").toLowerCase();
  var r = rentang_(periode, new Date());
  if (!r) return sendMessage(ctx.chatId, "Periodenya belum aku kenal. Pakai: hariini, kemarin, mingguini, minggulalu, bulanini, bulanlalu, 01-12-2026, atau 12-2026 ya.");

  var rows = milik_(getDashboardRows_(), ctx.user, false);
  var sebelum = periodeSebelumnya_(r);
  var h = hitungPeriode_(rows, kata, r);
  var sblm = hitungPeriode_(rows, kata, sebelum);
  sblm.label = sebelum.label;

  // Kata kunci disimpan di cache supaya tombol ganti periode cukup membawa ID pendek.
  sid = sid || generateTokenTransaksi_();
  simpanSementara_("cari_" + sid, kata);
  var tombol = TOMBOL_CARI_.filter(function (t) { return t[1] !== periode; })
    .map(function (t) { return { text: t[0], callback_data: "cari_" + sid + "_" + t[1] }; });

  catatRiwayat_(ctx.chatId, "Meri", "menampilkan pencarian \"" + kata + "\" " + r.label + ": total Rp " + rp_(h.total));
  tampilkan_(ctx, teksCari_(kata, r, h, sblm), [tombol]);
}

// "/cari makan siang kemarin" -> kata "makan siang", periode "kemarin". Tanpa periode = bulan ini.
function perintahCari_(ctx, msgText) {
  var kata = msgText.trim().split(/\s+/).slice(1);
  var periode = "bulanini";
  if (kata.length > 1 && rentang_(kata[kata.length - 1], new Date())) periode = kata.pop().toLowerCase();
  if (!kata.length) {
    return sendMessage(ctx.chatId, "Mau cari apa? Contoh:\n<code>/cari makan kemarin</code>\n<code>/cari kopi mingguini</code>\n<code>/cari bensin 11-2026</code>\n\nAtau tanya aja: <i>\"bulan ini habis jajan berapa?\"</i>");
  }
  cariTransaksi_(ctx, kata.join(" "), periode);
}

// ==========================================
// REKAP OTOMATIS (Senin: minggu lalu, tanggal 1: bulan lalu)
// ==========================================

// Teks rekap satu periode (tanpa kalimat evaluasi AI), atau null jika periode kosong.
// rows: transaksi milik user; budgets: untuk rekap bulanan (boleh kosong untuk mingguan).
function teksRekap_(rows, r, jenis, budgets, now) {
  var h = hitungPeriode_(rows, "", r);
  if (!h.list.length) return null;
  var sblm = hitungPeriode_(rows, "", periodeSebelumnya_(r));

  var perKat = {};
  h.list.forEach(function (x) { if (x.jenis === "keluar") perKat[x.kategori] = (perKat[x.kategori] || 0) + x.nominal; });
  var top = Object.keys(perKat).sort(function (a, b) { return perKat[b] - perKat[a]; }).slice(0, 3);

  var teks = "📅 <b>Rekap " + (jenis === "minggu" ? "minggu" : "bulan") + " lalu</b>\n<i>" + r.label + "</i>\n\n" +
    "📥 Masuk: Rp " + rp_(h.masuk) + "\n" +
    "📤 Keluar: Rp " + rp_(h.keluar) + "\n" +
    "   " + komentarSelisih_(h.keluar, sblm.keluar, "keluar") + " dari " + jenis + " sebelumnya\n" +
    (top.length ? "🏷️ Terbesar: " + top.map(function (k) { return esc_(k) + " Rp " + rp_(perKat[k]); }).join(", ") + "\n" : "");

  var streak = hitungStreak_(rows, now).hari;
  if (streak >= 2) teks += "🔥 Streak mencatat: " + streak + " hari\n";

  if (jenis === "bulan" && budgets && budgets.length) {
    teks += "💰 Budget: " + budgets.map(function (b) {
      var persen = Math.round(hitungPeriode_(rows, b.kategori, r).keluar / b.limit * 100);
      return (persen > 100 ? "⚠️ " : "✅ ") + esc_(b.kategori) + " " + persen + "%";
    }).join(" • ") + "\n";
  }
  return teks;
}

// 1-2 kalimat evaluasi Meri untuk rekap. Gagal -> "" (rekap tetap terkirim tanpa evaluasi).
function evaluasiSingkat_(user, teksRekap) {
  var hasil = gemini_([{ text: personaMeri_(user) + "\nBerikut rekap keuangan user:\n" + teksPolos_(teksRekap) +
    "\nTulis 1-2 kalimat komentar singkat (apresiasi jika hemat, atau satu saran jika boros). Hanya pakai angka dari rekap. Tanpa markdown." }],
    { temperature: 0.6, maxOutputTokens: 120 });
  return hasil.error || !hasil.teks ? "" : "\n💬 <i>" + esc_(hasil.teks) + "</i>";
}

// Dijalankan tugasPagi(): Senin -> rekap minggu lalu; tanggal 1 -> rekap bulan lalu. /rekap off -> dilewati.
function kirimRekapOtomatis_(now) {
  var periode = [];
  if (now.getDay() === 1) periode.push(["minggulalu", "minggu"]);
  if (now.getDate() === 1) periode.push(["bulanlalu", "bulan"]);
  if (!periode.length) return;

  var semua = getDashboardRows_();
  var users = getUsersSheet_().getDataRange().getValues();
  for (var i = HEADER_ROWS.Users; i < users.length; i++) {
    var chatId = String(users[i][1]).replace(/^'/, "").trim();
    if (!chatId || String(users[i][8] || "").toLowerCase() === "off") continue;
    var user = { ChatID: chatId, Nama: users[i][2], TglGajian: users[i][5] };
    var rows = semua.filter(function (r) { return r.chatId === chatId; });
    periode.forEach(function (p) {
      var r = rentang_(p[0], now);
      var teks = teksRekap_(rows, r, p[1], p[1] === "bulan" ? bacaBudget_(chatId) : [], now);
      if (!teks) return;
      var bulan = pad2_(r.awal.getMonth() + 1) + "-" + r.awal.getFullYear();
      var kb = p[1] === "bulan"
        ? [[{ text: "📝 Detail bulan lalu", callback_data: "rkpd_" + bulan }, { text: "💡 Evaluasi lengkap", callback_data: "btn_eval_bulanlalu" }]]
        : [TOMBOL_MENU_];
      sendMessageWithKeyboard(chatId, teks + evaluasiSingkat_(user, teks), kb);
    });
  }
}

function aturRekap_(ctx, arg) {
  var nilai = String(arg || "").toLowerCase();
  if (nilai !== "on" && nilai !== "off") {
    return "Rekap otomatis (Senin & tanggal 1) sekarang <b>" + (String(ctx.user.Rekap).toLowerCase() === "off" ? "mati" : "nyala") + "</b>. " +
      "Atur dengan <code>/rekap on</code> atau <code>/rekap off</code>.";
  }
  aturKolomUser_(ctx, 9, "Rekap", nilai);
  return nilai === "off" ? "Oke, rekap otomatis aku matikan 🤐" : "Sip, tiap Senin dan tanggal 1 aku kirim rekap ya 📅";
}
