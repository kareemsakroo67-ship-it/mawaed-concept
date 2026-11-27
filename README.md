# MAWAED (مواعيد) - Booking app (front end + server)

A concept project by Kareem Sakr, web developer. The studio in it (Studio Nour) is fictional. It has no real clients, bookings or users, so please use test names only.

**Live demo:** https://kareemsakroo67-ship-it.github.io/mawaed/
**Case study:** https://kareemsakroo67-ship-it.github.io/work/mawaed/
**Portfolio:** https://kareemsakroo67-ship-it.github.io/

## Problem
A small photo studio needs clients to book a time without anyone answering the phone, and the owner needs to see and confirm the bookings.

## What it does
- Step-by-step booking: service, day, hour, name and phone.
- The server blocks double booking and checks every input again.
- Today's slots that already passed, or start in less than 60 minutes, are blocked (Cairo time).
- Clients can cancel their own booking with the booking code and phone number ("My booking" tab).
- Owner page with a password to confirm or cancel bookings, plus counters: today, next 7 days, pending, confirmed.
- Arabic (RTL) and English (LTR) with a language switch.

## Built with
- `app/`: React and Vite front end, hosted on GitHub Pages.
- `worker/`: a Cloudflare Worker (plain JavaScript, no libraries) and a D1 database, on the free plan.

## How the server protects the data
- A unique index on date and hour for bookings that are not cancelled stops two people taking the same hour.
- Dates must be within 14 days, Fridays are closed, hours are 10 to 17, name and phone are checked. These settings are in one `CONFIG` object at the top of the Worker.
- Past and too-soon slots are rejected on the server (`past_slot`), not only hidden in the page.
- Client cancel answers "not found" for both a wrong code and a wrong phone, so codes cannot be guessed, and it uses the same rate limit.
- 10 booking requests per 10 minutes per address.
- The owner password is a Worker secret (`ADMIN_PASSWORD`), not stored in this repo. Sign-in gives a signed token that lasts 8 hours.
- CORS only allows the portfolio site.

## Tests
- `worker/tests/unit.mjs`: 22 checks with a fake clock and an in-memory SQLite database, using the same Worker code and `schema.sql`. Run: `node --experimental-sqlite worker/tests/unit.mjs`.
- `tests/`: the concurrency runs (2, 20 and 100 requests for one slot) with raw per-request logs.

## Known limits
One shared owner password, one studio, fixed working hours, no notifications, no payments. Real time cannot be faked on the live Worker, so the "past slot" rule is covered by the unit tests only.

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
