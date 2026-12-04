import { Router } from 'express';
import {
  CallStatus,
  CallType,
  RestrictionType,
  TicketStatus,
  UserRole,
} from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { createScopedRtcToken } from '../lib/rtc';
import { requireAuth, requireNoRestriction, requireRole } from '../middleware/auth';

export const supportRouter = Router();

const createTicketSchema = z.object({
  subject: z.string().min(3).max(160),
  initialMessage: z.string().min(1).max(2000),
});

const sendMessageSchema = z.object({
  body: z.string().min(1).max(2000),
});

const resolveTicketSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'ESCALATED', 'RESOLVED']),
});

supportRouter.post(
  '/tickets',
  requireAuth,
  requireRole(UserRole.NORMAL_USER, UserRole.CELEBRITY, UserRole.ORGANIZATION),
  async (req, res) => {
    const parsed = createTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const ticket = await prisma.supportTicket.create({
      data: {
        creatorId: req.auth!.userId,
        subject: parsed.data.subject,
        messages: {
          create: {
            senderId: req.auth!.userId,
            body: parsed.data.initialMessage,
          },
        },
      },
      include: {
        messages: true,
        creator: { select: { id: true, displayName: true, role: true } },
      },
    });

    const io = req.app.get('io');
    io?.to('role:SUPPORT_AGENT').emit('support:new_ticket', ticket);

    return res.status(201).json({ ticket });
  },
);

supportRouter.get('/tickets', requireAuth, async (req, res) => {
  const isStaff =
    req.auth!.role === UserRole.SUPPORT_AGENT || req.auth!.role === UserRole.SUPER_ADMIN;

  const tickets = await prisma.supportTicket.findMany({
    where: isStaff ? {} : { creatorId: req.auth!.userId },
    include: {
      creator: { select: { id: true, displayName: true, phone: true, role: true, status: true } },
      assignedAgent: { select: { id: true, displayName: true } },
      messages: { take: 1, orderBy: { createdAt: 'desc' } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return res.json({ tickets });
});

supportRouter.get('/tickets/:id/messages', requireAuth, async (req, res) => {
  const ticket = await prisma.supportTicket.findUnique({
    where: { id: req.params.id },
  });
  if (!ticket) {
    return res.status(404).json({ error: 'Support ticket not found' });
  }

  const isStaff =
    req.auth!.role === UserRole.SUPPORT_AGENT || req.auth!.role === UserRole.SUPER_ADMIN;
  if (!isStaff && ticket.creatorId !== req.auth!.userId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const messages = await prisma.supportMessage.findMany({
    where: { ticketId: ticket.id },
    include: { sender: { select: { id: true, displayName: true, role: true } } },
    orderBy: { createdAt: 'asc' },
  });

  return res.json({ ticket, messages });
});

supportRouter.post('/tickets/:id/messages', requireAuth, async (req, res) => {
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
  if (!ticket) {
    return res.status(404).json({ error: 'Support ticket not found' });
  }

  const isStaff =
    req.auth!.role === UserRole.SUPPORT_AGENT || req.auth!.role === UserRole.SUPER_ADMIN;
  if (!isStaff && ticket.creatorId !== req.auth!.userId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const message = await prisma.supportMessage.create({
    data: {
      ticketId: ticket.id,
      senderId: req.auth!.userId,
      body: parsed.data.body,
    },
    include: { sender: { select: { id: true, displayName: true, role: true } } },
  });

  await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: {
      ...(isStaff && !ticket.assignedAgentId ? { assignedAgentId: req.auth!.userId } : {}),
      ...(ticket.status === TicketStatus.OPEN && isStaff
        ? { status: TicketStatus.IN_PROGRESS }
        : {}),
    },
  });

  const io = req.app.get('io');
  io?.to(`support:${ticket.id}`).emit('support:message', message);

  return res.status(201).json({ message });
});

/**
 * Initiates or joins an Audio-Only Customer Care call (NO Video allowed).
 */
supportRouter.post(
  '/tickets/:id/audio-call',
  requireAuth,
  requireNoRestriction(RestrictionType.NO_SUPPORT_CALLS),
  async (req, res) => {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found' });
    }

    const isStaff =
      req.auth!.role === UserRole.SUPPORT_AGENT || req.auth!.role === UserRole.SUPER_ADMIN;
    if (!isStaff && ticket.creatorId !== req.auth!.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const roomId = ticket.activeRtcRoomId ?? `support-${uuidv4()}`;
    if (!ticket.activeRtcRoomId) {
      await prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { activeRtcRoomId: roomId },
      });
      await prisma.callSession.create({
        data: {
          callType: CallType.SUPPORT_AUDIO,
          status: CallStatus.RINGING,
          callerId: req.auth!.userId,
          calleeId: ticket.assignedAgentId,
          rtcRoomId: roomId,
        },
      });
    }

    const participant = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      select: { displayName: true },
    });

    const rtc = await createScopedRtcToken({
      roomId,
      participantIdentity: req.auth!.userId,
      participantName: participant?.displayName ?? 'Support Participant',
      callType: CallType.SUPPORT_AUDIO,
    });

    const io = req.app.get('io');
    if (!isStaff) {
      io?.to('role:SUPPORT_AGENT').emit('support:incoming_audio_call', {
        ticketId: ticket.id,
        roomId,
        callerId: req.auth!.userId,
        callerName: participant?.displayName,
        callerRole: req.auth!.role,
      });
    }

    return res.json({ roomId, rtc });
  },
);

supportRouter.post(
  '/tickets/:id/status',
  requireAuth,
  requireRole(UserRole.SUPPORT_AGENT, UserRole.SUPER_ADMIN),
  async (req, res) => {
    const parsed = resolveTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const updated = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: {
        status: parsed.data.status as TicketStatus,
        assignedAgentId: req.auth!.userId,
        ...(parsed.data.status === 'RESOLVED' ? { activeRtcRoomId: null } : {}),
      },
    });

    return res.json({ ticket: updated });
  },
);
