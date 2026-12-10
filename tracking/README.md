# Visitor tracking: setup (about 5 minutes)

Visits are written to a Google Sheet that only you can open: one row per visit with IP, city, country,
network/company, referrer, device, time on site, scroll depth, sections viewed, projects opened and links clicked.

Nothing is recorded unless the visitor clicks **Accept** in the banner (French/EU law, CNIL rules).
The IP and location are looked up by the visitor's browser through ipwho.is (fallback: geojs.io).

## 1. Create the sheet and the script

1. Create a new Google Sheet at <https://sheets.new> (name it e.g. "Portfolio visits").
2. Menu **Extensions → Apps Script**. Delete the sample code, paste the content of
   `google-apps-script.gs`, and save.

## 2. Deploy it as a web app

1. **Deploy → New deployment**, type **Web app**.
2. *Execute as*: **Me**. *Who has access*: **Anyone**. Click **Deploy** and authorise.
3. Copy the **Web app URL** (`https://script.google.com/macros/s/…/exec`).
   Opening it in a browser should show `ok`.

## 3. Plug the URL into the site

Add this line to `.env.production` (at the repository root), then build and deploy as usual:

```
REACT_APP_TRACK_URL=https://script.google.com/macros/s/XXXXXXXX/exec
```

While the variable is empty, the tracker and the banner stay off.

## 4. Optional

- **Don't count your own visits:** open `https://2ineddine.github.io/?notrack` once in each browser you use
  (`?track` turns it back on).
- **Email on each new visit:** on by default (`NOTIFY_BY_EMAIL = true`); to stop it set it to `false`, then **Deploy → Manage deployments →
  edit → New version**.
- **Delete visits older than 13 months** (the retention promised in the banner): in Apps Script, **Triggers →
  Add trigger → `purgeOld`, time-driven, day timer**.

After any change to the script, publish a new version of the same deployment so the URL stays the same.
