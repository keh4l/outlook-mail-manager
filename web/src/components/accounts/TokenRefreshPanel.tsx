import { useEffect, useState } from 'react';
import { tokenRefreshApi } from '../../lib/api';
import type { TokenRefreshLogEntry, TokenRefreshSettings } from '../../types';

const outcomeLabels: Record<TokenRefreshLogEntry['outcome'], string> = {
  rotated: '已保存新令牌',
  refreshed: '刷新成功，原令牌仍有效',
  failed: '刷新失败',
  superseded: '账号凭据已更新，本次结果已跳过',
};

const fieldClass = 'rounded-md border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700';

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function TokenRefreshPanel({ onSaved }: { onSaved: () => Promise<void> }) {
  const [enabled, setEnabled] = useState(false);
  const [interval, setInterval] = useState('6');
  const [unit, setUnit] = useState(60);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [logOpen, setLogOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [page, setPage] = useState(1);
  const [log, setLog] = useState<Awaited<ReturnType<typeof tokenRefreshApi.log>> | null>(null);
  const [logError, setLogError] = useState('');

  useEffect(() => {
    let active = true;
    tokenRefreshApi.settings().then(({ enabled, intervalMinutes }) => {
      if (!active) return;
      const minutesPerUnit = intervalMinutes % 60 === 0 ? 60 : 1;
      setEnabled(enabled);
      setUnit(minutesPerUnit);
      setInterval(String(intervalMinutes / minutesPerUnit));
      setLoaded(true);
    }).catch(() => {
      if (active) setMessage('无法加载刷新设置');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!logOpen || !date) return;
    const controller = new AbortController();
    const start = new Date(`${date}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    setLog(null);
    setLogError('');
    const load = () => {
      tokenRefreshApi.log(start.getTime(), end.getTime(), page, controller.signal).then(data => {
        if (!controller.signal.aborted) {
          setLog(data);
          setLogError('');
        }
      }).catch(() => {
        if (!controller.signal.aborted) setLogError('无法加载刷新日志');
      });
    };
    load();
    const timer = window.setInterval(load, 10_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [date, page, logOpen]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const settings: TokenRefreshSettings = { enabled, intervalMinutes: Number(interval) * unit };
      await tokenRefreshApi.save(settings);
      setMessage('设置已保存');
      await onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="glass-card p-4 space-y-3 text-sm" aria-label="令牌自动刷新">
      <form className="flex flex-wrap items-center gap-3" onSubmit={save}>
        <label className="inline-flex items-center gap-2 font-medium">
          <input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} disabled={!loaded || saving} />
          为已授权邮箱开启自动刷新
        </label>
        <label className="inline-flex items-center gap-2">
          间隔
          <input className={`${fieldClass} w-24`} type="number" required min={1} max={10080 / unit}
            value={interval} onChange={event => setInterval(event.target.value)} disabled={!loaded || saving} />
        </label>
        <select aria-label="刷新间隔单位" className={fieldClass} value={unit}
          onChange={event => setUnit(Number(event.target.value))} disabled={!loaded || saving}>
          <option value={60}>小时</option>
          <option value={1}>分钟</option>
        </select>
        <button type="submit" disabled={!loaded || saving} className="rounded-md bg-blue-600 px-3 py-1.5 text-white disabled:opacity-50">
          {saving ? '保存中' : '保存设置'}
        </button>
        <span role="status">{message}</span>
      </form>
      <details onToggle={event => setLogOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer font-medium">刷新日志</summary>
        <div className="mt-3 space-y-3">
          <label className="inline-flex items-center gap-2">
            日期
            <input type="date" className={fieldClass} value={date} onChange={event => {
              setDate(event.target.value);
              setPage(1);
            }} />
          </label>
          {logError && <p role="alert">{logError}</p>}
          {date && !log && !logError && <p>正在加载日志…</p>}
          {log?.entries.length === 0 && <p>当天没有刷新记录。</p>}
          {log && log.entries.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead><tr><th className="pr-4">时间</th><th className="pr-4">邮箱</th><th>结果</th></tr></thead>
                <tbody>
                  {log.entries.map(entry => (
                    <tr key={entry.id} className="border-t border-zinc-200 dark:border-zinc-800">
                      <td className="py-2 pr-4 tabular-nums">{new Date(entry.finished_at).toLocaleTimeString('zh-CN')}</td>
                      <td className="py-2 pr-4">{entry.email}</td>
                      <td className="py-2">{outcomeLabels[entry.outcome]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {log && log.total > log.pageSize && (
            <div className="flex items-center gap-3">
              <button className={fieldClass} disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
              <span>{page} / {Math.ceil(log.total / log.pageSize)}</span>
              <button className={fieldClass} disabled={page * log.pageSize >= log.total} onClick={() => setPage(page + 1)}>下一页</button>
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
