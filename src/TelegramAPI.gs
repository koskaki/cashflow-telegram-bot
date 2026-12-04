// ==========================================
// TELEGRAM API & INTERFACE PESAN (TelegramAPI.gs)
// ==========================================

// Panggil API Telegram. Kegagalan (termasuk error jaringan) dicatat ke log dan tidak menghentikan proses lain.
function postTelegram_(method, payload) {
  var json;
  try {
    var res = UrlFetchApp.fetch("https://api.telegram.org/bot" + BOT_TOKEN + "/" + method, {
      "method": "post",
      "contentType": "application/json",
      "payload": JSON.stringify(payload),
      "muteHttpExceptions": true
    });
    try {
      json = JSON.parse(res.getContentText());
    } catch (e) {
      json = { ok: false, description: "HTTP " + res.getResponseCode() };
    }
  } catch (err) {
    json = { ok: false, description: err.message };
  }
  if (!json.ok) Logger.log("Telegram " + method + " gagal: " + json.description);
  return json;
}

// Escape teks dari user/AI sebelum masuk ke pesan HTML.
function esc_(teks) {
  return String(teks == null ? "" : teks).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Ubah pesan HTML buatan bot menjadi teks biasa (dipakai jika Telegram menolak HTML-nya).
function teksPolos_(html) {
  return String(html).replace(/<\/?(b|i|u|s|code|pre)>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

// Batas pesan Telegram 4096 karakter. Laporan yang lebih panjang dipotong di batas baris.
function potong_(teks) {
  teks = String(teks);
  if (teks.length <= 4000) return teks;
  var potongan = teks.substring(0, 3800);
  return potongan.substring(0, potongan.lastIndexOf("\n")) + "\n\n… <i>(terpotong karena terlalu panjang, unduh lengkapnya lewat /ekspor)</i>";
}

// Kirim/edit pesan HTML. Jika ada teks user yang merusak HTML, kirim ulang sebagai teks biasa supaya pesan tetap sampai.
function kirimHtml_(payload, method) {
  method = method || "sendMessage";
  payload.text = potong_(payload.text);
  payload.parse_mode = "HTML";
  var res = postTelegram_(method, payload);
  if (!res.ok && String(res.description).indexOf("can't parse entities") !== -1) {
    delete payload.parse_mode;
    payload.text = teksPolos_(payload.text);
    res = postTelegram_(method, payload);
  }
  return res;
}

// Fungsi kirim pesan teks biasa
function sendMessage(chatId, text) {
  return kirimHtml_({ chat_id: chatId, text: text });
}

// Fungsi kirim pesan dengan tombol interaktif (Inline Keyboard)
function sendMessageWithKeyboard(chatId, text, inlineKeyboard) {
  return kirimHtml_({ chat_id: chatId, text: text, reply_markup: { inline_keyboard: inlineKeyboard } });
}

// Tampilkan pesan: jika berasal dari tombol, ganti isi pesan tombol itu (chat tidak penuh); selain itu kirim pesan baru.
function tampilkan_(ctx, text, keyboard) {
  if (ctx.messageId) {
    var payload = { chat_id: ctx.chatId, message_id: ctx.messageId, text: text };
    if (keyboard) payload.reply_markup = { inline_keyboard: keyboard };
    var res = kirimHtml_(payload, "editMessageText");
    // "message is not modified" = isi sama persis, tidak perlu kirim ulang.
    if (res.ok || String(res.description).indexOf("not modified") !== -1) return res;
  }
  return keyboard ? sendMessageWithKeyboard(ctx.chatId, text, keyboard) : sendMessage(ctx.chatId, text);
}

// Indikator "Meri sedang mengetik..." (atau "mengirim file..." untuk aksi upload_document).
function ketik_(chatId, aksi) {
  postTelegram_("sendChatAction", { chat_id: chatId, action: aksi || "typing" });
}

// Data sementara untuk tombol: callback_data Telegram maksimal 64 byte, jadi tombol hanya membawa ID pendek.
// Cache berlaku maksimal 6 jam.
function simpanSementara_(kunci, data) {
  CacheService.getScriptCache().put(kunci, JSON.stringify(data), 21600);
}

function ambilSementara_(kunci) {
  var v = CacheService.getScriptCache().get(kunci);
  return v ? JSON.parse(v) : null;
}

// Tombol pilihan dompet, 2 per baris. Callback = awalan + nomor urut dompet (bukan nama, supaya tetap pendek).
function tombolPilihDompet_(daftarDompet, awalan) {
  var keyboard = [];
  daftarDompet.forEach(function (dmp, idx) {
    var tombol = { text: "💳 " + dmp, callback_data: awalan + idx };
    if (idx % 2 === 0) keyboard.push([tombol]);
    else keyboard[keyboard.length - 1].push(tombol);
  });
  return keyboard;
}

function tombolDompetStruk_(sid, jenis, daftarDompet) {
  return tombolPilihDompet_(daftarDompet, "save_struk_" + sid + "_" + jenis + "_")
    .concat([[{ text: "❌ Batalkan", callback_data: "cancel_struk" }]]);
}

// ==========================================
// MENU BERTINGKAT (semua navigasi mengedit pesan yang sama)
// ==========================================

var TOMBOL_MENU_ = [{ text: "🏠 Menu", callback_data: "menu_utama" }];

function kirimMenu_(ctx) {
  var keyboard = [
    [{ text: "📊 Ringkasan", callback_data: "menu_ringkasan" }, { text: "📝 Detail", callback_data: "menu_detail" }],
    [{ text: "💡 Evaluasi Meri", callback_data: "menu_evaluasi" }, { text: "💼 Saldo & Total", callback_data: "btn_ringkasan_semua" }],
    [{ text: "🔍 Cari", callback_data: "menu_cari" }, { text: "💰 Budget", callback_data: "menu_budget" }, { text: "🔁 Rutin", callback_data: "menu_rutin" }],
    [{ text: "🤝 Hutang", callback_data: "menu_hutang" }, { text: "📥 Unduh CSV", callback_data: "btn_ekspor_file" }, { text: "❓ Panduan", callback_data: "btn_cara_input" }]
  ];
  if (isAdmin_(ctx.user)) keyboard.push([{ text: "👥 Kelola Pengguna", callback_data: "btn_users_list" }]);
  var streak = hitungStreak_(milik_(getDashboardRows_(), ctx.user, false), new Date()).hari;
  tampilkan_(ctx, responSapaan_(ctx.user.Nama) + (streak >= 2 ? "\n🔥 Streak mencatat: <b>" + streak + " hari</b>" : "") + "\n\nMau lihat apa?", keyboard);
}

var TEKS_BANTUAN_CARI_ = "🔍 Mau cari apa? Ketik misalnya:\n" +
  "<code>/cari makan kemarin</code>\n<code>/cari kopi mingguini</code>\n<code>/cari bensin 11-2026</code>\n\n" +
  "Atau tanya aja: <i>\"bulan ini habis jajan berapa?\"</i>";

// Submenu periode laporan/evaluasi.
var SUBMENU_ = {
  menu_ringkasan: { judul: "📊 Ringkasan periode mana?", tombol: [["Hari ini", "btn_ringkasan_hariini"], ["Minggu ini", "btn_ringkasan_mingguini"], ["Bulan ini", "btn_ringkasan_bulanini"]] },
  menu_detail: { judul: "📝 Detail periode mana?", tombol: [["Hari ini", "btn_detail_hariini"], ["Minggu ini", "btn_detail_mingguini"], ["Bulan ini", "btn_detail_bulanini"]] },
  menu_evaluasi: { judul: "💡 Mau aku evaluasi periode mana?", tombol: [["Kemarin", "btn_eval_kemarin"], ["Minggu lalu", "btn_eval_minggulalu"], ["Bulan lalu", "btn_eval_bulanlalu"]] }
};

function kirimSubmenu_(ctx, kunci) {
  var sub = SUBMENU_[kunci];
  var baris = sub.tombol.map(function (t) { return { text: t[0], callback_data: t[1] }; });
  tampilkan_(ctx, sub.judul, [baris, TOMBOL_MENU_]);
}

// Tombol navigasi di bawah hasil laporan: kembali ke submenu asalnya + ke menu utama.
function tombolKembali_(dataTombol) {
  for (var kunci in SUBMENU_) {
    var ada = SUBMENU_[kunci].tombol.some(function (t) { return t[1] === dataTombol; });
    if (ada) return [[{ text: "🔙 Kembali", callback_data: kunci }, TOMBOL_MENU_[0]]];
  }
  return [TOMBOL_MENU_];
}

// Daftar perintah yang muncul saat user mengetik "/". Jalankan sekali dari editor Apps Script.
function pasangDaftarPerintah() {
  return postTelegram_("setMyCommands", { commands: [
    { command: "menu", description: "Menu utama" },
    { command: "hariini", description: "Ringkasan hari ini" },
    { command: "mingguini", description: "Ringkasan minggu ini" },
    { command: "bulanini", description: "Ringkasan bulan ini" },
    { command: "detail", description: "Detail transaksi (mis. /detail bulanini)" },
    { command: "evaluasi", description: "Evaluasi Meri (kemarin / minggulalu / bulanlalu)" },
    { command: "cari", description: "Cari transaksi + pembanding (mis. /cari makan kemarin)" },
    { command: "ekspor", description: "Unduh semua transaksi (CSV)" },
    { command: "saldo", description: "Lihat/samakan saldo dompet (mis. /saldo bca 2,5jt)" },
    { command: "budget", description: "Lihat/atur budget (mis. /budget makan 1,5jt)" },
    { command: "rutin", description: "Tagihan & gaji bulanan (mis. /rutin kos 1,5jt bca tgl 1)" },
    { command: "hutang", description: "Daftar hutang & piutang yang belum lunas" },
    { command: "cerewet", description: "Atur komentar Meri: off / normal / bawel" },
    { command: "gajian", description: "Atur tanggal gajian (mis. /gajian 25)" },
    { command: "pengingat", description: "Pengingat malam kalau belum mencatat: on / off" },
    { command: "rekap", description: "Rekap otomatis Senin & tanggal 1: on / off" },
    { command: "hapus", description: "Hapus transaksi (/hapus TOKEN)" },
    { command: "edit", description: "Ubah transaksi (/edit TOKEN ...)" },
    { command: "nama", description: "Ganti nama panggilan (mis. /nama Budi)" },
    { command: "pindahakun", description: "Pindah ke akun Telegram lain" },
    { command: "panduan", description: "Panduan cara pakai" }
  ] });
}

// Panduan input cepat
function sendCaraInput(ctx) {
  var msg = "📖 <b>PANDUAN MERI</b>\n\n" +
    "1️⃣ <b>Bahasa bebas:</b>\n" +
    "<i>\"tadi beli bensin 30rb cash\"</i>\n" +
    "<i>\"gajian 5jt masuk bca\"</i>\n\n" +
    "2️⃣ <b>Foto struk / nota:</b> kirim fotonya, aku yang baca totalnya.\n\n" +
    "3️⃣ <b>Cepat sebaris:</b>\n" +
    "<code>keluar 25rb BCA Makan Nasi padang</code>\n" +
    "<code>masuk 1jt Jago Gaji Bonus proyek</code>\n\n" +
    "4️⃣ <b>Form:</b>\n" +
    "<pre>\nJenis : Keluar\nDompet : Mandiri\nUang : 50000\nKategori : Belanja\nDetail : Pulsa\n</pre>\n\n" +
    "5️⃣ <b>Pindah dompet (bukan pengeluaran):</b>\n" +
    "<code>transfer 500rb bca ke gopay</code>\n" +
    "<code>tarik tunai 200rb bri</code>\n" +
    "<code>setor 300rb ke bca</code>\n" +
    "<code>topup gopay 50rb dari bca admin 1000</code>\n\n" +
    "6️⃣ <b>Cari & bandingkan:</b>\n" +
    "<code>/cari makan kemarin</code> atau tanya <i>\"bulan ini habis kopi berapa?\"</i>\n\n" +
    "7️⃣ <b>Budget & komentar Meri:</b>\n" +
    "<code>/budget makan 1,5jt</code> → aku ingatkan saat hampir habis/jebol\n" +
    "<code>/budget</code> → lihat sisa budget\n" +
    "<code>/cerewet off | normal | bawel</code> → atur seberapa sering aku berkomentar\n" +
    "<code>/rutin kos 1,5jt bca tgl 1</code> → tagihan bulanan: aku ingatkan H-1 dan tanya di hari H\n\n" +
    "8️⃣ <b>Tanya Meri sebelum beli:</b>\n" +
    "<i>\"aku beli sepatu 800rb nggak ya?\"</i> → aku hitung uang amanmu sampai gajian: gas, tunda, atau jangan\n\n" +
    "🤝 <b>Hutang & piutang:</b> <i>\"Andi pinjam 100rb cash\"</i>, <i>\"pinjam ke Budi 200rb masuk bca, bayar tgl 30\"</i>, <i>\"Andi bayar 50rb\"</i> → lihat di /hutang\n\n" +
    "9️⃣ <b>Saldo:</b> <code>/saldo</code> lihat saldo tiap dompet; <code>/saldo bca 2,5jt</code> samakan dengan saldo asli (bukan pemasukan/pengeluaran)\n\n" +
    "🔟 <b>Akun:</b> <code>/nama Budi</code> ganti nama panggilan; ganti akun Telegram? ketik /pindahakun di akun lama lalu <code>/klaim KODE</code> di akun baru\n\n" +
    "📌 <b>Lainnya:</b> <code>/gajian 25</code>, <code>/pengingat on|off</code> (pengingat malam), <code>/rekap on|off</code> (rekap Senin & tanggal 1), <code>/ekspor</code>, /menu";
  tampilkan_(ctx, msg, ctx.messageId ? [TOMBOL_MENU_] : null);
}

// Mengambil seluruh Chat ID Superadmin dan Admin untuk penerima notifikasi pendaftaran
function getSuperadminAndAdminChatIds_() {
  var chatIds = [];
  try {
    var sheet = getUsersSheet_();
    if (!sheet) return chatIds;

    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      var cId = String(data[i][1] || "").trim();
      var role = String(data[i][3] || "").toLowerCase().trim();

      if (cId && (role === "admin" || role === "superadmin")) {
        if (chatIds.indexOf(cId) === -1) {
          chatIds.push(cId);
        }
      }
    }
  } catch (err) {
    Logger.log("Gagal membaca admin chat IDs: " + err.message);
  }

  // Fallback: Jika sheet kosong atau belum terbaca, ambil dari BOOTSTRAP_SUPERADMIN_IDS / Script Properties
  if (chatIds.length === 0) {
    try {
      var props = PropertiesService.getScriptProperties();
      var fallbackId = props.getProperty("SUPERADMIN_ID") || (typeof BOOTSTRAP_SUPERADMIN_IDS !== "undefined" ? BOOTSTRAP_SUPERADMIN_IDS[0] : null);
      if (fallbackId) chatIds.push(String(fallbackId));
    } catch (e) {}
  }

  return chatIds;
}

function notifikasiPendaftaranToAdmin_(chatId, telegramUsername, namaTelegram) {
  var cleanUser = String(telegramUsername || "").replace("@", "").trim();

  // Data pendaftar disimpan di Script Properties (tidak kedaluwarsa), tombol hanya membawa Chat ID.
  PropertiesService.getScriptProperties().setProperty("daftar_" + chatId,
    JSON.stringify({ username: cleanUser || "-", nama: namaTelegram || "User" }));

  var pesanPendaftaran = "📨 <b>PENDAFTARAN PENGGUNA BARU</b>\n\n" +
    "• <b>Nama:</b> " + esc_(namaTelegram || "-") + "\n" +
    "• <b>Username:</b> " + (cleanUser ? "@" + esc_(cleanUser) : "@-") + "\n" +
    "• <b>Chat ID:</b> <code>" + chatId + "</code>\n\n" +
    "Silakan pilih tindakan persetujuan di bawah:";

  var keyboard = [
    [
      { text: "✅ Setujui Pendaftaran", callback_data: "appr_step1_" + chatId },
      { text: "❌ Tolak", callback_data: "reject_reg_" + chatId }
    ]
  ];

  var adminList = getSuperadminAndAdminChatIds_();
  
  if (adminList.length === 0) {
    Logger.log("Peringatan: Tidak ada Chat ID admin yang terdaftar untuk menerima notifikasi.");
    return;
  }

  adminList.forEach(function(adminChatId) {
    try {
      sendMessageWithKeyboard(adminChatId, pesanPendaftaran, keyboard);
    } catch (e) {
      Logger.log("Gagal kirim notif ke admin " + adminChatId + ": " + e.message);
    }
  });
}

// Panel kelola pengguna (dipakai tombol dan perintah /users).
function kirimPanelUsers_(chatId, user) {
  var panel = handleListUsers_(user);
  if (panel.keyboard) sendMessageWithKeyboard(chatId, panel.pesan, panel.keyboard);
  else sendMessage(chatId, panel);
}

function ambilPendaftar_(chatId) {
  var v = PropertiesService.getScriptProperties().getProperty("daftar_" + chatId);
  return v ? JSON.parse(v) : { username: "-", nama: "User " + chatId };
}

// Mengambil file gambar dari Telegram dalam bentuk Blob biner
function getTelegramImageBlob_(fileId) {
  try {
    var res = UrlFetchApp.fetch("https://api.telegram.org/bot" + BOT_TOKEN + "/getFile?file_id=" + fileId);
    var json = JSON.parse(res.getContentText());
    if (!json.ok || !json.result || !json.result.file_path) {
      return null;
    }
    var downloadUrl = "https://api.telegram.org/file/bot" + BOT_TOKEN + "/" + json.result.file_path;
    return UrlFetchApp.fetch(downloadUrl).getBlob();
  } catch (err) {
    Logger.log("Gagal ambil blob Telegram: " + err.message);
    return null;
  }
}

// Mengambil daftar dompet unik milik user yang bersangkutan
function getDaftarDompetUser_(chatId) {
  var rows = getDashboardRows_();
  var dompetSet = {};

  rows.forEach(function(r) {
    if (String(r.chatId) === String(chatId) && r.dompet) {
      dompetSet[normalizeDompet_(r.dompet)] = true;
    }
  });

  var list = Object.keys(dompetSet);
  if (list.length === 0) {
    list = ["Cash", "BCA", "BRI", "Mandiri"];
  }
  return list;
}

// Kategori yang pernah dipakai user, paling sering dulu (maks 15). Dikirim ke AI supaya kategorinya konsisten.
function kategoriUser_(chatId) {
  var hitung = {};
  getDashboardRows_().forEach(function (r) {
    if (String(r.chatId) !== String(chatId) || r.netral || !r.kategori || r.kategori === "-") return;
    hitung[r.kategori] = (hitung[r.kategori] || 0) + 1;
  });
  return Object.keys(hitung).sort(function (a, b) { return hitung[b] - hitung[a]; }).slice(0, 15);
}

// ==========================================
// EKSPOR LAPORAN KE EXCEL / CSV UNTUK USER
// ==========================================

// Fungsi untuk mengirim file/dokumen ke Telegram
function sendTelegramDocument(chatId, fileBlob, captionText) {
  var url = "https://api.telegram.org/bot" + BOT_TOKEN + "/sendDocument";
  var payload = {
    chat_id: String(chatId),
    caption: captionText || "",
    parse_mode: "HTML",
    document: fileBlob
  };

  UrlFetchApp.fetch(url, {
    method: "post",
    payload: payload,
    muteHttpExceptions: true
  });
}

// Fungsi menghasilkan dan mengirim file laporan khusus milik user
function kirimFileExcelUser_(chatId, namaUser) {
  var rows = getDashboardRows_();
  
  // Header kolom laporan Excel/CSV
  var csvContent = "ID,Tanggal,Jenis,Dompet,Nominal,Kategori,Detail\n";
  var count = 0;

  rows.forEach(function(r) {
    // Saring hanya transaksi milik ChatID user yang meminta
    if (String(r.chatId) === String(chatId)) {
      count++;
      var baris = [
        '"' + r.id + '"',
        '"' + r.tanggalRaw + '"',
        '"' + r.jenis + '"',
        '"' + aman_(r.dompet) + '"',
        r.nominal,
        '"' + aman_(r.kategori || "-").replace(/"/g, '""') + '"',
        '"' + aman_(r.detail || "-").replace(/"/g, '""') + '"'
      ].join(",");
      csvContent += baris + "\n";
    }
  });

  if (count === 0) {
    sendMessage(chatId, "⚠️ Meri rasa kamu belum memiliki riwayat transaksi untuk diekspor. Huhuu");
    return;
  }

  // Buat file Blob format CSV yang kompatibel dibuka langsung di Excel
  var namaBersih = (namaUser || "User").replace(/[^a-zA-Z0-9]/g, "_");
  var tglStr = Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd");
  var namaFile = "Laporan_Keuangan_" + namaBersih + "_" + tglStr + ".csv";

  var blob = Utilities.newBlob(csvContent, "text/csv", namaFile);

  sendTelegramDocument(
    chatId, 
    blob, 
    "📁 <b>Laporan Keuanganmu Siap yaaa!</b>\n\n" +
    "• Total Transaksi: <b>" + count + " data</b>\n" +
    "• Format: CSV (Bisa dibuka langsung di Excel / Sheets)"
  );
}
