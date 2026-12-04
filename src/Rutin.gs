// ==========================================
// TRANSAKSI RUTIN: TAGIHAN & PEMASUKAN BULANAN (Rutin.gs)
// Sheet "Rutin": ChatID | Nama | Jenis | Nominal | Dompet | Kategori | Tanggal | Mode | TerakhirDicatat (MM-yyyy)
// ==========================================

// Daftar rutin milik user (chatId null = semua user, untuk pemicu harian).
function bacaRutin_(chatId) {
  var sheet = getSpreadsheet_().getSheetByName(SHEET_RUTIN);
  if (!sheet) return [];
  return sheet.getDataRange().getValues().map(function (r, i) {
    return {
      row: i + 1,
      chatId: String(r[0]).replace(/^'/, "").trim(),
      nama: String(r[1] || "").trim(),
      jenis: String(r[2]).toLowerCase() === "masuk" ? "Masuk" : "Keluar",
      nominal: Number(r[3]) || 0,
      dompet: String(r[4] || "Cash"),
      kategori: String(r[5] || r[1] || ""),
      tanggal: Number(r[6]) || 0,
      mode: String(r[7] || "tanya").toLowerCase() === "otomatis" ? "otomatis" : "tanya",
      terakhir: String(r[8] || "").replace(/^'/, "")
    };
  }).filter(function (x, i) {
    return i > 0 && (chatId == null || x.chatId === String(chatId)) && x.nama && x.nominal > 0 && x.tanggal >= 1 && x.tanggal <= 31;
  });
}

// Tambah atau perbarui (berdasarkan nama, tidak membedakan huruf besar/kecil). TerakhirDicatat dipertahankan.
function simpanRutin_(chatId, x) {
  var sheet = getSpreadsheet_().getSheetByName(SHEET_RUTIN);
  var ada = cariRutin_(chatId, x.nama);
  var isi = [aman_(x.nama), x.jenis, x.nominal, aman_(x.dompet), aman_(x.kategori), x.tanggal, x.mode];
  if (ada) sheet.getRange(ada.row, 2, 1, isi.length).setValues([isi]);
  else sheet.appendRow(["'" + chatId].concat(isi, [""]));
}

function hapusRutin_(chatId, nama) {
  var ada = cariRutin_(chatId, nama);
  if (ada) getSpreadsheet_().getSheetByName(SHEET_RUTIN).deleteRow(ada.row);
  return !!ada;
}

function cariRutin_(chatId, nama) {
  return bacaRutin_(chatId).filter(function (r) { return r.nama.toLowerCase() === String(nama).trim().toLowerCase(); })[0] || null;
}

// Tandai sudah dicatat/dilewati untuk bulan tertentu. "'" supaya Sheets tidak mengubah "12-2026" menjadi tanggal.
function tandaiRutin_(item, bulan) {
  getSpreadsheet_().getSheetByName(SHEET_RUTIN).getRange(item.row, 9).setValue("'" + bulan);
}

// Kode pendek dari nama rutin, dipakai di tombol. Tidak pakai cache (maks 6 jam): pesan pagi bisa baru ditekan malam.
function kodeRutin_(nama) {
  var h = 0;
  String(nama).toLowerCase().split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 2147483647; });
  return h.toString(36);
}

function cariRutinKode_(chatId, kode) {
  return bacaRutin_(chatId).filter(function (r) { return kodeRutin_(r.nama) === kode; })[0] || null;
}

