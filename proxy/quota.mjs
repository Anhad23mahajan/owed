export const limits = Object.freeze({ minute: 24, visitorDay: 48, totalDay: 120 });

export function initialize(storage) {
  storage.sql.exec(`CREATE TABLE IF NOT EXISTS usage (
    visitor TEXT PRIMARY KEY,
    day INTEGER NOT NULL, today INTEGER NOT NULL,
    minute INTEGER NOT NULL, this_minute INTEGER NOT NULL
  )`);
}

// Every region and every site use one object. A reservation counts even if the
// upstream later fails. This avoids races and prevents unlimited retry loops.
export function reserve(storage, visitor, now) {
  const day = Math.floor(now / 86_400_000);
  const minute = Math.floor(now / 60_000);
  const untilTomorrow = (day + 1) * 86400 - Math.floor(now / 1000);
  return storage.transactionSync(() => {
    const sql = storage.sql;
    // The site key cannot collide with a base64 SHA-256 digest. Indexed reads
    // keep rejected calls cheap even once all 120 grants have been issued.
    const [site] = sql.exec("SELECT day, today FROM usage WHERE visitor = '@site'");
    if (site && site.day < day) sql.exec("DELETE FROM usage");
    const total = site?.day === day ? site.today : 0;
    if (site?.day > day || total >= limits.totalDay) return { denied: "site", retry: untilTomorrow };
    const [row] = sql.exec("SELECT * FROM usage WHERE visitor = ?", visitor);
    const today = row?.today ?? 0;
    if (today >= limits.visitorDay) return { denied: "visitor", retry: untilTomorrow };
    const current = row?.minute === minute ? row.this_minute : 0;
    if (current >= limits.minute) {
      return { denied: "minute", retry: (minute + 1) * 60 - Math.floor(now / 1000) };
    }
    sql.exec("INSERT OR REPLACE INTO usage VALUES ('@site', ?, ?, 0, 0)", day, total + 1);
    sql.exec("INSERT OR REPLACE INTO usage VALUES (?, ?, ?, ?, ?)",
      visitor, day, today + 1, minute, current + 1);
    return { allowed: true };
  });
}
