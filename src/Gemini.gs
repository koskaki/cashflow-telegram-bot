// ==========================================
// GEMINI AI: OCR STRUK, TEKS BEBAS, EVALUASI (Gemini.gs)
// ==========================================

var GEMINI_URL_ = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=";

// Satu-satunya pintu ke AI. Coba Gemini; jika gagal (apa pun sebabnya: limit, server, key salah, skema ditolak,
// koneksi putus), coba penyedia cadangan berurutan. Hasil: { teks } jika sukses, { error } (error Gemini) jika semua gagal.
function gemini_(parts, config) {
  var hasil = panggilGemini_(parts, config);
  if (!hasil.error) return hasil;

  var cadangan = penyediaCadangan_();
  for (var i = 0; i < cadangan.length; i++) {
    var c = openaiCompat_(cadangan[i], parts, config);
    if (!c.error) {
      Logger.log("AI cadangan dipakai: " + cadangan[i].nama + " (Gemini: " + hasil.error + ")");
      return c;
    }
    Logger.log(c.error);
  }
  return hasil;
}

// Penyedia cadangan yang key DAN modelnya diisi di Script Properties. Kosong = dilewati.
function penyediaCadangan_() {
  var p = PropertiesService.getScriptProperties();
  return [
    { nama: "Groq", url: "https://api.groq.com/openai/v1/chat/completions", key: p.getProperty("GROQ_API_KEY"), model: p.getProperty("GROQ_MODEL") },
    { nama: "OpenRouter", url: "https://openrouter.ai/api/v1/chat/completions", key: p.getProperty("OPENROUTER_API_KEY"), model: p.getProperty("OPENROUTER_MODEL") }
  ].filter(function (x) { return x.key && x.model; });
}

// Ubah permintaan format Gemini (parts + generationConfig) ke format gaya OpenAI (Groq/OpenRouter).
// Hasil: payload, atau { error } jika ada file yang tidak didukung (PDF/audio; hanya gambar yang bisa).
function permintaanOpenai_(model, parts, config) {
  var isi = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p.text != null) {
      isi.push({ type: "text", text: p.text });
    } else if (p.inline_data && p.inline_data.mime_type.indexOf("image/") === 0) {
      isi.push({ type: "image_url", image_url: { url: "data:" + p.inline_data.mime_type + ";base64," + p.inline_data.data } });
    } else {
      return { error: "file " + (p.inline_data ? p.inline_data.mime_type : "?") + " tidak didukung" };
    }
  }

  var payload = { model: model, messages: [{ role: "user", content: isi }] };
  if (config.temperature != null) payload.temperature = config.temperature;
  if (config.maxOutputTokens) payload.max_tokens = config.maxOutputTokens;
  if (config.response_mime_type === "application/json") {
    // Skema Gemini tidak dipakai di sini: minta mode JSON + tulis skemanya di prompt. Hasilnya tetap divalidasi kode.
    payload.response_format = { type: "json_object" };
    isi.push({ type: "text", text: "Jawab HANYA dengan satu objek JSON valid" +
      (config.response_schema ? " sesuai skema ini: " + JSON.stringify(config.response_schema) : "") + "." });
  }
  return payload;
}

function openaiCompat_(penyedia, parts, config) {
  var payload = permintaanOpenai_(penyedia.model, parts, config);
  if (payload.error) return { error: penyedia.nama + ": " + payload.error };
  try {
    var res = UrlFetchApp.fetch(penyedia.url, {
      "method": "post",
      "contentType": "application/json",
      "headers": { "Authorization": "Bearer " + penyedia.key },
      "payload": JSON.stringify(payload),
      "muteHttpExceptions": true
    });
    var code = res.getResponseCode();
    var json = JSON.parse(res.getContentText());
    if (code !== 200) return { error: penyedia.nama + " (" + code + "): " + (json.error ? json.error.message || JSON.stringify(json.error) : code) };
    var teks = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    return teks ? { teks: String(teks).trim() } : { error: penyedia.nama + ": respons kosong" };
  } catch (err) {
    return { error: penyedia.nama + ": " + err.message };
  }
}

