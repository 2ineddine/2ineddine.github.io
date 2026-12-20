/** @OnlyCurrentDoc */   // asks Google for access to THIS spreadsheet only, not all your Drive files

/**
 * Visitor log for 2ineddine.github.io: receives visits from src/lib/tracking.ts and keeps
 * ONE ROW PER VISIT in the "Visits" sheet (the row is updated as the visitor browses).
 * consent column: "yes" = clicked Accept, "implied" = did not answer the banner (counted as consent).
 * A visitor who clicks Decline sends a "withdraw" message: their rows are deleted.
 *
 * v5: the contact form is delivered by this script (message_), not by FormSubmit any more, and every email
 * goes to NOTIFY_TO (before, it went to the Google account owning the script). Tracking itself is unchanged.
 * v4 adds: source, email copied (with an alert), skills explored, filters used, time per section, left from,
 * active time, language/theme switches, page load. New columns are added at the end automatically.
 *
 * After pasting this code: run installTriggers once (weekly summary + monthly clean-up), then
 * Deploy > Manage deployments > pencil > Version: New version > Deploy.  Setup: see tracking/README.md.
 */

const SHEET_NAME = 'Visits';
const NOTIFY_TO = 'zed.bouhadjira@gmail.com';   // every email of this script (messages, alerts, weekly) goes here
const EMAIL_EACH_VISIT = true;   // one email per new visit (Apps Script quota: ~100 emails/day)
const EMAIL_CONTACT = true;      // email when a visitor sends the contact form (with who they are)
const EMAIL_COPY = true;         // email when a visitor copies your email address (they are about to write)
const EMAIL_WEEKLY = true;       // Monday-morning summary of the last 7 days (needs installTriggers)
const KEEP_MONTHS = 13;          // rows older than this are deleted by purgeOld()

// New columns are only ever added at the END, so rows recorded before an update stay aligned.
const HEAD = ['first seen', 'last seen', 'visit id', 'IP', 'city', 'region', 'country', 'network / company',
  'referrer', 'landing page', 'language', 'theme', 'device', 'screen', 'timezone',
  'time on site (s)', 'max scroll %', 'sections viewed', 'projects opened', 'links clicked', 'updates',
  'consent', 'link tag', 'visitor id', 'visit #', 'first visit', 'contact form sent', 'time per project', 'AI demo',
  'source', 'email copied', 'skills explored', 'filters used', 'time per section', 'left from', 'active time (s)',
  'switches', 'page load (ms)'];
