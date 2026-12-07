// ==========================================
// TANYA MERI: "AKU BELI INI NGGAK YA?" (Konsultasi.gs)
// Vonis ditentukan kode dari data user; Gemini hanya menuliskannya dengan gaya Meri.
// ==========================================

var JUDUL_VONIS_ = {
  gas: "✅ <b>Gas, aman kok!</b>",
  tunda: "🤔 <b>Tunda dulu ya</b>",
  jangan: "❌ <b>No no yaa</b> 🙅‍♀️"
};

// Fakta keuangan user (semua angka dihitung kode, bukan AI). Pertanyaannya: "uangku cukup nggak sampai gajian?"
// rows: transaksi milik user; budgets: hasil bacaBudget_; kategori: kategori barang;
// gajian: hasil hariKeGajian_ ({ hari, tgl }) -> sisa hari sampai gajian, atau sampai akhir bulan jika tgl null.
// rutin: hasil bacaRutin_ (boleh kosong) -> tagihan sebelum gajian ditambahkan ke kebutuhan.
// hutang: hasil bacaHutang_ (boleh kosong) -> hutang yang jatuh tempo sebelum gajian juga ditambahkan ke kebutuhan.
function faktaKeuangan_(rows, budgets, kategori, now, gajian, rutin, hutang) {
  var y = now.getFullYear(), m = now.getMonth(), hari = now.getDate();
  var perDompet = hitungPerDompet_(rows).perDompet;
  var saldo = totalSaldo_(perDompet);
  var bulanIni = rentang_("bulanini", now);
  var ini = hitungPeriode_(rows, "", bulanIni);

  // Laju pengeluaran harian dari gabungan 3 bulan penuh terakhir (yang ada catatannya) + bulan ini, supaya
  // 1-2 hari pertama bulan atau satu belanja besar tidak dikalikan sebulan. Catatan < 7 hari: belum bisa (0).
  var bulanLalu = [1, 2, 3].map(function (i) {
    var akhir = new Date(y, m - i + 1, 0);
    return { h: hitungPeriode_(rows, "", { awal: new Date(y, m - i, 1), akhir: akhir }), hari: akhir.getDate() };
  }).filter(function (b) { return b.h.list.length; });
  // Pengeluaran berkategori tagihan rutin tidak ikut rata-rata harian: tagihannya dihitung terpisah (tidak dobel).
  var katRutin = (rutin || []).filter(function (r) { return r.jenis === "Keluar"; }).map(function (r) { return r.kategori.toLowerCase(); });
  var keluarBiasa = function (list) {
    return list.reduce(function (a, r) { return r.jenis === "keluar" && katRutin.indexOf(String(r.kategori).toLowerCase()) === -1 ? a + r.nominal : a; }, 0);
  };
  var hariData = bulanLalu.reduce(function (a, b) { return a + b.hari; }, hari);
  var keluarData = bulanLalu.reduce(function (a, b) { return a + keluarBiasa(b.h.list); }, keluarBiasa(ini.list));
  var lajuHarian = hariData >= 7 ? Math.round(keluarData / hariData) : 0;
  var tagihanRutin = tagihanSampai_(rutin, now, gajian.hari).concat(hutangSampai_(hutang, now, gajian.hari)); // termasuk hutang jatuh tempo
  var kebutuhan = lajuHarian * gajian.hari + tagihanRutin.reduce(function (a, t) { return a + t.nominal; }, 0);

  // Kategori pengeluaran terbesar bulan ini.
  var perKat = {};
  ini.list.forEach(function (r) { if (r.jenis === "keluar") perKat[r.kategori] = (perKat[r.kategori] || 0) + r.nominal; });
  var top = Object.keys(perKat).sort(function (a, b) { return perKat[b] - perKat[a]; }).slice(0, 3)
    .map(function (k) { return { nama: k, total: perKat[k] }; });

  // Budget yang cocok dengan kategori barang.
  var kat = String(kategori || "").toLowerCase();
  var budget = kat ? (budgets || []).filter(function (b) {
    var nama = b.kategori.toLowerCase();
    return nama.indexOf(kat) !== -1 || kat.indexOf(nama) !== -1;
  })[0] : null;
  var jumlahHari = new Date(y, m + 1, 0).getDate();
  var statusBudget = budget ? statusBudget_(hitungPeriode_(rows, budget.kategori, bulanIni).keluar, budget.limit, hari, jumlahHari) : null;

  return {
    saldo: saldo,
    perDompet: perDompet,
    lajuHarian: lajuHarian,
    hariData: hariData,
    hariKeGajian: gajian.hari,
    tglGajian: gajian.tgl,
    tagihanRutin: tagihanRutin,
    kebutuhan: kebutuhan,
    uangAman: saldo - kebutuhan,
    top: top,
    budget: budget,
    statusBudget: statusBudget,
    budgetLewat: !!(statusBudget && statusBudget.level === "lewat"),
    // Pernah /saldo? Jika belum, saldo tercatat mungkin beda dengan saldo asli.
    disesuaikan: rows.some(function (r) { return r.netral && !r.pindah; })
  };
}

