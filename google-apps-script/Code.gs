// ZMA website enquiry form.
// Paste this into Extensions > Apps Script of the Google Sheet that should collect enquiries,
// then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).

const NOTIFY_TO = 'support@zma.app';

// The address the notification is sent FROM, so the enquiry lands in
// support@zma.app looking like it came from support@zma.app rather than from
// whichever Google account happens to own this script.
//
// ⚠️ Google will NOT let a script send as any address it likes — that would be
// open spoofing. It only works if NOTIFY_FROM is a verified "send mail as"
// alias on the account the script runs as:
//
//     Gmail > Settings > Accounts and Import > "Send mail as" > Add another
//     email address  — then confirm the code Google emails to that address.
//
// (On Google Workspace where support@zma.app IS the signed-in account, it is
// already an alias and nothing needs adding.)
//
// If the alias is missing, sendNotification_ sends from the account's own
// address instead of failing. Losing the From address is cosmetic; losing the
// enquiry is not.
const NOTIFY_FROM = 'support@zma.app';
const SHEET_NAME = 'Enquiries';
const MAX_PER_EMAIL_PER_HOUR = 3;
const MAX_PER_HOUR = 60;

// key, column heading, max length, required
const FIELDS = [
  ['name', 'Name', 100, true],
  ['company', 'Company', 150, false],
  ['email', 'Email', 200, true],
  ['phone', 'Phone / WhatsApp', 40, false],
  ['product', 'Product', 200, false],
  ['side', 'Looking for', 40, false],
  ['countries', 'Countries', 300, false],
  ['message', 'Message', 3000, false],
];

function doPost(e) {
  try {
    const data = parseBody_(e);

    // Bots fill in the hidden "website" field. Pretend it worked and drop it.
    if (data.website) return json_({ ok: true });

    // Real people take more than a few seconds to fill in the form.
    const started = Number(data.started) || 0;
    if (!started || Date.now() - started < 3000) return json_({ ok: false, error: 'too_fast' });

    const clean = {};
    for (const [key, , max, required] of FIELDS) {
      const value = String(data[key] == null ? '' : data[key]).replace(/\r\n?/g, '\n').trim().slice(0, max);
      if (required && !value) return json_({ ok: false, error: 'missing_' + key });
      clean[key] = value;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) return json_({ ok: false, error: 'bad_email' });
    if (!withinLimits_(clean.email.toLowerCase())) return json_({ ok: false, error: 'rate_limited' });

    saveRow_(clean);
    sendNotification_(clean);
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}

// Opening the web app URL in a browser shows this, which is handy for checking the deployment.
function doGet() {
  return json_({ ok: true, service: 'ZMA website form' });
}

function parseBody_(e) {
  if (e && e.postData && e.postData.contents) {
    try { return JSON.parse(e.postData.contents); } catch (_) { /* fall back to form fields */ }
  }
  return (e && e.parameter) || {};
}

function withinLimits_(email) {
  const cache = CacheService.getScriptCache();
  const take = (key, limit) => {
    const used = Number(cache.get(key) || 0);
    if (used >= limit) return false;
    cache.put(key, String(used + 1), 3600);
    return true;
  };
  const hour = new Date().toISOString().slice(0, 13);
  return take('all:' + hour, MAX_PER_HOUR) && take('email:' + email, MAX_PER_EMAIL_PER_HOUR);
}

function saveRow_(clean) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Received'].concat(FIELDS.map(f => f[1])));
    sheet.setFrozenRows(1);
  }
  sheet.appendRow([new Date()].concat(FIELDS.map(f => cellSafe_(clean[f[0]]))));
}

// Stop text like "=HYPERLINK(...)" being treated as a spreadsheet formula.
function cellSafe_(value) {
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

function sendNotification_(clean) {
  const who = (clean.company || clean.name).replace(/[\r\n]+/g, ' ');
  const lines = FIELDS.map(([key, label]) => label + ': ' + (clean[key] || '-'));

  const subject = 'New enquiry: ' + who;
  const body = lines.join('\n') + '\n\nReply to this email to answer ' + clean.name + ' directly.';
  // Reply-To stays the visitor, so Reply answers the person who filled in the form.
  const options = { replyTo: clean.email, name: 'ZMA website' };

  // MailApp has no "from" option, so sending as support@zma.app has to go through
  // GmailApp, and only when it is a verified alias (an unverified one throws).
  if (canSendAs_(NOTIFY_FROM)) {
    options.from = NOTIFY_FROM;
    GmailApp.sendEmail(NOTIFY_TO, subject, body, options);
  } else {
    console.warn('Not a verified alias, sending from the script owner instead: ' + NOTIFY_FROM);
    options.to = NOTIFY_TO;
    options.subject = subject;
    options.body = body;
    MailApp.sendEmail(options);
  }
}

// Cached for the life of the script run — getAliases() is a network call and
// doPost may be hit repeatedly.
let aliasCache_ = null;
function canSendAs_(address) {
  try {
    if (!aliasCache_) aliasCache_ = GmailApp.getAliases().map(a => a.toLowerCase());
    return aliasCache_.indexOf(address.toLowerCase()) !== -1;
  } catch (err) {
    // Note: this does NOT cover a missing Gmail permission. Apps Script works out the
    // permissions from the code, so once GmailApp appears here the owner must approve
    // them again (run any function in the editor) or the whole web app is refused.
    console.warn('Could not read aliases: ' + err);
    return false;
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