const COL = Object.fromEntries(HEAD.map((h, i) => [h, i]));

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.setFrozenRows(1);
  }
  if (sh.getMaxColumns() < HEAD.length) sh.insertColumnsAfter(sh.getMaxColumns(), HEAD.length - sh.getMaxColumns());
  const head = sh.getRange(1, 1, 1, HEAD.length);
  if (head.getValues()[0][HEAD.length - 1] !== HEAD[HEAD.length - 1]) head.setValues([HEAD]).setFontWeight('bold');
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
  const alerts = [];
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.kind === 'message') return message_(d);   // contact form: always delivered, whatever the consent
    const sid = clean_(d.sid, 40);
    if (d.kind === 'withdraw') { withdraw_(sheet_(), sid, clean_(d.visitor, 40)); return ok_(); }
    if (!sid || /[^a-z0-9]/i.test(sid)) return ok_();
    const sh = sheet_();
    const now = new Date();
    const last = sh.getLastRow();
    const hit = last > 1
      ? sh.getRange(2, COL['visit id'] + 1, last - 1, 1).createTextFinder(sid).matchEntireCell(true).findNext()
      : null;

    const consent = d.consent === 'yes' ? 'yes' : d.consent === 'implied' ? 'implied' : 'anonymous';
    const behaviour = {
      'last seen': now,
      'time on site (s)': Number(d.duration) || 0,
      'max scroll %': Math.min(Number(d.scroll) || 0, 100),
      'sections viewed': clean_(d.sections, 500),
      'projects opened': clean_(d.projects, 500),
      'links clicked': clean_(d.links, 1000),
      'contact form sent': Number(d.contact) > 0 ? 'yes' : '',
      'time per project': clean_(d.projectTimes, 500),
      'AI demo': clean_(d.lab, 600),
      'source': clean_(d.source, 60),
      'email copied': Number(d.emailCopies) > 0 ? 'yes' : '',
      'skills explored': clean_(d.skills, 600),
      'filters used': clean_(d.filters, 300),
      'time per section': clean_(d.sectionTimes, 500),
      'left from': clean_(d.lastSection, 40),
      'active time (s)': Number(d.active) || 0,
      'switches': clean_(d.switches, 300),
      'page load (ms)': clean_(d.load, 80),
    };
    const identity = {   // sent with "yes" and "implied"
      'IP': clean_(d.ip, 64), 'city': clean_(d.city), 'region': clean_(d.region), 'country': clean_(d.country),
      'network / company': clean_(d.org), 'screen': clean_(d.screen, 20), 'timezone': clean_(d.tz, 60),
      'visitor id': clean_(d.visitor, 40), 'visit #': Number(d.visitNo) || '', 'first visit': clean_(d.firstVisit, 10),
    };

    if (hit) {
      const r = hit.getRow();
      const row = sh.getRange(r, 1, 1, HEAD.length).getValues()[0];
      const hadContact = row[COL['contact form sent']] === 'yes';
      const hadCopy = row[COL['email copied']] === 'yes';
      const hadOrg = !!row[COL['network / company']];
      Object.keys(behaviour).forEach((k) => { if (behaviour[k] !== '' || !row[COL[k]]) row[COL[k]] = behaviour[k]; });
      if (consent !== 'anonymous') {
        if (consent === 'yes' || row[COL['consent']] !== 'yes') row[COL['consent']] = consent;
        Object.keys(identity).forEach((k) => { if (identity[k] !== '' && !row[COL[k]]) row[COL[k]] = identity[k]; });
        if (!hadOrg && d.org) alerts.push('visit');   // location arrived after the row was created: now we know who
      }
      if (!row[COL['link tag']] && d.ref) row[COL['link tag']] = clean_(d.ref, 40);
      row[COL['updates']] = (Number(row[COL['updates']]) || 0) + 1;
      sh.getRange(r, 1, 1, HEAD.length).setValues([row]);
      if (!hadContact && behaviour['contact form sent']) alerts.push('contact');
      if (!hadCopy && behaviour['email copied']) alerts.push('copy');
    } else {
      const row = HEAD.map(() => '');
      Object.assign(row, {
        [COL['first seen']]: now, [COL['visit id']]: sid, [COL['consent']]: consent, [COL['link tag']]: clean_(d.ref, 40),
        [COL['referrer']]: clean_(d.referrer, 500), [COL['landing page']]: clean_(d.page, 500),
        [COL['language']]: clean_(d.lang, 10), [COL['theme']]: clean_(d.theme, 10), [COL['device']]: clean_(d.device),
        [COL['updates']]: 0,
      });
      if (consent !== 'anonymous') Object.keys(identity).forEach((k) => { row[COL[k]] = identity[k]; });
      Object.keys(behaviour).forEach((k) => { row[COL[k]] = behaviour[k]; });
      sh.appendRow(row);
      alerts.push('visit');
      if (behaviour['contact form sent']) alerts.push('contact');
      if (behaviour['email copied']) alerts.push('copy');
    }
    alerts.forEach((kind) => notify_(kind, d, consent));
  } catch (err) {
    console.error(err);
    failure = String(err && err.stack || err);   // sent back so a test request shows what went wrong
  } finally {
    lock.releaseLock();
  }
  return failure ? ContentService.createTextOutput('error: ' + failure) : ok_();
}

// Contact form: emails you the visitor's message. Reply in Gmail and it goes to the visitor
// (Reply-To is their address when they gave one). Answers JSON so the form can say "sent" only when it was.
function message_(d) {
  const out = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  if (d.website) return out({ ok: true });   // hidden field filled = spam bot: pretend it worked
  const name = String(d.name || '').trim().slice(0, 120);
  const contact = String(d.contact || '').trim().slice(0, 160);
  const text = String(d.message || '').trim().slice(0, 5000);
  if (!name || !contact || !text) return out({ ok: false, error: 'missing field' });
  try {
    const isMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
    const body = [
      'Name: ' + name,
      'Email / phone: ' + contact,
      'Language: ' + (d.lang || '-'),
      '',
      text,
      '',
      isMail ? '(Reply to this email to answer ' + name + '.)' : '(No email given: contact them at the number above.)',
    ].join('\n');
    const opts = { name: 'Portfolio contact form' };
    if (isMail) opts.replyTo = contact;
    MailApp.sendEmail(NOTIFY_TO, 'Portfolio message from ' + name, body, opts);
    return out({ ok: true });
  } catch (err) {
    console.error(err);
    return out({ ok: false, error: String(err) });
  }
}

