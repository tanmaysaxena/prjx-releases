// Collects the feedback sent from PrjX products into this spreadsheet. Paste into Extensions > Apps Script of the
// sheet, run `setup` once, then deploy as a web app (execute as me, access: anyone). Holds no secrets.
// The checks above the line "Google services" are plain JavaScript and are tested with Node.

var PRODUCTS = ['haul', 'story-maker', 'vlx', 'shepherd-x', 'camo', 'frameorelay'];
var TYPES = { broke: 'Something broke', idea: 'Idea', like: 'I like this' };
var STATUSES = ['New', 'Looking', 'Fixed', 'Not doing'];
var HEADERS = ['Received', 'Product', 'Version', 'Build', 'Type', 'Message', 'Email', 'OS', 'OS version', 'CPU', 'Language',
  'Screen', 'Where', 'Install ID', 'App facts', 'Errors', 'Screenshot', 'ID', 'Status', 'Fixed in', 'Notes'];
var MAX_SCREENSHOT = 2100000; // base64 characters: about 1.5 MB of picture

/** name@domain.tld, with no spaces, doubled dots or dot at an end. The format only: a mailbox cannot be checked. */
function validEmail(email) {
  return typeof email === 'string' && email.length <= 254 && email.indexOf('..') < 0
    && /^[^\s@.](?:[^\s@]*[^\s@.])?@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(email);
}

/** Text for a cell: capped, and never read as a formula. */
function cell(value, max) {
  var text = String(value === undefined || value === null ? '' : value).slice(0, max || 200);
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

/** What to store for one post: { row, screenshot, installId }, { ignore: true } for a robot, or { error }. */
function read(body, now, id) {
  var data;
  try { data = JSON.parse(body); } catch (e) { return { error: 'Not readable.' }; }
  if (!data || typeof data !== 'object') return { error: 'Not readable.' };
  if (data.website) return { ignore: true };
  if (PRODUCTS.indexOf(data.product) < 0) return { error: 'Unknown product.' };
  if (!Object.prototype.hasOwnProperty.call(TYPES, data.type)) return { error: 'Choose what kind of feedback this is.' };
  var message = typeof data.message === 'string' ? data.message.trim() : '';
  if (!message) return { error: 'The message is empty.' };
  if (message.length > 4000) return { error: 'The message is too long.' };
  var email = typeof data.email === 'string' ? data.email.trim() : '';
  if (!validEmail(email)) return { error: 'That email address does not look right.' };
  var system = data.system || {};
  var shot = typeof data.screenshot === 'string' ? data.screenshot : '';
  // Only a JPEG, in plain base64.
  if (shot && (shot.length > MAX_SCREENSHOT || !/^\/9j\/[A-Za-z0-9+\/]+={0,2}$/.test(shot))) shot = '';
  var errors = Array.isArray(data.errors) ? data.errors.slice(0, 40).join('\n') : '';
  var installId = cell(data.installId, 64);
  return {
    screenshot: shot,
    installId: installId,
    row: [now, data.product, cell(data.version, 30), cell(data.build, 20), TYPES[data.type], cell(message, 4000), cell(email, 254),
      cell(system.os, 40), cell(system.osVersion, 60), cell(system.arch, 20), cell(system.language, 20), cell(system.screen, 40),
      cell(data.where, 80), installId, cell(data.facts ? JSON.stringify(data.facts) : '', 1500), cell(errors, 8000), '', id, 'New', '', ''],
  };
}

// ---- Google services ----

function answer(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

/** Five in ten minutes from one install, two hundred a day in all. */
function allowed(installId) {
  var cache = CacheService.getScriptCache();
  var mine = 'from:' + (installId || 'unknown');
  var day = 'day:' + new Date().toISOString().slice(0, 10);
  var fromHere = Number(cache.get(mine) || 0);
  var store = PropertiesService.getScriptProperties();
  var today = Number(store.getProperty(day) || 0);
  if (fromHere >= 5 || today >= 200) return false;
  cache.put(mine, String(fromHere + 1), 600);
  store.setProperty(day, String(today + 1));
  return true;
}

function screenshots() {
  var name = 'Product feedback screenshots';
  var found = DriveApp.getFoldersByName(name);
  return found.hasNext() ? found.next() : DriveApp.createFolder(name);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var id = Utilities.getUuid().slice(0, 8);
    var got = read(e && e.postData ? e.postData.contents : '', new Date(), id);
    if (got.ignore) return answer({ ok: true });
    if (got.error) return answer({ ok: false, error: got.error });
    if (!allowed(got.installId)) return answer({ ok: false, error: 'Too much at once. Try again in a little while.', later: true });
    if (got.screenshot) {
      var file = screenshots().createFile(Utilities.newBlob(Utilities.base64Decode(got.screenshot), 'image/jpeg', id + '.jpg'));
      got.row[HEADERS.indexOf('Screenshot')] = file.getUrl();
    }
    SpreadsheetApp.getActive().getSheetByName('Feedback').appendRow(got.row);
    return answer({ ok: true, id: id });
  } finally {
    lock.releaseLock();
  }
}

/** Builds the tabs. Safe to run again: rows already collected are kept. */
function setup() {
  var book = SpreadsheetApp.getActive();
  var tab = function (name) { return book.getSheetByName(name) || book.insertSheet(name); };
  var list = tab('Feedback');
  list.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  list.setFrozenRows(1);
  if (!list.getFilter()) list.getRange(1, 1, list.getMaxRows(), HEADERS.length).createFilter();
  list.getRange(2, HEADERS.indexOf('Status') + 1, list.getMaxRows() - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build());
  list.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
  list.getRange('A:U').setVerticalAlignment('top');
  list.setColumnWidth(6, 420);
  list.getRange('F:F').setWrap(true);

  var view = function (name, where) {
    var sheet = tab(name);
    sheet.clear();
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.getRange('A2').setFormula('=IFERROR(QUERY(Feedback!A2:U, "select * where ' + where + ' order by A desc", 0), "Nothing here yet")');
    sheet.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    sheet.setColumnWidth(6, 420);
  };
  view('Open problems', "E='Something broke' and (S='New' or S='Looking')");
  view('Haul', "B='haul'");
  view('Story Maker', "B='story-maker'");

  var summary = tab('Summary');
  summary.clear();
  var block = function (at, title, formula) {
    summary.getRange(at).setValue(title).setFontWeight('bold');
    summary.getRange(at).offset(1, 0).setFormula('=IFERROR(' + formula + ', "Nothing yet")');
  };
  var open = "E='Something broke' and (S='New' or S='Looking')";
  block('A1', 'Open problems by product and version', 'QUERY(Feedback!A2:U, "select B, C, count(R) where ' + open + ' group by B, C label count(R) \'Open\'", 0)');
  block('E1', 'Open problems by system', 'QUERY(Feedback!A2:U, "select H, count(R) where ' + open + ' group by H label count(R) \'Open\'", 0)');
  block('H1', 'Everything by product and type', 'QUERY(Feedback!A2:U, "select B, E, count(R) where B is not null group by B, E label count(R) \'Count\'", 0)');
  block('L1', 'New in the last 7 days', 'COUNTIFS(Feedback!A2:A, ">="&(NOW()-7))');
  book.setActiveSheet(list);
}
