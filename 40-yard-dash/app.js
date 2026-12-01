"use strict";

const storageKey = "fs-nextgen-dash-runs-v1";
const byId = (id) => document.getElementById(id);
const notice = byId("session-notice");
const filter = byId("filter");
const exportButton = byId("export");
const nameKey = (name) => name.trim().toLocaleLowerCase();
const seconds = (centiseconds) => (centiseconds / 100).toFixed(2);
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", year: "numeric"
});

let runs = [];

function readRuns() {
  const value = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  if (!Array.isArray(value)) throw new Error("Invalid run history");
  return value;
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
  timers.forEach(updateAthleteStats);
  renderHistory();
}

filter.addEventListener("change", renderHistory);

const rosterKey = "fs-nextgen-dash-athletes-v1";
const container = byId("timers");
const template = byId("timer-template");
const startAll = byId("start-all");
const saveAll = byId("save-all");
const timers = [];
let displayInterval = null;

function cleanName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function rememberAthletes() {
  try {
    localStorage.setItem(rosterKey, JSON.stringify(timers.map((timer) => cleanName(timer.athlete.value))));
  } catch {
    // The timers remain usable for the session when browser storage is unavailable.
  }
}

function updateAthleteStats(timer) {
  const name = nameKey(cleanName(timer.athlete.value));
  let attempts = 0;
  let best = Infinity;
  for (const run of runs) {
    if (nameKey(run.athlete) !== name) continue;
    attempts += 1;
    best = Math.min(best, run.centiseconds);
  }
  timer.best.textContent = attempts ? seconds(best) + " s" : "—";
  timer.attempts.textContent = String(attempts);
}

function updateSessionControls() {
  const multiple = timers.length > 1;
  const ready = timers.filter((timer) => timer.startedAt === null && timer.result === null);
  startAll.hidden = !multiple;
  startAll.disabled = ready.length < 2;
  startAll.textContent = ready.length === timers.length ? "Start all timers" : "Start ready timers";
  saveAll.hidden = !multiple;
  saveAll.disabled = !timers.some((timer) => timer.result !== null);
  timers.forEach((timer, index) => {
    timer.title.textContent = "Timer " + (index + 1);
    timer.remove.hidden = !multiple;
    timer.remove.disabled = timer.startedAt !== null || timer.result !== null;
  });
}

function showElapsed() {
  const now = performance.now();
  for (const timer of timers) {
    if (timer.startedAt === null) continue;
    timer.time.textContent = seconds(Math.max(0, Math.floor((now - timer.startedAt) / 10)));
  }
}

function updateClock() {
  if (timers.some((timer) => timer.startedAt !== null)) {
    if (displayInterval === null) displayInterval = setInterval(showElapsed, 25);
    showElapsed();
  } else if (displayInterval !== null) {
    clearInterval(displayInterval);
    displayInterval = null;
  }
}

function setTimerState(timer, state) {
  timer.card.dataset.state = state;
  const running = state === "running";
  const finished = state === "finished";
  timer.athlete.readOnly = running;
  timer.toggle.hidden = finished;
  timer.toggle.textContent = running ? "Stop" : "Start";
  timer.reset.hidden = !finished;
  timer.save.hidden = !finished;
  const message = { ready: "Ready", running: "Running", finished: "Finished", saved: "Saved" };
  timer.note.textContent = message[state];
}

function startTimer(timer, now) {
  timer.startedAt = now;
  timer.result = null;
  timer.finishedAt = null;
  setTimerState(timer, "running");
}

function stopTimer(timer, now) {
  timer.result = Math.max(1, Math.round((now - timer.startedAt) / 10));
  timer.finishedAt = new Date().toISOString();
  timer.startedAt = null;
  timer.time.textContent = seconds(timer.result);
  setTimerState(timer, "finished");
}

