// ==========================================
// HUTANG & PIUTANG (Hutang.gs)
// Sheet "Hutang": ChatID | ID | Jenis (hutang/piutang) | Pihak | Nominal | Sisa | Dompet | Tanggal | JatuhTempo | Status | Catatan
// Setiap pinjam/bayar juga dicatat di Transaksi dengan kategori netral KATEGORI_PINJAMAN:
// saldo dompet benar, tapi tidak dihitung pemasukan/pengeluaran.
// ==========================================

// Daftar hutang/piutang (chatId null = semua user, untuk pemicu harian).
function bacaHutang_(chatId) {
  var sheet = getSpreadsheet_().getSheetByName(SHEET_HUTANG);
  if (!sheet) return [];
  var teksTgl = function (v) { return v instanceof Date ? Utilities.formatDate(v, "GMT+7", "dd/MM/yyyy") : String(v || "").replace(/^'/, ""); };
  return sheet.getDataRange().getValues().map(function (r, i) {
    return {
      row: i + 1,
      chatId: String(r[0]).replace(/^'/, "").trim(),
      id: String(r[1] || ""),
      jenis: String(r[2]).toLowerCase() === "hutang" ? "hutang" : "piutang",
      pihak: String(r[3] || "").trim(),
      nominal: Number(r[4]) || 0,
      sisa: Number(r[5]) || 0,
      dompet: String(r[6] || "Cash"),
      tanggal: teksTgl(r[7]),
      jatuhTempo: teksTgl(r[8]),
      status: String(r[9] || "aktif").toLowerCase(),
      catatan: String(r[10] || "")
    };
  }).filter(function (x, i) { return i > 0 && x.id && x.pihak && (chatId == null || x.chatId === String(chatId)); });
}

function hutangAktif_(chatId) {
  return bacaHutang_(chatId).filter(function (h) { return h.status === "aktif" && h.sisa > 0; });
}

// Tanggal jatuh tempo dd/MM/yyyy (boleh di masa depan). Tidak valid -> "".
function tanggalJatuhTempo_(teks) {
  var m = String(teks || "").trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (!m) return "";
  var d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return "";
  return pad2_(d.getDate()) + "/" + pad2_(d.getMonth() + 1) + "/" + d.getFullYear();
}

function tglDari_(ddmmyyyy) {
  var p = String(ddmmyyyy).split("/");
  return new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
}

// Kode pendek pihak per jenis (untuk tombol): sama dengan kode rutin, dari "jenis|pihak".
function kodePihak_(jenis, pihak) {
  return kodeRutin_(jenis + "|" + String(pihak).toLowerCase());
}

// ==========================================
// CATAT PINJAM & BAYAR (dari AI tipe "hutang")
// ==========================================

// h: { aksi: pinjam|bayar, jenis: hutang|piutang, pihak, nominal, dompet, jatuhTempo, catatan }
function catatHutang_(ctx, h) {
  return h.aksi === "bayar" ? bayarHutang_(ctx, h.jenis, h.pihak, h.nominal, h.dompet) : pinjamHutang_(ctx, h);
}

function pinjamHutang_(ctx, h) {
  var dompet = normalizeDompet_(h.dompet || "Cash");
  var id = generateTokenTransaksi_();
  var hariIni = hariIni_();
  // "'" supaya Sheets tidak mengubah tanggal teks menjadi format tanggal.
  getSpreadsheet_().getSheetByName(SHEET_HUTANG).appendRow(["'" + ctx.chatId, id, h.jenis, aman_(h.pihak), h.nominal, h.nominal, aman_(dompet),
    "'" + hariIni, h.jatuhTempo ? "'" + h.jatuhTempo : "", "aktif", aman_(h.catatan || "")]);
  // Token transaksi = ID hutang, supaya bisa dibatalkan bersama.
  simpanBaris_(hariIni, h.jenis === "piutang" ? "Keluar" : "Masuk", dompet, h.nominal, KATEGORI_PINJAMAN,
    (h.jenis === "piutang" ? "Dipinjam " : "Pinjam dari ") + h.pihak, ctx.chatId, ctx.username, ctx.user.Nama, id);

  var total = totalPihak_(ctx.chatId, h.jenis, h.pihak);
  var pihak = "<b>" + esc_(h.pihak) + "</b>";
  var teks = (h.jenis === "piutang"
      ? "🤝 Oke, " + pihak + " pinjam Rp " + rp_(h.nominal) + " dari " + esc_(dompet) + ". Aku catat sebagai piutang, bukan pengeluaran."
      : "🤝 Oke, kamu pinjam Rp " + rp_(h.nominal) + " dari " + pihak + ", masuk ke " + esc_(dompet) + ". Aku catat sebagai hutang, bukan pemasukan.") +
    (h.jatuhTempo ? "\nJatuh tempo " + h.jatuhTempo + ", nanti aku ingatkan H-1 ⏰" : "") +
    (total > h.nominal ? "\nTotal " + h.jenis + " dengan " + pihak + " sekarang Rp " + rp_(total) + "." : "");
  catatRiwayat_(ctx.chatId, "Meri", "mencatat " + h.jenis + " " + h.pihak + " Rp " + rp_(h.nominal));
  sendMessageWithKeyboard(ctx.chatId, teks,
    [[{ text: "🤝 Daftar hutang", callback_data: "menu_hutang" }, { text: "🗑️ Batalkan", callback_data: "hbtl_" + id }]]);
}

function totalPihak_(chatId, jenis, pihak) {
  return hutangAktif_(chatId).filter(function (x) { return x.jenis === jenis && x.pihak.toLowerCase() === String(pihak).toLowerCase(); })
    .reduce(function (a, x) { return a + x.sisa; }, 0);
}

// Bayar sebagian/semua. Dibagi ke pinjaman tertua dulu. nominal null = lunasi semua.
function bayarHutang_(ctx, jenis, pihak, nominal, dompet) {
  var terbuka = hutangAktif_(ctx.chatId).filter(function (x) { return x.jenis === jenis && x.pihak.toLowerCase() === String(pihak).toLowerCase(); });
  var namaPihak = "<b>" + esc_(terbuka.length ? terbuka[0].pihak : pihak) + "</b>";
  if (!terbuka.length) return sendMessage(ctx.chatId, "Belum ada catatan " + jenis + " dengan " + namaPihak + " yang belum lunas 🤔 Cek di /hutang ya.");

  var total = terbuka.reduce(function (a, x) { return a + x.sisa; }, 0);
  if (nominal == null) nominal = total;
  if (nominal > total) {
    return sendMessage(ctx.chatId, "Sisa " + jenis + " dengan " + namaPihak + " cuma Rp " + rp_(total) + ", tapi yang dibayar Rp " + rp_(nominal) +
      ". Kalau memang lunas, tekan ✅ Lunas di /hutang ya.");
  }

  var sheet = getSpreadsheet_().getSheetByName(SHEET_HUTANG);
  var sisaBayar = nominal;
  terbuka.forEach(function (x) {
    if (!sisaBayar) return;
    var bayar = Math.min(sisaBayar, x.sisa);
    sisaBayar -= bayar;
    sheet.getRange(x.row, 6).setValue(x.sisa - bayar);
    if (x.sisa - bayar === 0) sheet.getRange(x.row, 10).setValue("lunas");
  });

  var dompetFinal = normalizeDompet_(dompet || terbuka[0].dompet);
  simpanBaris_(hariIni_(), jenis === "piutang" ? "Masuk" : "Keluar", dompetFinal, nominal, KATEGORI_PINJAMAN,
    "Bayar " + jenis + " " + terbuka[0].pihak, ctx.chatId, ctx.username, ctx.user.Nama);

  var sisa = total - nominal;
  var teks = (jenis === "piutang"
      ? "✅ " + namaPihak + " bayar Rp " + rp_(nominal) + ", masuk ke " + esc_(dompetFinal) + "."
      : "✅ Bayar hutang ke " + namaPihak + " Rp " + rp_(nominal) + " dari " + esc_(dompetFinal) + ".") +
    (sisa ? " Sisa " + jenis + " Rp " + rp_(sisa) + "." : "\n🎉 " + (jenis === "piutang" ? "Piutang" : "Hutang") + " dengan " + namaPihak + " lunas!");
  catatRiwayat_(ctx.chatId, "Meri", "mencatat bayar " + jenis + " " + terbuka[0].pihak + " Rp " + rp_(nominal));
  tampilkan_(ctx, teks, [[{ text: "🤝 Daftar hutang", callback_data: "menu_hutang" }]]);
}

// 🗑️ Batalkan pinjaman yang salah catat (hanya jika belum ada pembayaran): hapus baris Hutang + transaksinya.
function batalkanHutang_(ctx, id) {
  var h = bacaHutang_(ctx.chatId).filter(function (x) { return x.id === id; })[0];
  if (!h) return tampilkan_(ctx, "Catatan pinjaman ini sudah nggak ada.");
  if (h.sisa !== h.nominal || h.status !== "aktif") return sendMessage(ctx.chatId, "Pinjaman ini sudah ada pembayarannya, jadi nggak bisa dibatalkan 🙏");

  var tx = cariTransaksiMilik_(id, ctx.user, "membatalkan");
  if (typeof tx !== "string") {
    for (var i = tx.rows.length - 1; i >= 0; i--) tx.sheet.deleteRow(tx.rows[i]);
    resetBaris_();
  }
  getSpreadsheet_().getSheetByName(SHEET_HUTANG).deleteRow(h.row);
  tampilkan_(ctx, "🗑️ Catatan " + h.jenis + " dengan <b>" + esc_(h.pihak) + "</b> Rp " + rp_(h.nominal) + " sudah dibatalkan.");
}

// ==========================================
// /hutang: DAFTAR + TOMBOL
// ==========================================

function kirimHutang_(ctx, pembuka) {
  var aktif = hutangAktif_(ctx.chatId);
  var perPihak = {};
  aktif.forEach(function (x) {
    var k = x.jenis + "|" + x.pihak.toLowerCase();
    if (!perPihak[k]) perPihak[k] = { jenis: x.jenis, pihak: x.pihak, sisa: 0, jt: "" };
    perPihak[k].sisa += x.sisa;
    if (x.jatuhTempo && (!perPihak[k].jt || tglDari_(x.jatuhTempo) < tglDari_(perPihak[k].jt))) perPihak[k].jt = x.jatuhTempo;
  });
  var daftar = Object.keys(perPihak).map(function (k) { return perPihak[k]; });

  var teks;
  if (!daftar.length) {
    teks = "🤝 Belum ada hutang/piutang yang belum lunas 🎉\nContoh mencatat: <i>\"Andi pinjam 100rb cash\"</i>, " +
      "<i>\"pinjam ke Budi 200rb masuk bca, bayar tgl 30\"</i>, <i>\"Andi bayar 50rb\"</i>.";
  } else {
    teks = "🤝 <b>Hutang & piutang</b>";
    [["piutang", "📥 Piutang (orang pinjam ke kamu)"], ["hutang", "📤 Hutang (kamu pinjam)"]].forEach(function (j) {
      var isi = daftar.filter(function (d) { return d.jenis === j[0]; });
      if (!isi.length) return;
      teks += "\n\n" + j[1] + ": <b>Rp " + rp_(isi.reduce(function (a, d) { return a + d.sisa; }, 0)) + "</b>\n" +
        isi.map(function (d) { return "• " + esc_(d.pihak) + " Rp " + rp_(d.sisa) + (d.jt ? " · jatuh tempo " + d.jt : ""); }).join("\n");
    });
  }
  var kb = daftar.map(function (d) {
    var kode = kodePihak_(d.jenis, d.pihak);
    return [{ text: "💸 " + d.pihak, callback_data: "hbyr_" + kode }, { text: "✅ " + d.pihak + " lunas", callback_data: "hlns_" + kode }];
  });
  if (ctx.messageId) kb.push(TOMBOL_MENU_);
  tampilkan_(ctx, (pembuka ? pembuka + "\n\n" : "") + teks, kb.length ? kb : null);
}

// Tombol per pihak. aksi: "byr" (petunjuk catat bayar sebagian) atau "lns" (lunasi semua).
function tombolHutang_(ctx, aksi, kode) {
  var x = hutangAktif_(ctx.chatId).filter(function (h) { return kodePihak_(h.jenis, h.pihak) === kode; })[0];
  if (!x) return kirimHutang_(ctx, "Catatan itu sudah lunas atau sudah nggak ada.");
  if (aksi === "byr") {
    return sendMessage(ctx.chatId, "Ketik berapa yang dibayar ya, misalnya:\n<code>" +
      esc_(x.jenis === "piutang" ? x.pihak + " bayar 50rb" : "bayar hutang " + x.pihak + " 50rb") + "</code>");
  }
  bayarHutang_(ctx, x.jenis, x.pihak, null, "");
}

// ==========================================
// PENGINGAT (dijalankan tugasPagi) & KONSULTASI
// ==========================================

var JEDA_PENGINGAT_PIUTANG_ = 14; // hari; piutang tanpa jatuh tempo diingatkan tiap 2 minggu

function prosesHutangHarian_(now) {
  var hariIni = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var users = {};
  hutangAktif_(null).forEach(function (h) {
    if (!(h.chatId in users)) users[h.chatId] = resolveUser_(h.chatId, "", "");
    if (!users[h.chatId]) return;
    var pihak = "<b>" + esc_(h.pihak) + "</b>";
    var teks = null;
    if (h.jatuhTempo) {
      var selisih = Math.round((tglDari_(h.jatuhTempo) - hariIni) / 86400000);
      var kapan = selisih === 1 ? "Besok" : selisih === 0 ? "Hari ini" : null;
      if (kapan) {
        teks = h.jenis === "piutang"
          ? "🤝 " + kapan + " jatuh tempo: " + pihak + " masih pinjam Rp " + rp_(h.sisa) + " ke kamu."
          : "🤝 " + kapan + " jatuh tempo bayar hutang ke " + pihak + " Rp " + rp_(h.sisa) + " ya 🙏";
      }
    } else if (h.jenis === "piutang") {
      var lama = Math.round((hariIni - tglDari_(h.tanggal)) / 86400000);
      if (lama > 0 && lama % JEDA_PENGINGAT_PIUTANG_ === 0) {
        teks = "🤝 " + pihak + " masih pinjam Rp " + rp_(h.sisa) + " ke kamu sejak " + h.tanggal + ". Mau diingatkan ke orangnya? 😄";
      }
    }
    if (teks) sendMessageWithKeyboard(h.chatId, teks, [[{ text: "🤝 Daftar hutang", callback_data: "menu_hutang" }]]);
  });
}

// Hutang (bukan piutang) yang jatuh tempo dari hari ini sampai `hari` hari ke depan -> ikut kebutuhan konsultasi.
function hutangSampai_(hutang, now, hari) {
  var awal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var akhir = new Date(now.getFullYear(), now.getMonth(), now.getDate() + hari);
  return (hutang || []).filter(function (h) {
    if (h.jenis !== "hutang" || h.status !== "aktif" || !h.sisa || !h.jatuhTempo) return false;
    var jt = tglDari_(h.jatuhTempo);
    return jt >= awal && jt <= akhir;
  }).map(function (h) { return { nama: "Hutang ke " + h.pihak, nominal: h.sisa, tgl: tglDari_(h.jatuhTempo).getDate() }; });
}
