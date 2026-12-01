"use strict";

const storageKey = "fs-nextgen-dash-runs-v1";
const byId = (id) => document.getElementById(id);
const timing = document.querySelector(".timing");
const time = byId("time");
const note = byId("clock-note");
const toggle = byId("toggle");
const reset = byId("reset");
const form = byId("record-form");
const athlete = byId("athlete");
const save = byId("save");
const notice = byId("notice");
const filter = byId("filter");
const exportButton = byId("export");
const nameKey = (name) => name.trim().toLocaleLowerCase();
const seconds = (centiseconds) => (centiseconds / 100).toFixed(2);
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", year: "numeric"
});

let runs = [];
let startedAt = null;
let finishedAt = null;
let result = null;
let displayInterval = null;

function readRuns() {
  const value = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  if (!Array.isArray(value)) throw new Error("Invalid run history");
  return value;
}

function updateAthleteStats() {
  const name = nameKey(athlete.value);
  let attempts = 0;
  let best = Infinity;
  for (const run of runs) {
    if (nameKey(run.athlete) !== name) continue;
    attempts += 1;
    best = Math.min(best, run.centiseconds);
  }
  byId("best").textContent = attempts ? seconds(best) + " s" : "—";
  byId("attempts").textContent = String(attempts);
}

function visibleRuns() {
  return runs.filter((run) => !filter.value || nameKey(run.athlete) === filter.value);
}

function renderHistory() {
  const visible = visibleRuns();
  byId("history-count").textContent = visible.length + (visible.length === 1 ? " run" : " runs");
  byId("empty").hidden = visible.length > 0;
  byId("results").hidden = visible.length === 0;
  byId("empty").textContent = runs.length ? "No runs match this athlete." : "Saved runs will appear here.";
  exportButton.disabled = visible.length === 0;

  const rows = visible.map((run) => {
    const row = document.createElement("tr");
    for (const value of [run.athlete, seconds(run.centiseconds) + " s", dateFormat.format(new Date(run.date))]) {
      row.insertCell().textContent = value;
    }
    return row;
  });
  byId("runs").replaceChildren(...rows);
}

function refreshRuns() {
  const names = new Map();
  for (const run of runs) {
    const key = nameKey(run.athlete);
    if (!names.has(key)) names.set(key, run.athlete);
  }
  const namesSorted = [...names].sort((a, b) => a[1].localeCompare(b[1]));
  const previous = filter.value;
  filter.replaceChildren(new Option("All athletes", ""), ...namesSorted.map(([key, name]) => new Option(name, key)));
  if (names.has(previous)) filter.value = previous;
  byId("athletes").replaceChildren(...namesSorted.map(([, name]) => new Option(name, name)));
  updateAthleteStats();
  renderHistory();
}

function showElapsed() {
  if (startedAt === null) return;
  const elapsed = Math.floor((performance.now() - startedAt) / 10);
  time.textContent = seconds(Math.max(0, elapsed));
}

document.addEventListener("visibilitychange", showElapsed);

function setReady() {
  result = null;
  finishedAt = null;
  time.textContent = "0.00";
  note.textContent = "Tap Start as the athlete moves.";
  toggle.textContent = "Start";
  toggle.disabled = false;
  reset.textContent = "Reset";
  reset.disabled = true;
  save.disabled = true;
}

toggle.addEventListener("click", () => {
  const now = performance.now();
  if (startedAt !== null) {
    result = Math.max(1, Math.round((now - startedAt) / 10));
    finishedAt = new Date().toISOString();
    startedAt = null;
    clearInterval(displayInterval);
    displayInterval = null;
    delete timing.dataset.running;
    time.textContent = seconds(result);
    note.textContent = "Run stopped. Save the result or discard the time.";
    toggle.textContent = "Start";
    toggle.disabled = true;
    reset.textContent = "Discard time";
    reset.disabled = false;
    save.disabled = false;
    return;
  }
  setReady();
  startedAt = now;
  timing.dataset.running = "";
  notice.textContent = "";
  note.textContent = "Tap Stop when the athlete crosses the line.";
  toggle.textContent = "Stop";
  showElapsed();
  displayInterval = setInterval(showElapsed, 25);
});

reset.addEventListener("click", () => {
  setReady();
  notice.textContent = "";
});

athlete.addEventListener("input", () => {
  athlete.setCustomValidity("");
  updateAthleteStats();
});

filter.addEventListener("change", renderHistory);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (result === null) return;
  const name = athlete.value.trim().replace(/\s+/g, " ");
  if (!name) {
    athlete.setCustomValidity("Enter an athlete name.");
    athlete.reportValidity();
    return;
  }
  let next;
  let previousBest = Infinity;
  try {
    const existing = readRuns();
    for (const run of existing) {
      if (nameKey(run.athlete) === nameKey(name)) {
        previousBest = Math.min(previousBest, run.centiseconds);
      }
    }
    next = [{ athlete: name, centiseconds: result, date: finishedAt }, ...existing];
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    notice.textContent = "This browser couldn’t save the run. The time is still on screen.";
    return;
  }

  const savedTime = seconds(result);
  const newBest = previousBest < Infinity && result < previousBest;
  runs = next;
  athlete.value = name;
  result = null;
  finishedAt = null;
  note.textContent = "Saved. Tap Start for the next run.";
  toggle.disabled = false;
  reset.textContent = "Reset";
  save.disabled = true;
  notice.textContent = "Saved " + savedTime + " s for " + name + (newBest ? ". New personal best." : ".");
  refreshRuns();
});

function csvField(value) {
  const safe = /^[\s]*[=+\-@\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

exportButton.addEventListener("click", () => {
  const rows = visibleRuns().map((run) => [csvField(run.athlete), seconds(run.centiseconds), run.date, "Hand timed"]);
  const csv = [["Athlete", "Seconds", "Date (UTC)", "Timing method"], ...rows].map((row) => row.join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "FS-NextGen-40-Yard-Dash.csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function loadHistory() {
  try {
    runs = readRuns();
    refreshRuns();
  } catch {
    notice.textContent = "Run history is unavailable in this browser.";
  }
}
window.addEventListener("storage", (event) => {
  if (event.key === storageKey || event.key === null) loadHistory();
});
loadHistory();
