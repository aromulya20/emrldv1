export const GOOGLE_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  var data = JSON.parse(e.postData.contents || "{}");
  var expectedSecret = ""; // Opsional: isi sama dengan Backup Secret di Panel Admin
  if (expectedSecret && data.secret !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = "Asia/Jakarta";
  var now = new Date();
  var timestampWib = Utilities.formatDate(now, tz, "dd MMM yyyy HH:mm") + " WIB";
  var restaurantName = data.restaurantName || "Emerald Bistro";
  var slotLabel = data.slotLabel || (data.trigger === "scheduled" ? "Otomatis" : "Manual");
  var rows = data.rows || [];

  var headers = [
    "Kode Booking",
    "Tanggal Reservasi",
    "Nama Pelanggan",
    "No. HP / WA",
    "Area / Lokasi",
    "Jumlah Kursi",
    "Menu Makanan",
    "Menu Minuman",
    "Total Estimasi (Rp)",
    "DP Ditransfer (Rp)",
    "Bank Tujuan",
    "Nama Pengirim",
    "Status",
    "Reminder Hari-H",
    "Ucapan Terima Kasih",
    "Bukti Transfer",
    "Catatan Pelanggan",
    "Catatan Admin",
    "Waktu Pesan"
  ];

  // =========================================================
  // TAB 1: Data_Reservasi (Filterable Master Table + Merge)
  // =========================================================
  var dataSheet = ss.getSheetByName("Data_Reservasi");
  if (!dataSheet) {
    dataSheet = ss.insertSheet("Data_Reservasi");
  }

  // Merge existing rows by Kode Booking so historical backups are preserved
  var mapByCode = {};
  var existingFilter = dataSheet.getFilter();
  if (existingFilter) {
    existingFilter.remove();
  }
  var lastRow = dataSheet.getLastRow();
  if (lastRow > 1) {
    var oldValues = dataSheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    oldValues.forEach(function(r) {
      var code = String(r[0] || "").trim();
      if (code) mapByCode[code] = r;
    });
  }

  rows.forEach(function(r) {
    var code = String(r.code || "").trim();
    if (!code) return;
    var safeText = function(v, fallback) {
      var s = String(v == null || v === "" ? (fallback || "") : v);
      return /^[=+\\-@\\t\\r]/.test(s) ? "'" + s : s;
    };
    mapByCode[code] = [
      safeText(r.code, ""),
      safeText(r.reservationDate, ""),
      safeText(r.customerName, ""),
      "'" + String(r.customerPhone || ""),
      safeText(r.locationName, ""),
      Number(r.seatCount || 0),
      safeText(r.makanan, "-"),
      safeText(r.minuman, "-"),
      Number(r.subtotal || 0),
      Number(r.dpAmount || 0),
      safeText(r.bankTarget, "-"),
      safeText(r.senderName, "-"),
      safeText(r.status, "Menunggu Validasi"),
      safeText(r.reminderSentAt, "Belum"),
      safeText(r.thankYouSentAt, "Belum"),
      r.paymentProofUrl && String(r.paymentProofUrl).indexOf("http") === 0
        ? r.paymentProofUrl
        : safeText(r.paymentProofUrl, "-"),
      safeText(r.customerNote, "-"),
      safeText(r.adminNote, "-"),
      safeText(r.createdAt, "")
    ];
  });

  var mergedRows = Object.keys(mapByCode).map(function(k) { return mapByCode[k]; });
  // Sort newest reservationDate first, then Kode Booking
  mergedRows.sort(function(a, b) {
    var cmp = String(b[1]).localeCompare(String(a[1]));
    if (cmp !== 0) return cmp;
    return String(b[0]).localeCompare(String(a[0]));
  });

  dataSheet.clear();
  dataSheet.getRange(1, 1, 1, headers.length).setValues([headers]);

  // Header styling (Deep Emerald + Gold Accent)
  var headerRange = dataSheet.getRange(1, 1, 1, headers.length);
  headerRange
    .setBackground("#0F4C3A")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setFontSize(10)
    .setVerticalAlignment("middle")
    .setHorizontalAlignment("center")
    .setWrap(true);
  dataSheet.setRowHeight(1, 36);
  dataSheet.setFrozenRows(1);

  if (mergedRows.length > 0) {
    var bodyRange = dataSheet.getRange(2, 1, mergedRows.length, headers.length);
    bodyRange.setValues(mergedRows);
    bodyRange.setFontSize(9).setVerticalAlignment("middle").setWrap(true);

    // Borders
    bodyRange.setBorder(true, true, true, true, true, true, "#E6DFD3", SpreadsheetApp.BorderStyle.SOLID);

    // Zebra striping & status badge colors
    var bgColors = [];
    var statusColors = [];
    var statusFontColors = [];
    mergedRows.forEach(function(r, idx) {
      var baseBg = idx % 2 === 0 ? "#FFFFFF" : "#FAF8F4";
      var rowBg = [];
      for (var c = 0; c < headers.length; c++) rowBg.push(baseBg);
      bgColors.push(rowBg);

      var st = String(r[12] || "").toLowerCase();
      if (st.indexOf("terkonfirmasi") >= 0) {
        statusColors.push(["#D1FAE5"]);
        statusFontColors.push(["#065F46"]);
      } else if (st.indexOf("batal") >= 0) {
        statusColors.push(["#FFE4E6"]);
        statusFontColors.push(["#9F1239"]);
      } else {
        statusColors.push(["#FEF3C7"]);
        statusFontColors.push(["#92400E"]);
      }
    });
    bodyRange.setBackgrounds(bgColors);
    dataSheet.getRange(2, 13, mergedRows.length, 1)
      .setBackgrounds(statusColors)
      .setFontColors(statusFontColors)
      .setFontWeight("bold")
      .setHorizontalAlignment("center");

    // Formatting columns
    dataSheet.getRange(2, 1, mergedRows.length, 1).setFontWeight("bold").setFontColor("#0F4C3A");
    dataSheet.getRange(2, 2, mergedRows.length, 1).setHorizontalAlignment("center");
    dataSheet.getRange(2, 6, mergedRows.length, 1).setHorizontalAlignment("center").setNumberFormat("#,##0");
    dataSheet.getRange(2, 9, mergedRows.length, 2).setNumberFormat('"Rp "#,##0').setHorizontalAlignment("right");
    dataSheet.getRange(2, 14, mergedRows.length, 2).setHorizontalAlignment("center");

    // Clickable Hyperlinks for Proof URLs
    var proofFormulas = mergedRows.map(function(r) {
      var val = String(r[15] || "");
      if (val.indexOf("http") === 0) {
        return ['=HYPERLINK("' + val.replace(/"/g, '""') + '", "Lihat Bukti TF")'];
      }
      return [val || "-"];
    });
    dataSheet.getRange(2, 16, mergedRows.length, 1).setValues(proofFormulas).setHorizontalAlignment("center");

    // Enable Auto-Filter across full table
    dataSheet.getRange(1, 1, mergedRows.length + 1, headers.length).createFilter();
  }

  // Optimal Column Widths
  var widths = [155, 115, 160, 130, 145, 85, 220, 200, 135, 135, 155, 135, 135, 120, 125, 125, 180, 170, 150];
  widths.forEach(function(w, i) { dataSheet.setColumnWidth(i + 1, w); });

  // =========================================================
  // TAB 2: Ringkasan (Executive Dashboard with Live Formulas)
  // =========================================================
  var summarySheet = ss.getSheetByName("Ringkasan");
  if (!summarySheet) {
    summarySheet = ss.insertSheet("Ringkasan", 0);
  }
  summarySheet.clear();
  summarySheet.setHiddenGridlines(true);

  summarySheet.getRange("A1:F2").merge()
    .setValue(restaurantName.toUpperCase() + " — DASHBOARD BACKUP RESERVASI")
    .setBackground("#0F4C3A")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setFontSize(14)
    .setVerticalAlignment("middle")
    .setHorizontalAlignment("center");

  summarySheet.getRange("A3:F3").merge()
    .setValue("Backup Terakhir: " + timestampWib + "  |  Jadwal: " + slotLabel + "  |  Otomatis 2x Sehari (12:00 & 22:00 WIB)")
    .setBackground("#C48F45")
    .setFontColor("#FFFFFF")
    .setFontSize(9)
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");

  var kpiRows = [
    ["Total Reservasi", '=COUNTA(Data_Reservasi!A2:A)', "Total Kursi Aktif", '=SUMIFS(Data_Reservasi!F2:F,Data_Reservasi!M2:M,"<>Dibatalkan")', "Total DP Terkonfirmasi", '=SUMIF(Data_Reservasi!M2:M,"Terkonfirmasi",Data_Reservasi!J2:J)'],
    ["Menunggu Validasi", '=COUNTIF(Data_Reservasi!M2:M,"Menunggu Validasi")', "Terkonfirmasi", '=COUNTIF(Data_Reservasi!M2:M,"Terkonfirmasi")', "Total Estimasi Menu", '=SUMIF(Data_Reservasi!M2:M,"<>Dibatalkan",Data_Reservasi!I2:I)'],
    ["Dibatalkan", '=COUNTIF(Data_Reservasi!M2:M,"Dibatalkan")', "Reminder Hari-H Terkirim", '=COUNTIF(Data_Reservasi!N2:N,"<>Belum")', "Total DP Masuk (Semua)", '=SUMIF(Data_Reservasi!M2:M,"<>Dibatalkan",Data_Reservasi!J2:J)']
  ];

  var rIdx = 5;
  kpiRows.forEach(function(kRow) {
    summarySheet.getRange(rIdx, 1).setValue(kRow[0]).setFontSize(9).setFontColor("#5C6B64").setFontWeight("bold").setBackground("#FAF8F4");
    summarySheet.getRange(rIdx, 2).setFormula(kRow[1]).setFontSize(14).setFontColor("#0F4C3A").setFontWeight("bold").setBackground("#E8F1ED").setHorizontalAlignment("center");
    summarySheet.getRange(rIdx, 3).setValue(kRow[2]).setFontSize(9).setFontColor("#5C6B64").setFontWeight("bold").setBackground("#FAF8F4");
    summarySheet.getRange(rIdx, 4).setFormula(kRow[3]).setFontSize(14).setFontColor("#0F4C3A").setFontWeight("bold").setBackground("#E8F1ED").setHorizontalAlignment("center");
    summarySheet.getRange(rIdx, 5).setValue(kRow[4]).setFontSize(9).setFontColor("#5C6B64").setFontWeight("bold").setBackground("#FAF8F4");
    summarySheet.getRange(rIdx, 6).setFormula(kRow[5]).setFontSize(13).setFontColor("#8A5E1E").setFontWeight("bold").setBackground("#FBF6EE").setNumberFormat('"Rp "#,##0').setHorizontalAlignment("right");
    summarySheet.setRowHeight(rIdx, 34);
    rIdx += 2;
  });

  summarySheet.getRange("A11:F12").merge()
    .setValue("Panduan: Buka tab 'Data_Reservasi' untuk melihat seluruh pesanan lengkap dengan fitur Filter otomatis di setiap kolom (Tanggal, Status, Area, Nama). Tab 'Riwayat_Backup' mencatat setiap backup otomatis jam 12:00 & 22:00 WIB.")
    .setBackground("#F4F7F5")
    .setFontColor("#1A2420")
    .setFontSize(9)
    .setWrap(true)
    .setVerticalAlignment("middle");

  [175, 110, 175, 110, 185, 165].forEach(function(w, i) { summarySheet.setColumnWidth(i + 1, w); });

  // =========================================================
  // TAB 3: Riwayat_Backup (Permanent Execution Log)
  // =========================================================
  var logSheet = ss.getSheetByName("Riwayat_Backup");
  if (!logSheet) {
    logSheet = ss.insertSheet("Riwayat_Backup");
    logSheet.getRange(1, 1, 1, 6)
      .setValues([["Waktu Backup (WIB)", "Jadwal / Trigger", "Total Baris Sinkron", "Total Data Arsip", "Total Kursi Aktif", "Status"]])
      .setBackground("#0F4C3A")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setHorizontalAlignment("center");
    logSheet.setFrozenRows(1);
    [175, 145, 130, 130, 125, 110].forEach(function(w, i) { logSheet.setColumnWidth(i + 1, w); });
  }
  var activeSeats = mergedRows.reduce(function(acc, r) {
    return acc + (String(r[12]).toLowerCase().indexOf("batal") >= 0 ? 0 : Number(r[5] || 0));
  }, 0);
  logSheet.appendRow([timestampWib, slotLabel, rows.length, mergedRows.length, activeSeats, "SUKSES"]);

  // Ensure Summary stays first tab
  ss.setActiveSheet(summarySheet);
  ss.moveActiveSheet(1);

  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    synced: rows.length,
    totalArchived: mergedRows.length,
    slotLabel: slotLabel
  })).setMimeType(ContentService.MimeType.JSON);
}`;