// Tanggal jatuh tempo di bulan `d`: tanggal 29-31 di bulan pendek jadi hari terakhir bulan itu.
function jatuhTempo_(tanggal, d) {
  return Math.min(tanggal, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
}

function bulanKey_(d) {
  return pad2_(d.getMonth() + 1) + "-" + d.getFullYear();
}

// ==========================================
// PERINTAH /rutin
// ==========================================

// "kos 1,5jt bca tgl 1" | "gaji 5jt jago tgl 25 masuk" | "... otomatis". Hasil: item rutin atau null.
function parseRutin_(kata) {
  var k = kata.slice(), jenis = "Keluar", mode = "tanya";
  for (var i = k.length - 1; i >= 0; i--) {
    var w = k[i].toLowerCase();
    if (w === "masuk" || w === "keluar") { jenis = normalizeJenis_(w); k.splice(i, 1); }
    else if (w === "otomatis" || w === "tanya") { mode = w; k.splice(i, 1); }
  }
  var iTgl = -1;
  k.forEach(function (w, i) { if (iTgl === -1 && /^(tgl|tanggal)$/i.test(w)) iTgl = i; });
  if (iTgl === -1) return null; // tanpa "tgl": jangan ambil kata pertama sebagai tanggal
  var tanggal = Number(k[iTgl + 1]);
  if (!(tanggal >= 1 && tanggal <= 31) || !/^\d{1,2}$/.test(k[iTgl + 1])) return null;
  k.splice(iTgl, 2);

  var iNom = -1;
  k.forEach(function (w, i) { if (iNom === -1 && i > 0 && parseNominal_(w) > 0) iNom = i; });
  if (iNom < 1 || k.length > iNom + 2) return null;
  var nama = k.slice(0, iNom).join(" ");
  nama = nama.charAt(0).toUpperCase() + nama.slice(1);
  return { nama: nama, jenis: jenis, nominal: parseNominal_(k[iNom]), dompet: normalizeDompet_(k[iNom + 1] || "Cash"),
           kategori: nama, tanggal: tanggal, mode: mode };
}

var CONTOH_RUTIN_ = "<code>/rutin kos 1,5jt bca tgl 1</code>\n<code>/rutin gaji 5jt jago tgl 25 masuk</code>\n" +
  "Tambah <code>otomatis</code> di akhir kalau mau langsung dicatat tanpa ditanya.";

function perintahRutin_(ctx, msgText) {
  var kata = msgText.trim().split(/\s+/).slice(1);
  if (!kata.length) return kirimRutin_(ctx, "");

  if (kata[0].toLowerCase() === "hapus") {
    var nama = kata.slice(1).join(" ");
    if (!nama) return sendMessage(ctx.chatId, "Rutin mana yang mau dihapus? Contoh: <code>/rutin hapus kos</code>");
    if (!hapusRutin_(ctx.chatId, nama)) return sendMessage(ctx.chatId, "Rutin <b>" + esc_(nama) + "</b> nggak ketemu. Cek daftarnya di /rutin ya.");
    return kirimRutin_(ctx, "Oke, rutin <b>" + esc_(nama) + "</b> sudah aku hapus 🗑️");
  }

  var x = parseRutin_(kata);
  if (!x) return sendMessage(ctx.chatId, "Formatnya: <code>/rutin [nama] [nominal] [dompet] tgl [1-31]</code>\nContoh:\n" + CONTOH_RUTIN_);
  simpanRutin_(ctx.chatId, x);
  kirimRutin_(ctx, "Sip, <b>" + esc_(x.nama) + "</b> Rp " + rp_(x.nominal) + " tiap tanggal " + x.tanggal +
    (x.mode === "otomatis" ? ", langsung aku catat otomatis" : ", nanti aku tanya dulu sebelum dicatat") + " 🔁");
}

function teksRutin_(daftar, now) {
  if (!daftar.length) return "🔁 Belum ada transaksi rutin. Tambahkan tagihan atau gaji bulanan, misalnya:\n" + CONTOH_RUTIN_;
  var bulan = bulanKey_(now);
  return "🔁 <b>Transaksi rutin</b>\n" + daftar.map(function (r) {
    return "• <b>" + esc_(r.nama) + "</b>: " + (r.jenis === "Masuk" ? "masuk" : "keluar") + " Rp " + rp_(r.nominal) +
      (r.jenis === "Masuk" ? " ke " : " dari ") + esc_(r.dompet) + ", tiap tgl " + r.tanggal +
      (r.mode === "otomatis" ? " (otomatis)" : "") + (r.terakhir === bulan ? " ✅" : "");
  }).join("\n") + "\n\n✅ = bulan ini sudah dicatat/dilewati.\nTambah: " + CONTOH_RUTIN_;
}

// Daftar rutin + tombol ✏️/🗑️ per item. Dari tombol: mengedit pesan yang sama.
function kirimRutin_(ctx, pembuka) {
  var daftar = bacaRutin_(ctx.chatId);
  var kb = daftar.map(function (r) {
    var kode = kodeRutin_(r.nama);
    return [{ text: "✏️ " + r.nama, callback_data: "rute_" + kode }, { text: "🗑️ " + r.nama, callback_data: "ruth_" + kode }];
  });
  if (ctx.messageId) kb.push(TOMBOL_MENU_);
  tampilkan_(ctx, (pembuka ? pembuka + "\n\n" : "") + teksRutin_(daftar, new Date()), kb.length ? kb : null);
}

// Tombol ✏️/🗑️ di daftar rutin. aksi: "e" (edit) atau "h" (hapus).
function tombolRutin_(ctx, aksi, kode) {
  var r = cariRutinKode_(ctx.chatId, kode);
  if (!r) return kirimRutin_(ctx, "Rutin itu sudah nggak ada.");
  if (aksi === "e") {
    return sendMessage(ctx.chatId, "Salin pesan di bawah, ubah bagian yang perlu, lalu kirim ya ✏️\n\n<code>" +
      esc_(["/rutin", r.nama, r.nominal, r.dompet, "tgl", r.tanggal, r.jenis === "Masuk" ? "masuk" : "", r.mode === "otomatis" ? "otomatis" : ""].join(" ").trim()) + "</code>");
  }
  hapusRutin_(ctx.chatId, r.nama);
  kirimRutin_(ctx, "Oke, rutin <b>" + esc_(r.nama) + "</b> sudah aku hapus 🗑️");
}

// ==========================================
// PEMICU PAGI: H-1 DAN HARI H
// ==========================================

function txRutin_(r) {
  return { jenis: r.jenis, nominal: r.nominal, dompet: r.dompet, kategori: r.kategori, detail: r.nama + " (rutin)" };
}

function prosesRutinHarian_(now) {
  var besok = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  var users = {};
  bacaRutin_(null).forEach(function (r) {
    if (!(r.chatId in users)) users[r.chatId] = resolveUser_(r.chatId, "", "");
    var user = users[r.chatId];
    if (!user) return; // akun tidak terdaftar lagi
    var ctx = { chatId: r.chatId, username: "", nama: user.Nama, user: user };

    if (now.getDate() === jatuhTempo_(r.tanggal, now) && r.terakhir !== bulanKey_(now)) return rutinHariH_(ctx, r, now);
    if (besok.getDate() === jatuhTempo_(r.tanggal, besok) && r.terakhir !== bulanKey_(besok)) {
      sendMessage(r.chatId, r.jenis === "Masuk"
        ? "🔁 Besok jadwal <b>" + esc_(r.nama) + "</b> Rp " + rp_(r.nominal) + " masuk ke " + esc_(r.dompet) + " 🎉"
        : "🔁 Besok bayar <b>" + esc_(r.nama) + "</b> Rp " + rp_(r.nominal) + " dari " + esc_(r.dompet) + " ya, jangan sampai lupa 🙏");
    }
  });
}

function rutinHariH_(ctx, r, now) {
  var bulan = bulanKey_(now);
  if (r.mode === "otomatis") {
    tandaiRutin_(r, bulan);
    sendMessage(ctx.chatId, "🔁 Hari ini jadwal <b>" + esc_(r.nama) + "</b>, sudah aku catat otomatis ya.");
    return catatDanKirim_(ctx, null, hariIni_(), txRutin_(r));
  }
  var kode = kodeRutin_(r.nama) + "_" + bulan;
  sendMessageWithKeyboard(ctx.chatId,
    r.jenis === "Masuk"
      ? "🔁 Hari ini jadwal <b>" + esc_(r.nama) + "</b> Rp " + rp_(r.nominal) + " masuk ke " + esc_(r.dompet) + ". Sudah masuk?"
      : "🔁 Hari ini jadwal bayar <b>" + esc_(r.nama) + "</b> Rp " + rp_(r.nominal) + " dari " + esc_(r.dompet) + ". Sudah dibayar?",
    [[{ text: r.jenis === "Masuk" ? "✅ Sudah masuk, catat" : "✅ Sudah dibayar, catat", callback_data: "rcat_" + kode },
      { text: "⏭️ Lewati bulan ini", callback_data: "rlew_" + kode }]]);
}

// Tombol hari H. aksi: "cat" (catat) atau "lew" (lewati). bulan: MM-yyyy saat pesan dikirim.
function tombolRutinHariH_(ctx, aksi, kode, bulan) {
  var r = cariRutinKode_(ctx.chatId, kode);
  if (!r) return tampilkan_(ctx, "Rutin ini sudah dihapus, jadi nggak aku catat.");
  if (r.terakhir === bulan) return tampilkan_(ctx, "<b>" + esc_(r.nama) + "</b> bulan ini sudah dicatat/dilewati 👍");
  tandaiRutin_(r, bulan);
  if (aksi === "lew") return tampilkan_(ctx, "⏭️ Oke, <b>" + esc_(r.nama) + "</b> bulan ini dilewati.");
  catatDanKirim_(ctx, null, hariIni_(), txRutin_(r));
}

// ==========================================
// UNTUK KONSULTASI (Batch 8)
// ==========================================

// Tagihan rutin (Keluar) yang jatuh tempo dari hari ini sampai `hari` hari ke depan dan belum dicatat bulan itu.
function tagihanSampai_(rutin, now, hari) {
  var awal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var akhir = new Date(now.getFullYear(), now.getMonth(), now.getDate() + hari);
  var hasil = [];
  (rutin || []).forEach(function (r) {
    if (r.jenis !== "Keluar") return;
    for (var i = 0; i < 3; i++) { // bulan ini s/d 2 bulan ke depan (rentang ke gajian maks ±31 hari)
      var bulan = new Date(awal.getFullYear(), awal.getMonth() + i, 1);
      var jt = new Date(bulan.getFullYear(), bulan.getMonth(), jatuhTempo_(r.tanggal, bulan));
      if (jt >= awal && jt <= akhir && r.terakhir !== bulanKey_(bulan)) hasil.push({ nama: r.nama, nominal: r.nominal, tgl: jt.getDate(), kategori: r.kategori });
    }
  });
  return hasil;
}
