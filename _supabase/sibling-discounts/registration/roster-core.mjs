export const TRACK_PROGRAM = 'Track & Field — $225 registration';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function normalizeRegistration(input) {
  if (!input || typeof input !== 'object' || input.consent !== true) throw new Error('Guardian consent is required');
  const out = {};
  for (const [key, max] of Object.entries({first_name:80,last_name:80,guardian_name:100,email:150,phone:40})) {
    const value = typeof input[key] === 'string' ? input[key].trim() : '';
    if (!value || value.length > max || /[\r\n\x00-\x1f]/.test(value)) throw new Error('Invalid '+key);
    out[key] = value;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) throw new Error('Invalid email');
  if (input.program !== TRACK_PROGRAM) throw new Error('This endpoint supports Track & Field only');
  out.email = out.email.toLowerCase();
  out.program = TRACK_PROGRAM; out.season = '2027'; out.consent = true;
  out.sibling_discount_requested = input.sibling_discount_requested === true;
  return out;
}
export async function readLimitedBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  let size=0; const chunks=[];
  while(true) {
    const {done,value}=await reader.read(); if(done) break;
    size+=value.length;
    if(size>limit) {await reader.cancel();throw new Error('Request too large');}
    chunks.push(value);
  }
  const combined = new Uint8Array(size); let offset=0;
  for(const chunk of chunks) {combined.set(chunk,offset);offset+=chunk.length;}
  return new TextDecoder('utf-8',{fatal:true}).decode(combined);
}
