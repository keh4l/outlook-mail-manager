import db from '../database';

export type RefreshOutcome = 'rotated' | 'refreshed' | 'failed' | 'superseded';

export const nextRefreshAt = `
  CASE WHEN s.enabled = 1 AND a.status <> 'inactive'
    THEN COALESCE(a.last_auto_token_attempt_at, 0) + s.interval_minutes * 60000
  END
`;

export class TokenRefreshModel {
  getSettings() {
    const row = db.prepare('SELECT enabled, interval_minutes FROM token_refresh_settings WHERE id = 1')
      .get() as { enabled: number; interval_minutes: number };
    return { enabled: row.enabled === 1, intervalMinutes: row.interval_minutes };
  }

  saveSettings(enabled: boolean, intervalMinutes: number) {
    db.prepare('UPDATE token_refresh_settings SET enabled = ?, interval_minutes = ? WHERE id = 1')
      .run(Number(enabled), intervalMinutes);
    return this.getSettings();
  }

  dueAccounts(now: number) {
    return db.prepare(`
      SELECT a.id FROM accounts a CROSS JOIN token_refresh_settings s
      WHERE (${nextRefreshAt}) <= ? ORDER BY a.last_auto_token_attempt_at, a.id
    `).all(now) as { id: number }[];
  }

  claim(accountId: number, now: number) {
    return db.prepare(`
      UPDATE accounts SET last_auto_token_attempt_at = ?
      WHERE id IN (
        SELECT a.id FROM accounts a CROSS JOIN token_refresh_settings s
        WHERE a.id = ? AND (${nextRefreshAt}) <= ?
      )
    `).run(now, accountId, now).changes === 1;
  }

  log(accountId: number, attemptedAt: number, outcome: RefreshOutcome) {
    db.prepare(`
      INSERT INTO token_refresh_log (account_id, attempted_at, finished_at, outcome)
      SELECT id, ?, ?, ? FROM accounts WHERE id = ?
    `).run(attemptedAt, Date.now(), outcome, accountId);
  }

  listLog(start: number, end: number, page: number) {
    const pageSize = 50;
    const total = db.prepare(`
      SELECT COUNT(*) AS count FROM token_refresh_log WHERE finished_at >= ? AND finished_at < ?
    `).get(start, end) as { count: number };
    const entries = db.prepare(`
      SELECT l.id, a.email, l.finished_at, l.outcome
      FROM token_refresh_log l JOIN accounts a ON a.id = l.account_id
      WHERE l.finished_at >= ? AND l.finished_at < ?
      ORDER BY l.finished_at DESC, l.id DESC LIMIT ? OFFSET ?
    `).all(start, end, pageSize, (page - 1) * pageSize);
    return { entries, total: total.count, pageSize };
  }
}