function addTimer(name = "") {
  const card = template.content.firstElementChild.cloneNode(true);
  const find = (selector) => card.querySelector(selector);
  const timer = {
    card, title: find(".lane-title"), athlete: find(".athlete"), best: find(".best"),
    attempts: find(".attempts"), time: find(".time"), note: find(".clock-note"),
    toggle: find(".toggle"), reset: find(".reset"), save: find(".save-result"),
    remove: find(".remove-timer"), startedAt: null, finishedAt: null, result: null
  };
  timer.athlete.value = name;
  timer.athlete.addEventListener("input", () => {
    timer.athlete.setCustomValidity("");
    updateAthleteStats(timer);
    rememberAthletes();
  });
  timer.toggle.addEventListener("click", () => {
    const now = performance.now();
    if (timer.startedAt === null) {
      notice.textContent = "";
      startTimer(timer, now);
    } else {
      stopTimer(timer, now);
    }
    updateClock();
    updateSessionControls();
  });
  timer.reset.addEventListener("click", () => {
    timer.result = null;
    timer.finishedAt = null;
    timer.time.textContent = "0.00";
    setTimerState(timer, "ready");
    updateSessionControls();
    timer.toggle.focus();
  });
  timer.save.addEventListener("click", () => saveTimers([timer]));
  timer.remove.addEventListener("click", () => {
    timers.splice(timers.indexOf(timer), 1);
    card.remove();
    rememberAthletes();
    updateSessionControls();
    byId("add-timer").focus();
  });
  timers.push(timer);
  container.append(card);
  updateAthleteStats(timer);
  updateSessionControls();
  return timer;
}

function validateNames(group) {
  for (const timer of group) {
    if (cleanName(timer.athlete.value)) continue;
    timer.athlete.setCustomValidity("Enter an athlete name for this timer.");
    timer.athlete.reportValidity();
    return false;
  }
  return true;
}

function saveTimers(group) {
  if (!group.length || !validateNames(group)) return;
  const finished = group.map((timer) => ({
    athlete: cleanName(timer.athlete.value), centiseconds: timer.result, date: timer.finishedAt
  }));
  let existing;
  try {
    existing = readRuns();
    const next = [...finished, ...existing].sort((a, b) => b.date.localeCompare(a.date));
    localStorage.setItem(storageKey, JSON.stringify(next));
    runs = next;
  } catch {
    notice.textContent = "This browser couldn’t save the runs. The times are still on screen.";
    return;
  }
  for (const timer of group) {
    timer.result = null;
    timer.finishedAt = null;
    setTimerState(timer, "saved");
  }
  const [run] = finished;
  if (finished.length === 1) {
    const previous = existing.filter((entry) => nameKey(entry.athlete) === nameKey(run.athlete));
    const personalBest = previous.length > 0 && previous.every((entry) => entry.centiseconds > run.centiseconds);
    notice.textContent = "Saved " + seconds(run.centiseconds) + " s for " + run.athlete +
      (personalBest ? ". New personal best." : ".");
  } else {
    notice.textContent = "Saved " + finished.length + " runs.";
  }
  rememberAthletes();
  updateSessionControls();
  refreshRuns();
}

byId("add-timer").addEventListener("click", () => {
  const timer = addTimer();
  rememberAthletes();
  timer.athlete.focus();
});

startAll.addEventListener("click", () => {
  const ready = timers.filter((timer) => timer.startedAt === null && timer.result === null);
  if (ready.length < 2 || !validateNames(ready)) return;
  const now = performance.now();
  ready.forEach((timer) => startTimer(timer, now));
  notice.textContent = "";
  updateClock();
  updateSessionControls();
});

saveAll.addEventListener("click", () => saveTimers(timers.filter((timer) => timer.result !== null)));
document.addEventListener("visibilitychange", showElapsed);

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

let roster = [];
try {
  const saved = JSON.parse(localStorage.getItem(rosterKey) ?? "[]");
  if (Array.isArray(saved)) roster = saved.filter((name) => typeof name === "string");
} catch {
  // A fresh timer is available if the previous session roster cannot be restored.
}
(roster.length ? roster : [""]).forEach(addTimer);
