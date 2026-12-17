import Router from 'koa-router';
import { AccountController } from '../controllers/AccountController';
import { TokenRefreshModel } from '../models/TokenRefresh';
import { fail, success } from '../utils/response';

export const accountRoutes = new Router();
const ctrl = new AccountController();
const tokenRefresh = new TokenRefreshModel();

accountRoutes.get('/token-refresh/settings', ctx => success(ctx, tokenRefresh.getSettings()));
accountRoutes.put('/token-refresh/settings', ctx => {
  const { enabled, intervalMinutes } = (ctx.request.body ?? {}) as Record<string, unknown>;
  if (typeof enabled !== 'boolean' || typeof intervalMinutes !== 'number' ||
      !Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 10080) {
    return fail(ctx, '刷新间隔须为 1 至 10080 分钟', 400);
  }
  success(ctx, tokenRefresh.saveSettings(enabled, intervalMinutes));
});
accountRoutes.get('/token-refresh/log', ctx => {
  const start = Number(ctx.query.start);
  const end = Number(ctx.query.end);
  const page = Number(ctx.query.page ?? 1);
  if (![start, end, page].every(Number.isSafeInteger) || end <= start ||
      end - start > 26 * 60 * 60 * 1000 || page < 1 || page > 100_000) {
    return fail(ctx, '无效的日志日期或页码', 400);
  }
  success(ctx, tokenRefresh.listLog(start, end, page));
});

accountRoutes.get('/', ctrl.list);
accountRoutes.post('/', ctrl.create);
accountRoutes.put('/:id', ctrl.update);
accountRoutes.delete('/:id', ctrl.delete);
accountRoutes.post('/batch-delete', ctrl.batchDelete);
accountRoutes.post('/import', ctrl.import);
accountRoutes.post('/import-preview', ctrl.importPreview);
accountRoutes.post('/import-confirm', ctrl.importConfirm);
accountRoutes.post('/export', ctrl.export);
accountRoutes.post('/:id/tags', ctrl.setTags);
