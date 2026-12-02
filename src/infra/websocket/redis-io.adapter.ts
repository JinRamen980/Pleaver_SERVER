import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';

/** WebSocket 경로 (wss://api.{도메인}/v1/ws) */
export const WS_PATH = '/v1/ws';

/**
 * Socket.IO 서버 여러 대가 Redis Pub/Sub으로 이벤트를 주고받도록 하는 어댑터.
 * WebSocket 이벤트 이름은 `도메인.동작` (예: chat.message, live.started)
 */
export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private clients: Redis[] = [];

  constructor(
    app: INestApplicationContext,
    private readonly corsOrigins: string[],
  ) {
    super(app);
  }

  async connectToRedis(redisUrl: string): Promise<void> {
    const pubClient = new Redis(redisUrl);
    const subClient = pubClient.duplicate();
    this.clients = [pubClient, subClient];
    await Promise.all(this.clients.map((client) => client.ping()));
    this.adapterConstructor = createAdapter(pubClient, subClient);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server: Server = super.createIOServer(port, {
      ...options,
      path: WS_PATH,
      cors: { origin: this.corsOrigins, credentials: true },
    } as ServerOptions);
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }

  override async close(server: Server): Promise<void> {
    await super.close(server);
    await Promise.all(this.clients.map((client) => client.quit()));
  }
}