// Panggil Gemini saja. Hasil: { teks } atau { error }. Error jaringan/waktu habis juga dikembalikan sebagai { error }.
function panggilGemini_(parts, config) {
  config.thinkingConfig = { thinkingBudget: 0 }; // Matikan mode thinking agar respon instan
  var res;
  try {
    res = UrlFetchApp.fetch(GEMINI_URL_ + encodeURIComponent(GEMINI_API_KEY.trim()), {
      "method": "post",
      "contentType": "application/json",
      "payload": JSON.stringify({ contents: [{ parts: parts }], generationConfig: config }),
      "muteHttpExceptions": true
    });
  } catch (err) {
    return { error: "Google API: " + err.message };
  }

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code !== 200) {
    try {
      var errObj = JSON.parse(text);
      return { error: "Google API (" + code + "): " + (errObj.error ? errObj.error.message : text) };
    } catch (e) {
      return { error: "Google API (" + code + "): " + text };
    }
  }

  try {
    var c = JSON.parse(text).candidates;
    if (!c || !c[0] || !c[0].content) return { error: "Respons kosong dari AI." };
    return { teks: c[0].content.parts[0].text.trim() };
  } catch (e) {
    return { error: "Respons Gemini tidak terbaca: " + e.message };
  }
}

// Buang pembungkus ```json ... ``` yang kadang ditambahkan AI.
function bersihkanJson_(teks) {
  return teks.replace(/```json/gi, "").replace(/```/g, "").trim();
}

// ==========================================
// STRUK / NOTA / BUKTI TRANSFER
// ==========================================

var SKEMA_STRUK_ = {
  type: "OBJECT",
  properties: {
    nominal: { type: "NUMBER" },
    jenis: { type: "STRING", enum: ["Keluar", "Masuk"] },
    kategori: { type: "STRING" },
    detail: { type: "STRING" },
    tanggal: { type: "STRING" },
    dompet: { type: "STRING" },
    dompet_dari_catatan: { type: "BOOLEAN" }
  },
  required: ["nominal", "jenis", "kategori", "detail", "tanggal", "dompet", "dompet_dari_catatan"]
};

// Baca struk/nota/bukti transfer (gambar atau PDF).
// Hasil: { nominal, jenis, kategori, detail, tanggal, dompet, dompetDariCatatan } atau { error }.
function parseStrukWithGemini_(blob, mimeType, catatan, daftarDompet) {
  try {
    if (!blob) return { error: "File struk kosong atau tidak valid." };

    var prompt = "Kamu membaca struk belanja, nota, bukti transfer, screenshot m-banking, atau e-receipt (gambar atau PDF).\n" +
      "- nominal: TOTAL AKHIR yang dibayar/diterima, angka bulat rupiah. Jika ini bukan bukti transaksi atau total tidak terbaca, isi 0.\n" +
      "- jenis: Keluar untuk belanja/pembayaran/transfer keluar; Masuk untuk bukti uang yang DITERIMA user.\n" +
      "- kategori: satu kata, mis. Belanja, Makan, Transportasi, Tagihan.\n" +
      "- detail: nama toko/penerima/pengirim, singkat.\n" +
      "- tanggal: tanggal transaksi format dd/MM/yyyy, kosongkan jika tidak tercetak.\n" +
      "- dompet: metode bayar jika terlihat atau disebut di catatan (QRIS/debit BCA = BCA, tunai = Cash, GoPay, dst.). " +
      "Pakai nama persis dari daftar dompet user jika cocok: " + (daftarDompet || []).join(", ") + ". Kosongkan jika tidak tahu.\n" +
      "- dompet_dari_catatan: true hanya jika dompet disebut jelas di catatan user.\n" +
      "Catatan user: " + (catatan ? "\"" + catatan + "\"" : "(tidak ada)");

    var hasil = gemini_([
      { text: prompt },
      { inline_data: { mime_type: mimeType, data: Utilities.base64Encode(blob.getBytes()) } }
    ], { temperature: 0.1, response_mime_type: "application/json", response_schema: SKEMA_STRUK_ });
    if (hasil.error) return hasil;

    var r = JSON.parse(bersihkanJson_(hasil.teks));
    var nominal = parseNominal_(r.nominal);
    if (nominal <= 0) return { error: "Nominal tidak terbaca atau bukan struk." };

    return {
      nominal: nominal,
      jenis: r.jenis === "Masuk" ? "Masuk" : "Keluar",
      kategori: String(r.kategori || "Belanja").substring(0, 20),
      detail: String(r.detail || "Struk").substring(0, 30),
      tanggal: String(r.tanggal || ""),
      dompet: r.dompet ? normalizeDompet_(r.dompet) : "",
      dompetDariCatatan: !!(catatan && r.dompet_dari_catatan && r.dompet)
    };
  } catch (err) {
    return { error: "Crash Script: " + err.message };
  }
}

// ==========================================
// TEKS BEBAS
// ==========================================

