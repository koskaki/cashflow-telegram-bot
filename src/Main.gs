// ==========================================
// ENTRY POINT & ROUTER WEBHOOK (Main.gs)
// ==========================================

// Kunci agar dua pesan yang masuk bersamaan tidak menulis ke baris yang sama.
// shortcut: seluruh request diproses bergiliran (termasuk panggilan Gemini); ganti ke kunci per-penulisan jika user banyak dan bot terasa lambat.
function doPost(e) {
  // Telegram mengirim ulang update yang belum dibalas cepat: abaikan kiriman ulangnya.
  if (sudahDiproses_(e)) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    // Pesan lain sedang diproses: kabari user sekarang, lalu tunggu gilirannya (pesan tidak dibuang).
    var chatId = chatIdDariUpdate_(e);
    if (chatId) sendMessage(chatId, "⏳ Sebentar ya, Meri lagi proses pesan sebelumnya. Pesanmu masih Meri proses, nyusul kok.");
    try {
      lock.waitLock(120000);
    } catch (err) {
      if (chatId) sendMessage(chatId, "Meri lagi sibuk banget. Coba kirim lagi sebentar lagi ya 🙏");
      return;
    }
  }
  try {
    prosesUpdate_(e);
  } finally {
    lock.releaseLock();
  }
}

// Tandai update_id di cache selama 10 menit. Return true jika update ini sudah pernah masuk.
function sudahDiproses_(e) {
  var id = null;
  try { id = JSON.parse(e.postData.contents).update_id; } catch (err) { return false; }
  if (id == null) return false;
  var cache = CacheService.getScriptCache();
  var kunci = "upd_" + id;
  if (cache.get(kunci)) return true;
  cache.put(kunci, "1", 600);
  return false;
}

// Ambil chat id dari update Telegram tanpa melempar error (dipakai sebelum prosesUpdate_).
function chatIdDariUpdate_(e) {
  try {
    var u = JSON.parse(e.postData.contents);
    var m = u.callback_query ? u.callback_query.message : u.message;
    return m && m.chat ? m.chat.id : null;
  } catch (err) {
    return null;
  }
}

// ==========================================
// TABEL RUTE
// ==========================================

// Laporan: tombol/perintah -> [teks perintah laporan, isDetail]
var RUTE_LAPORAN = {
  btn_ringkasan_hariini: ["/ringkasan hariini", false],
  btn_ringkasan_mingguini: ["/ringkasan mingguini", false],
  btn_ringkasan_bulanini: ["/ringkasan bulanini", false],
  btn_ringkasan_semua: ["/ringkasan", false],
  btn_detail_hariini: ["/detail hariini", true],
  btn_detail_mingguini: ["/detail mingguini", true],
  btn_detail_bulanini: ["/detail bulanini", true],
  "/ringkasanhariini": ["/ringkasan hariini", false],
  "/hariini": ["/ringkasan hariini", false],
  "/ringkasanmingguini": ["/ringkasan mingguini", false],
  "/mingguini": ["/ringkasan mingguini", false],
  "/ringkasanbulanini": ["/ringkasan bulanini", false],
  "/bulanini": ["/ringkasan bulanini", false],
  "/detailhariini": ["/detail hariini", true],
  "/detailmingguini": ["/detail mingguini", true],
  "/detailbulanini": ["/detail bulanini", true]
};

// Evaluasi AI: tombol/perintah -> periode
var RUTE_EVALUASI = {
  btn_eval_kemarin: "kemarin",
  btn_eval_minggulalu: "minggulalu",
  btn_eval_bulanlalu: "bulanlalu",
  btn_evaluasi_ai: "bulanlalu",
  "/evaluasikemarin": "kemarin",
  "/evaluasimingguini": "minggulalu",
  "/evaluasiminggulalu": "minggulalu",
  "/evaluasibulanlalu": "bulanlalu"
};

var LABEL_EVALUASI = { kemarin: "kemarin", minggulalu: "minggu lalu", bulanlalu: "bulan lalu" };

var SAPAAN = ["halo", "hai", "hei", "pagi", "siang", "malam", "assalamualaikum", "ping", "p", "test", "tes"];

// ==========================================
// PROSES UPDATE TELEGRAM
// ==========================================

function prosesUpdate_(e) {
  var chatId;
  try {
    var update = JSON.parse(e.postData.contents);
    var sumber = update.callback_query || update.message;
    if (!sumber) return;

    chatId = update.callback_query ? update.callback_query.message.chat.id : update.message.chat.id;
    var from = sumber.from || {};
    var ctx = {
      chatId: chatId,
      username: from.username || "",
      nama: [from.first_name, from.last_name].filter(Boolean).join(" ") || ("User " + chatId),
      // Pesan yang tombolnya ditekan; dipakai untuk mengedit pesan itu, bukan mengirim pesan baru.
      messageId: update.callback_query ? update.callback_query.message.message_id : null
    };

    // Hentikan ikon loading di tombol.
    if (update.callback_query) postTelegram_("answerCallbackQuery", { callback_query_id: update.callback_query.id });

    ensureSheets_();
    ctx.user = resolveUser_(chatId, ctx.username, ctx.nama);
    sinkronUsername_(ctx);

    if (update.callback_query) {
      // User wajib terdaftar aktif di sheet Users
      if (!ctx.user) {
        sendMessage(chatId, "⛔ <b>Akses Ditolak!</b>\nAkunmu belum terdaftar atau telah dinonaktifkan. Ketik <code>/daftar</code> untuk meminta persetujuan admin.");
        return;
      }
      prosesTombol_(ctx, update.callback_query.data);
    } else {
      prosesPesan_(ctx, update.message);
    }
  } catch (err) {
    Logger.log("Error: " + (err && err.stack ? err.stack : err));
    if (chatId) sendMessage(chatId, pilih_("error"));
  }
}

// ==========================================
// 1. KLIK TOMBOL (CALLBACK QUERY)
// ==========================================

