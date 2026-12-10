/** @OnlyCurrentDoc */   // asks Google for access to THIS spreadsheet only, not all your Drive files

/**
 * Visitor log for 2ineddine.github.io: receives visits from src/lib/tracking.ts and keeps
 * ONE ROW PER VISIT in the "Visits" sheet (the row is updated as the visitor browses).
 * Setup: see tracking/README.md.
 */

const SHEET_NAME = 'Visits';
const NOTIFY_BY_EMAIL = true;    // email me at each new visit (Apps Script quota: ~100 emails/day); false = off
const KEEP_MONTHS = 13;          // rows older than this are deleted by purgeOld()

const HEAD = ['first seen', 'last seen', 'visit id', 'IP', 'city', 'region', 'country', 'network / company',
  'referrer', 'landing page', 'language', 'theme', 'device', 'screen', 'timezone',
  'time on site (s)', 'max scroll %', 'sections viewed', 'projects opened', 'links clicked', 'updates'];
const COL = Object.fromEntries(HEAD.map((h, i) => [h, i]));

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
  }
  return sh;
}

// Text only, bounded length, and never interpreted as a spreadsheet formula.
function clean_(v, max) {
  let s = v == null ? '' : String(v).slice(0, max || 300);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let failure = '';
  try {
    const d = JSON.parse(e.postData.contents);
    const sid = clean_(d.sid, 40);
    if (!sid || /[^a-z0-9]/i.test(sid)) return ok_();
    const sh = sheet_();
    const now = new Date();
    const last = sh.getLastRow();
    const hit = last > 1
      ? sh.getRange(2, COL['visit id'] + 1, last - 1, 1).createTextFinder(sid).matchEntireCell(true).findNext()
      : null;

    const behaviour = {
      'last seen': now,
      'time on site (s)': Number(d.duration) || 0,
      'max scroll %': Math.min(Number(d.scroll) || 0, 100),
      'sections viewed': clean_(d.sections, 500),
      'projects opened': clean_(d.projects, 500),
      'links clicked': clean_(d.links, 1000),
    };

    if (hit) {
      const r = hit.getRow();
      const row = sh.getRange(r, 1, 1, HEAD.length).getValues()[0];
      Object.keys(behaviour).forEach((k) => { row[COL[k]] = behaviour[k]; });
      if (!row[COL['IP']] && d.ip) {   // location arrived late: fill it in
        row[COL['IP']] = clean_(d.ip, 64); row[COL['city']] = clean_(d.city); row[COL['region']] = clean_(d.region);
        row[COL['country']] = clean_(d.country); row[COL['network / company']] = clean_(d.org);
      }
      row[COL['updates']] = (Number(row[COL['updates']]) || 0) + 1;
      sh.getRange(r, 1, 1, HEAD.length).setValues([row]);
    } else {
      const row = HEAD.map(() => '');
      Object.assign(row, {
        [COL['first seen']]: now, [COL['visit id']]: sid,
        [COL['IP']]: clean_(d.ip, 64), [COL['city']]: clean_(d.city), [COL['region']]: clean_(d.region),
        [COL['country']]: clean_(d.country), [COL['network / company']]: clean_(d.org),
        [COL['referrer']]: clean_(d.referrer, 500), [COL['landing page']]: clean_(d.page, 500),
        [COL['language']]: clean_(d.lang, 10), [COL['theme']]: clean_(d.theme, 10), [COL['device']]: clean_(d.device),
        [COL['screen']]: clean_(d.screen, 20), [COL['timezone']]: clean_(d.tz, 60), [COL['updates']]: 0,
      });
      Object.keys(behaviour).forEach((k) => { row[COL[k]] = behaviour[k]; });
      sh.appendRow(row);
      if (NOTIFY_BY_EMAIL) notify_(d);
    }
  } catch (err) {
    console.error(err);
    failure = String(err && err.stack || err);   // sent back so a test request shows what went wrong
  } finally {
    lock.releaseLock();
  }
  return failure ? ContentService.createTextOutput('error: ' + failure) : ok_();
}

// One email per new visit. Sent when the visit starts, so it has who/where, not yet what they viewed (see the sheet).
function notify_(d) {
  try {
    const who = d.org || [d.city, d.country].filter(Boolean).join(', ') || 'unknown visitor';
    const lines = [
      'Network / company: ' + (d.org || '-'),
      'Location: ' + ([d.city, d.region, d.country].filter(Boolean).join(', ') || '-'),
      'IP: ' + (d.ip || '-'),
      'Came from: ' + (d.referrer || 'direct (typed URL or bookmark)'),
      'Device: ' + (d.device || '-') + '  (' + (d.screen || '') + ')',
      'Language: ' + (d.lang || '-'),
      '',
      'All visits: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    ];
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Portfolio visit: ' + who, lines.join('\n'));
  } catch (err) {
    console.error(err);   // a mail problem must never stop the visit being recorded
  }
}

// Opening the web-app URL in a browser should just say "ok" (handy to check the deployment works).
function doGet() {
  // Also a self-test: confirms the script is attached to a spreadsheet and says where visits go.
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return ContentService.createTextOutput('error: this script is not attached to a spreadsheet. Create it from the sheet: Extensions > Apps Script.');
    return ContentService.createTextOutput('ok - visits go to the "' + SHEET_NAME + '" tab of "' + ss.getName() + '" - email alerts: ' + (NOTIFY_BY_EMAIL ? 'on' : 'off'));
  } catch (err) {
    return ContentService.createTextOutput('error: ' + err);
  }
}
function ok_() { return ContentService.createTextOutput('ok'); }

/** Deletes visits older than KEEP_MONTHS. Run it from a daily time-driven trigger (see README). */
function purgeOld() {
  const sh = sheet_();
  const limit = new Date();
  limit.setMonth(limit.getMonth() - KEEP_MONTHS);
  const values = sh.getDataRange().getValues();
  for (let r = values.length - 1; r >= 1; r--) {
    const first = values[r][COL['first seen']];
    if (first instanceof Date && first < limit) sh.deleteRow(r + 1);
  }
}
