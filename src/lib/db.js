// IndexedDB storage (via idb). This is the on-device copy that makes the app work
// fully offline. The Google Sheets sync layer mirrors this to the user's Drive.
import { openDB } from "idb";

const DB_NAME = "pv-solutions";
const DB_VERSION = 1;

let _db = null;
export async function db() {
  if (_db) return _db;
  _db = await openDB(DB_NAME, DB_VERSION, {
    upgrade(d) {
      if (!d.objectStoreNames.contains("documents")) d.createObjectStore("documents", { keyPath: "_id" });
      if (!d.objectStoreNames.contains("payments")) {
        const s = d.createObjectStore("payments", { keyPath: "id" });
        s.createIndex("docId", "docId");
      }
      if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv", { keyPath: "key" });
    }
  });
  return _db;
}

export async function kvGet(key, fallback) {
  const row = await (await db()).get("kv", key);
  return row ? row.value : fallback;
}
export async function kvSet(key, value) {
  await (await db()).put("kv", { key, value });
  return value;
}