function prosesTombol_(ctx, data) {
  var chatId = ctx.chatId, user = ctx.user;
  var id = data.split("_").pop(); // sebagian besar tombol diakhiri ID/token

  // Menu & laporan (mengedit pesan yang sama)
  if (data === "menu_utama") return kirimMenu_(ctx);
  if (data === "menu_cari") return tampilkan_(ctx, TEKS_BANTUAN_CARI_, [TOMBOL_MENU_]);
  if (data === "menu_budget") return kirimBudget_(ctx, "");
  if (data === "menu_rutin") return kirimRutin_(ctx, "");
  if (data === "menu_hutang") return kirimHutang_(ctx, "");
  if (data.indexOf("hbtl_") === 0) return batalkanHutang_(ctx, id);
  if (data.indexOf("hbyr_") === 0 || data.indexOf("hlns_") === 0) return tombolHutang_(ctx, data.substring(1, 4), id);
  if (data.indexOf("rkpd_") === 0) return kirimLaporan_(ctx, ["/detail " + id, true]);
  if (data.indexOf("rute_") === 0 || data.indexOf("ruth_") === 0) return tombolRutin_(ctx, data.charAt(3), id);
  if (data.indexOf("rcat_") === 0 || data.indexOf("rlew_") === 0) return tombolRutinHariH_(ctx, data.substring(1, 4), data.split("_")[1], id);
  // Konsultasi "beli nggak ya?"
  if (data.indexOf("kbeli_") === 0) return tombolJadiBeli_(ctx, id);
  if (data.indexOf("kbd_") === 0) return tombolBayarKonsultasi_(ctx, data.split("_")[1], Number(id));
  if (data.indexOf("kingat_") === 0) return tombolIngatkan_(ctx, id);
  if (data.indexOf("bude_") === 0 || data.indexOf("budh_") === 0) return tombolBudget_(ctx, data.charAt(3), Number(id));
  if (data.indexOf("cari_") === 0) {
    var sidCari = data.split("_")[1];
    var kata = ambilSementara_("cari_" + sidCari);
    if (!kata) return sendMessage(chatId, "Pencarian ini sudah kedaluwarsa. Ketik /cari lagi ya 🙏");
    return cariTransaksi_(ctx, kata, id, sidCari);
  }
  if (SUBMENU_[data]) return kirimSubmenu_(ctx, data);
  if (RUTE_LAPORAN[data]) return kirimLaporan_(ctx, RUTE_LAPORAN[data], data);
  if (RUTE_EVALUASI[data]) return kirimEvaluasi_(ctx, RUTE_EVALUASI[data], data);
  if (data === "btn_cara_input") return sendCaraInput(ctx);
  if (data === "btn_ekspor_file") return kirimEkspor_(ctx);
  if (data === "btn_users_list") return kirimPanelUsers_(chatId, user);
  if (data === "cancel_appr") return sendMessage(chatId, "Proses persetujuan pendaftaran dibatalkan.");
  if (data === "cancel_struk") return tampilkan_(ctx, "👌 Oke, struknya nggak jadi dicatat.");

  // Tombol di bawah pesan transaksi tersimpan
  if (data.indexOf("edtx_") === 0) return tombolEditTx_(ctx, id);
  if (data.indexOf("gdtx_") === 0) return tombolGantiDompet_(ctx, id);
  if (data.indexOf("gdset_") === 0) return tombolSetDompet_(ctx, data.split("_")[1], Number(id));

  // Kelola pengguna
  if (data.indexOf("mg_usr_") === 0) return tombolKelolaUser_(ctx, id);
  if (data.indexOf("setr_") === 0) return tombolSetRole_(ctx, data.split("_")[1], data.split("_")[2]);
  if (data.indexOf("delu_confirm_") === 0) return tombolHapusUser_(ctx, id);

  // Persetujuan pendaftaran
  if (data.indexOf("appr_step1_") === 0) return tombolPilihRolePendaftar_(ctx, id);
  if (data.indexOf("appr_role_") === 0) return tombolSetujuiPendaftar_(ctx, data.split("_")[2], id);
  if (data.indexOf("reject_reg_") === 0) return tombolTolakPendaftar_(ctx, id);

  // Struk
  if (data.indexOf("jenis_struk_") === 0) return tampilkanStruk_(ctx, data.split("_")[2], id);
  if (data.indexOf("confirm_struk_") === 0) return tampilkanStruk_(ctx, id, data.split("_")[2]); // tombol versi lama
  if (data.indexOf("save_struk_") === 0) {
    var p = data.split("_");
    return tombolSimpanStruk_(ctx, p[2], p[3], Number(p[4]));
  }

  if (data.indexOf("deltx_") === 0) {
    var hasil = handleHapusTransaksi_("/hapus " + id, user);
    // Berhasil: ganti pesan transaksinya (tombol hilang). Gagal: kirim pesan baru supaya catatan aslinya tetap terlihat.
    return hasil.indexOf("🗑️") === 0 ? tampilkan_(ctx, hasil) : sendMessage(chatId, hasil);
  }
}

// ==========================================
// 2. PESAN MASUK (TEKS / FOTO)
// ==========================================

function prosesPesan_(ctx, message) {
  var chatId = ctx.chatId;

  // Pindah akun: kode diklaim dari akun baru, yang mungkin belum terdaftar.
  var teksAwal = (message.text || "").trim().split(/\s+/);
  if (teksAwal[0].toLowerCase().split("@")[0] === "/klaim") return klaimAkun_(ctx, teksAwal[1]);

  // Registrasi user baru
  if (!ctx.user) {
    if (isBootstrapSuperAdmin_(chatId) && countUsers_() === 0) {
      addUserRow_(ctx.username, chatId, ctx.nama, "superadmin");
      ctx.user = resolveUser_(chatId, ctx.username, ctx.nama);
      kirimSambutan_(chatId, ctx.nama, "superadmin");
    } else {
      var cmdInit = (message.text || "").trim().toLowerCase().split(" ")[0];
      if (cmdInit === "/daftar" || cmdInit === "/start") {
        notifikasiPendaftaranToAdmin_(chatId, ctx.username, ctx.nama);
        sendMessage(chatId,
          "⏳ <b>Permohonan Pendaftaran Terkirim!</b>\n\n" +
          "Notifikasi telah dikirim ke Admin. Harap tunggu persetujuan." +
          (ctx.username ? "" : "\n\n⚠️ <b>Tips:</b> Pasang Username di akun Telegrammu.")
        );
      } else {
        sendMessage(chatId, "❌ Akses ditolak. Ketik <code>/daftar</code> untuk mengajukan akses.");
      }
      return;
    }
  }

  // Struk: foto, atau dokumen gambar/PDF (foto yang dikirim sebagai file kualitasnya lebih bagus)
  var dok = message.document;
  if (message.photo) return prosesFotoStruk_(ctx, { id: message.photo[message.photo.length - 1].file_id, mime: "image/jpeg" }, message.caption);
  if (dok && /^(image\/|application\/pdf)/.test(dok.mime_type || "")) return prosesFotoStruk_(ctx, { id: dok.file_id, mime: dok.mime_type }, message.caption);
  if (!message.text) return;

  var msgText = message.text.trim();
  var lowerMsg = msgText.toLowerCase();
  var parts = lowerMsg.split(" ");
  var cmd = parts[0].split("@")[0];
  if (cmd in Object.prototype) cmd = ""; // "constructor", "__proto__": jangan dibaca sebagai perintah
  var user = ctx.user;

  // Sapaan santai
  if (SAPAAN.indexOf(lowerMsg) !== -1) return sendMessage(chatId, responSapaan_(user.Nama));
  if (lowerMsg.indexOf("makasih") !== -1 || lowerMsg.indexOf("terima kasih") !== -1 || lowerMsg.indexOf("thanks") !== -1) {
    return sendMessage(chatId, pilih_("makasih", { nama: namaDepan_(user.Nama) }));
  }

  if (RUTE_LAPORAN[cmd]) return kirimLaporan_(ctx, RUTE_LAPORAN[cmd]);
  if (RUTE_EVALUASI[cmd]) return kirimEvaluasi_(ctx, RUTE_EVALUASI[cmd]);
  if (cmd === "/evaluasi") {
    // "/evaluasi kemarin", "/evaluasi minggulalu"; selain itu bulan lalu
    var periode = parts[1] === "kemarin" || parts[1] === "minggulalu" ? parts[1] : "bulanlalu";
    return kirimEvaluasi_(ctx, periode);
  }

  var perintah = {
    "/start": function () { kirimMenu_(ctx); },
    "/menu": function () { kirimMenu_(ctx); },
    "/cara_input": function () { sendCaraInput(ctx); },
    "/gajian": function () { sendMessage(chatId, aturGajian_(ctx, parts[1])); },
    "/cari": function () { perintahCari_(ctx, msgText); },
    "/budget": function () { perintahBudget_(ctx, msgText); },
    "/cerewet": function () { sendMessage(chatId, aturCerewet_(ctx, parts[1])); },
    "/saldo": function () { perintahSaldo_(ctx, msgText); },
    "/nama": function () { sendMessage(chatId, aturNama_(ctx, msgText)); },
    "/pengingat": function () { sendMessage(chatId, aturPengingat_(ctx, parts[1])); },
    "/rekap": function () { sendMessage(chatId, aturRekap_(ctx, parts[1])); },
    "/rutin": function () { perintahRutin_(ctx, msgText); },
    "/hutang": function () { kirimHutang_(ctx, ""); },
    "/pindahakun": function () { perintahPindahAkun_(ctx, msgText); },
    "/panduan": function () { sendCaraInput(ctx); },
    "/daftar": function () { sendMessage(chatId, "Akunmu sudah aktif terdaftar sebagai <b>" + user.Role + "</b> kok. Siap dipakai!"); },
    "/ringkasan": function () { kirimLaporan_(ctx, [msgText, false]); },
    "/detail": function () { kirimLaporan_(ctx, [msgText, true]); },
    "/ekspor": function () { kirimEkspor_(ctx); },
    "/download": function () { kirimEkspor_(ctx); },
    "/excel": function () { kirimEkspor_(ctx); },
    "/ringkasankhusus": function () { sendMessage(chatId, handleLaporanKhusus_(msgText, user, false)); },
    "/detailkhusus": function () { sendMessage(chatId, handleLaporanKhusus_(msgText, user, true)); },
    "/hapus": function () { sendMessage(chatId, handleHapusTransaksi_(msgText, user)); },
    "/edit": function () { sendMessage(chatId, handleEditTransaksi_(msgText, user)); },
    "/tambahuser": function () { sendMessage(chatId, handleTambahUser_(msgText, user)); },
    "/hapususer": function () { sendMessage(chatId, handleHapusUser_(msgText, user)); },
    "/users": function () { kirimPanelUsers_(chatId, user); }
  };
  if (perintah[cmd]) return perintah[cmd]();

  catatRiwayat_(chatId, "User", msgText);

  // Pindah dompet: transfer, tarik/setor tunai, top up
  var pindah = parsePindahDompet_(msgText, getDaftarDompetUser_(chatId));
  if (pindah) return catatPindahDompet_(ctx, pindah);

  // Format baku (sebaris / multiline)
  var data = parseInputTransaction_(msgText);
  if (data) {
    var tgl = hariIni_();
    var parsedTgl = data.Tanggal ? parseTanggalDDMMYYYY_(data.Tanggal) : null;
    if (parsedTgl) tgl = pad2_(parsedTgl.day) + "/" + pad2_(parsedTgl.month) + "/" + parsedTgl.year;
    return catatDanKirim_(ctx, null, tgl, {
      jenis: data.Jenis, nominal: data.Uang, dompet: data.Dompet, kategori: data.Kategori || "-", detail: data.Detail || "-"
    });
  }

  // Kelihatannya mau mencatat, tapi formatnya kurang
  if (cmd === "masuk" || cmd === "keluar" || msgText.indexOf(":") !== -1) {
    return sendMessage(chatId, responSalahFormat_(msgText));
  }

  // Teks bebas: AI menentukan apakah ini transaksi atau obrolan
  ketik_(chatId);
  // Jika user me-reply pesan transaksi, transaksi itulah yang dimaksud ("ubah jadi 30rb").
  var balasan = message.reply_to_message;
  ctx.tokenBalasan = balasan ? ambilTokenBalasan_(balasan.text || balasan.caption) : null;
  var txBalasan = ctx.tokenBalasan ? cariTransaksiMilik_(ctx.tokenBalasan, user, "mengubah") : null;
  var konteks = txBalasan && typeof txBalasan !== "string"
    ? txBalasan.data[3] + " Rp " + rp_(txBalasan.data[5]) + ", dompet " + txBalasan.data[4] + ", kategori " + txBalasan.data[6] + ", detail " + txBalasan.data[7]
    : "";

  var ai = prosesPesanDenganGemini_(msgText, user, konteks);
  if (ai.tipe === "transfer") return catatPindahDompet_(ctx, ai);
  if (ai.tipe === "ubah") return ubahTransaksi_(ctx, ai.ubah);
  if (ai.tipe === "cari") return cariTransaksi_(ctx, ai.kata, ai.periode);
  if (ai.tipe === "hutang") return catatHutang_(ctx, ai);
  if (ai.tipe === "konsultasi") return ai.harga > 0 ? kirimKonsultasi_(ctx, ai) : tanyaHarga_(ctx, ai);
  if (ai.tipe === "transaksi") {
    return ai.transaksi.forEach(function (tx) { catatDanKirim_(ctx, null, tx.tanggal, tx); });
  }
  catatRiwayat_(chatId, "Meri", ai.pesan);
  sendMessage(chatId, esc_(ai.pesan));
}

