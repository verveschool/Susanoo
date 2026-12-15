// Production keeps its existing publishable-key integration. Preview/development
// must be explicitly configured to a different test project; never fall back.
export const productionOrigin = 'https://iwayboxgzxhpjsdnfaek.supabase.co';
const productionPublishableKey = 'sb_publishable_r-h_uRIPoy0cho2XDcoHfA_7oMFNgap';

export function backendConfig(env = process.env) {
  // Only this preview branch may use Vercel's existing Susanoo integration.
  // Keep explicit workspace settings authoritative, including partial ones.
  if (env.VERCEL_ENV === 'preview' &&
      env.VERCEL_GIT_COMMIT_REF === 'feat/scout-member-portfolio' &&
      env.WORKSPACE_DATA_MODE == null && env.WORKSPACE_SUPABASE_URL == null &&
      env.WORKSPACE_SUPABASE_PUBLISHABLE_KEY == null &&
      env.SUPABASE_URL?.replace(/\/$/, '') === 'https://zblpnjxorsfdzowbuboy.supabase.co' &&
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')) {
    env = { ...env, WORKSPACE_DATA_MODE: 'synthetic',
      WORKSPACE_SUPABASE_URL: env.SUPABASE_URL,
      WORKSPACE_SUPABASE_PUBLISHABLE_KEY: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
  }
  const vercelProduction = env.VERCEL_ENV === 'production';
  const suppliedUrl = env.WORKSPACE_SUPABASE_URL?.trim();
  const suppliedKey = env.WORKSPACE_SUPABASE_PUBLISHABLE_KEY?.trim();
  const synthetic = env.WORKSPACE_DATA_MODE === 'synthetic';
  const explicitProduction = env.WORKSPACE_DATA_MODE === 'production' &&
    env.NODE_ENV === 'production' && !env.VERCEL_ENV;
  if (vercelProduction && synthetic) return null;
  if (!vercelProduction && !explicitProduction && !synthetic) return null;
  if (Boolean(suppliedUrl) !== Boolean(suppliedKey)) return null;
  if (!suppliedUrl && !vercelProduction) return null;
  let url;
  try { url = new URL(suppliedUrl || productionOrigin); } catch { return null; }
  const loopback = url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(synthetic && loopback))) return null;
  const key=suppliedKey || productionPublishableKey;
  if(!loopback && !key.startsWith('sb_publishable_')){
    // Accept a legacy public anon JWT, never a secret/service-role key.
    try {
      if(JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role !== 'anon')return null;
    } catch { return null; }
  }
  // Refuse the known live project in a pilot, including when a trailing slash is supplied.
  if (synthetic && (url.hostname === new URL(productionOrigin).hostname || env.VERCEL_ENV === 'production')) return null;
  return { endpoint:url.origin, publishableKey:key,
    mode: synthetic ? 'synthetic' : 'production' };
}
