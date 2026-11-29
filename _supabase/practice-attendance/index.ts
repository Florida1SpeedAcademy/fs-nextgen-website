import { createClient } from 'npm:@supabase/supabase-js@2.84.0';

const allowed = new Set(['https://floridaspeedacademy.com', 'https://www.floridaspeedacademy.com']);
const groups = new Set(['Development', 'Sprints', 'Distance', 'Field Events', 'Conditioning', 'Not sure']);
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const api = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, {auth:{persistSession:false}});
const encoder = new TextEncoder();
const signingKey = crypto.subtle.importKey('raw', encoder.encode(serviceKey),
  {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
const maxBytes = 1024;

Deno.serve(async request => {
  const origin = request.headers.get('origin') ?? '';
  if (!allowed.has(origin)) return new Response(null, {status:403});
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  const reply = (status: number, message: string) => Response.json({message}, {status, headers});
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (request.method !== 'POST') return reply(405, 'Use the practice sign-in form.');
  if (!request.body) return reply(400, 'Enter the athlete’s name and practice group.');

  let fields;
  try {
    const reader = request.body.getReader();
    const decoder = new TextDecoder('utf-8', {fatal:true});
    let bytes = 0;
    let body = '';
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return reply(413, 'The sign-in is too large.');
      }
      body += decoder.decode(value, {stream:true});
    }
    fields = JSON.parse(body + decoder.decode());
  } catch {
    return reply(400, 'The sign-in could not be read.');
  }
  const name = typeof fields?.athlete === 'string' ? fields.athlete.trim().replace(/\s+/g, ' ') : '';
  const group = fields?.group;
  if (name.length < 2 || name.length > 80 || !/\p{L}/u.test(name) ||
      /\p{Cc}/u.test(name) || !groups.has(group)) {
    return reply(400, 'Enter the athlete’s name and choose a practice group.');
  }

  try {
    const ip = request.headers.get('cf-connecting-ip');
    let source = null;
    if (ip && /^[0-9a-f:.]{1,45}$/i.test(ip)) {
      const digest = await crypto.subtle.sign('HMAC', await signingKey, encoder.encode('practice:' + ip));
      source = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    }
    const {data, error} = await api.rpc('parent_practice_check_in', {
      p_athlete:name, p_group:group, p_source_hash:source,
    });
    if (error) return reply(503, 'Could not save the check-in. Please try again.');
    if (data === false) return reply(429, 'Too many check-ins from this connection. Please try again in a few minutes.');
    return reply(200, 'Your athlete is checked in for today.');
  } catch {
    return reply(503, 'Could not save the check-in. Please try again.');
  }
});
