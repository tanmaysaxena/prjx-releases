// Collects the feedback sent from PrjX products into this spreadsheet. Paste into Extensions > Apps Script of the
// sheet, run `setup` once, then deploy as a web app (execute as me, access: anyone). Holds no secrets.
// The checks above the line "Google services" are plain JavaScript and are tested with Node.

// One tab for each app, named as on the right. A new app is one more line here, then run `setup` again.
var APPS = { haul: 'Haul', 'story-maker': 'Story Maker', vlx: 'VLX', 'shepherd-x': 'Shepherd X', camo: 'Camo', frameorelay: 'FrameoRelay' };
var PRODUCTS = Object.keys(APPS);
var TYPES = { broke: 'Something broke', idea: 'Idea', like: 'I like this' };
var STATUSES = ['New', 'Looking', 'Fixed', "Won't do"];
// What a row can be changed to on the sheet. Only 'Something broke' is counted as a problem.
var KINDS = ['Something broke', 'Idea', 'I like this', 'Not an issue'];
var COLOURS = { 'Something broke': '#f4c7c3', Idea: '#c9daf8', 'I like this': '#d9ead3', 'Not an issue': '#e0e0e0',
  New: '#fce8b2', Looking: '#c9daf8', Fixed: '#d9ead3', "Won't do": '#e0e0e0' };
var OFTEN = { once: 'Once', sometimes: 'Sometimes', every: 'Every time' };
var HEAD = 4; // the row of column names on an app's tab; its summary sits above, its feedback below
var HEADERS = ['Received', 'Product', 'Version', 'Build', 'Type', 'Message', 'Email', 'OS', 'OS version', 'CPU', 'Language',
  'Screen', 'Where', 'Install ID', 'App facts', 'Errors', 'Screenshot', 'ID', 'Status', 'Fixed in', 'Notes', 'How often', 'Sites', 'When it failed'];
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

/** Only a JPEG, in plain base64, of a sensible size; otherwise nothing. */
function jpeg(value) {
  var shot = typeof value === 'string' ? value : '';
  return shot.length <= MAX_SCREENSHOT && /^\/9j\/[A-Za-z0-9+\/]+={0,2}$/.test(shot) ? shot : '';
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
  var errors = Array.isArray(data.errors) ? data.errors.slice(0, 40).join('\n') : '';
  var installId = cell(data.installId, 64);
  var often = Object.prototype.hasOwnProperty.call(OFTEN, data.often) ? OFTEN[data.often] : '';
  // Names of sites only: anything that is not one is dropped.
  var sites = (Array.isArray(data.sites) ? data.sites : []).slice(0, 12)
    .filter(function (site) { return typeof site === 'string' && site.length <= 100 && /^[a-z0-9.\-\[\]:]+$/i.test(site); })
    .map(function (site) { return 'https://' + site; }).join('\n');
  return {
    screenshot: jpeg(data.screenshot),
    failure: jpeg(data.failureScreenshot),
    installId: installId,
    row: [now, data.product, cell(data.version, 30), cell(data.build, 20), TYPES[data.type], cell(message, 4000), cell(email, 254),
      cell(system.os, 40), cell(system.osVersion, 60), cell(system.arch, 20), cell(system.language, 20), cell(system.screen, 40),
      cell(data.where, 80), installId, cell(data.facts ? JSON.stringify(data.facts) : '', 6000), cell(errors, 8000), '', id, 'New', '', '', often, sites, ''],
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
    [['Screenshot', got.screenshot, ''], ['When it failed', got.failure, '-failed']].forEach(function (picture) {
      if (!picture[1]) return;
      var file = screenshots().createFile(Utilities.newBlob(Utilities.base64Decode(picture[1]), 'image/jpeg', id + picture[2] + '.jpg'));
      got.row[HEADERS.indexOf(picture[0])] = file.getUrl();
    });
    SpreadsheetApp.getActive().getSheetByName(APPS[got.row[1]]).appendRow(got.row);
    return answer({ ok: true, id: id });
  } finally {
    lock.releaseLock();
  }
}

/** Opening the web app's address in a browser shows that it is up. It gives nothing away. */
function doGet() {
  return answer({ ok: true, about: 'Feedback is collected here.' });
}

var OPEN = "Col5='Something broke' and (Col19='New' or Col19='Looking')";

/** Builds the tabs. Safe to run again: feedback already collected is kept. */
function setup() {
  var book = SpreadsheetApp.getActive();
  var tab = function (name) { return book.getSheetByName(name) || book.insertSheet(name); };
  var overview = tab('Overview');
  PRODUCTS.forEach(function (product) { appTab(tab(APPS[product]), APPS[product]); });
  overviewTab(overview);
  screenshots();
  var blank = book.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0) book.deleteSheet(blank);
  book.setActiveSheet(overview);
}

