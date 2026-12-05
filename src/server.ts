import http from 'http';
import app from './app';
import { connectDB, disconnectDB, env, redisClient } from './config';
import { initializeSockets } from './sockets';

async function bootstrap(): Promise<void> {
  await connectDB();
  redisClient.connect();

  const server = http.createServer(app);
  initializeSockets(server);

  server.listen(env.PORT, () => {
    console.log(`🚀 Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await redisClient.disconnect();
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});