// Aturan vonis (untuk langganan, harga = harga per bulan).
function vonis_(f) {
  if (f.harga > f.uangAman) return "jangan";
  if (f.budgetLewat) return "tunda";
  if (f.harga <= 0.35 * f.uangAman) return "gas";
  return "tunda";
}

// Alasan singkat dari angka (dipakai jika Gemini gagal, dan sebagai petunjuk untuk Gemini).
function alasanVonis_(f, v, k) {
  var barang = esc_(k.barang);
  var tagihan = f.tagihanRutin && f.tagihanRutin.length ? ", termasuk " + f.tagihanRutin.map(function (t) { return esc_(t.nama); }).join(", ") : "";
  var sampai = (f.tglGajian ? "sampai gajian tanggal " + f.tglGajian : "sampai akhir bulan") + " (" + f.hariKeGajian + " hari lagi" + tagihan + ")";
  // Bahasa sehari-hari: uang sekarang, perkiraan pengeluaran sampai gajian, yang bebas dipakai, lalu sisanya setelah beli.
  var dasar = "Uangmu sekarang Rp " + rp_(f.saldo) +
    (f.kebutuhan ? ". Perkiraan pengeluaranmu " + sampai + " sekitar Rp " + rp_(f.kebutuhan) + ", jadi yang bebas dipakai Rp " + rp_(f.uangAman) : "");
  var saran = f.tglGajian ? "Tunggu gajian dulu ya." : "Coba sisihkan Rp " + rp_(nabungMingguan_(f.harga)) + " per minggu dulu ya.";
  var persen = f.uangAman > 0 ? Math.round(f.harga / f.uangAman * 100) : 0;
  var sisa = rp_(f.uangAman - f.harga);

  if (v === "jangan") return dasar + ". " + barang + " Rp " + rp_(f.harga) + " lebih besar dari yang bebas dipakai, kurang Rp " + rp_(f.harga - Math.max(f.uangAman, 0)) + ". " + saran;
  if (v === "gas") return dasar + ". " + barang + " Rp " + rp_(f.harga) + " sekitar " + persen + "% dari yang bebas dipakai. Setelah beli, sisanya Rp " + sisa + ". Aman kok.";
  if (f.budgetLewat) return "Budget " + esc_(f.budget.kategori) + " bulan ini sudah lewat. Tunggu bulan depan ya.";
  // Tunda = harga > 35% uang bebas. Angka kekurangan: uang bebas minimal yang membuat harga pas 35%.
  var butuh = Math.ceil(f.harga / 0.35 / 1000) * 1000;
  var kurang = rp_(butuh - f.uangAman);
  return dasar + ". " + barang + " Rp " + rp_(f.harga) + " sekitar " + persen + "% dari yang bebas dipakai, belum aman buat sekarang. " +
    "Untuk beli sekarang, yang bebas dipakai perlu sekitar Rp " + rp_(butuh) + " (kurang Rp " + kurang + "). " +
    "Kalau ada pemasukan tambahan Rp " + kurang + " atau kamu bisa menghemat Rp " + kurang + " bulan ini, boleh beli. Kalau belum, coba lagi setelah gajian.";
}

// Tabungan per minggu supaya kebeli dalam ±1 bulan (dibulatkan ke ribuan ke atas).
function nabungMingguan_(harga) {
  return Math.ceil(harga / 4 / 1000) * 1000;
}

function teksDataKonsultasi_(f, k) {
  var sampai = f.tglGajian ? "gajian tanggal " + f.tglGajian : "akhir bulan";
  var baris = [
    "- Saldo semua dompet sekarang (tercatat): Rp " + rp_(f.saldo) + " (" + Object.keys(f.perDompet).sort().map(function (d) {
      return d + " Rp " + rp_(f.perDompet[d].masuk - f.perDompet[d].keluar);
    }).join(", ") + ")",
    f.lajuHarian
      ? "- Rata-rata pengeluaran harian: Rp " + rp_(f.lajuHarian) + " (dari " + f.hariData + " hari catatan)"
      : "- Catatan baru " + f.hariData + " hari, kebutuhan harian belum bisa diperkirakan (dianggap 0)",
    "- Sisa hari sampai " + sampai + ": " + f.hariKeGajian + " hari; perkiraan kebutuhan sampai saat itu: Rp " + rp_(f.kebutuhan) +
      (f.tagihanRutin.length ? " (termasuk tagihan rutin: " + f.tagihanRutin.map(function (t) { return t.nama + " Rp " + rp_(t.nominal) + " tgl " + t.tgl; }).join(", ") + ")" : ""),
    "- Uang aman (saldo - kebutuhan): Rp " + rp_(f.uangAman) + "; jika membeli, sisa uang aman: Rp " + rp_(f.uangAman - f.harga),
    "- Jika menabung dulu: Rp " + rp_(nabungMingguan_(f.harga)) + " per minggu selama 4 minggu"
  ];
  if (f.budget) baris.push("- Budget " + f.budget.kategori + ": terpakai " + Math.round(f.statusBudget.persen * 100) + "% dari Rp " + rp_(f.budget.limit));
  if (f.top.length) baris.push("- Pengeluaran terbesar bulan ini: " + f.top.map(function (t) { return t.nama + " Rp " + rp_(t.total); }).join(", "));
  return baris.join("\n");
}

