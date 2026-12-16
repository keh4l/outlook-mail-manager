import db from '../database';
import { AccountModel } from '../models/Account';
import { RefreshOutcome, TokenRefreshModel } from '../models/TokenRefresh';
import logger from '../utils/logger';
import { OAuthService } from './OAuthService';

const accounts = new AccountModel();
const refresh = new TokenRefreshModel();
const oauth = new OAuthService();

async function refreshAccount(id: number, attemptedAt: number) {
  const account = accounts.getById(id);
  if (!account) return;

  let replacement: string | undefined;
  try {
    const token = await oauth.refreshGraphToken(account.client_id, account.refresh_token)
      .catch(() => oauth.refreshImapToken(account.client_id, account.refresh_token));
    replacement = token.refresh_token;
  } catch {
    refresh.log(id, attemptedAt, 'failed');
    return;
  }

  db.transaction(() => {
    let outcome: RefreshOutcome = 'superseded';
    if (accounts.updateTokenRefreshTime(account, replacement)) {
      outcome = replacement && replacement !== account.refresh_token ? 'rotated' : 'refreshed';
    }
    refresh.log(id, attemptedAt, outcome);
  })();
}

export function startTokenRefresh() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      for (const { id } of refresh.dueAccounts(Date.now())) {
        const now = Date.now();
        if (refresh.claim(id, now)) await refreshAccount(id, now);
      }
    } catch (err) {
      logger.error('Automatic token refresh scheduler failed', { error: err });
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(tick, 5_000);
  timer.unref();
  return () => clearInterval(timer);
}
