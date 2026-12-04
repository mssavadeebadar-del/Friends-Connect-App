import { Router } from 'express';
import {
  CallStatus,
  CallType,
  CelebrityAvailability,
  MediaType,
  RestrictionType,
  UserRole,
} from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { createScopedRtcToken } from '../lib/rtc';
import { requireAuth, requireNoRestriction, requireRole } from '../middleware/auth';

export const celebritiesRouter = Router();

const updateProfileSchema = z.object({
  stageName: z.string().min(2).max(120).optional(),
  category: z.string().min(2).max(60).optional(),
  bio: z.string().max(1000).optional(),
  availability: z.nativeEnum(CelebrityAvailability).optional(),
  acceptsAudioCalls: z.boolean().optional(),
  acceptsVideoCalls: z.boolean().optional(),
  slotDurationMin: z.number().int().min(3).max(60).optional(),
});

const addMediaSchema = z.object({
  mediaType: z.nativeEnum(MediaType),
  mediaUrl: z.string().url(),
  thumbnailUrl: z.string().url().optional(),
  caption: z.string().max(300).optional(),
});

const callCelebritySchema = z.object({
  mode: z.enum(['AUDIO', 'VIDEO']),
});

const respondCallSchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE']),
});

celebritiesRouter.get('/', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const onlineOnly = req.query.onlineOnly === 'true';

  const celebrities = await prisma.celebrityProfile.findMany({
    where: {
      ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
      ...(onlineOnly ? { availability: CelebrityAvailability.ONLINE } : {}),
      user: { status: 'ACTIVE' },
    },
    include: {
      user: { select: { id: true, displayName: true, avatarUrl: true, verificationStatus: true } },
      media: { take: 6, orderBy: { createdAt: 'desc' } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return res.json({ celebrities });
});

celebritiesRouter.get('/:id', async (req, res) => {
  const celebrity = await prisma.celebrityProfile.findUnique({
    where: { id: req.params.id },
    include: {
      user: { select: { id: true, displayName: true, avatarUrl: true, verificationStatus: true } },
      media: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!celebrity) {
    return res.status(404).json({ error: 'Celebrity not found' });
  }
  return res.json({ celebrity });
});

celebritiesRouter.put(
  '/profile',
  requireAuth,
  requireRole(UserRole.CELEBRITY),
  async (req, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const profile = await prisma.celebrityProfile.update({
      where: { userId: req.auth!.userId },
      data: parsed.data,
    });

    return res.json({ profile });
  },
);

celebritiesRouter.post(
  '/media',
  requireAuth,
  requireRole(UserRole.CELEBRITY),
  async (req, res) => {
    const parsed = addMediaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const profile = await prisma.celebrityProfile.findUnique({
      where: { userId: req.auth!.userId },
    });
    if (!profile) {
      return res.status(404).json({ error: 'Celebrity profile not found' });
    }

    const media = await prisma.celebrityMedia.create({
      data: {
        celebrityId: profile.id,
        ...parsed.data,
      },
    });

    return res.status(201).json({ media });
  },
);

celebritiesRouter.delete(
  '/media/:mediaId',
  requireAuth,
  requireRole(UserRole.CELEBRITY),
  async (req, res) => {
    const profile = await prisma.celebrityProfile.findUnique({
      where: { userId: req.auth!.userId },
    });
    if (!profile) {
      return res.status(404).json({ error: 'Celebrity profile not found' });
    }

    const deleted = await prisma.celebrityMedia.deleteMany({
      where: { id: req.params.mediaId, celebrityId: profile.id },
    });

    if (deleted.count === 0) {
      return res.status(404).json({ error: 'Media item not found' });
    }
    return res.json({ deleted: true });
  },
);

/**
 * Initiates a Premium Audio or Video Call to a Celebrity.
 * Strict server-side checks:
 * 1) Caller must be a Normal User with active Premium status.
 * 2) Celebrity must be ONLINE and have the requested call mode (AUDIO/VIDEO) enabled.
 */
celebritiesRouter.post(
  '/:id/call',
  requireAuth,
  requireRole(UserRole.NORMAL_USER),
  requireNoRestriction(RestrictionType.NO_CELEBRITY_CALLS),
  async (req, res) => {
    if (!req.auth!.isPremium) {
      return res.status(402).json({
        error: 'Premium plan required to make Audio or Video calls to Celebrities',
        code: 'PREMIUM_REQUIRED',
      });
    }

    const parsed = callCelebritySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const celebrity = await prisma.celebrityProfile.findUnique({
      where: { id: req.params.id },
      include: { user: true },
    });
    if (!celebrity || celebrity.user.status !== 'ACTIVE') {
      return res.status(404).json({ error: 'Celebrity not available' });
    }

    if (celebrity.availability !== CelebrityAvailability.ONLINE) {
      return res.status(409).json({ error: 'Celebrity is currently offline or busy' });
    }

    const isVideo = parsed.data.mode === 'VIDEO';
    if (isVideo && !celebrity.acceptsVideoCalls) {
      return res.status(400).json({ error: 'Celebrity is currently not accepting Video Calls' });
    }
    if (!isVideo && !celebrity.acceptsAudioCalls) {
      return res.status(400).json({ error: 'Celebrity is currently not accepting Audio Calls' });
    }

    const callType = isVideo ? CallType.CELEBRITY_VIDEO : CallType.CELEBRITY_AUDIO;
    const roomId = `celeb-${uuidv4()}`;

    const session = await prisma.callSession.create({
      data: {
        callType,
        status: CallStatus.RINGING,
        callerId: req.auth!.userId,
        calleeId: celebrity.userId,
        rtcRoomId: roomId,
      },
    });

    const caller = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      select: { displayName: true },
    });

    const rtc = await createScopedRtcToken({
      roomId,
      participantIdentity: req.auth!.userId,
      participantName: caller?.displayName ?? 'Premium User',
      callType,
    });

    // Notify connected celebrity client over Socket.IO if registered on app locals
    const io = req.app.get('io');
    io?.to(`user:${celebrity.userId}`).emit('celebrity:incoming_call', {
      sessionId: session.id,
      roomId,
      callType,
      callerId: req.auth!.userId,
      callerName: caller?.displayName ?? 'Premium User',
    });

    return res.status(201).json({
      session,
      rtc,
    });
  },
);

celebritiesRouter.post(
  '/calls/:sessionId/respond',
  requireAuth,
  requireRole(UserRole.CELEBRITY),
  async (req, res) => {
    const parsed = respondCallSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const session = await prisma.callSession.findFirst({
      where: {
        id: req.params.sessionId,
        calleeId: req.auth!.userId,
        status: CallStatus.RINGING,
      },
    });
    if (!session) {
      return res.status(404).json({ error: 'Active ringing call session not found' });
    }

    const io = req.app.get('io');

    if (parsed.data.action === 'DECLINE') {
      const declined = await prisma.callSession.update({
        where: { id: session.id },
        data: { status: CallStatus.DECLINED, endedAt: new Date() },
      });
      io?.to(`user:${session.callerId}`).emit('celebrity:call_declined', {
        sessionId: session.id,
      });
      return res.json({ session: declined });
    }

    const active = await prisma.callSession.update({
      where: { id: session.id },
      data: { status: CallStatus.ACTIVE, startedAt: new Date() },
    });

    const celeb = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      select: { displayName: true },
    });

    const rtc = await createScopedRtcToken({
      roomId: session.rtcRoomId,
      participantIdentity: req.auth!.userId,
      participantName: celeb?.displayName ?? 'Celebrity',
      callType: session.callType,
    });

    io?.to(`user:${session.callerId}`).emit('celebrity:call_accepted', {
      sessionId: session.id,
      roomId: session.rtcRoomId,
      callType: session.callType,
    });

    return res.json({ session: active, rtc });
  },
);