// Teks jawaban Meri (Gemini). Gagal -> alasan dari template.
function tulisKonsultasi_(user, k, f, v) {
  var prompt = personaMeri_(user) + "\n" +
    "User bertanya apakah sebaiknya membeli: " + k.barang + " seharga Rp " + rp_(k.harga) + (k.rutin ? " per bulan (langganan)" : "") + ".\n" +
    "VONIS (sudah diputuskan, WAJIB diikuti, jangan diubah): " + { gas: "boleh beli", tunda: "tunda dulu", jangan: "jangan beli sekarang" }[v] + "\n" +
    "Alasan utama: " + teksPolos_(alasanVonis_(f, v, k)) + "\n" +
    "DATA:\n" + teksDataKonsultasi_(f, k) + "\n\n" +
    "Tulis 2-4 kalimat dalam satu paragraf: langsung ke alasan (judul vonis sudah ditampilkan, jangan diulang), " +
    "sebut 1-2 angka paling penting dari DATA, lalu satu saran konkret. Hanya pakai angka dari DATA. Tanpa markdown.";
  var hasil = gemini_([{ text: prompt }], { temperature: 0.6, maxOutputTokens: 300 });
  return hasil.error || !hasil.teks ? alasanVonis_(f, v, k) : esc_(hasil.teks);
}

// k: { barang, harga, kategori, rutin }
function kirimKonsultasi_(ctx, k) {
  ketik_(ctx.chatId);
  var now = new Date();
  var f = faktaKeuangan_(milik_(getDashboardRows_(), ctx.user, false), bacaBudget_(ctx.chatId), k.kategori, now, hariKeGajian_(ctx.user, now), bacaRutin_(ctx.chatId), bacaHutang_(ctx.chatId));
  f.harga = Number(k.harga);
  var v = vonis_(f);
  // Saldo tercatat belum pernah disamakan / minus: angkanya mungkin beda dengan saldo asli.
  var catatanSaldo = !f.disesuaikan || f.saldo <= 0
    ? "\n💡 Hitunganku dari saldo tercatat (Rp " + rp_(f.saldo) + "). Kalau beda dengan saldo aslimu, samakan dulu: <code>/saldo bca 2,5jt</code>"
    : "";

  var sid = generateTokenTransaksi_();
  simpanSementara_("konsul_" + sid, k);
  catatRiwayat_(ctx.chatId, "Meri", "konsultasi beli " + k.barang + " Rp " + rp_(k.harga) + ": vonis " + v);
  sendMessageWithKeyboard(ctx.chatId,
    JUDUL_VONIS_[v] + "\n" + tulisKonsultasi_(ctx.user, k, f, v) + "\n\n<i>Saran Meri berdasarkan catatanmu di bot ini saja.</i>" + catatanSaldo,
    [[{ text: "✅ Jadi beli, catat", callback_data: "kbeli_" + sid }, { text: "⏰ Ingatkan minggu depan", callback_data: "kingat_" + sid }]]);
}

function tanyaHarga_(ctx, k) {
  var teks = "Harga " + esc_(k.barang) + " kira-kira berapa? Biar aku hitung dari catatan keuanganmu 😊";
  catatRiwayat_(ctx.chatId, "Meri", "menanyakan harga " + k.barang + " untuk konsultasi beli");
  sendMessage(ctx.chatId, teks);
}

// ==========================================
// TOMBOL SETELAH KONSULTASI
// ==========================================

// ✅ Jadi beli: pilih dompet dulu, lalu dicatat sebagai pengeluaran.
function tombolJadiBeli_(ctx, sid) {
  var k = ambilSementara_("konsul_" + sid);
  if (!k) return sendMessage(ctx.chatId, "Data konsultasinya sudah kedaluwarsa. Catat langsung aja ya, mis. <i>\"beli sepatu 800rb pakai bca\"</i>.");
  k.dompet = getDaftarDompetUser_(ctx.chatId);
  simpanSementara_("konsul_" + sid, k);
  sendMessageWithKeyboard(ctx.chatId, "🛍️ Bayar " + esc_(k.barang) + " Rp " + rp_(k.harga) + " pakai apa?", tombolPilihDompet_(k.dompet, "kbd_" + sid + "_"));
}

