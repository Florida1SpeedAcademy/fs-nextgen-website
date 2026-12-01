import { createClient } from 'npm:@supabase/supabase-js@2';
import {normalizeRegistration,UUID,readLimitedBody} from './roster-core.mjs';
Deno.serve(async (req: Request) => {
  const origin=Deno.env.get('SITE_ORIGIN') || 'https://floridaspeedacademy.com';
  if(req.headers.get('origin')!==origin) return new Response('Forbidden',{status:403,headers:{'Cache-Control':'no-store'}});
  const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
  const reply=(value:object,status=200)=>Response.json(value,{status,headers});
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(req.method!=='POST') return reply({error:'Method not allowed'},405);
  if(!req.headers.get('content-type')?.startsWith('application/json')) return reply({error:'JSON required'},415);
  const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const projectUrl=Deno.env.get('SUPABASE_URL');
  const salt=Deno.env.get('ROSTER_RATE_LIMIT_SECRET') || serviceKey;
  if(!salt || !serviceKey || !projectUrl) return reply({error:'Service not configured'},503);
  let data:any,payload:any;
  try {data=JSON.parse(await readLimitedBody(req,16384));payload=normalizeRegistration(data);if(!UUID.test(data.submission_key || ''))throw new Error();}
  catch {return reply({error:'Check required registration fields and guardian consent'},400);}
  const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(salt),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const ipHash=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(ip)))).map(x=>x.toString(16).padStart(2,'0')).join('');
  const db=createClient(projectUrl,serviceKey,{auth:{persistSession:false}});
  const {data:reference,error}=await db.rpc('register_roster_candidate',{p_key:data.submission_key,p_payload:payload,p_ip_hash:ipHash});
  if(error) return reply({error:'Unable to save registration; try again later'},error.message.includes('rate_limit')?429:503);
  return reply({registration_id:reference});
});
