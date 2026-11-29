(() => {
  const today = document.querySelector('.rain-today');
  const workoutLabels = new Map([
    ['development', 'Development'], ['sprints', 'Sprints'], ['distance', 'Distance'],
    ['field-events', 'Field Events'], ['shot-put', 'Shot Put'], ['discus', 'Discus'],
  ]);

  async function showPlan() {
    const response = await fetch('rain-day-plan.json', { cache: 'no-cache' });
    if (!response.ok) return;
    const plan = await response.json();
    const timeZone = 'America/New_York';
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now);
    const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    if (plan.date !== `${date.year}-${date.month}-${date.day}` ||
        typeof plan.message !== 'string' || !plan.message.trim()) return;

    const dateLabel = today.querySelector('.rain-plan-date');
    dateLabel.textContent = new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'full' }).format(now);
    dateLabel.hidden = false;
    today.querySelector('.rain-plan-message').textContent = plan.message.trim();

    const links = today.querySelector('.rain-plan-links');
    const selected = Array.isArray(plan.workouts) ? new Set(plan.workouts) : [];
    for (const workout of selected) {
      if (!workoutLabels.has(workout)) continue;
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '#' + workout;
      link.textContent = workoutLabels.get(workout);
      item.append(link);
      links.append(item);
    }
    links.hidden = !links.children.length;
  }
  showPlan().catch(() => { /* The team messages notice remains visible. */ });

  const timer = document.querySelector('.rain-timer');
  const clock = timer.querySelector('.rain-timer-clock');
  const phase = timer.querySelector('.rain-timer-phase');
  const start = timer.querySelector('[data-timer-start]');
  const reset = timer.querySelector('[data-timer-reset]');
  const minute = 60000;
  const rounds = 4;
  const total = minute * rounds * 2;
  let elapsed = 0;
  let startedAt = null;
  let interval;

  function halt() {
    clearInterval(interval);
    startedAt = null;
  }

  function render() {
    if (startedAt !== null) elapsed = Math.min(performance.now() - startedAt, total);
    const complete = elapsed >= total;
    if (complete) halt();

    const block = Math.floor(elapsed / minute);
    const seconds = complete ? 0 : Math.ceil((minute - elapsed % minute) / 1000);
    const activity = block % 2 ? 'Easy' : 'Brisk';
    const state = startedAt !== null ? activity : elapsed > 0 ? 'Paused · ' + activity : 'Ready';
    const label = complete ? 'Complete · 4 rounds' : `${state} · Round ${Math.floor(block / 2) + 1} of ${rounds}`;
    clock.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    if (phase.textContent !== label) phase.textContent = label;
    start.textContent = startedAt !== null ? 'Pause' : complete ? 'Restart' : elapsed > 0 ? 'Resume' : 'Start';
  }

  start.addEventListener('click', () => {
    if (startedAt !== null) {
      render();
      halt();
    } else {
      if (elapsed === total) elapsed = 0;
      startedAt = performance.now() - elapsed;
      interval = setInterval(render, 200);
    }
    render();
  });
  reset.addEventListener('click', () => {
    halt();
    elapsed = 0;
    render();
  });
  timer.hidden = false;
})();
