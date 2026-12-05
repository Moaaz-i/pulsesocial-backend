import Redis from 'ioredis';
import { env } from './env';

class RedisClient {
  private client: Redis | null = null;
  private isReady = false;

  public connect(): Redis | null {
    if (!env.REDIS_ENABLED) {
      return null;
    }

    if (this.client) {
      return this.client;
    }

    this.client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
    });

    this.client.on('ready', () => {
      this.isReady = true;
      console.log('✅ Redis connected');
    });

    this.client.on('error', (err) => {
      this.isReady = false;
      console.warn('⚠️ Redis error (falling back to MongoDB):', err.message);
    });

    this.client.connect().catch(() => {
      this.isReady = false;
    });

    return this.client;
  }

  public getClient(): Redis | null {
    return this.isReady ? this.client : null;
  }

  public async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
      this.isReady = false;
    }
  }
}

export const redisClient = new RedisClient();