var SKEMA_TX_ = {
  type: "OBJECT",
  properties: {
    jenis: { type: "STRING", enum: ["Masuk", "Keluar"] },
    nominal: { type: "NUMBER" },
    dompet: { type: "STRING" },
    kategori: { type: "STRING" },
    detail: { type: "STRING" },
    tanggal: { type: "STRING" }
  }
};

var SKEMA_PESAN_ = {
  type: "OBJECT",
  properties: {
    tipe: { type: "STRING", enum: ["transaksi", "transfer", "ubah", "cari", "konsultasi", "hutang", "chat"] },
    transaksi: { type: "ARRAY", items: SKEMA_TX_ },
    transfer: {
      type: "OBJECT",
      properties: { nominal: { type: "NUMBER" }, dari: { type: "STRING" }, ke: { type: "STRING" }, biaya: { type: "NUMBER" } }
    },
    ubah: SKEMA_TX_,
    cari: { type: "OBJECT", properties: { kata: { type: "STRING" }, periode: { type: "STRING" } } },
    hutang: {
      type: "OBJECT",
      properties: {
        aksi: { type: "STRING", enum: ["pinjam", "bayar"] }, jenis: { type: "STRING", enum: ["hutang", "piutang"] },
        pihak: { type: "STRING" }, nominal: { type: "NUMBER" }, dompet: { type: "STRING" }, jatuh_tempo: { type: "STRING" }, catatan: { type: "STRING" }
      }
    },
    konsultasi: {
      type: "OBJECT",
      properties: { barang: { type: "STRING" }, harga: { type: "NUMBER" }, kategori: { type: "STRING" }, rutin: { type: "BOOLEAN" } }
    },
    pesan: { type: "STRING" }
  },
  required: ["tipe"]
};