function hariIni_() {
  return Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");
}

// Tanggal dd/MM/yyyy dari AI/struk. Kosong, tidak valid, atau di masa depan -> hari ini.
function tanggalTransaksi_(teks) {
  var m = String(teks || "").trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (!m) return hariIni_();
  var d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d > new Date()) return hariIni_();
  return pad2_(d.getDate()) + "/" + pad2_(d.getMonth() + 1) + "/" + d.getFullYear();
}

// Ambil token dari teks pesan bot yang di-reply ("🔖 AB12C", atau format lama "Token: AB12C").
function ambilTokenBalasan_(teks) {
  var m = String(teks || "").match(/(?:🔖|Token:)\s*([A-Z0-9]{4,})/);
  return m ? m[1] : null;
}

// ==========================================
// AKSI BERSAMA
// ==========================================

// dataTombol: tombol yang ditekan (untuk tombol "Kembali"); kosong jika dari perintah teks.
function kirimLaporan_(ctx, rute, dataTombol) {
  var teks = routerRingkasanDanDetail_(rute[0], ctx.user, rute[1]);
  tampilkan_(ctx, teks, ctx.messageId ? tombolKembali_(dataTombol) : null);
}

function kirimEvaluasi_(ctx, periode, dataTombol) {
  ketik_(ctx.chatId);
  var rekap = getRekapPeriodeEvaluasi_(ctx.chatId, periode);
  var teks = "💡 <b>Evaluasi " + LABEL_EVALUASI[periode] + "</b>\n\n" + generateAnalisisKeuanganGemini_(rekap, ctx.user);
  tampilkan_(ctx, teks, ctx.messageId ? tombolKembali_(dataTombol) : null);
}

function kirimEkspor_(ctx) {
  ketik_(ctx.chatId, "upload_document");
  kirimFileExcelUser_(ctx.chatId, ctx.user.Nama);
}

// Ringkasan satu transaksi. tx: { jenis, nominal, dompet, kategori, detail }
function pesanTersimpan_(kalimat, tx, token) {
  var keterangan = esc_(tx.kategori) + (tx.detail && tx.detail !== "-" ? " — " + esc_(tx.detail) : "");
  return kalimat + "\n\n" +
    "<b>" + esc_(normalizeJenis_(tx.jenis) || tx.jenis) + " Rp " + rp_(tx.nominal) + "</b> • " + esc_(normalizeDompet_(tx.dompet)) + "\n" +
    "🏷️ " + keterangan + "\n" +
    (tx.tanggal && tx.tanggal !== hariIni_() ? "📅 " + tx.tanggal + "\n" : "") +
    "🔖 <code>" + token + "</code>";
}

function tombolTx_(token) {
  return [
    [{ text: "✏️ Edit", callback_data: "edtx_" + token }, { text: "💳 Ganti Dompet", callback_data: "gdtx_" + token }],
    [{ text: "🗑️ Hapus", callback_data: "deltx_" + token }]
  ];
}

// Simpan transaksi lalu tampilkan konfirmasi + tombol Edit/Ganti Dompet/Hapus.
// kunciTemplate: kunci TEMPLATE_ untuk kalimat pembuka; null = pilih otomatis dari jenis.
function catatDanKirim_(ctx, kunciTemplate, tanggal, tx) {
  var res = simpanBaris_(tanggal, tx.jenis, tx.dompet, tx.nominal, tx.kategori, tx.detail, ctx.chatId, ctx.username, ctx.user.Nama);
  var kunci = kunciTemplate || (normalizeJenis_(tx.jenis) === "Masuk" ? "simpanMasuk" : "simpanKeluar");
  simpanSementara_("terakhir_" + ctx.chatId, res.token); // untuk "yang tadi ..." tanpa reply
  catatRiwayat_(ctx.chatId, "Meri", "mencatat " + tx.jenis + " Rp " + rp_(tx.nominal) + " " + normalizeDompet_(tx.dompet) + " (" + tx.kategori + ", token " + res.token + ")");
  tampilkan_(ctx, pesanTersimpan_(pilih_(kunci), tx, res.token), tombolTx_(res.token));
  kirimKomentar_(ctx, tx, res.token);
  selamatStreak_(ctx, res.token);
}

// Simpan pindah dompet: Keluar dari asal + Masuk ke tujuan (+ biaya admin), semua dengan token yang sama.
// p: { nominal, dari, ke, biaya }. Hasil: token.
function simpanPindahDompet_(p, chatId, username, nama) {
  var token = generateTokenTransaksi_();
  var tgl = hariIni_();
  var detail = normalizeDompet_(p.dari) + " → " + normalizeDompet_(p.ke);
  simpanBaris_(tgl, "Keluar", p.dari, p.nominal, KATEGORI_PINDAH, detail, chatId, username, nama, token);
  simpanBaris_(tgl, "Masuk", p.ke, p.nominal, KATEGORI_PINDAH, detail, chatId, username, nama, token);
  if (p.biaya > 0) simpanBaris_(tgl, "Keluar", p.dari, p.biaya, "Biaya Admin", "Admin " + detail, chatId, username, nama, token);
  return token;
}

