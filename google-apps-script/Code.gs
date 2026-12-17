/**
 * DropRoom - Google Apps Script Web App Bridge (Free Alternative to Google Cloud Console)
 *
 * วิธีติดตั้ง:
 * 1. ไปที่ https://script.google.com -> กด "New project"
 * 2. วางโค้ดนี้ทั้งหมดลงไปแทนที่โค้ดเดิม แล้วกด Save
 * 3. กด "Deploy" -> "New deployment"
 * 4. เลือก Type: "Web app"
 *    - Execute as: "Me"
 *    - Who has access: "Anyone"
 * 5. กด "Deploy" -> อนุญาตสิทธิ์เข้าถึง Google Drive -> คัดลอก "Web app URL"
 * 6. นำ URL ไปใส่ในไฟล์ .env ช่อง GOOGLE_APPS_SCRIPT_URL
 */

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var action = payload.action;

    if (action === "upload") {
      var folderId = payload.folderId;
      var folder = folderId
        ? DriveApp.getFolderById(folderId)
        : DriveApp.getRootFolder();

      var bytes = Utilities.base64Decode(payload.base64);
      var blob = Utilities.newBlob(
        bytes,
        payload.mimeType || "application/octet-stream",
        "[" + payload.roomCode + "] " + payload.filename
      );

      var file = folder.createFile(blob);
      file.setDescription(
        JSON.stringify({
          app: "DropRoom",
          roomCode: payload.roomCode,
          originalName: payload.filename,
          uploadedAt: new Date().toISOString(),
        })
      );

      return ContentService.createTextOutput(
        JSON.stringify({
          ok: true,
          fileId: file.getId(),
          filename: payload.filename,
          mimeType: file.getMimeType(),
          size: file.getSize(),
        })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: "Unknown action" })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    var action = e.parameter.action;
    var fileId = e.parameter.fileId;

    if (action === "download" && fileId) {
      var file = DriveApp.getFileById(fileId);
      var blob = file.getBlob();
      var originalName = file.getName();

      var desc = file.getDescription();
      if (desc) {
        try {
          var parsed = JSON.parse(desc);
          if (parsed.originalName) originalName = parsed.originalName;
        } catch (ignore) {}
      }

      return ContentService.createTextOutput(
        JSON.stringify({
          ok: true,
          filename: originalName,
          mimeType: blob.getContentType() || "application/octet-stream",
          size: file.getSize(),
          base64: Utilities.base64Encode(blob.getBytes()),
        })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, status: "DropRoom GAS Bridge Ready" })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
