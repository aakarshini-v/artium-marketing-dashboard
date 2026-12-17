# Artium marketing dashboard

Live marketing dashboard for laptop and phone. React front end, small server functions in `api/`, hosted on Vercel.

This repository holds code only. Numbers, sheet links, the passcode and keys are never stored here. They live in Google Sheets and in Vercel's environment variables:

- `SHEETS_URL`: address of the private Google Apps Script
- `SHEETS_KEY`: secret key shared with that script
- `DASHBOARD_PASSCODE`: at least 8 characters, asked when the dashboard is opened