function catatPindahDompet_(ctx, p) {
  var token = simpanPindahDompet_(p, ctx.chatId, ctx.username, ctx.user.Nama);
  var dari = normalizeDompet_(p.dari), ke = normalizeDompet_(p.ke);
  catatRiwayat_(ctx.chatId, "Meri", "mencatat pindah dompet Rp " + rp_(p.nominal) + " " + dari + " ke " + ke + " (token " + token + ")");
  var pesan = pilih_("pindah", { nominal: "Rp " + rp_(p.nominal), dari: esc_(dari), ke: esc_(ke) }) + "\n" +
    "Ini bukan pengeluaran, jadi nggak dihitung sebagai belanja 👍" +
    (p.biaya > 0 ? "\nBiaya adminnya Rp " + rp_(p.biaya) + " aku catat sebagai pengeluaran." : "") + "\n\n" +
    "🔖 <code>" + token + "</code>";
  tampilkan_(ctx, pesan, [[{ text: "🗑️ Hapus", callback_data: "deltx_" + token }]]);
  var minus = cekSaldoMinus_(milik_(getDashboardRows_(), ctx.user, false), dari, Number(p.nominal) + Number(p.biaya || 0));
  if (minus) sendMessage(ctx.chatId, minus);
  selamatStreak_(ctx, token);
}

// ==========================================
// SALDO & PENYESUAIAN SALDO
// ==========================================

// /saldo            -> saldo tercatat per dompet
// /saldo bca 2,5jt  -> samakan saldo BCA tercatat dengan saldo nyata. Selisihnya dicatat sebagai penyesuaian
//                      (netral: mengubah saldo, tapi bukan pemasukan/pengeluaran).
function perintahSaldo_(ctx, msgText) {
  var kata = msgText.trim().split(/\s+/).slice(1);
  var perDompet = hitungPerDompet_(milik_(getDashboardRows_(), ctx.user, false)).perDompet;
  if (!kata.length) return sendMessage(ctx.chatId, teksSaldo_(perDompet));

  var akhir = kata[kata.length - 1];
  var target = parseNominal_(akhir) > 0 || /^(rp)?0+$/i.test(akhir) ? parseNominal_(kata.pop()) : null;
  if (target === null || !kata.length) {
    return sendMessage(ctx.chatId, "Formatnya: <code>/saldo [dompet] [saldo asli sekarang]</code>\nContoh: <code>/saldo bca 2,5jt</code>");
  }

  var dompet = normalizeDompet_(kata.join(" "));
  var sekarang = perDompet[dompet] ? perDompet[dompet].masuk - perDompet[dompet].keluar : 0;
  var selisih = target - sekarang;
  if (!selisih) return sendMessage(ctx.chatId, "Saldo " + esc_(dompet) + " di catatanku sudah Rp " + rp_(target) + ", sama persis 👍");

  var res = simpanBaris_(hariIni_(), selisih > 0 ? "Masuk" : "Keluar", dompet, Math.abs(selisih), KATEGORI_PENYESUAIAN,
    "Saldo jadi Rp " + rp_(target), ctx.chatId, ctx.username, ctx.user.Nama);
  sendMessageWithKeyboard(ctx.chatId,
    "⚖️ Oke, saldo <b>" + esc_(dompet) + "</b> sekarang Rp " + rp_(target) + " (penyesuaian " + (selisih > 0 ? "+" : "-") + "Rp " + rp_(Math.abs(selisih)) + ").\n" +
    "Ini bukan pemasukan/pengeluaran, jadi nggak ikut dihitung di laporan 👍\n\n🔖 <code>" + res.token + "</code>",
    [[{ text: "🗑️ Hapus", callback_data: "deltx_" + res.token }]]);
}

function teksSaldo_(perDompet) {
  var dompet = Object.keys(perDompet).sort();
  if (!dompet.length) return "Belum ada saldo yang tercatat. Mulai dengan saldo asli tiap dompet, misalnya:\n<code>/saldo bca 2,5jt</code>\n<code>/saldo cash 300rb</code>";
  var teks = "💼 <b>Saldo tercatat</b>\n<pre>";
  dompet.forEach(function (d) {
    teks += esc_(padRight_(d, 12)) + ": Rp " + padLeft_(rp_(perDompet[d].masuk - perDompet[d].keluar), 13) + "\n";
  });
  return teks + GARIS_ + "\n" + padRight_("TOTAL", 12) + ": Rp " + padLeft_(rp_(totalSaldo_(perDompet)), 13) + "\n</pre>\n" +
    "Kalau ada yang beda dengan saldo asli, samakan pakai:\n<code>/saldo bca 2,5jt</code>";
}

// ==========================================
// STRUK
// ==========================================

// file: { id, mime } dari foto atau dokumen (gambar/PDF). caption: teks yang dikirim bersama file.
function prosesFotoStruk_(ctx, file, caption) {
  var chatId = ctx.chatId;
  ketik_(chatId);

  var blob = getTelegramImageBlob_(file.id);
  if (!blob) return sendMessage(chatId, "Filenya gagal aku unduh nih, coba kirim ulang ya 🙏");

  var daftar = getDaftarDompetUser_(chatId);
  var struk = parseStrukWithGemini_(blob, file.mime, caption, daftar);
  if (!struk || struk.error) {
    Logger.log("Struk gagal dibaca: " + (struk ? struk.error : "kosong"));
    // PDF hanya bisa dibaca Gemini; jika Gemini sedang gagal, AI cadangan tidak bisa membantu.
    if (file.mime === "application/pdf" && struk && /^Google API|Respons/.test(struk.error)) {
      return sendMessage(chatId, "PDF-nya belum bisa aku baca sekarang 🙏 Coba kirim screenshot atau foto struknya ya.");
    }
    return sendMessage(chatId, pilih_("strukGagal"));
  }
  var tx = { jenis: struk.jenis, nominal: struk.nominal, kategori: struk.kategori, detail: struk.detail, tanggal: tanggalTransaksi_(struk.tanggal) };

  // Dompet sudah disebut di caption ("pake BRI"): langsung catat, tidak perlu pilih.
  if (struk.dompetDariCatatan) {
    tx.dompet = struk.dompet;
    return catatDanKirim_(ctx, "simpanStruk", tx.tanggal, tx);
  }

  // Tebakan dompet (dari metode bayar di struk) ditaruh paling depan.
  if (struk.dompet) daftar = [struk.dompet].concat(daftar.filter(function (d) { return d !== struk.dompet; }));
  tx.dompet = daftar;
  tx.tebakan = struk.dompet;

  // Data struk disimpan di cache; tombol hanya membawa ID pendek (batas callback_data 64 byte).
  var sid = generateTokenTransaksi_();
  simpanSementara_("struk_" + sid, tx);
  tampilkanStruk_(ctx, sid, tx.jenis);
}

// Konfirmasi struk: pilih dompet dalam satu langkah, plus tombol untuk membalik jenis (keluar/masuk).
function tampilkanStruk_(ctx, sid, jenis) {
  var struk = ambilSementara_("struk_" + sid);
  if (!struk) return sendMessage(ctx.chatId, "Data struk ini sudah kedaluwarsa. Kirim ulang fotonya ya 🙏");

  var kb = tombolDompetStruk_(sid, jenis, struk.dompet);
  if (struk.tebakan) kb[0][0].text = "⭐ " + struk.tebakan;
  var lawan = jenis === "Masuk" ? "Keluar" : "Masuk";
  kb[kb.length - 1].unshift({ text: "🔄 Ini uang " + lawan.toLowerCase(), callback_data: "jenis_struk_" + sid + "_" + lawan });

  tampilkan_(ctx,
    "🧾 Ketemu! " + esc_(struk.detail) + " • " + struk.tanggal + "\n" +
    "<b>" + jenis + " Rp " + rp_(struk.nominal) + "</b> • " + esc_(struk.kategori) + "\n\n" +
    (struk.tebakan ? "Kelihatannya pakai <b>" + esc_(struk.tebakan) + "</b> ya? " : "") +
    (jenis === "Masuk" ? "Masuk ke dompet mana?" : "Bayarnya pakai apa?"),
    kb);
}

