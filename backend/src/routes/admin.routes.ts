import { Router } from 'express';
import {
  AccountStatus,
  RestrictionType,
  UserRole,
  VerificationStatus,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(UserRole.SUPER_ADMIN));

const verifySchema = z.object({
  verificationStatus: z.enum(['VERIFIED', 'REJECTED']),
});

const restrictSchema = z.object({
  restrictionType: z.nativeEnum(RestrictionType),
  reason: z.string().min(3).max(500),
  expiresInHours: z.number().int().min(1).max(8760).optional(),
});

adminRouter.get('/users', async (req, res) => {
  const role = typeof req.query.role === 'string' ? (req.query.role as UserRole) : undefined;
  const status =
    typeof req.query.status === 'string' ? (req.query.status as AccountStatus) : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;

  const users = await prisma.user.findMany({
    where: {
      ...(role ? { role } : {}),
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { displayName: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      phone: true,
      email: true,
      displayName: true,
      role: true,
      status: true,
      verificationStatus: true,
      isPremium: true,
      city: true,
      createdAt: true,
      restrictions: {
        where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return res.json({ users });
});

adminRouter.patch('/users/:id/verify', async (req, res) => {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { verificationStatus: parsed.data.verificationStatus as VerificationStatus },
    select: { id: true, displayName: true, role: true, verificationStatus: true },
  });

  return res.json({ user });
});

adminRouter.post('/users/:id/block', async (req, res) => {
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { status: AccountStatus.BLOCKED },
    select: { id: true, displayName: true, status: true },
  });

  const io = req.app.get('io');
  io?.to(`user:${user.id}`).emit('account:blocked', {
    reason: 'Your account has been blocked by Super Admin.',
  });

  return res.json({ user });
});

adminRouter.post('/users/:id/unblock', async (req, res) => {
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { status: AccountStatus.ACTIVE },
    select: { id: true, displayName: true, status: true },
  });

  return res.json({ user });
});

adminRouter.delete('/users/:id', async (req, res) => {
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { status: AccountStatus.DELETED },
    select: { id: true, displayName: true, status: true },
  });

  const io = req.app.get('io');
  io?.to(`user:${user.id}`).emit('account:deleted', {
    reason: 'Your account has been deleted by Super Admin.',
  });

  return res.json({ user });
});

adminRouter.post('/users/:id/restrict', async (req, res) => {
  const parsed = restrictSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const expiresAt = parsed.data.expiresInHours
    ? new Date(Date.now() + parsed.data.expiresInHours * 3600 * 1000)
    : null;

  const [restriction] = await prisma.$transaction([
    prisma.userRestriction.create({
      data: {
        userId: req.params.id,
        restrictionType: parsed.data.restrictionType,
        reason: parsed.data.reason,
        expiresAt,
        createdById: req.auth!.userId,
      },
    }),
    prisma.user.update({
      where: { id: req.params.id },
      data: { status: AccountStatus.RESTRICTED },
    }),
  ]);

  return res.status(201).json({ restriction });
});

adminRouter.delete('/restrictions/:restrictionId', async (req, res) => {
  const deleted = await prisma.userRestriction.delete({
    where: { id: req.params.restrictionId },
  });

  const remaining = await prisma.userRestriction.count({
    where: {
      userId: deleted.userId,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });

  if (remaining === 0) {
    await prisma.user.updateMany({
      where: { id: deleted.userId, status: AccountStatus.RESTRICTED },
      data: { status: AccountStatus.ACTIVE },
    });
  }

  return res.json({ lifted: true });
});

adminRouter.get('/analytics', async (_req, res) => {
  const [totalUsers, premiumUsers, totalEvents, totalBookings, openReports, openTickets] =
    await Promise.all([
      prisma.user.count({ where: { status: { not: AccountStatus.DELETED } } }),
      prisma.user.count({ where: { isPremium: true } }),
      prisma.event.count(),
      prisma.eventBooking.count(),
      prisma.safetyReport.count({ where: { resolved: false } }),
      prisma.supportTicket.count({ where: { status: { not: 'RESOLVED' } } }),
    ]);

  return res.json({
    analytics: {
      totalUsers,
      premiumUsers,
      totalEvents,
      totalBookings,
      openReports,
      openTickets,
    },
  });
});

adminRouter.get('/reports', async (_req, res) => {
  const reports = await prisma.safetyReport.findMany({
    include: {
      reporter: { select: { id: true, displayName: true, phone: true } },
      reportedUser: { select: { id: true, displayName: true, phone: true, status: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return res.json({ reports });
});
