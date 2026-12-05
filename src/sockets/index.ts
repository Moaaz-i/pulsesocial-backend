import type { Server as HttpServer } from 'http';
import { Server as SocketServer, type Socket } from 'socket.io';
import { env } from '../config';
import { tokenService } from '../services';

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

let io: SocketServer | null = null;

export function initializeSockets(httpServer: HttpServer): SocketServer {
  io = new SocketServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const payload = tokenService.verifyAccessToken(token);
      const isActive = await tokenService.isSessionActive(payload.sessionId);
      if (!isActive) {
        return next(new Error('Session revoked'));
      }

      socket.userId = payload.userId;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }

    socket.on('chat:join', (conversationId: string) => {
      if (typeof conversationId === 'string' && conversationId) {
        socket.join(`chat:${conversationId}`);
      }
    });

    socket.on('chat:leave', (conversationId: string) => {
      if (typeof conversationId === 'string' && conversationId) {
        socket.leave(`chat:${conversationId}`);
      }
    });

    socket.on('chat:typing', (payload: { conversationId?: string }) => {
      if (payload?.conversationId && socket.userId) {
        socket.to(`chat:${payload.conversationId}`).emit('chat:typing', {
          conversationId: payload.conversationId,
          userId: socket.userId,
        });
      }
    });

    socket.on('chat:stop_typing', (payload: { conversationId?: string }) => {
      if (payload?.conversationId && socket.userId) {
        socket.to(`chat:${payload.conversationId}`).emit('chat:stop_typing', {
          conversationId: payload.conversationId,
          userId: socket.userId,
        });
      }
    });

    // WebRTC Call Signaling
    socket.on(
      'call:offer',
      (payload: { targetUserId?: string; offer?: unknown; callType?: 'audio' | 'video' }) => {
        if (payload?.targetUserId && socket.userId) {
          io?.to(`user:${payload.targetUserId}`).emit('call:offer', {
            fromUserId: socket.userId,
            offer: payload.offer,
            callType: payload.callType ?? 'video',
          });
        }
      }
    );

    socket.on('call:answer', (payload: { targetUserId?: string; answer?: unknown }) => {
      if (payload?.targetUserId && socket.userId) {
        io?.to(`user:${payload.targetUserId}`).emit('call:answer', {
          fromUserId: socket.userId,
          answer: payload.answer,
        });
      }
    });

    socket.on(
      'call:ice_candidate',
      (payload: { targetUserId?: string; candidate?: unknown }) => {
        if (payload?.targetUserId && socket.userId) {
          io?.to(`user:${payload.targetUserId}`).emit('call:ice_candidate', {
            fromUserId: socket.userId,
            candidate: payload.candidate,
          });
        }
      }
    );

    socket.on('call:end', (payload: { targetUserId?: string }) => {
      if (payload?.targetUserId && socket.userId) {
        io?.to(`user:${payload.targetUserId}`).emit('call:end', {
          fromUserId: socket.userId,
        });
      }
    });

    socket.on('disconnect', () => {
      // Cleanup if needed
    });
  });

  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

export function emitToConversation(
  conversationId: string,
  event: string,
  payload: unknown
): void {
  if (!io) return;
  io.to(`chat:${conversationId}`).emit(event, payload);
}

export function getSocketServer(): SocketServer | null {
  return io;
}
