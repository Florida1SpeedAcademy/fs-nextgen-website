(() => {
  const get = id => document.getElementById(id);
  const status = message => { get('video-status').textContent = message; };
  const config = window.FSA_ROSTER_CONFIG;
  const token = new URLSearchParams(location.hash.slice(1)).get('invite');
  const staffMode = new URLSearchParams(location.search).has('staff') && !token;
  const maxBytes = 18 * 1024 * 1024;

  function checkPlayback(file) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      const finish = error => {
        clearTimeout(timeout);
        video.onloadeddata = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(url);
        if (error) reject(Error(error)); else resolve();
      };
      const timeout = setTimeout(() => finish('This video could not be opened. Try a shorter MP4.'), 10000);
      video.onloadeddata = () => finish(!video.videoWidth || !Number.isFinite(video.duration) ?
        'Choose a video that plays on this device.' : video.duration < 10 || video.duration > 20 ?
        'Trim the video to 10–20 seconds.' : '');
      video.onerror = () => finish('This device could not play the video. Try an MP4 recording.');
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;
      video.src = url;
    });
  }

  if (!staffMode) {
    if (!/^[a-f0-9]{64}$/.test(token ?? '')) return;
    get('video-invite-help').hidden = true;
    get('video-staff-link').hidden = true;
    const form = get('video-upload');
    form.hidden = false;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      const file = data.get('video');
      if (!file?.size || file.size > maxBytes) {
        status('Choose one video up to 18 MB.');
        return;
      }
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        status('Checking that your clip plays and is 10–20 seconds long…');
        await checkPlayback(file);
        status('Uploading your video…');
        const response = await fetch(config.supabaseUrl + '/functions/v1/drill-video', {
          method: 'POST', body: data, headers: {'x-drill-invite': token},
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.message || 'The upload could not be completed.');
        form.reset();
        form.hidden = true;
        history.replaceState(null, '', location.pathname);
        status(result.message);
      } catch (error) {
        status(error.message === 'Failed to fetch' ? 'The connection dropped. Try again.' : error.message);
      } finally {
        button.disabled = false;
      }
    });
    return;
  }

  get('video-parent').hidden = true;
  get('video-staff').hidden = false;
  const library = document.createElement('script');
  library.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.84.0/dist/umd/supabase.min.js';
  library.onload = startStaff;
  library.onerror = () => status('Coach sign-in could not load. Refresh to try again.');
  document.head.append(library);

  function startStaff() {
    const api = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
    const bucket = api.storage.from('rain-day-drill-videos');
    const form = get('video-login');
    const inbox = get('video-inbox');
    const list = get('video-submissions');
    const previews = new Set();
    let loadNumber = 0;

    function clearInbox() {
      ++loadNumber;
      list.replaceChildren();
      previews.forEach(url => URL.revokeObjectURL(url));
      previews.clear();
    }

    function button(label, action) {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'btn btn-outline';
      control.textContent = label;
      control.addEventListener('click', async () => {
        control.disabled = true;
        try { await action(); }
        catch { status('That action could not be completed. Try again.'); }
        finally { control.disabled = false; }
      });
      return control;
    }

    function createEntry(row) {
      const card = document.createElement('article');
      card.className = 'video-entry';
      const title = document.createElement('h3');
      title.textContent = row.athlete_label + ' · ' + row.drill;
      const info = document.createElement('p');
      info.textContent = new Date(row.created_at).toLocaleDateString('en-US', {timeZone:'America/New_York'}) +
        ' · ' + row.duration_seconds + ' seconds';
      const player = document.createElement('video');
      player.controls = true;
      player.playsInline = true;
      player.hidden = true;
      const watch = button('Load clip', async () => {
        const {data,error} = await bucket.download(row.object_path);
        if (error) throw error;
        if (!card.isConnected) return;
        const url = URL.createObjectURL(data);
        previews.add(url);
        player.src = url;
        player.hidden = false;
        watch.hidden = true;
      });
      const label = document.createElement('label');
      label.textContent = 'One coaching cue';
      const input = document.createElement('textarea');
      input.maxLength = 500;
      input.rows = 3;
      input.value = row.coach_cue ?? '';
      label.append(input);
      const actions = document.createElement('div');
      actions.className = 'video-actions';
      const mail = document.createElement('a');
      const setMail = cue => {
        mail.hidden = !cue;
        mail.href = 'mailto:' + encodeURIComponent(row.parent_email).replace('%40', '@') + '?subject=' +
          encodeURIComponent('FS NextGen drill feedback') + '&body=' +
          encodeURIComponent('Here’s one cue for your ' + row.drill + ' drill:\n\n' + cue);
      };
      mail.textContent = 'Draft email to parent';
      setMail(row.coach_cue);
      actions.append(button('Save cue', async () => {
        const cue = input.value.trim();
        if (!cue) { status('Enter one coaching cue first.'); return; }
        const {error} = await api.from('drill_videos').update({coach_cue:cue}).eq('id',row.id).select('id').single();
        if (error) throw error;
        setMail(cue);
        status('Coaching cue saved. You can now draft the parent email.');
      }), mail, button('Delete submission', async () => {
        if (!confirm('Permanently remove this video and its coaching note?')) return;
        const removed = await bucket.remove([row.object_path]);
        if (removed.error) throw removed.error;
        const {error} = await api.from('drill_videos').delete().eq('id',row.id).select('id').single();
        if (error) throw error;
        await loadInbox();
        status('Submission removed.');
      }));
      card.append(title,info,watch,player,label,actions);
      return card;
    }

    async function loadInbox() {
      clearInbox();
      const request = loadNumber;
      const {data,error} = await api.from('drill_videos').select('*').order('created_at',{ascending:false}).limit(50);
      if (request !== loadNumber) return;
      if (error) { status('The inbox could not be loaded.'); return; }
      if (data.length) list.append(...data.map(createEntry));
      else list.textContent = 'No drill videos have been submitted.';
    }

    async function showStaff() {
      const {data: session} = await api.auth.getSession();
      if (!session?.session) return;
      const {data,error} = await api.rpc('roster_staff_authorized');
      if (error || data !== true) {
        status('This account does not have coach inbox access.');
        return;
      }
      form.hidden = true;
      inbox.hidden = false;
      status('');
      await loadInbox();
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const credentials = new FormData(form);
      const submit = form.querySelector('button');
      submit.disabled = true;
      try {
        const {error} = await api.auth.signInWithPassword({
          email: String(credentials.get('email')).trim(), password: String(credentials.get('password')),
        });
        if (error) { status('Could not sign in. Check your email and password.'); return; }
        form.reset();
        await showStaff();
      } catch { status('Could not reach staff sign-in. Try again.'); }
      finally { submit.disabled = false; }
    });

    get('video-refresh').addEventListener('click', loadInbox);
    get('video-sign-out').addEventListener('click', async () => {
      const {error} = await api.auth.signOut();
      if (error) { status('Could not sign out. Try again.'); return; }
      status('Signed out.');
    });
    get('video-create').addEventListener('click', async event => {
      const control = event.currentTarget;
      control.disabled = true;
      try {
        const hex = bytes => [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2,'0')).join('');
        const invite = hex(crypto.getRandomValues(new Uint8Array(32)));
        const tokenHash = hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(invite)));
        const {error} = await api.from('drill_video_invites').insert({token_hash:tokenHash});
        if (error) throw error;
        const link = location.origin + location.pathname + '#invite=' + invite;
        get('video-share-url').value = link;
        get('video-share').hidden = false;
        try {
          await navigator.clipboard.writeText(link);
          status('Private parent upload link copied.');
        } catch { status('Private upload link created. Copy it below.'); }
      } catch { status('Could not create the parent upload link.'); }
      finally { control.disabled = false; }
    });
    api.auth.onAuthStateChange(event => {
      if (event !== 'SIGNED_OUT') return;
      clearInbox();
      inbox.hidden = true;
      form.hidden = false;
      get('video-share').hidden = true;
      get('video-share-url').value = '';
    });
    showStaff().catch(() => status('Could not check coach access. Refresh to try again.'));
  }
})();
