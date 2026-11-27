CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service TEXT NOT NULL CHECK (service IN ('portrait','family','product')),
  date TEXT NOT NULL,
  hour INTEGER NOT NULL CHECK (hour BETWEEN 10 AND 17),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- one active booking per day and hour: this is what stops double booking
CREATE UNIQUE INDEX IF NOT EXISTS one_active_slot ON bookings(date, hour) WHERE status != 'cancelled';
CREATE TABLE IF NOT EXISTS hits (ip TEXT NOT NULL, bucket INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (ip, bucket));
