/**
 * Backend for login-page.html.
 *
 * Writes signups to the "RemarketLoginSheet" tab of the same spreadsheet the
 * Get-a-Quote form already uses, and answers returning-user lookups.
 *
 * Deploy:
 *   Apps Script editor -> Deploy -> New deployment -> Web app
 *     Execute as: Me
 *     Who has access: Anyone
 *   Copy the /exec URL into LOGIN_ENDPOINT in datalayerEDDL.js.
 *
 * NOTE: this endpoint performs no authentication. It accepts any request from
 * anywhere. The returning-user lookup de-duplicates the sheet and makes the
 * flow feel like a login, but it is self-declared identification only - the
 * right trade-off for an AEP known-ID demo, not a security boundary.
 *
 * Sheet columns:
 *   guid | firstName | lastName | title | email | hashedEmail | organization |
 *   consent | timestamp | lastLogin
 */

const SPREADSHEET_ID = "1ur5JKg6hx_No84514Gdhxzujo5_UmYn0X0k_ugP5hL0";
const SHEET_NAME = "RemarketLoginSheet";

const COL_FIRST_NAME = 2;
const COL_HASHED_EMAIL = 6;
const COL_LAST_LOGIN = 10;

function getLoginSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      "guid", "firstName", "lastName", "title", "email",
      "hashedEmail", "organization", "consent", "timestamp", "lastLogin"
    ]);
    sheet.setFrozenRows(1);
    Logger.log("Created sheet '" + SHEET_NAME + "'");
  }

  return sheet;
}

// Returns the 1-based row index holding this hashedEmail, or -1.
function findRowByHashedEmail_(sheet, hashedEmail) {
  if (!hashedEmail) return -1;

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  const values = sheet.getRange(2, COL_HASHED_EMAIL, lastRow - 1, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim().toLowerCase() === hashedEmail) {
      return i + 2;
    }
  }
  return -1;
}

function nowInSheetTz_(ss) {
  return Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

/**
 * Returning-user lookup, served as JSONP so the browser can call it
 * cross-origin. Queried with the SHA-256 hash only, so the plain email address
 * never appears in a URL.
 */
function doGet(e) {
  const callback = String((e && e.parameter && e.parameter.callback) || "callback")
    .replace(/[^\w$.]/g, "");

  let payload;
  try {
    const hashedEmail = String((e.parameter.hashedEmail || "")).trim().toLowerCase();
    const sheet = getLoginSheet_();
    const row = findRowByHashedEmail_(sheet, hashedEmail);

    payload = row === -1
      ? { found: false }
      : { found: true, firstName: sheet.getRange(row, COL_FIRST_NAME).getValue() };

  } catch (err) {
    Logger.log("doGet error: " + err.message);
    payload = { found: false, error: err.message };
  }

  return ContentService
    .createTextOutput(callback + "(" + JSON.stringify(payload) + ");")
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

/**
 * action=signup -> append a row.
 * action=login  -> stamp lastLogin on the existing row.
 */
function doPost(e) {
  try {
    Logger.log("Raw event data: " + JSON.stringify(e));
    Logger.log("Parameters: " + JSON.stringify(e.parameter));

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = getLoginSheet_();
    const timestamp = nowInSheetTz_(ss);

    const email = (e.parameter.email || "");
    const hashedEmail = email ? sha256HexEmail(email) : "";
    const action = String(e.parameter.action || "signup").toLowerCase();

    const existingRow = findRowByHashedEmail_(sheet, hashedEmail);

    // A signup for an email we already hold is treated as a login, so the sheet
    // stays de-duplicated even if the client-side lookup was skipped or failed.
    if (action === "login" || existingRow !== -1) {
      if (existingRow === -1) {
        throw new Error("Login for an unknown email.");
      }
      sheet.getRange(existingRow, COL_LAST_LOGIN).setValue(timestamp);
      Logger.log("lastLogin updated on row " + existingRow);
      return HtmlService.createHtmlOutput('<p>Success</p>');
    }

    sheet.appendRow([
      Utilities.getUuid(),
      e.parameter.firstName,
      e.parameter.lastName,
      e.parameter.title,
      email,
      hashedEmail,
      e.parameter.organization,
      normalizeCheckbox(e.parameter.marketingOptIn),
      timestamp,
      timestamp
    ]);

    Logger.log("Row added successfully");
    return HtmlService.createHtmlOutput('<p>Success</p>');

  } catch (err) {
    Logger.log("Error: " + err.message);
    return ContentService.createTextOutput("Error: " + err.message);
  }
}

function sha256HexEmail(email) {
  const normalized = (email || "").trim().toLowerCase();
  // Compute SHA-256 digest; returns byte[] with signed values (-128..127)
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    normalized,
    Utilities.Charset.UTF_8
  );
  // Convert to hex string
  const hex = bytes.map(function (b) {
    const v = (b < 0 ? b + 256 : b); // normalize to 0..255
    return v.toString(16).padStart(2, "0");
  }).join("");
  return hex;
}

function normalizeCheckbox(value) {
  if (value === undefined || value === null) return false;
  const v = String(value).trim().toLowerCase();
  return v === "true" || v === "on" || v === "1" || v === "yes";
}