// Visitor clicked Decline: delete this visit's row and every row with their visitor ID.
function withdraw_(sh, sid, visitor) {
  const values = sh.getDataRange().getValues();
  for (let r = values.length - 1; r >= 1; r--) {
    const row = values[r];
    if ((sid && row[COL['visit id']] === sid) || (visitor && row[COL['visitor id']] === visitor)) sh.deleteRow(r + 1);
  }
}

function who_(d, consent) {
  const name = consent !== 'anonymous'
    ? (d.org || [d.city, d.country].filter(Boolean).join(', ') || 'unknown visitor')
    : 'anonymous visitor';
  return name + (d.ref ? ' · tag ' + d.ref : '');
}

// Emails: a new visit (when it starts, or when its location arrives late), and contact-form sends.
function notify_(kind, d, consent) {
  if (kind === 'visit' && !EMAIL_EACH_VISIT) return;
  if (kind === 'contact' && !EMAIL_CONTACT) return;
  if (kind === 'copy' && !EMAIL_COPY) return;
  try {
    const opt = (label, v) => (v ? label + v : null);
    const lines = [
      kind === 'contact' ? 'This visitor just sent you a message through the contact form (it arrives as a separate "Portfolio message from" email).\n' : null,
      kind === 'copy' ? 'This visitor just copied your email address: a message may be on its way.\n' : null,
      'Source: ' + (d.source || '-'),
      'Link tag: ' + (d.ref || '- (no ?ref= in the link)'),
      'Consent: ' + (consent === 'yes' ? 'accepted' : consent === 'implied' ? 'implied (did not answer the banner)' : 'anonymous'),
      'Network / company: ' + (d.org || '-'),
      'Location: ' + ([d.city, d.region, d.country].filter(Boolean).join(', ') || '-'),
      'IP: ' + (d.ip || '-'),
      'Return visits: ' + (d.visitNo ? 'visit #' + d.visitNo + ' (first visit ' + (d.firstVisit || '?') + ')' : '-'),
      'Came from: ' + (d.referrer || 'direct (typed URL, bookmark, email or PDF)'),
      'Device: ' + (d.device || '-') + (d.screen ? '  (' + d.screen + ')' : ''),
      'Language: ' + (d.lang || '-'),
      d.projectTimes ? 'Time per project: ' + d.projectTimes : null,
      opt('Time per section: ', d.sectionTimes),
      opt('Skills explored: ', d.skills),
      opt('Filters used: ', d.filters),
      Number(d.active) ? 'Active time: ' + d.active + ' s of ' + (Number(d.duration) || 0) + ' s on the site' : null,
      opt('Left from: ', d.lastSection),
      opt('Switched: ', d.switches),
      opt('Page load (ms): ', d.load),
      '',
      'All visits: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    ].filter((l) => l !== null);
    const subject = (kind === 'contact' ? 'Portfolio CONTACT from: ' : kind === 'copy' ? 'Portfolio: email COPIED by ' : 'Portfolio visit: ') + who_(d, consent);
    MailApp.sendEmail(NOTIFY_TO, subject, lines.join('\n'));
  } catch (err) {
    console.error(err);   // a mail problem must never stop the visit being recorded
  }
}

/** Monday-morning summary of the last 7 days. Runs from the trigger made by installTriggers (or run it by hand). */
function weeklySummary() {
  if (!EMAIL_WEEKLY) return;
  const values = sheet_().getDataRange().getValues().slice(1);
  const since = Date.now() - 7 * 24 * 3600 * 1000;
  const rows = values.filter((r) => r[COL['first seen']] instanceof Date && r[COL['first seen']].getTime() >= since);

  const count = (key, filter) => {
    const m = {};
    rows.forEach((r) => { if (!filter || filter(r)) { const k = String(r[COL[key]] || '').trim(); if (k) m[k] = (m[k] || 0) + 1; } });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  };
  const list = (pairs, n) => pairs.length ? pairs.slice(0, n || 10).map(([k, v]) => '  ' + v + ' x ' + k).join('\n') : '  -';

  const full = rows.filter((r) => r[COL['consent']] === 'yes' || r[COL['consent']] === 'implied');
  const accepted = rows.filter((r) => r[COL['consent']] === 'yes').length;
  const visitors = new Set(full.map((r) => r[COL['visitor id']]).filter(Boolean));
  const returning = full.filter((r) => Number(r[COL['visit #']]) > 1);
  const projectSecs = {};
  rows.forEach((r) => String(r[COL['time per project']] || '').split(',').forEach((part) => {
    const m = part.trim().match(/^(\S+) (\d+)s$/);
    if (m) projectSecs[m[1]] = (projectSecs[m[1]] || 0) + Number(m[2]);
  }));
  const times = rows.map((r) => Number(r[COL['time on site (s)']]) || 0).sort((a, b) => a - b);
  const median = times.length ? times[Math.floor(times.length / 2)] : 0;
  const contacts = rows.filter((r) => r[COL['contact form sent']] === 'yes');
  const copies = rows.filter((r) => r[COL['email copied']] === 'yes');
  const med = (arr) => { const a = arr.filter((x) => x > 0).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
  const activeMedian = med(rows.map((r) => Number(r[COL['active time (s)']]) || 0));
  const lcpMedian = med(rows.map((r) => { const m = String(r[COL['page load (ms)']] || '').match(/LCP (\d+)/); return m ? Number(m[1]) : 0; }));
  const skillCount = {};
  rows.forEach((r) => String(r[COL['skills explored']] || '').split(',').forEach((x) => { const k = x.trim(); if (k) skillCount[k] = (skillCount[k] || 0) + 1; }));
  const label = (r) => (r[COL['network / company']] || 'anonymous') + (r[COL['link tag']] ? ' (tag ' + r[COL['link tag']] + ')' : '');

  const body = [
    'Last 7 days on 2ineddine.github.io',
    '',
    'Visits: ' + rows.length + '  (' + accepted + ' accepted, ' + (full.length - accepted) + ' implied, ' + (rows.length - full.length) + ' anonymous)',
    'Distinct visitors: ' + visitors.size,
    'Return visits: ' + returning.length + (returning.length ? '  -> ' + returning.map((r) => label(r) + ' #' + r[COL['visit #']]).slice(0, 8).join(', ') : ''),
    'Median time on site: ' + median + ' s  (median active time: ' + activeMedian + ' s)',
    'Contact-form messages: ' + contacts.length + (contacts.length ? '  -> ' + contacts.map(label).join(', ') : ''),
    'Email copied: ' + copies.length + (copies.length ? '  -> ' + copies.map(label).join(', ') : ''),
    'Median page load (largest paint): ' + (lcpMedian ? lcpMedian + ' ms' : '-'),
    '',
    'Sources:',
    list(count('source')),
    '',
    'Where visitors left from:',
    list(count('left from')),
    '',
    'Most explored skills:',
    list(Object.entries(skillCount).sort((a, b) => b[1] - a[1])),
    '',
    'Link tags (which application/link brought them):',
    list(count('link tag')),
    '',
    'Top networks / companies:',
    list(count('network / company')),
    '',
    'Where they came from:',
    list(count('referrer')),
    '',
    'Time spent per project (all visits):',
    Object.entries(projectSecs).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => '  ' + k + ': ' + v + ' s').join('\n') || '  -',
    '',
    'All visits: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl(),
  ].join('\n');
  MailApp.sendEmail(NOTIFY_TO, 'Portfolio weekly: ' + rows.length + ' visits, ' + contacts.length + ' messages', body);
}

/** Run ONCE from the editor: weekly summary (Monday ~8am) + daily clean-up of rows older than KEEP_MONTHS. */
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (['weeklySummary', 'purgeOld'].includes(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('weeklySummary').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  ScriptApp.newTrigger('purgeOld').timeBased().everyDays(1).atHour(3).create();
}

// Opening the web-app URL in a browser is a self-test: says where visits go and whether emails work.
function doGet() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return ContentService.createTextOutput('error: this script is not attached to a spreadsheet. Create it from the sheet: Extensions > Apps Script.');
    sheet_();   // adds any new columns
    let mail;
    try { mail = 'on (' + MailApp.getRemainingDailyQuota() + ' emails left today)'; }
    catch (err) { mail = 'NOT AUTHORISED - run testEmail once in the editor (' + err + ')'; }
    let weekly;
    try { weekly = ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'weeklySummary') ? 'on' : 'off - run installTriggers once in the editor'; }
    catch (err) { weekly = 'unknown - run installTriggers once in the editor'; }
    return ContentService.createTextOutput('ok v5 - contact form: on - visits go to the "' + SHEET_NAME + '" tab of "' + ss.getName() + '" - email alerts: ' + mail + ' - weekly summary: ' + weekly);
  } catch (err) {
    return ContentService.createTextOutput('error: ' + err);
  }
}

/** Run this ONCE from the editor (select testEmail > Run): it asks for the "send email" permission and mails you a test. */
function testEmail() {
  MailApp.sendEmail(NOTIFY_TO, 'Portfolio tracking: test email', 'If you read this, visit alerts will work.');
}
function ok_() { return ContentService.createTextOutput('ok'); }

/** Deletes visits older than KEEP_MONTHS. Runs daily from the trigger made by installTriggers. */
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