// Langkah 2: user memilih dompet -> simpan transaksi
function tombolSimpanStruk_(ctx, sid, jenis, idxDompet) {
  var struk = ambilSementara_("struk_" + sid);
  var dompet = struk && struk.dompet ? struk.dompet[idxDompet] : null;
  if (!dompet) {
    return sendMessage(ctx.chatId, "⚠️ Data struk ini sudah kedaluwarsa atau sudah tersimpan. Kirim ulang fotonya kalau belum tercatat.");
  }
  // Hapus dari cache supaya tombol yang ditekan dua kali tidak mencatat dua kali.
  CacheService.getScriptCache().remove("struk_" + sid);

  catatDanKirim_(ctx, "simpanStruk", struk.tanggal || hariIni_(), {
    jenis: jenis, nominal: struk.nominal, dompet: dompet, kategori: struk.kategori, detail: struk.detail, tanggal: struk.tanggal
  });
}

// ==========================================
// UBAH TRANSAKSI
// ==========================================

// Tulis field yang ada di `ubah` ke baris transaksi (Kolom D..H). Hasil: data baris setelah diubah.
function perbaruiTransaksi_(tx, ubah) {
  var d = tx.data.slice();
  if (ubah.jenis) d[3] = normalizeJenis_(ubah.jenis) || d[3];
  if (ubah.dompet) d[4] = normalizeDompet_(ubah.dompet);
  if (ubah.nominal) d[5] = ubah.nominal;
  if (ubah.kategori) d[6] = ubah.kategori;
  if (ubah.detail) d[7] = ubah.detail;
  tx.sheet.getRange(tx.rows[0], 4, 1, 5).setValues([d.slice(3, 8)]);
  resetBaris_();
  return d;
}

function dataKeTx_(d) {
  return { jenis: d[3], nominal: d[5], dompet: d[4], kategori: d[6], detail: d[7] };
}

// Ubah lewat kalimat bebas: transaksi yang di-reply, atau transaksi terakhir yang dicatat.
function ubahTransaksi_(ctx, ubah) {
  var token = ctx.tokenBalasan || ambilSementara_("terakhir_" + ctx.chatId);
  if (!token) return sendMessage(ctx.chatId, "Transaksi yang mana ya? Balas (reply) pesan transaksinya, lalu tulis perubahannya 🙏");

  var tx = cariTransaksiMilik_(token, ctx.user, "mengubah");
  if (typeof tx === "string") return sendMessage(ctx.chatId, tx);
  if (tx.rows.length > 1) return sendMessage(ctx.chatId, "🔁 Pindah dompet nggak bisa diubah. Hapus lalu catat ulang ya.");

  var d = perbaruiTransaksi_(tx, ubah);
  catatRiwayat_(ctx.chatId, "Meri", "mengubah transaksi token " + token);
  sendMessageWithKeyboard(ctx.chatId, pesanTersimpan_(pilih_("edit"), dataKeTx_(d), token), tombolTx_(token));
}

// ==========================================
// TOMBOL DI BAWAH TRANSAKSI TERSIMPAN
// ==========================================

// ✏️ Edit: kirim perintah /edit berisi data sekarang, tinggal disalin, diubah, lalu dikirim.
function tombolEditTx_(ctx, token) {
  var tx = cariTransaksiMilik_(token, ctx.user, "mengedit");
  if (typeof tx === "string") return sendMessage(ctx.chatId, tx);
  if (tx.rows.length > 1) return sendMessage(ctx.chatId, "🔁 Pindah dompet nggak bisa di-edit. Hapus lalu catat ulang ya.");
  var d = tx.data;
  sendMessage(ctx.chatId, "Salin pesan di bawah, ubah bagian yang salah, lalu kirim ya ✏️\n\n<code>" +
    esc_(["/edit", token, d[3], d[5], d[4], d[6], d[7]].join(" ")) + "</code>");
}

// 💳 Ganti Dompet: ganti tombol di pesan yang sama dengan pilihan dompet.
function tombolGantiDompet_(ctx, token) {
  var daftar = getDaftarDompetUser_(ctx.chatId);
  simpanSementara_("gd_" + token, daftar); // tombol hanya membawa nomor urut dompet
  postTelegram_("editMessageReplyMarkup", {
    chat_id: ctx.chatId,
    message_id: ctx.messageId,
    reply_markup: { inline_keyboard: tombolPilihDompet_(daftar, "gdset_" + token + "_").concat(tombolTx_(token).slice(1)) }
  });
}

function tombolSetDompet_(ctx, token, idx) {
  var daftar = ambilSementara_("gd_" + token);
  var dompet = daftar ? daftar[idx] : null;
  if (!dompet) return sendMessage(ctx.chatId, "Pilihan dompetnya sudah kedaluwarsa. Tekan 💳 Ganti Dompet lagi ya.");

  var tx = cariTransaksiMilik_(token, ctx.user, "mengubah");
  if (typeof tx === "string") return sendMessage(ctx.chatId, tx);
  if (tx.rows.length > 1) return sendMessage(ctx.chatId, "🔁 Dompet di pindah dompet nggak bisa diganti. Hapus lalu catat ulang ya.");

  var d = perbaruiTransaksi_(tx, { dompet: dompet });
  tampilkan_(ctx, pesanTersimpan_(pilih_("edit"), dataKeTx_(d), token), tombolTx_(token));
}

// ==========================================
// AKUN: USERNAME, NAMA PANGGILAN, PINDAH AKUN
// ==========================================

// Username Telegram berubah -> perbarui kolom A Users (tanpa @), supaya perintah admin "@username" tetap menemukan user.
// Username dihapus di Telegram -> kolom A dibiarkan.
function sinkronUsername_(ctx) {
  if (!ctx.user || !ctx.username) return;
  if (normalizeUsername_(ctx.user.Username) === normalizeUsername_(ctx.username)) return;
  getUsersSheet_().getRange(ctx.user.rowIndex, 1).setValue(ctx.username.replace(/^@+/, ""));
  ctx.user.Username = ctx.username;
}

// /nama Budi -> nama panggilan (kolom C). Tidak ditimpa nama Telegram, karena bisa saja diatur admin.
function aturNama_(ctx, msgText) {
  var nama = msgText.trim().split(/\s+/).slice(1).join(" ").substring(0, 40);
  if (!nama) return "Sekarang aku panggil kamu <b>" + esc_(ctx.user.Nama) + "</b>. Mau diganti? Contoh: <code>/nama Budi</code>";
  getUsersSheet_().getRange(ctx.user.rowIndex, 3).setValue(aman_(nama));
  return "Oke, mulai sekarang aku panggil kamu <b>" + esc_(nama) + "</b> 😊";
}

var BERLAKU_KODE_PINDAH_ = 1800; // detik (30 menit)

// /pindahakun                    -> (akun lama) minta kode untuk diklaim akun baru
// /pindahakun <id lama> <id baru> -> (admin) pindahkan data akun yang hilang
function perintahPindahAkun_(ctx, msgText) {
  var arg = msgText.trim().split(/\s+/).slice(1);
  if (arg.length >= 2) {
    if (!isAdmin_(ctx.user)) return sendMessage(ctx.chatId, "❌ Memindahkan akun orang lain khusus admin/superadmin.");
    var hasil = pindahkanDataAkun_(arg[0], arg[1], ctx.user, "");
    if (typeof hasil === "string") return sendMessage(ctx.chatId, hasil);
    sendMessage(ctx.chatId, "✅ Data akun <code>" + esc_(arg[0]) + "</code> sudah dipindah ke <code>" + esc_(arg[1]) + "</code> (" + hasil.transaksi + " transaksi, " + hasil.budget + " budget).");
    sendMessage(arg[1], "✅ Data dari akun lamamu sudah dipindahkan admin ke akun ini. Cek dengan /saldo ya.");
    return;
  }

  // Kode 6 karakter, sekali pakai, disimpan di cache selama 30 menit.
  var kode = generateTokenTransaksi_() + generateTokenTransaksi_().charAt(0);
  CacheService.getScriptCache().put("pindah_" + kode, String(ctx.chatId), BERLAKU_KODE_PINDAH_);
  sendMessage(ctx.chatId,
    "🔁 <b>Pindah ke akun Telegram lain</b>\n\n" +
    "Dari akun <b>baru</b>, kirim pesan ini ke aku (berlaku 30 menit):\n<code>/klaim " + kode + "</code>\n\n" +
    "Semua transaksi, budget, dan pengaturanmu akan pindah ke akun baru, dan akun ini <b>tidak bisa dipakai lagi</b>.\n" +
    "Jangan bagikan kode ini ke orang lain ⚠️");
}

