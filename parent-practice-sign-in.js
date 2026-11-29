(() => {
  'use strict';

  const form = document.getElementById('parent-practice-form');
  const status = document.getElementById('attendance-message');
  const date = document.getElementById('parent-practice-date');
  const button = form.querySelector('button');
  const {supabaseUrl} = window.FSA_ROSTER_CONFIG || {};
  const dateFormat = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
  const showDate = () => { date.textContent = dateFormat.format(new Date()); };
  showDate();
  if (!supabaseUrl) {
    status.textContent = 'Practice sign-in could not load. Refresh to try again.';
    return;
  }
  button.disabled = false;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    showDate();
    const fields = new FormData(form);
    const athlete = String(fields.get('athlete')).trim().replace(/\s+/g, ' ');
    if (athlete.length < 2) {
      status.textContent = 'Enter the athlete’s full name.';
      form.elements.athlete.focus();
      return;
    }

    button.disabled = true;
    status.textContent = 'Checking in…';
    try {
      const response = await fetch(supabaseUrl + '/functions/v1/practice-check-in', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({athlete, group:fields.get('group')}),
      });
      const result = await response.json();
      if (response.ok) form.reset();
      status.textContent = result.message || 'Could not save the check-in. Please try again.';
    } catch {
      status.textContent = 'Could not reach practice sign-in. Please try again.';
    } finally {
      button.disabled = false;
    }
  });
})();
