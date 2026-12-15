import { HttpError } from '../core/errors.ts'

export interface Provider {
  id: string
  clientId: string
  clientSecret: string
  authorizeUrl: string
  tokenUrl: string
  userUrl: string
  scope: string
}

export interface Identity {
  subject: string
  name: string
}

export const github = (clientId: string, clientSecret: string): Provider => ({
  id: 'github',
  clientId,
  clientSecret,
  authorizeUrl: 'https://github.com/login/oauth/authorize',
  tokenUrl: 'https://github.com/login/oauth/access_token',
  userUrl: 'https://api.github.com/user',
  scope: 'read:user',
})

export const google = (clientId: string, clientSecret: string): Provider => ({
  id: 'google',
  clientId,
  clientSecret,
  authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  userUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
  scope: 'openid profile',
})

export function authorizeUrl(provider: Provider, redirectUri: string, state: string): string {
  const query = new URLSearchParams({ client_id: provider.clientId, redirect_uri: redirectUri, response_type: 'code', scope: provider.scope, state })
  return `${provider.authorizeUrl}?${query}`
}

export async function identify(provider: Provider, code: string, redirectUri: string): Promise<Identity> {
  const failed = new HttpError(502, `Sign-in with ${provider.id} did not complete. Try again.`)
  const exchange = await fetch(provider.tokenUrl, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: provider.clientId,
      client_secret: provider.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  }).catch(() => null)
  const token = ((await exchange?.json().catch(() => null)) as { access_token?: unknown } | null)?.access_token
  if (!exchange?.ok || typeof token !== 'string') throw failed
  const lookup = await fetch(provider.userUrl, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'User-Agent': 'atelier' },
  }).catch(() => null)
  const profile = (await lookup?.json().catch(() => null)) as { sub?: string; id?: number | string; name?: string | null; login?: string } | null
  const subject = String(profile?.sub ?? profile?.id ?? '')
  if (!lookup?.ok || !subject) throw failed
  return { subject, name: profile?.name || profile?.login || 'You' }
}