// /klaim KODE dari akun baru.
function klaimAkun_(ctx, kode) {
  var kunci = "pindah_" + String(kode || "").toUpperCase();
  var lama = kode ? CacheService.getScriptCache().get(kunci) : null;
  if (!lama) return sendMessage(ctx.chatId, "Kodenya salah atau sudah kedaluwarsa 🙏 Minta kode baru dengan /pindahakun dari akun lama.");
  if (String(lama) === String(ctx.chatId)) return sendMessage(ctx.chatId, "Kode ini harus diklaim dari akun Telegram yang <b>baru</b>, bukan dari akun ini.");

  var hasil = pindahkanDataAkun_(lama, ctx.chatId, null, ctx.username);
  if (typeof hasil === "string") return sendMessage(ctx.chatId, hasil);
  CacheService.getScriptCache().remove(kunci); // sekali pakai

  sendMessage(ctx.chatId, "🎉 Pindah akun berhasil! " + hasil.transaksi + " transaksi dan " + hasil.budget + " budget sudah ada di akun ini. Cek dengan /saldo ya.");
  sendMessage(lama, "🔁 Datamu sudah dipindah ke akun Telegram baru. Akun ini tidak bisa dipakai lagi untuk Meri.");
}

// ==========================================
// KELOLA PENGGUNA (TOMBOL)
// ==========================================

// Cari baris user berdasarkan Chat ID. Hasil: { sheet, row (1-indexed), data } atau null.
function cariUser_(targetChatId) {
  var sheet = getUsersSheet_();
  var rows = sheet.getDataRange().getValues();
  for (var r = 1; r < rows.length; r++) {
    if (String(rows[r][1]).trim() === String(targetChatId)) return { sheet: sheet, row: r + 1, data: rows[r] };
  }
  return null;
}

function tombolKelolaUser_(ctx, targetChatId) {
  if (!isAdmin_(ctx.user)) return sendMessage(ctx.chatId, "❌ Akses ditolak.");

  var target = cariUser_(targetChatId);
  if (!target) return sendMessage(ctx.chatId, "⚠️ Pengguna tidak ditemukan di database.");

  var tUname = String(target.data[0] || "").replace(/^@+/, "");
  var textPilihan = "⚙️ <b>KELOLA PENGGUNA:</b>\n\n" +
    "• <b>Nama:</b> " + esc_(String(target.data[2] || "-")) + "\n" +
    "• <b>Username:</b> " + (tUname ? "@" + esc_(tUname) : "-") + "\n" +
    "• <b>Chat ID:</b> <code>" + targetChatId + "</code>\n" +
    "• <b>Role Saat Ini:</b> <b>" + esc_(String(target.data[3] || "user")) + "</b>\n\n" +
    "Pilih tindakan:";

  var kb = [[{ text: "👤 Set sbg User", callback_data: "setr_" + targetChatId + "_user" }]];

  // Hanya Superadmin yang boleh menaikkan/menurunkan Admin & Superadmin
  if (ctx.user.Role === "superadmin") {
    kb.push([
      { text: "🛡️ Set sbg Admin", callback_data: "setr_" + targetChatId + "_admin" },
      { text: "👑 Set sbg Superadmin", callback_data: "setr_" + targetChatId + "_superadmin" }
    ]);
    kb.push([{ text: "🗑️ Hapus Pengguna Ini", callback_data: "delu_confirm_" + targetChatId }]);
  }
  kb.push([{ text: "🔙 Kembali ke Daftar", callback_data: "btn_users_list" }]);

  sendMessageWithKeyboard(ctx.chatId, textPilihan, kb);
}

function tombolSetRole_(ctx, targetChatId, roleBaru) {
  if (!isAdmin_(ctx.user)) return sendMessage(ctx.chatId, "❌ Akses ditolak.");
  if (ctx.user.Role === "admin" && roleBaru !== "user") {
    return sendMessage(ctx.chatId, "❌ Admin biasa tidak bisa mengangkat admin lain.");
  }

  var target = cariUser_(targetChatId);
  if (!target) return sendMessage(ctx.chatId, "⚠️ Gagal menemukan data akun.");
  if (!bolehKelola_(ctx.user, { Role: target.data[3] })) {
    return sendMessage(ctx.chatId, "❌ Admin hanya bisa mengubah pengguna dengan role 'user'.");
  }

  target.sheet.getRange(target.row, 4).setValue(roleBaru);
  sendMessage(ctx.chatId, "✅ Role untuk ID <code>" + targetChatId + "</code> berhasil diubah menjadi <b>" + roleBaru + "</b>.");
  sendMessage(targetChatId, "ℹ️ Role akunmu telah diubah menjadi <b>" + roleBaru + "</b> oleh pengelola.");
}

function tombolHapusUser_(ctx, targetChatId) {
  if (ctx.user.Role !== "superadmin") return sendMessage(ctx.chatId, "❌ Hanya Superadmin yang berhak menghapus pengguna.");
  if (String(targetChatId) === String(ctx.chatId)) return sendMessage(ctx.chatId, "⚠️ Kamu tidak bisa menghapus akunmu sendiri.");

  var target = cariUser_(targetChatId);
  if (!target) return sendMessage(ctx.chatId, "⚠️ Akun tidak ditemukan.");

  target.sheet.deleteRow(target.row);
  sendMessage(ctx.chatId, "🗑️ Pengguna dengan ID <code>" + targetChatId + "</code> berhasil dihapus dari sistem.");
  sendMessage(targetChatId, "⚠️ Akses akunmu ke bot ini telah dinonaktifkan oleh Superadmin.");
}

// ==========================================
// PERSETUJUAN PENDAFTARAN (TOMBOL)
// ==========================================

// Langkah 1: admin menekan "Setujui" -> tampilkan pilihan role
function tombolPilihRolePendaftar_(ctx, targetChatId) {
  if (!isAdmin_(ctx.user)) return sendMessage(ctx.chatId, "❌ Akses ditolak. Hanya admin yang berhak memproses pendaftaran.");

  var kb = [[{ text: "👤 User Biasa", callback_data: "appr_role_user_" + targetChatId }]];
  if (ctx.user.Role === "superadmin") {
    kb.push([
      { text: "🛡️ Admin", callback_data: "appr_role_admin_" + targetChatId },
      { text: "👑 Superadmin", callback_data: "appr_role_superadmin_" + targetChatId }
    ]);
  }
  kb.push([{ text: "🔙 Batalkan", callback_data: "cancel_appr" }]);

  sendMessageWithKeyboard(ctx.chatId, "Pilih role untuk <b>" + esc_(ambilPendaftar_(targetChatId).nama) + "</b> (ID: <code>" + targetChatId + "</code>):", kb);
}

// Langkah 2: admin memilih role -> simpan ke sheet Users
function tombolSetujuiPendaftar_(ctx, role, targetChatId) {
  if (!isAdmin_(ctx.user)) return sendMessage(ctx.chatId, "❌ Akses ditolak.");
  if (ctx.user.Role === "admin" && role !== "user") {
    return sendMessage(ctx.chatId, "❌ Admin biasa hanya bisa menyetujui sebagai 'user'.");
  }

  var pendaftar = ambilPendaftar_(targetChatId);
  var uname = pendaftar.username && pendaftar.username !== "-" ? pendaftar.username.replace(/^@+/, "").trim() : "-"; // simpan tanpa @

  var target = cariUser_(targetChatId);
  if (target) {
    if (!bolehKelola_(ctx.user, { Role: target.data[3] })) {
      return sendMessage(ctx.chatId, "❌ Admin hanya bisa mengubah pengguna dengan role 'user'.");
    }
    target.sheet.getRange(target.row, 1).setValue(uname);
    target.sheet.getRange(target.row, 3).setValue(aman_(pendaftar.nama));
    target.sheet.getRange(target.row, 4).setValue(role);
  } else {
    var tgl = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss");
    isiBarisUser_([uname, "'" + targetChatId, aman_(pendaftar.nama), role, tgl]);
  }

  PropertiesService.getScriptProperties().deleteProperty("daftar_" + targetChatId);
  sendMessage(ctx.chatId, "✅ <b>Pendaftaran Berhasil!</b>\n" +
    "• Nama: <b>" + esc_(pendaftar.nama) + "</b>\n" +
    "• Role: <b>" + role + "</b>\n" +
    "• Chat ID: <code>" + targetChatId + "</code>");
  kirimSambutan_(targetChatId, pendaftar.nama, role);
}

