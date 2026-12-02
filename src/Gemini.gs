// ==========================================
// GEMINI AI: OCR STRUK, TEKS BEBAS, EVALUASI (Gemini.gs)
// ==========================================

var GEMINI_URL_ = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=";

// Panggil Gemini. Hasil: { teks } jika sukses, { error } jika gagal.
function gemini_(parts, config) {
  config.thinkingConfig = { thinkingBudget: 0 }; // Matikan mode thinking agar respon instan
  var res = UrlFetchApp.fetch(GEMINI_URL_ + encodeURIComponent(GEMINI_API_KEY.trim()), {
    "method": "post",
    "contentType": "application/json",
    "payload": JSON.stringify({ contents: [{ parts: parts }], generationConfig: config }),
    "muteHttpExceptions": true
  });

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

  var c = JSON.parse(text).candidates;
  if (!c || !c[0] || !c[0].content) return { error: "Respons kosong dari AI." };
  return { teks: c[0].content.parts[0].text.trim() };
}

// Buang pembungkus ```json ... ``` yang kadang ditambahkan AI.
function bersihkanJson_(teks) {
  return teks.replace(/```json/gi, "").replace(/```/g, "").trim();
}

// Analisis struk menggunakan Gemini Vision
function parseStrukWithGemini_(imageBlob) {
  try {
    if (!imageBlob) return { error: "Gambar struk kosong atau tidak valid." };

    var mimeType = imageBlob.getContentType();
    if (!mimeType || mimeType.indexOf("image/") !== 0) mimeType = "image/jpeg";

    var promptText = "Kamu adalah asisten keuangan OCR struk belanja. Analisis gambar ini.\n" +
      "Ambil nominal TOTAL AKHIR belanja yang harus dibayar konsumen.\n" +
      "Keluarkan HANYA JSON murni tanpa markdown, tanpa penjelasan apa pun, contoh persis:\n" +
      "{\"nominal\": 114800, \"kategori\": \"Belanja\", \"detail\": \"Indomaret\"}\n" +
      "Catatan: 'nominal' harus berupa angka bulat integer murni (tanpa titik, tanpa koma, tanpa Rp).";

    var hasil = gemini_([
      { text: promptText },
      { inline_data: { mime_type: mimeType, data: Utilities.base64Encode(imageBlob.getBytes()) } }
    ], { temperature: 0.1, response_mime_type: "application/json" });
    if (hasil.error) return hasil;

    var parsed = JSON.parse(bersihkanJson_(hasil.teks));
    var nominalInt = (typeof parsed.nominal === "number")
      ? Math.round(parsed.nominal)
      : parseInt(String(parsed.nominal || "").replace(/[^0-9]/g, ""), 10) || 0;

    if (nominalInt <= 0) return { error: "Nominal tidak terbaca atau 0." };

    return {
      nominal: nominalInt,
      kategori: String(parsed.kategori || "Belanja").substring(0, 15),
      detail: String(parsed.detail || "Struk Belanja").substring(0, 20)
    };
  } catch (err) {
    return { error: "Crash Script: " + err.message };
  }
}

