import type { UserIdentity } from '../types/models';
import { loadStoredGoogleClientId } from '../storage/db';

const SCOPES = [
  'openid',
  'profile',
  'email',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.appdata',
].join(' ');

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: TokenResponse) => void;
            error_callback?: (err: { type: string; message?: string }) => void;
          }) => TokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function getEffectiveGoogleClientId(): string {
  const override = loadStoredGoogleClientId();
  if (override) return override;
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
}

export async function waitForGoogleGis(timeoutMs = 8000): Promise<void> {
  const started = Date.now();
  while (!window.google?.accounts?.oauth2) {
    if (Date.now() - started > timeoutMs) {
      throw new Error(
        'Google Sign-In script failed to load. Check your internet connection or ad-blocker.',
      );
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}

export async function requestGoogleAccessToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = 'select_account',
): Promise<{ accessToken: string; expiresAt: number }> {
  if (!clientId) {
    throw new Error(
      'Missing Google OAuth Client ID. Add one in Settings or .env (VITE_GOOGLE_CLIENT_ID).',
    );
  }
  await waitForGoogleGis();

  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google OAuth client is unavailable.'));
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: (resp: TokenResponse) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description || resp.error || 'Google sign-in failed.',
            ),
          );
          return;
        }
        const expiresIn = Number(resp.expires_in ?? 3600);
        // Subtract 60s safety margin
        const expiresAt = Date.now() + Math.max(60, expiresIn - 60) * 1000;
        resolve({ accessToken: resp.access_token, expiresAt });
      },
      error_callback: (err) => {
        reject(new Error(err.message || `OAuth popup closed (${err.type}).`));
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}

export async function fetchGoogleUserInfo(
  accessToken: string,
): Promise<UserIdentity> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to load Google profile (${res.status}).`);
  }
  const data = (await res.json()) as {
    sub: string;
    email?: string;
    name?: string;
    picture?: string;
  };
  return {
    id: data.sub,
    email: data.email,
    googleName: data.name || data.email || 'User',
    pictureUrl: data.picture,
    isDemo: false,
  };
}

export function revokeGoogleToken(accessToken: string): void {
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken);
  } catch {
    // Ignore revoke failures
  }
}