// Teks bebas. Hasil salah satu:
//   { tipe: "transaksi", transaksi: [{ jenis, nominal, dompet, kategori, detail, tanggal }, ...] }
//   { tipe: "transfer", nominal, dari, ke, biaya }
//   { tipe: "ubah", ubah: { field yang berubah saja } }
//   { tipe: "cari", kata, periode }
//   { tipe: "konsultasi", barang, harga (0 = belum disebut), kategori, rutin }
//   { tipe: "hutang", aksi, jenis, pihak, nominal, dompet, jatuhTempo, catatan }
//   { tipe: "chat", pesan }
// konteksBalasan: ringkasan transaksi yang di-reply user (boleh kosong).
function prosesPesanDenganGemini_(userText, user, konteksBalasan) {
  var namaUser = user && user.Nama;
  try {
    var prompt = personaMeri_(user) + "\n" +
      "DATA USER:\n" +
      "- Dompet: " + getDaftarDompetUser_(user && user.ChatID).join(", ") + "\n" +
      "- Kategori yang biasa dipakai: " + (kategoriUser_(user && user.ChatID).join(", ") || "-") + "\n" +
      "- Hari ini: " + hariIni_() + "\n" +
      (konteksBalasan ? "- User sedang membalas (reply) transaksi ini: " + konteksBalasan + "\n" : "") +
      "\nTentukan 'tipe' pesan user, lalu isi field yang sesuai:\n" +
      "- transaksi: mencatat pemasukan/pengeluaran. Satu pesan bisa berisi beberapa transaksi " +
      "('kopi 20rb sama roti 15rb pake bri' = 2 transaksi, keduanya BRI). " +
      "jenis Masuk/Keluar; nominal angka bulat rupiah ('25rb' = 25000, '1,5jt' = 1500000, 'cepek' = 100000); " +
      "dompet pakai nama dari daftar dompet jika cocok, jika tidak disebut isi Cash; " +
      "kategori pakai kategori yang biasa dipakai jika cocok; " +
      "tanggal dd/MM/yyyy dihitung dari kata seperti 'kemarin' atau 'senin lalu', jika tidak disebut isi hari ini.\n" +
      "- transfer: pindah uang antar dompet MILIK USER SENDIRI (transfer antar rekening/e-wallet sendiri, tarik tunai = bank ke Cash, " +
      "setor tunai = Cash ke bank, top up e-wallet dari bank). biaya = biaya admin jika disebut, selain itu 0. " +
      "Kirim uang ke ORANG LAIN, bayar tagihan, atau top up game BUKAN transfer, melainkan transaksi Keluar.\n" +
      "- ubah: user ingin mengubah transaksi yang dibalasnya atau yang baru saja dicatat " +
      "('ubah jadi 30rb', 'yang tadi pakai BRI deh', 'kategorinya jajan'). Isi di 'ubah' HANYA field yang berubah.\n" +
      "- cari: user bertanya berapa total/riwayat pengeluaran atau pemasukan untuk sesuatu " +
      "('kemarin habis makan berapa?', 'bulan ini jajan kopi berapa kali?', 'gaji bulan lalu masuk berapa'). " +
      "kata = SATU kata kunci kategori/barang dalam bentuk dasar (mis. 'makan', 'kopi', 'gaji'); " +
      "periode salah satu: hariini, kemarin, mingguini, minggulalu, bulanini, bulanlalu, dd-MM-yyyy, atau MM-yyyy (default bulanini).\n" +
      "- hutang: pinjam-meminjam uang dengan ORANG LAIN (bukan dompet sendiri). aksi 'pinjam' atau 'bayar'. " +
      "jenis 'piutang' jika orang lain meminjam dari user atau membayar ke user ('Andi pinjam 100rb cash', 'Andi bayar 50rb'); " +
      "jenis 'hutang' jika user meminjam dari orang lain atau membayar ke orang itu ('pinjam ke Budi 200rb masuk bca', 'bayar hutang Budi 100rb'). " +
      "pihak = nama orangnya; dompet = dompet yang disebut (kosong jika tidak disebut); " +
      "jatuh_tempo dd/MM/yyyy jika disebut ('bayar tgl 30' = tanggal 30 terdekat ke depan), selain itu kosong. " +
      "Memberi uang/hadiah/transfer biasa ke orang lain tanpa kata pinjam/hutang adalah transaksi Keluar, bukan hutang.\n" +
      "- konsultasi: user minta pendapat apakah sebaiknya membeli/berlangganan/mengeluarkan uang untuk sesuatu " +
      "('aku beli sepatu 800rb nggak ya?', 'boleh langganan netflix 54rb sebulan?', 'weekend mau staycation 1,5jt aman nggak?'). " +
      "barang singkat; harga angka rupiah (0 jika tidak disebut); kategori seperti kategori transaksi; rutin true jika langganan/bulanan. " +
      "Jika user sedang menjawab pertanyaan Meri soal harga, ambil barangnya dari percakapan terakhir.\n" +
      "- chat: selain itu (curhat, tanya tips, sapaan), atau info kurang jelas (mis. dompet asal/tujuan transfer tidak disebut). " +
      "Jawab di 'pesan', maksimal 4 kalimat, ramah seperti teman akrab.\n\n" +
      "Pesan User: \"" + userText + "\"";

    var hasil = gemini_([{ text: prompt }], { temperature: 0.4, response_mime_type: "application/json", response_schema: SKEMA_PESAN_ });
    if (hasil.error) return { tipe: "chat", pesan: responTidakDikenali_(namaUser) };

    var r;
    try {
      r = JSON.parse(bersihkanJson_(hasil.teks));
    } catch (e) {
      return { tipe: "chat", pesan: hasil.teks }; // model mengabaikan skema dan menjawab teks biasa
    }
    return rapikanHasilAi_(r, namaUser);
  } catch (err) {
    return { tipe: "chat", pesan: responTidakDikenali_(namaUser) };
  }
}