function tombolTolakPendaftar_(ctx, targetChatId) {
  if (!isAdmin_(ctx.user)) return sendMessage(ctx.chatId, "❌ Akses ditolak.");
  PropertiesService.getScriptProperties().deleteProperty("daftar_" + targetChatId);
  sendMessage(ctx.chatId, "❌ Pendaftaran akun ID <code>" + targetChatId + "</code> telah ditolak.");
  sendMessage(targetChatId, "Mohon maaf, permohonan pendaftaran akunmu belum disetujui oleh admin.");
}

// Tulis user baru ke baris kosong pertama di sheet Users, atau di paling bawah.
function isiBarisUser_(barisBaru) {
  var sheet = getUsersSheet_();
  var rows = sheet.getDataRange().getValues();
  for (var r = 1; r < rows.length; r++) {
    if (!String(rows[r][0]).trim() && !String(rows[r][1]).trim()) {
      sheet.getRange(r + 1, 1, 1, barisBaru.length).setValues([barisBaru]);
      return;
    }
  }
  sheet.appendRow(barisBaru);
}

// ==========================================
// PERINTAH /tambahuser
// ==========================================
function handleTambahUser_(msgText, caller) {
  if (!isAdmin_(caller)) {
    return "❌ Akses ditolak. Hanya Admin atau Superadmin yang dapat menambah pengguna.";
  }

  var parts = msgText.split(" ").filter(Boolean);
  if (parts.length < 3) {
    return "Formatnya begini ya:\n" +
      "• Format: <code>/tambahuser [id/username] [role] [nama_lengkap]</code>\n" +
      "• Contoh: <code>/tambahuser 1020532606 user Irfani Putri</code>";
  }

  var targetInput = parts[1].trim();
  var newRole = parts[2].toLowerCase();
  var customName = parts.slice(3).join(" ").trim();

  if (newRole !== "user" && newRole !== "admin" && newRole !== "superadmin") {
    return "⚠️ Role harus 'user', 'admin', atau 'superadmin'.";
  }
  if (caller.Role === "admin" && newRole !== "user") {
    return "❌ Admin biasa hanya dapat menambahkan role 'user'.";
  }

  var sheet = getUsersSheet_();
  var data = sheet.getDataRange().getValues();
  var isNumericId = /^\d+$/.test(targetInput);
  var targetUsername = isNumericId ? "" : normalizeUsername_(targetInput);
  var targetChatId = isNumericId ? targetInput : "";

  // Sudah terdaftar: perbarui role (dan nama jika diberikan)
  for (var i = 1; i < data.length; i++) {
    var cocok = isNumericId
      ? String(data[i][1] || "").trim() === targetChatId
      : targetUsername && normalizeUsername_(data[i][0]) === targetUsername;
    if (cocok) {
      if (!bolehKelola_(caller, { Role: data[i][3] })) return "❌ Admin hanya bisa mengubah pengguna dengan role 'user'.";
      sheet.getRange(i + 1, 4).setValue(newRole);
      if (customName) sheet.getRange(i + 1, 3).setValue(customName);
      return "✅ Peran pengguna <b>" + esc_(customName || targetInput) + "</b> berhasil diperbarui menjadi <b>" + newRole + "</b>.";
    }
  }

  // Pengguna baru
  var dispName = customName || (isNumericId ? ("User " + targetChatId) : targetUsername);
  isiBarisUser_([
    targetUsername || "-",
    targetChatId ? "'" + targetChatId : "",
    dispName,
    newRole,
    Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss")
  ]);

  if (targetChatId) {
    kirimSambutan_(targetChatId, dispName, newRole);
  }
  return "✅ Pengguna <b>" + esc_(dispName) + "</b> berhasil didaftarkan sebagai <b>" + newRole + "</b>.";
}

// ==========================================
// PARSER INPUT TRANSAKSI
// ==========================================
function parseInputTransaction_(text) {
  if (text.indexOf(":") !== -1) {
    var res = {};
    text.split("\n").forEach(function (l) {
      var p = l.split(":");
      if (p.length < 2) return;
      var k = p[0].trim().toLowerCase();
      var v = p.slice(1).join(":").trim();

      if (k.indexOf("jenis") !== -1 || k.indexOf("tipe") !== -1) res.Jenis = normalizeJenis_(v);
      if (k.indexOf("dompet") !== -1 || k.indexOf("rekening") !== -1 || k.indexOf("akun") !== -1) res.Dompet = v;
      if (k.indexOf("uang") !== -1 || k.indexOf("nominal") !== -1 || k.indexOf("total") !== -1 || k.indexOf("jumlah") !== -1) res.Uang = String(parseNominal_(v) || "");
      if (k.indexOf("kategori") !== -1 || k.indexOf("kat") !== -1) res.Kategori = v;
      if (k.indexOf("detail") !== -1 || k.indexOf("keterangan") !== -1 || k.indexOf("ket") !== -1) res.Detail = v;
      if (k.indexOf("tanggal") !== -1 || k.indexOf("tgl") !== -1) res.Tanggal = v;
    });
    return (res.Jenis && res.Uang && res.Dompet) ? res : null;
  }

  var parts = text.split(" ").filter(Boolean);
  if (parts.length >= 3) {
    var jenis = normalizeJenis_(parts[0]);
    var uang = String(parseNominal_(parts[1]) || "");
    if (jenis && uang) {
      return {
        Jenis: jenis,
        Uang: uang,
        Dompet: parts[2],
        Kategori: parts[3] || "Umum",
        Detail: parts.slice(4).join(" ") || "-"
      };
    }
  }
  return null;
}

function normalizeJenis_(str) {
  // Cocokkan kata utuh: substring "in" membuat "bensin"/"kemarin" tercatat Masuk.
  var s = String(str || "").trim().toLowerCase();
  if (s === "masuk" || s === "in" || s === "pemasukan") return "Masuk";
  if (s === "keluar" || s === "out" || s === "pengeluaran") return "Keluar";
  return null;
}

// "25rb" -> 25000, "1,5jt" -> 1500000, "50.000" -> 50000, "Rp20k" -> 20000. Bukan nominal -> 0.
function parseNominal_(teks) {
  var s = String(teks == null ? "" : teks).toLowerCase().replace(/rp\.?|\s/g, "");
  var m = s.match(/^(\d+(?:[.,]\d+)*)(rb|ribu|k|jt|juta)?$/);
  if (!m) return 0;
  if (!m[2]) return parseInt(m[1].replace(/[.,]/g, ""), 10) || 0;
  // "1.500rb": titik = pemisah ribuan; "1,5jt" / "1.5jt": desimal
  var n = /^\d{1,3}([.,]\d{3})+$/.test(m[1]) ? Number(m[1].replace(/[.,]/g, "")) : Number(m[1].replace(",", "."));
  return Math.round(n * (m[2] === "jt" || m[2] === "juta" ? 1000000 : 1000)) || 0;
}