// Teks bebas: hasilnya transaksi ({tipe:"transaksi", ...}) atau obrolan ({tipe:"chat", pesan}).
function prosesPesanDenganGemini_(userText, namaUser) {
  try {
    var todayStr = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");

    var prompt = "Kamu adalah asisten keuangan pribadi yang ramah, santai, dan cerdas. Hari ini tanggal: " + todayStr + ".\n" +
      "Nama user: " + (namaUser || "Kak") + ".\n\n" +
      "Tugasmu menganalisis pesan:\n" +
      "1. JIKA PESAN BERISI PENCATATAN KEUANGAN (pemasukan/pengeluaran bahasa sehari-hari, misal: 'habis beli makan 25rb pake cash', 'tadi jajan boba 20k bri', 'gajian 5jt masuk jago'):\n" +
      "   Keluarkan HANYA JSON murni tanpa markdown, persis seperti ini:\n" +
      "   {\"tipe\": \"transaksi\", \"jenis\": \"Keluar\", \"nominal\": 25000, \"dompet\": \"Cash\", \"kategori\": \"Makan\", \"detail\": \"Beli makan\"}\n" +
      "   (Catatan: 'jenis' wajib 'Masuk' atau 'Keluar'. 'nominal' berupa integer bulat tanpa titik/Rp. Jika dompet tidak disebutkan, isi 'Cash').\n\n" +
      "2. JIKA PESAN ADALAH PINDAH UANG ANTAR DOMPET MILIK USER SENDIRI (transfer antar rekening/e-wallet sendiri, tarik tunai = dari bank ke Cash, setor tunai = dari Cash ke bank, top up e-wallet dari bank):\n" +
      "   Keluarkan HANYA JSON murni tanpa markdown, persis seperti ini:\n" +
      "   {\"tipe\": \"transfer\", \"nominal\": 500000, \"dari\": \"BCA\", \"ke\": \"Gopay\", \"biaya\": 0}\n" +
      "   ('biaya' = biaya admin jika disebut, selain itu 0. Kirim uang ke ORANG LAIN, bayar tagihan, atau top up game BUKAN pindah dompet: catat sebagai transaksi Keluar. Jika dompet asal atau tujuan tidak jelas, jangan keluarkan JSON; tanyakan singkat).\n\n" +
      "3. JIKA PESAN BUKAN TRANSAKSI (curhat boros, tanya tips hemat, sapaan unik):\n" +
      "   Jawab dengan singkat, ramah, dan suportif layaknya teman akrab.";

    var hasil = gemini_([{ text: prompt + "\n\nPesan User: \"" + userText + "\"" }], { temperature: 0.4 });
    if (hasil.error) return { tipe: "chat", pesan: responTidakDikenali_(namaUser) };

    try {
      var parsed = JSON.parse(bersihkanJson_(hasil.teks));
      if (parsed.tipe === "transaksi" && parsed.nominal > 0) return parsed;
      if (parsed.tipe === "transfer") {
        var p = { tipe: "transfer", nominal: parseNominal_(parsed.nominal), dari: normalizeDompet_(parsed.dari || ""),
                  ke: normalizeDompet_(parsed.ke || ""), biaya: parseNominal_(parsed.biaya) };
        if (p.nominal > 0 && parsed.dari && parsed.ke && p.dari !== p.ke) return p;
        return { tipe: "chat", pesan: "Mau pindahin uangnya dari dompet mana ke dompet mana ya? Contoh: transfer 500rb bca ke gopay" };
      }
    } catch (e) {
      // Bukan JSON, berarti balasan obrolan biasa
    }
    return { tipe: "chat", pesan: hasil.teks };
  } catch (err) {
    return { tipe: "chat", pesan: responTidakDikenali_(namaUser) };
  }
}

// Evaluasi keuangan per periode. Hasil sudah aman untuk pesan HTML.
function generateAnalisisKeuanganGemini_(dataRekap, namaUser) {
  try {
    if (dataRekap.pemasukan === 0 && dataRekap.pengeluaran === 0) {
      return "Hai " + esc_(namaUser || "Kak") + "! Pada periode <b>" + dataRekap.label + "</b> belum ada catatan transaksi yang tercatat nih. Yuk tetap rajin catat ya!";
    }

    var ringkasanKat = dataRekap.topKategori.length > 0
      ? dataRekap.topKategori.map(function (k) { return "- " + k.nama + ": Rp " + Number(k.total).toLocaleString('id-ID'); }).join("\n")
      : "- Tidak ada kategori spesifik";

    var prompt = "Kamu adalah Meri, asisten dan konsultan keuangan pribadi yang ramah, santai, dan solutif.\n" +
      "Nama user: " + (namaUser || "Kak") + ".\n" +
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
    return "❌ Haduh Terjadi error: " + esc_(err.message);
  }
}
