(() => {
  'use strict';

  const get = id => document.getElementById(id);
  const login = get('attendance-login');
  const sheet = get('attendance-sheet');
  const date = get('practice-date');
  const add = get('attendance-add');
  const rows = get('attendance-rows');
  const records = get('attendance-records');
  const count = get('attendance-count');
  const status = message => { get('attendance-message').textContent = message; };
  const timeZone = 'America/New_York';
  const dateFormat = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const timeFormat = new Intl.DateTimeFormat('en-US', {
    timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
  const config = window.FSA_ROSTER_CONFIG;
  let request = 0;
  let authVersion = 0;

  function today() {
    const parts = Object.fromEntries(dateFormat.formatToParts().map(({type, value}) => [type, value]));
    return [parts.year, parts.month, parts.day].join('-');
  }

  function clearList(message = '') {
    rows.replaceChildren();
    records.hidden = true;
    count.textContent = message;
  }

  function start() {
    const api = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
    const attendance = () => api.from('practice_attendance');

    function renderRow(record) {
      const row = document.createElement('tr');
      for (const value of [record.athlete_name, record.practice_group, timeFormat.format(new Date(record.checked_in_at))]) {
        row.insertCell().textContent = value;
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove check-in for ' + record.athlete_name);
      row.insertCell().append(remove);
      remove.addEventListener('click', async () => {
        if (!window.confirm('Remove this check-in for ' + record.athlete_name + '?')) return;
        const session = authVersion;
        remove.disabled = true;
        try {
          const {data, error} = await attendance().delete().eq('id', record.id).select('id').maybeSingle();
          if (session !== authVersion) return;
          if (error) throw error;
          status(data ? 'Check-in removed.' : 'This check-in is no longer available.');
          await load();
        } catch {
          if (session === authVersion) status('Could not remove the check-in. Try again.');
        } finally {
          remove.disabled = false;
        }
      });
      return row;
    }

    async function load() {
      const current = ++request;
      if (sheet.hidden) return;
      if (!date.value) {
        clearList('Choose a practice date.');
        return;
      }
      clearList('Loading attendance…');
      try {
        const {data, error} = await attendance()
          .select('id,athlete_name,practice_group,checked_in_at')
          .eq('practice_date', date.value)
          .order('checked_in_at')
          .order('id');
        if (current !== request) return;
        if (error) throw error;
        if (!data.length) {
          clearList('No athletes checked in for this date.');
          return;
        }
        rows.append(...data.map(renderRow));
        records.hidden = false;
        count.textContent = data.length + (data.length === 1 ? ' athlete checked in' : ' athletes checked in');
      } catch {
        if (current === request) clearList('Could not load attendance. Select Refresh to try again.');
      }
    }

    function showLogin() {
      ++authVersion;
      ++request;
      sheet.hidden = true;
      add.reset();
      clearList();
      login.hidden = false;
    }

    async function showStaff() {
      const session = authVersion;
      const {data, error} = await api.rpc('drill_video_coach_authorized');
      if (session !== authVersion) return;
      if (error) {
        showLogin();
        status('Could not check coach access. Try signing in again.');
        return;
      }
      if (data !== true) {
        showLogin();
        status('This account does not have coach access.');
        return;
      }
      login.hidden = true;
      sheet.hidden = false;
      date.value = today();
      status('');
      await load();
    }

    login.addEventListener('submit', async event => {
      event.preventDefault();
      const credentials = new FormData(login);
      const button = login.querySelector('button');
      button.disabled = true;
      try {
        const {error} = await api.auth.signInWithPassword({
          email: String(credentials.get('email')).trim(),
          password: String(credentials.get('password')),
        });
        if (error) {
          status('Could not sign in. Check your email and password.');
          return;
        }
        login.reset();
        await showStaff();
      } catch {
        status('Could not reach staff sign-in. Try again.');
      } finally {
        button.disabled = false;
      }
    });

    add.addEventListener('submit', async event => {
      event.preventDefault();
      if (sheet.hidden || !date.reportValidity()) return;
      const session = authVersion;
      const practiceDate = date.value;
      const athlete = add.elements.athlete;
      const name = athlete.value.trim().replace(/\s+/g, ' ');
      if (name.length < 2) {
        status('Enter the athlete’s full name.');
        athlete.focus();
        return;
      }
      const button = add.querySelector('button');
      button.disabled = true;
      athlete.readOnly = true;
      try {
        const {error} = await attendance().insert({
          practice_date: practiceDate,
          athlete_name: name,
          practice_group: add.elements.group.value,
        });
        if (session !== authVersion) return;
        if (error?.code === '23505') {
          status(name + ' is already checked in for ' + practiceDate + '.');
          if (date.value === practiceDate) await load();
          return;
        }
        if (error) throw error;
        athlete.value = '';
        status('Checked in ' + name + ' for ' + practiceDate + '.');
        if (date.value === practiceDate) await load();
      } catch {
        if (session === authVersion) status('Could not save the check-in. Try again.');
      } finally {
        athlete.readOnly = false;
        button.disabled = false;
        if (session === authVersion && document.activeElement === document.body) athlete.focus();
      }
    });

    date.addEventListener('change', () => { status(''); load(); });
    get('attendance-refresh').addEventListener('click', load);
    get('attendance-today').addEventListener('click', () => {
      date.value = today();
      status('');
      load();
    });
    get('attendance-sign-out').addEventListener('click', async () => {
      const {error} = await api.auth.signOut();
      status(error ? 'Could not sign out. Try again.' : 'Signed out.');
    });
    api.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') showLogin();
    });

    api.auth.getSession().then(({data, error}) => {
      if (error) throw error;
      if (data?.session) return showStaff();
      showLogin();
      status('');
    }).catch(() => {
      showLogin();
      status('Could not check your session. Try signing in again.');
    });
  }

  const library = document.createElement('script');
  library.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.84.0/dist/umd/supabase.min.js';
  library.onload = start;
  library.onerror = () => status('Coach sign-in could not load. Refresh to try again.');
  document.head.append(library);
})();
