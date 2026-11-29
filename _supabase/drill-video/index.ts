import { createClient } from 'npm:@supabase/supabase-js@2.84.0';
import { videoInfo } from './video-format.ts';

const maxBytes = 18 * 1024 * 1024;
const origin = 'https://floridaspeedacademy.com';
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'content-type, x-drill-invite',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const drills = new Set([
  'Development','Sprints','Distance','Field Events','Shot Put','Discus',
  'Forward Jump and Stick','Backward Jump and Stick','Lateral Jump and Stick',
  'Quarter Eagles','Balance Pick Up Game','Linear Run & Stick','Skip & Crossover',
  'Carioca','Drop Skip','Mental Fatigue Drill','Challenge Distance Drill',
]);
const api = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const storage = api.storage.from('rain-day-drill-videos');
const reply = (status: number, message: string) => Response.json({message}, {status, headers});

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers});
  if (request.method !== 'POST') return reply(405, 'Use the video submission form.');
  if (request.headers.get('origin') !== origin) return reply(403, 'Open the form from Florida Speed Academy.');
  const token = request.headers.get('x-drill-invite') ?? '';
  if (!/^[a-f0-9]{64}$/.test(token)) return reply(401, 'Use the private link your coach sent you.');
  const length = Number(request.headers.get('content-length'));
  if (length > maxBytes + 16384) return reply(413, 'Choose a video under 18 MB.');

  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const hash = [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2,'0')).join('');
  const {data: invite, error: lookupError} = await api.from('drill_video_invites')
    .select('token_hash').eq('token_hash',hash).is('claimed_at',null)
    .gt('expires_at',new Date().toISOString()).maybeSingle();
  if (lookupError) return reply(503, 'The drop box is temporarily unavailable.');
  if (!invite) return reply(410, 'This link has expired or already been used. Ask your coach for a new link.');

  // Bound the body even if the request omitted Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return reply(400, 'No submission was received.');
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  let form: FormData;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes + 16384) {
        await reader.cancel();
        return reply(413, 'Choose a video under 18 MB.');
      }
      chunks.push(new Uint8Array(value));
    }
    form = await new Response(new Blob(chunks), { headers: {
      'Content-Type':request.headers.get('content-type') ?? '',
    }}).formData();
  } catch {
    return reply(400, 'The submission could not be read.');
  }
  const file = form.get('video');
  const label = String(form.get('athlete') ?? '').trim();
  const email = String(form.get('email') ?? '').trim();
  const drill = String(form.get('drill') ?? '');
  if (form.get('guardian') !== 'yes' || !label || label.length > 40 || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !drills.has(drill)) {
    return reply(400, 'Fill in the athlete label, parent email, and drill, then confirm permission.');
  }
  if (!(file instanceof File) || !file.size || file.size > maxBytes) return reply(400, 'Choose one video under 18 MB.');
  const buffer = await file.arrayBuffer();
  const info = videoInfo(buffer);
  if (!info) return reply(400, 'Choose an MP4 or MOV video that can be opened.');
  if (info.seconds < 10 || info.seconds > 20) return reply(400, 'Trim the video to 10–20 seconds.');

  const claimedAt = new Date().toISOString();
  const claimed = await api.from('drill_video_invites').update({claimed_at:claimedAt})
    .eq('token_hash',hash).is('claimed_at',null).gt('expires_at',claimedAt).select('token_hash').maybeSingle();
  if (claimed.error) return reply(503, 'The drop box is temporarily unavailable.');
  if (!claimed.data) return reply(410, 'This link has expired or already been used.');

  const id = crypto.randomUUID();
  const path = id + (info.type === 'video/quicktime' ? '.mov' : '.mp4');
  const loaded = await storage.upload(path, buffer, {contentType:info.type,upsert:false});
  if (!loaded.error) {
    const saved = await api.from('drill_videos').insert({
      id, athlete_label:label, parent_email:email, drill,
      duration_seconds:Math.round(info.seconds * 100) / 100, object_path:path,
    });
    if (!saved.error) return reply(201, 'Video received. Your coach can now review it.');
    await storage.remove([path]);
  }
  await api.from('drill_video_invites').update({claimed_at:null}).eq('token_hash',hash).eq('claimed_at',claimedAt);
  return reply(503, 'Your video could not be saved. Try your upload again.');
});
