import { Server as HttpServer } from 'http';
import { CallStatus, CallType, RestrictionType, UserRole } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { createScopedRtcToken } from '../lib/rtc';
import { RandomMatchmakingQueue } from './matchmaking';

interface SocketUser {
  userId: string;
  role: UserRole;
  displayName: string;
}

export function attachSocketServer(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.webOrigin,
      credentials: true,
    },
  });

  const queue = new RandomMatchmakingQueue();

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) {
        return next(new Error('Unauthorized'));
      }
      const decoded = jwt.verify(token, env.jwtSecret) as { userId: string; role: UserRole };
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, role: true, displayName: true, status: true },
      });
      if (!user || user.status === 'BLOCKED' || user.status === 'DELETED') {
        return next(new Error('Account unavailable'));
      }
      (socket.data as { user: SocketUser }).user = {
        userId: user.id,
        role: user.role,
        displayName: user.displayName,
      };
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket.data as { user: SocketUser }).user;
    socket.join(`user:${user.userId}`);
    socket.join(`role:${user.role}`);

    socket.on('random:join', async () => {
      if (user.role !== UserRole.NORMAL_USER) {
        socket.emit('random:error', { error: 'Only Normal Users can join Random Friends Connect' });
        return;
      }

      const activeRestriction = await prisma.userRestriction.findFirst({
        where: {
          userId: user.userId,
          restrictionType: RestrictionType.NO_RANDOM_CALLS,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      });
      if (activeRestriction) {
        socket.emit('random:error', { error: 'Random calls restricted by Super Admin' });
        return;
      }

      const blocks = await prisma.userBlock.findMany({
        where: { OR: [{ blockerId: user.userId }, { blockedId: user.userId }] },
      });
      const blockedUserIds = new Set<string>(
        blocks.map((b) => (b.blockerId === user.userId ? b.blockedId : b.blockerId)),
      );

      const result = queue.enqueue({
        userId: user.userId,
        displayName: user.displayName,
        joinedAt: Date.now(),
        blockedUserIds,
      });

      if (!result.matched) {
        socket.emit('random:waiting', { queueSize: queue.size() });
        return;
      }

      const [peerA, peerB] = result.matched;
      const roomId = `random-${uuidv4()}`;

      // Create strict Audio-Only call session
      const session = await prisma.callSession.create({
        data: {
          callType: CallType.RANDOM_FRIEND_AUDIO,
          status: CallStatus.ACTIVE,
          callerId: peerA.userId,
          calleeId: peerB.userId,
          rtcRoomId: roomId,
          startedAt: new Date(),
        },
      });

      const [rtcA, rtcB] = await Promise.all([
        createScopedRtcToken({
          roomId,
          participantIdentity: peerA.userId,
          participantName: peerA.displayName,
          callType: CallType.RANDOM_FRIEND_AUDIO,
        }),
        createScopedRtcToken({
          roomId,
          participantIdentity: peerB.userId,
          participantName: peerB.displayName,
          callType: CallType.RANDOM_FRIEND_AUDIO,
        }),
      ]);

      io.to(`user:${peerA.userId}`).emit('random:matched', {
        sessionId: session.id,
        roomId,
        callType: CallType.RANDOM_FRIEND_AUDIO,
        peer: { userId: peerB.userId, displayName: peerB.displayName },
        rtc: rtcA,
      });

      io.to(`user:${peerB.userId}`).emit('random:matched', {
        sessionId: session.id,
        roomId,
        callType: CallType.RANDOM_FRIEND_AUDIO,
        peer: { userId: peerA.userId, displayName: peerA.displayName },
        rtc: rtcB,
      });
    });

    socket.on('random:leave', () => {
      queue.leave(user.userId);
      socket.emit('random:left');
    });

    socket.on('support:join_ticket', (ticketId: string) => {
      if (typeof ticketId === 'string' && ticketId.length > 0) {
        socket.join(`support:${ticketId}`);
      }
    });

    socket.on('disconnect', () => {
      queue.leave(user.userId);
    });
  });

  return io;
}
