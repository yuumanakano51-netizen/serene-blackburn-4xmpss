import { useEffect, useState } from "react";

// すべてのデータはこのブラウザの localStorage に保存される（サーバーには送らない）
const PREFIX = "shukatsu:";

export const STORAGE_KEYS = [
  "profile",
  "episodes",
  "lifeChart",
  "companies",
  "drafts",
  "interviewLogs",
  "events",
  "settings",
];

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* 容量超過などは無視 */
  }
}

export function useStored(key, initial) {
  const [value, setValue] = useState(() => load(key, initial));
  useEffect(() => save(key, value), [key, value]);
  return [value, setValue];
}

export const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36);

export function exportAll() {
  const data = {};
  // APIキーはバックアップに含めない
  for (const k of STORAGE_KEYS) data[k] = load(k, null);
  if (data.settings) data.settings = { ...data.settings, apiKey: "" };
  return { app: "shukatsu-navi", version: 1, exportedAt: new Date().toISOString(), data };
}

export function importAll(json) {
  if (!json || json.app !== "shukatsu-navi" || !json.data) {
    throw new Error("このアプリのバックアップファイルではありません");
  }
  const currentKey = load("settings", {})?.apiKey || "";
  for (const k of STORAGE_KEYS) {
    if (json.data[k] != null) save(k, json.data[k]);
  }
  const s = load("settings", {});
  save("settings", { ...s, apiKey: s.apiKey || currentKey });
}

export function clearAll() {
  for (const k of STORAGE_KEYS) localStorage.removeItem(PREFIX + k);
}

export function downloadFile(filename, content, type = "application/json") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