// Validasi hasil AI sebelum dipakai: angka benar, field wajib ada. Yang tidak valid jadi obrolan.
function rapikanHasilAi_(r, namaUser) {
  if (r.tipe === "transaksi") {
    var list = (r.transaksi || []).map(function (t) {
      return {
        jenis: normalizeJenis_(t.jenis) || "Keluar",
        nominal: parseNominal_(t.nominal),
        dompet: t.dompet || "Cash",
        kategori: t.kategori || "Umum",
        detail: t.detail || "-",
        tanggal: tanggalTransaksi_(t.tanggal)
      };
    }).filter(function (t) { return t.nominal > 0; });
    if (list.length) return { tipe: "transaksi", transaksi: list };
  }

  if (r.tipe === "transfer" && r.transfer) {
    var p = { tipe: "transfer", nominal: parseNominal_(r.transfer.nominal), dari: normalizeDompet_(r.transfer.dari || ""),
              ke: normalizeDompet_(r.transfer.ke || ""), biaya: parseNominal_(r.transfer.biaya) };
    if (p.nominal > 0 && r.transfer.dari && r.transfer.ke && p.dari !== p.ke) return p;
    return { tipe: "chat", pesan: "Mau pindahin uangnya dari dompet mana ke dompet mana ya? Contoh: transfer 500rb bca ke gopay" };
  }

  if (r.tipe === "ubah" && r.ubah) {
    var u = {};
    if (normalizeJenis_(r.ubah.jenis)) u.jenis = normalizeJenis_(r.ubah.jenis);
    if (parseNominal_(r.ubah.nominal) > 0) u.nominal = parseNominal_(r.ubah.nominal);
    if (r.ubah.dompet) u.dompet = r.ubah.dompet;
    if (r.ubah.kategori) u.kategori = r.ubah.kategori;
    if (r.ubah.detail) u.detail = r.ubah.detail;
    if (Object.keys(u).length) return { tipe: "ubah", ubah: u };
  }

  if (r.tipe === "hutang" && r.hutang) {
    var h = r.hutang;
    var hut = { tipe: "hutang", aksi: h.aksi === "bayar" ? "bayar" : "pinjam", jenis: h.jenis === "hutang" ? "hutang" : "piutang",
                pihak: String(h.pihak || "").trim(), nominal: parseNominal_(h.nominal), dompet: h.dompet || "",
                jatuhTempo: tanggalJatuhTempo_(h.jatuh_tempo), catatan: h.catatan || "" };
    if (hut.pihak && hut.nominal > 0) {
      hut.pihak = hut.pihak.charAt(0).toUpperCase() + hut.pihak.slice(1);
      return hut;
    }
    return { tipe: "chat", pesan: "Pinjam-meminjamnya dengan siapa dan berapa ya? Contoh: Andi pinjam 100rb cash" };
  }

  if (r.tipe === "konsultasi" && r.konsultasi && r.konsultasi.barang) {
    return { tipe: "konsultasi", barang: String(r.konsultasi.barang), harga: parseNominal_(r.konsultasi.harga),
             kategori: r.konsultasi.kategori || "Belanja", rutin: !!r.konsultasi.rutin };
  }

  if (r.tipe === "cari" && r.cari && r.cari.kata) {
    var periode = String(r.cari.periode || "").toLowerCase();
    return { tipe: "cari", kata: String(r.cari.kata), periode: rentang_(periode, new Date()) ? periode : "bulanini" };
  }

  return { tipe: "chat", pesan: r.pesan || responTidakDikenali_(namaUser) };
}

// Evaluasi keuangan per periode. Hasil sudah aman untuk pesan HTML.
function generateAnalisisKeuanganGemini_(dataRekap, user) {
  var namaUser = user && user.Nama;
  try {
    if (dataRekap.pemasukan === 0 && dataRekap.pengeluaran === 0) {
      return "Periode <b>" + dataRekap.label + "</b> belum ada catatan sama sekali, " + namaDepan_(namaUser) + ". Yuk dicatat biar aku bisa bantu evaluasi 😊";
    }

    var ringkasanKat = dataRekap.topKategori.length > 0
      ? dataRekap.topKategori.map(function (k) { return "- " + k.nama + ": Rp " + Number(k.total).toLocaleString('id-ID'); }).join("\n")
      : "- Tidak ada kategori spesifik";

    var prompt = personaMeri_(user) + "\n" +
      "Data evaluasi keuangan periode " + dataRekap.label + ":\n" +
      "- Total Pemasukan: Rp " + Number(dataRekap.pemasukan).toLocaleString('id-ID') + "\n" +
      "- Total Pengeluaran: Rp " + Number(dataRekap.pengeluaran).toLocaleString('id-ID') + "\n" +
      "- Selisih: Rp " + Number(dataRekap.selisih).toLocaleString('id-ID') + "\n" +
      "- Pos Pengeluaran Terbesar:\n" + ringkasanKat + "\n\n" +
      "Tugasmu: tulis evaluasi SANGAT SINGKAT, maksimal 4 kalimat pendek (sekitar 60 kata), dalam satu paragraf:\n" +
      "1. Satu kalimat kondisi periode ini (surplus atau defisit, sebutkan angkanya).\n" +
      "2. Satu kalimat pos pengeluaran terbesar.\n" +
      "3. Satu atau dua kalimat: jika defisit, satu tips hemat yang realistis; jika surplus, apresiasi singkat.\n" +
      "Bahasa Indonesia santai dan akrab. Tanpa salam pembuka, tanpa daftar poin, tanpa markdown (**, #).";

    // maxOutputTokens hanya pengaman; panjang jawaban diatur oleh prompt di atas.
    var hasil = gemini_([{ text: prompt }], { temperature: 0.4, maxOutputTokens: 300 });
    if (hasil.error) return "⚠️ Sedang ada kendala ke server AI. Meri coba lagi, sebentar ya!";
    return esc_(hasil.teks);
  } catch (err) {
    Logger.log("Evaluasi gagal: " + err.message);
    return pilih_("error");
  }
}
