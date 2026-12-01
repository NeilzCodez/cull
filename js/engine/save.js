// Saves live in the player's own browser only. Storage can be missing or full
// (private browsing, iPad storage limits), so every call is wrapped and fails quietly.

const KEY = "cull.save.v1";

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
