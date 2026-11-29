(() => {
  const get = id => document.getElementById(id);
  const status = message => { get('video-status').textContent = message; };
  const config = window.FSA_ROSTER_CONFIG;
  const fragment = new URLSearchParams(location.hash.slice(1));
  const token = fragment.get('invite');
  const coachInvite = fragment.get('coach');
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

  if (coachInvite) {
    get('video-parent').hidden = true;
    get('coach-signup').hidden = false;
    const form = get('coach-activate');
    if (!/^[a-f0-9]{64}$/.test(coachInvite)) {
      form.hidden = true;
      status('This invitation is incomplete. Ask your roster administrator for a new link.');
      return;
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      const values = Object.fromEntries(new FormData(form));
      button.disabled = true;
      status('Activating your coach account…');
      try {
        const response = await fetch(config.supabaseUrl + '/functions/v1/drill-coach', {
          method:'POST', headers:{'content-type':'application/json','x-coach-invite':coachInvite},
          body:JSON.stringify(values),
        });
        const result = await response.json();
        status(result.message || 'Signup could not be completed.');
        if (!response.ok) return;
        form.reset();
        form.hidden = true;
        history.replaceState(null,'',location.pathname);
      } catch { status('Could not reach coach signup. Try again.'); }
      finally { button.disabled = false; }
    });
    return;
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
    let canManage = false;
    const hex = bytes => [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2,'0')).join('');
    async function newToken() {
      const token = hex(crypto.getRandomValues(new Uint8Array(32)));
      const hash = hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
      return {token, hash};
    }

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
      }), mail);
      if (canManage) actions.append(button('Delete submission', async () => {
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
      const {data,error} = await api.rpc('drill_video_coach_authorized');
      if (error || data !== true) {
        status('This account does not have coach inbox access.');
        return;
      }
      const approval = await api.rpc('roster_staff_authorized');
      canManage = approval.data === true;
      form.hidden = true;
      inbox.hidden = false;
      get('coach-management').hidden = !canManage;
      status('');
      await Promise.all([loadInbox(), ...(canManage ? [loadCoaches()] : [])]);
    }

    async function loadCoaches() {
      const {data,error} = await api.from('drill_video_coaches').select('email,used_at,expires_at').order('email');
      if (!canManage) return;
      const list = get('coach-list');
      list.replaceChildren();
      if (error) {
        list.textContent = 'Could not load coach access. Refresh to try again.';
        return;
      }
      for (const coach of data) {
        const entry = document.createElement('li');
        const label = document.createElement('span');
        const state = coach.used_at ? 'Active' : Date.parse(coach.expires_at) < Date.now() ? 'Invite expired' : 'Invited';
        label.textContent = coach.email + ' · ' + state + ' ';
        entry.append(label,button('Remove access',async () => {
          if (!confirm('Remove video inbox access for ' + coach.email + '?')) return;
          const removed = await api.from('drill_video_coaches').delete().eq('email',coach.email).select('email').single();
          if (removed.error) throw removed.error;
          get('coach-share').hidden = true;
          get('coach-share-url').value = '';
          await loadCoaches();
          status('Coach access removed.');
        }));
        list.append(entry);
      }
      if (!data.length) list.textContent = 'No additional coaches have been invited.';
    }

    get('coach-invite').addEventListener('submit', async event => {
      event.preventDefault();
      if (!canManage) return;
      const request = event.currentTarget;
      const control = request.querySelector('button');
      const email = String(new FormData(request).get('email')).trim().toLowerCase();
      control.disabled = true;
      get('coach-share').hidden = true;
      get('coach-share-url').value = '';
      try {
        const {token,hash} = await newToken();
        const {error} = await api.from('drill_video_coaches').insert({
          email, invite_hash:hash, expires_at:new Date(Date.now() + 7 * 86400000).toISOString(),
        });
        if (error?.code === '23505') {
          status('That coach already has access or an invitation. Remove an expired invite before creating another.');
          return;
        }
        if (error) throw error;
        if (!canManage) return;
        const link = location.origin + location.pathname + '#coach=' + token;
        request.reset();
        get('coach-share-url').value = link;
        get('coach-share').hidden = false;
        try {
          await navigator.clipboard.writeText(link);
          status('Coach signup link copied. Send it privately to ' + email + '.');
        } catch { status('Copy the coach signup link below and send it privately to ' + email + '.'); }
        await loadCoaches();
      } catch { status('Could not create the coach signup link.'); }
      finally { control.disabled = false; }
    });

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
        const {token:invite,hash:tokenHash} = await newToken();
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
      canManage = false;
      get('coach-management').hidden = true;
      get('coach-share').hidden = true;
      get('coach-share-url').value = '';
      get('coach-list').replaceChildren();
    });
    showStaff().catch(() => status('Could not check coach access. Refresh to try again.'));
  }
})();