function tombolBayarKonsultasi_(ctx, sid, idx) {
  var k = ambilSementara_("konsul_" + sid);
  var dompet = k && k.dompet ? k.dompet[idx] : null;
  if (!dompet) return sendMessage(ctx.chatId, "Data konsultasinya sudah kedaluwarsa atau sudah dicatat 🙏");
  CacheService.getScriptCache().remove("konsul_" + sid); // cegah tercatat dua kali
  catatDanKirim_(ctx, null, hariIni_(), { jenis: "Keluar", nominal: k.harga, dompet: dompet, kategori: k.kategori || "Belanja", detail: k.barang });
}

// ⏰ Ingatkan minggu depan: disimpan di Script Properties, dikirim ulang oleh kirimPengingat() (pemicu harian).
function tombolIngatkan_(ctx, sid) {
  var k = ambilSementara_("konsul_" + sid);
  if (!k) return sendMessage(ctx.chatId, "Data konsultasinya sudah kedaluwarsa. Tanyakan lagi aja nanti ya 🙏");
  var nanti = new Date();
  nanti.setDate(nanti.getDate() + 7);
  var tgl = Utilities.formatDate(nanti, "GMT+7", "dd/MM/yyyy");

  var props = PropertiesService.getScriptProperties();
  var daftar = JSON.parse(props.getProperty("ingat_" + ctx.chatId) || "[]").filter(function (x) { return x.barang !== k.barang; });
  daftar.push({ barang: k.barang, harga: k.harga, kategori: k.kategori, rutin: k.rutin, tgl: tgl });
  props.setProperty("ingat_" + ctx.chatId, JSON.stringify(daftar));
  sendMessage(ctx.chatId, "Oke, tanggal " + tgl + " aku tanya lagi soal " + esc_(k.barang) + " pakai data terbaru ya ⏰");
}

// ==========================================
// PEMICU HARIAN
// ==========================================

// Dijalankan pemicu pagi (pasang sekali lewat pasangPemicuHarian): pengingat konsultasi, transaksi rutin, rekap otomatis.
function tugasPagi() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    kirimPengingatKonsultasi_();
    prosesRutinHarian_(new Date());
    kirimRekapOtomatis_(new Date());
    prosesHutangHarian_(new Date());
  } finally {
    lock.releaseLock();
  }
}

// Untuk pemicu lama yang belum dipasang ulang (sebelum Batch 12). Jalankan ulang pasangPemicuHarian() agar memakai tugasPagi.
function kirimPengingat() {
  tugasPagi();
}

// Kirim ulang konsultasi yang sudah jatuh tempo (tombol "⏰ Ingatkan minggu depan").
function kirimPengingatKonsultasi_() {
  var props = PropertiesService.getScriptProperties();
  var hariIni = new Date();
  hariIni.setHours(23, 59, 59, 999);
  props.getKeys().filter(function (key) { return key.indexOf("ingat_") === 0; }).forEach(function (key) {
    var chatId = key.substring(6);
    var daftar = JSON.parse(props.getProperty(key) || "[]");
    var jatuhTempo = daftar.filter(function (x) { var p = x.tgl.split("/"); return new Date(p[2], p[1] - 1, p[0]) <= hariIni; });
    var sisa = daftar.filter(function (x) { return jatuhTempo.indexOf(x) === -1; });
    if (sisa.length) props.setProperty(key, JSON.stringify(sisa));
    else props.deleteProperty(key);

    var user = resolveUser_(chatId, "", "");
    if (!user) return;
    var ctx = { chatId: chatId, username: "", nama: user.Nama, user: user };
    jatuhTempo.forEach(function (k) {
      sendMessage(chatId, "⏰ Minggu lalu kamu nanya soal <b>" + esc_(k.barang) + "</b>. Aku cek lagi dengan data terbaru ya:");
      kirimKonsultasi_(ctx, k);
    });
  });
}

// Jalankan sekali dari editor Apps Script (aman dijalankan ulang, tidak membuat pemicu ganda):
// tugasPagi() setiap hari ±jam 9 pagi, tugasMalam() setiap hari ±jam 21.
var PEMICU_HARIAN_ = [["tugasPagi", 9], ["tugasMalam", 21]];
function pasangPemicuHarian() {
  // "kirimPengingat" ikut dihapus: pemicu lama sebelum Batch 12.
  var nama = PEMICU_HARIAN_.map(function (p) { return p[0]; }).concat(["kirimPengingat"]);
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (nama.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  PEMICU_HARIAN_.forEach(function (p) {
    ScriptApp.newTrigger(p[0]).timeBased().everyDays(1).atHour(p[1]).create();
  });
}
