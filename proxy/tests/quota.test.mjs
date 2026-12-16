import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initialize, reserve, limits } from "../quota.mjs";

// Run the same SQL as the Durable Object, with a temporary in-memory SQLite DB.
function memoryStorage(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const storage = {
    sql: { exec: (sql, ...params) => db.prepare(sql).all(...params) },
    transactionSync(callback) {
      db.exec("BEGIN");
      try {
        const result = callback();
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  initialize(storage);
  return storage;
}

const start = Date.UTC(2026, 11, 14);

test("per-minute cap survives restarts, resets on a UTC minute and retains today's count", t => {
  const s = memoryStorage(t);
  for (let i = 0; i < limits.minute; i++) assert.ok(reserve(s, "a", start).allowed);
  initialize(s);
  assert.deepEqual(reserve(s, "a", start + 1000), { denied: "minute", retry: 59 });
  assert.ok(reserve(s, "b", start + 1000).allowed);
  for (let i = limits.minute; i < limits.visitorDay; i++) {
    assert.ok(reserve(s, "a", start + 60_000).allowed);
  }
  assert.deepEqual(reserve(s, "a", start + 120_000), { denied: "visitor", retry: 86280 });
});

test("global daily cap applies across visitors, expires at midnight UTC and removes old rows", t => {
  const s = memoryStorage(t);
  for (let i = 0; i < limits.totalDay; i++) assert.ok(reserve(s, "v" + i, start).allowed);
  assert.deepEqual(reserve(s, "new", start + 86_399_999), { denied: "site", retry: 1 });
  assert.ok(reserve(s, "new", start + 86_400_000).allowed);
  assert.equal(s.sql.exec("SELECT count(*) AS n FROM usage WHERE visitor != '@site'")[0].n, 1);
});
