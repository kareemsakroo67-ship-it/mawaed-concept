# MAWAED (مواعيد) - Booking app (front end + server)

A student concept project by Kareem Sakr. The studio in it (Studio Nour) is fictional. It has no real clients, bookings or users, so please use test names only.

**Live demo:** https://kareemsakroo67-ship-it.github.io/mawaed/
**Case study:** https://kareemsakroo67-ship-it.github.io/work/mawaed/
**Portfolio:** https://kareemsakroo67-ship-it.github.io/

## Problem
A small photo studio needs clients to book a time without anyone answering the phone, and the owner needs to see and confirm the bookings.

## What it does
- Step-by-step booking: service, day, hour, name and phone.
- The server blocks double booking and checks every input again.
- Owner page with a password to confirm or cancel bookings.
- Arabic (RTL) and English (LTR) with a language switch.

## Built with
- `app/`: React and Vite front end, hosted on GitHub Pages.
- `worker/`: a Cloudflare Worker (plain JavaScript, no libraries) and a D1 database, on the free plan.

## How the server protects the data
- A unique index on date and hour for bookings that are not cancelled stops two people taking the same hour.
- Dates must be within 14 days, Fridays are closed, hours are 10 to 17, name and phone are checked.
- 10 booking requests per 10 minutes per address.
- The owner password is a Worker secret (`ADMIN_PASSWORD`), not stored in this repo. Sign-in gives a signed token that lasts 8 hours.
- CORS only allows the portfolio site.

## Run it
```
cd app && npm install && npm run build      # set VITE_API_URL to your Worker URL
cd worker && npx wrangler d1 execute <db> --file=schema.sql
npx wrangler secret put ADMIN_PASSWORD
npx wrangler deploy
```
Without `VITE_API_URL` the app falls back to a local demo that stores data in the browser.

## Contact
Kareem Sakr - Kareemsakroo67@gmail.com - https://www.linkedin.com/in/kareem-sakr-ba9810452