/** One app: what stands open at the top, then every piece of feedback, with Status, Fixed in and Notes to fill in. */
function appTab(sheet, name) {
  var from = HEAD + 1;
  var rows = sheet.getMaxRows() - HEAD;
  sheet.getRange('A1').setValue(name).setFontSize(16).setFontWeight('bold');
  sheet.getRange('A2:H2').setValues([['Open problems', '', 'Ideas', '', 'Likes', '', 'Last received', '']]).setFontColor('#666666');
  sheet.getRange('B2').setFormula('=COUNTIFS(E' + from + ':E,"Something broke",S' + from + ':S,"New")+COUNTIFS(E' + from + ':E,"Something broke",S' + from + ':S,"Looking")');
  sheet.getRange('D2').setFormula('=COUNTIF(E' + from + ':E,"Idea")');
  sheet.getRange('F2').setFormula('=COUNTIF(E' + from + ':E,"I like this")');
  sheet.getRange('H2').setFormula('=IF(COUNT(A' + from + ':A)=0,"nothing yet",TEXT(MAX(A' + from + ':A),"yyyy-mm-dd hh:mm"))');
  ['B2', 'D2', 'F2', 'H2'].forEach(function (at) { sheet.getRange(at).setFontWeight('bold').setFontColor('#000000').setHorizontalAlignment('left'); });
  sheet.getRange(HEAD, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#1f1f1f').setFontColor('#ffffff');
  sheet.setFrozenRows(HEAD);
  // Made again so that it covers columns added since.
  if (sheet.getFilter()) sheet.getFilter().remove();
  sheet.getRange(HEAD, 1, rows + 1, HEADERS.length).createFilter();
  var colours = [];
  [['Type', KINDS], ['Status', STATUSES]].forEach(function (column) {
    var range = sheet.getRange(from, HEADERS.indexOf(column[0]) + 1, rows, 1);
    range.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(column[1], true).build());
    column[1].forEach(function (value) {
      colours.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(value).setBackground(COLOURS[value]).setRanges([range]).build());
    });
  });
  sheet.setConditionalFormatRules(colours);
  sheet.getRange(from, 1, rows, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sheet.getRange(from, 1, rows, HEADERS.length).setVerticalAlignment('top');
  sheet.getRange(from, HEADERS.indexOf('Message') + 1, rows, 1).setWrap(true);
  sheet.setColumnWidth(1, 130);
  sheet.setColumnWidth(HEADERS.indexOf('Message') + 1, 420);
}

/** All apps together: a line for each, then the open problems. Read only; change a Status on the app's own tab. */
function overviewTab(sheet) {
  sheet.clear();
  var bold = function (row, values) { sheet.getRange(row, 1, 1, values.length).setValues([values]).setFontWeight('bold'); };
  bold(1, ['App', 'Open problems', 'Ideas', 'Likes', 'Last received']);
  PRODUCTS.forEach(function (product, i) {
    var at = "='" + APPS[product] + "'!";
    sheet.getRange(i + 2, 1, 1, 5).setFormulas([['="' + APPS[product] + '"', at + 'B2', at + 'D2', at + 'F2', at + 'H2']]);
  });
  var all = '{' + PRODUCTS.map(function (product) { return "'" + APPS[product] + "'!A" + (HEAD + 1) + ':W'; }).join(';') + '}';
  var top = PRODUCTS.length + 3;
  sheet.getRange(top, 1).setValue('Open problems by version and system').setFontWeight('bold');
  sheet.getRange(top + 1, 1).setFormula('=IFERROR(QUERY(' + all + ', "select Col2, Col3, Col8, count(Col18) where ' + OPEN
    + " group by Col2, Col3, Col8 label Col2 'App', Col3 'Version', Col8 'System', count(Col18) 'Open'\", 0), \"None open\")");
  sheet.getRange(top, 7).setValue('Every open problem, newest first').setFontWeight('bold');
  sheet.getRange(top + 1, 7).setFormula('=IFERROR(QUERY(' + all + ', "select Col1, Col2, Col3, Col23, Col6, Col7, Col19 where ' + OPEN
    + " order by Col1 desc label Col1 'Received', Col2 'App', Col3 'Version', Col23 'Sites', Col6 'Message', Col7 'Email', Col19 'Status'\", 0), \"None open\")");
  sheet.getRange('G:G').setNumberFormat('yyyy-mm-dd hh:mm');
  sheet.setColumnWidth(1, 160);
  sheet.setColumnWidth(7, 130);
  sheet.setColumnWidth(10, 200);
  sheet.setColumnWidth(11, 420);
  sheet.setFrozenRows(1);
}
