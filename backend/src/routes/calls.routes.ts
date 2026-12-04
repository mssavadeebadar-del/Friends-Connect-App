import { Router } from 'express';
import { CallStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

export const callsRouter = Router();

const reportSchema = z.object({
  reportedUserId: z.string().uuid(),
  callSessionId: z.string().uuid().optional(),
  reason: z.string().min(3).max(500),
  alsoBlock: z.boolean().optional(),
});

callsRouter.post('/:sessionId/end', requireAuth, async (req, res) => {
  const session = await prisma.callSession.findUnique({
    where: { id: req.params.sessionId },
  });
  if (!session) {
    return res.status(404).json({ error: 'Call session not found' });
  }
  if (session.callerId !== req.auth!.userId && session.calleeId !== req.auth!.userId) {
    return res.status(403).json({ error: 'Not a participant of this call' });
  }

  const endedAt = new Date();
  const durationSec = session.startedAt
    ? Math.max(0, Math.floor((endedAt.getTime() - session.startedAt.getTime()) / 1000))
    : 0;

  const updated = await prisma.callSession.update({
    where: { id: session.id },
    data: {
      status: CallStatus.ENDED,
      endedAt,
      durationSec,
    },
  });

  const io = req.app.get('io');
  const peerId = session.callerId === req.auth!.userId ? session.calleeId : session.callerId;
  if (peerId) {
    io?.to(`user:${peerId}`).emit('call:ended', { sessionId: session.id });
  }

  return res.json({ session: updated });
});

callsRouter.post('/report', requireAuth, async (req, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const report = await prisma.safetyReport.create({
    data: {
      reporterId: req.auth!.userId,
      reportedUserId: parsed.data.reportedUserId,
      callSessionId: parsed.data.callSessionId,
      reason: parsed.data.reason,
    },
  });

  if (parsed.data.alsoBlock) {
    await prisma.userBlock.upsert({
      where: {
        blockerId_blockedId: {
          blockerId: req.auth!.userId,
          blockedId: parsed.data.reportedUserId,
        },
      },
      update: {},
      create: {
        blockerId: req.auth!.userId,
        blockedId: parsed.data.reportedUserId,
      },
    });
  }

  return res.status(201).json({ report });
});

callsRouter.get('/history', requireAuth, async (req, res) => {
  const calls = await prisma.callSession.findMany({
    where: {
      OR: [{ callerId: req.auth!.userId }, { calleeId: req.auth!.userId }],
    },
    include: {
      caller: { select: { id: true, displayName: true, role: true } },
      callee: { select: { id: true, displayName: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  return res.json({ calls });
});
