import app from './app';
import { config } from './config';
import { runMigrations } from './database/migrations';
import logger from './utils/logger';
import { startTokenRefresh } from './services/TokenRefreshService';

// 初始化数据库
runMigrations();
logger.info('Database migrations completed');

// 启动服务
const server = app.listen(config.port, () => {
  logger.info(`Server is running on http://localhost:${config.port}`);
  server.once('close', startTokenRefresh());
});