// Kenali pindah dompet dari teks yang diawali kata kunci (transfer/tf/tarik/setor/topup/pindah).
// Hasil { nominal, dari, ke, biaya } atau null. Null berarti bukan pindah dompet yang jelas, jadi pesan diteruskan ke alur biasa/AI.
function parsePindahDompet_(text, daftarDompet) {
  var s = String(text).toLowerCase().replace(/\s+/g, " ").trim()
    .replace(/\brp\.?\s*/g, "")
    .replace(/(\d)\s+(rb|ribu|k|jt|juta)\b/g, "$1$2"); // "500 ribu" -> "500ribu"
  var m = s.match(/^(tarik tunai|tarik|setor tunai|setor|top ?up|transfer|trf|tf|pindahin|pindah)\b/);
  if (!m) return null;
  var aksi = m[1];
  var sisa = " " + s.substring(m[0].length) + " ";

  var biaya = 0, dari = "", ke = "";
  sisa = sisa.replace(/\s(?:admin|biaya(?: admin)?)\s+(\S+)/, function (_, n) { biaya = parseNominal_(n); return " "; });
  sisa = sisa.replace(/\sdari\s+(\S+)/, function (_, d) { dari = d; return " "; });
  sisa = sisa.replace(/\ske\s+(\S+)/, function (_, k) { ke = k; return " "; });

  var nominal = 0, kata = [];
  sisa.split(" ").filter(Boolean).forEach(function (w) {
    if (!nominal && parseNominal_(w) > 0) nominal = parseNominal_(w);
    else kata.push(w);
  });

  var asal, tujuan;
  if (aksi.indexOf("tarik") === 0) { asal = dari || kata[0]; tujuan = ke || "Cash"; }
  else if (aksi.indexOf("setor") === 0) { asal = dari || "Cash"; tujuan = ke || kata[0]; }
  else if (/^top ?up$/.test(aksi)) { tujuan = ke || kata[0]; asal = dari || kata[1]; }
  else { asal = dari || kata[0]; tujuan = ke; } // transfer/tf/pindah wajib pakai "ke"

  // Dua-duanya harus dompet yang dikenal: "transfer 500rb bca ke ibu" itu pengeluaran, bukan pindah dompet.
  var dikenal = (daftarDompet || []).concat(DOMPET_UMUM).map(normalizeDompet_);
  var kenal = function (d) { return !!d && dikenal.indexOf(normalizeDompet_(d)) !== -1; };
  if (!nominal || !kenal(asal) || !kenal(tujuan) || normalizeDompet_(asal) === normalizeDompet_(tujuan)) return null;

  return { nominal: nominal, dari: normalizeDompet_(asal), ke: normalizeDompet_(tujuan), biaya: biaya };
}

// ==========================================
// HAPUS & EDIT TRANSAKSI
// ==========================================

// Cari transaksi berdasarkan token/ID dan cek kepemilikan.
// Pindah dompet terdiri dari beberapa baris bertoken sama, jadi semua baris dengan token itu ikut diambil.
// Hasil: { sheet, rows (nomor baris 1-indexed, urut naik), data (baris pertama) } atau string pesan error.
function cariTransaksiMilik_(tokenAtauId, caller, aksi) {
  var target = String(tokenAtauId).trim().toLowerCase();
  var sheet = getDashboardSheet_();
  if (!sheet) return "❌ Sheet Transaksi tidak ditemukan.";

  var data = sheet.getDataRange().getValues();
  var token = null;
  for (var i = 1; i < data.length && token === null; i++) {
    var rowId = String(data[i][0] || "").trim().toLowerCase();    // Kolom A: ID
    var rowToken = String(data[i][1] || "").trim().toLowerCase(); // Kolom B: Token
    if (rowToken === target || rowId === target) token = rowToken || rowId;
  }
  if (token === null) return "⚠️ Transaksi dengan token/ID <code>" + esc_(tokenAtauId) + "</code> tidak ditemukan.";

  var rows = [];
  for (var j = 1; j < data.length; j++) {
    var cocok = String(data[j][1] || "").trim().toLowerCase() === token || String(data[j][0] || "").trim().toLowerCase() === token;
    if (!cocok) continue;
    if (!isAdmin_(caller) && String(data[j][8] || "").trim() !== String(caller.ChatID)) { // Kolom I: ChatID
      return "❌ Akses ditolak. Kamu hanya bisa " + aksi + " transaksimu sendiri.";
    }
    rows.push(j + 1);
  }
  // Pinjam-meminjam harus lewat /hutang, supaya sheet Hutang & Transaksi tetap sama.
  if (String(data[rows[0] - 1][6]) === KATEGORI_PINJAMAN && aksi !== "membatalkan") {
    return "🤝 Catatan pinjam-meminjam diatur lewat /hutang ya (pinjaman yang salah catat bisa dibatalkan dengan tombol 🗑️ Batalkan).";
  }
  return { sheet: sheet, rows: rows, data: data[rows[0] - 1] };
}

function handleHapusTransaksi_(msgText, caller) {
  var parts = msgText.split(" ").filter(Boolean);
  if (parts.length < 2) return "Transaksi mana yang mau dihapus? Sebutkan tokennya ya, contoh: <code>/hapus A7X9K</code>";

  var tx = cariTransaksiMilik_(parts[1], caller, "menghapus");
  if (typeof tx === "string") return tx;

  // Hapus dari bawah supaya nomor baris di atasnya tidak bergeser.
  for (var i = tx.rows.length - 1; i >= 0; i--) tx.sheet.deleteRow(tx.rows[i]);
  resetBaris_();

  var token = "🏷️ <b>Token:</b> <code>" + esc_(tx.data[1] || tx.data[0]) + "</code>\n";
  if (String(tx.data[6]) === KATEGORI_PINDAH) {
    return "🗑️ " + pilih_("hapus").replace(/ 🗑️$/, "") + "\n" + token +
      "• " + esc_(tx.data[7]) + ": Rp " + rp_(tx.data[5]) + (tx.rows.length > 2 ? " (termasuk biaya admin)" : "");
  }
  return "🗑️ " + pilih_("hapus").replace(/ 🗑️$/, "") + "\n" + token +
    "• Jenis: " + esc_(tx.data[3]) + "\n• Nominal: Rp " + rp_(tx.data[5]) + "\n• Dompet: " + esc_(tx.data[4]);
}

function handleEditTransaksi_(msgText, caller) {
  var parts = msgText.trim().split(" ").filter(Boolean);
  if (parts.length < 5) {
    return "Formatnya begini ya ✏️\n" +
      "<code>/edit [Token] [Jenis] [Nominal] [Dompet] [Kategori] [Detail]</code>\n\n" +
      "Contoh:\n" +
      "<code>/edit A7X9K Keluar 25000 Cash Makan Nasi Padang</code>";
  }

  var jenisBaru = normalizeJenis_(parts[2]);
  var nominalBaru = parseNominal_(parts[3]);
  var dompetBaru = normalizeDompet_(parts[4]);
  var kategoriBaru = parts[5] || "Umum";
  var detailBaru = parts.slice(6).join(" ") || "-";

  if (!jenisBaru || !nominalBaru) {
    return "Hmm, jenis atau nominalnya belum pas. Jenis isi <b>Masuk</b>/<b>Keluar</b>, nominal misalnya <b>25000</b> atau <b>25rb</b> ya.";
  }

  var tx = cariTransaksiMilik_(parts[1], caller, "mengedit");
  if (typeof tx === "string") return tx;
  if (tx.rows.length > 1) {
    return "🔁 Pindah dompet tidak bisa di-edit, karena terdiri dari beberapa baris. Hapus lalu catat ulang ya:\n<code>/hapus " + esc_(parts[1]) + "</code>";
  }

  perbaruiTransaksi_(tx, { jenis: jenisBaru, dompet: dompetBaru, nominal: nominalBaru, kategori: kategoriBaru, detail: detailBaru });

  return pesanTersimpan_(pilih_("edit"),
    { jenis: jenisBaru, nominal: nominalBaru, dompet: dompetBaru, kategori: kategoriBaru, detail: detailBaru },
    esc_(String(tx.data[1] || parts[1]).toUpperCase()));
}

// Jalankan fungsi ini sekali saja dari editor untuk mengisi token baris lama yang kosong.
function isiTokenLamaOtomatis() {
  var sheet = getDashboardSheet_();
  var data = sheet.getDataRange().getValues();
  for (var i = HEADER_ROWS.Transaksi; i < data.length; i++) {
    if (String(data[i][0] || "").trim() && !String(data[i][1] || "").trim()) {
      sheet.getRange(i + 1, 2).setValue(generateTokenTransaksi_());
    }
  }
  resetBaris_();
}
