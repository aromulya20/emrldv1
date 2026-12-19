export const GOOGLE_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var expectedSecret = ""; // Isi sama dengan Backup Secret di Panel Admin (opsional)
  if (expectedSecret && data.secret !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = "Backup_" + (data.backupDate || "Harian");
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  } else {
    sheet.clearContents();
  }

  var headers = [
    "Kode Booking", "Tanggal Reservasi", "Nama Pelanggan", "No HP",
    "Lokasi", "Kursi", "Makanan", "Minuman", "Subtotal", "DP",
    "Bank Tujuan", "Nama Pengirim", "Status", "Bukti Transfer",
    "Catatan Pelanggan", "Catatan Admin", "Dibuat Pada"
  ];
  sheet.appendRow(headers);

  var rows = data.rows || [];
  rows.forEach(function(r) {
    sheet.appendRow([
      r.code, r.reservationDate, r.customerName, r.customerPhone,
      r.locationName, r.seatCount, r.makanan, r.minuman, r.subtotal, r.dpAmount,
      r.bankTarget, r.senderName, r.status, r.paymentProofUrl,
      r.customerNote, r.adminNote, r.createdAt
    ]);
  });

  return ContentService.createTextOutput(JSON.stringify({ ok: true, count: rows.length }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
