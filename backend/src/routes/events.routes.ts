import { Router } from 'express';
import { RestrictionType, UserRole } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireNoRestriction, requireRole } from '../middleware/auth';

export const eventsRouter = Router();

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const createEventSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(10).max(4000),
  category: z.string().min(2).max(60),
  bannerUrl: z.string().url().optional(),
  venueName: z.string().min(2).max(160),
  address: z.string().min(3).max(300),
  city: z.string().min(2).max(80),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  ticketTiers: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        priceInPaise: z.number().int().min(0),
        totalSeats: z.number().int().min(1).max(100000),
      }),
    )
    .min(1),
});

const bookTicketSchema = z.object({
  tierId: z.string().uuid(),
  quantity: z.number().int().min(1).max(10),
});

// Location-based event discovery
eventsRouter.get('/', async (req, res) => {
  const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
  const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
  const radiusKm = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : 50;
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;

  const events = await prisma.event.findMany({
    where: {
      isApproved: true,
      endTime: { gt: new Date() },
      ...(city ? { city: { contains: city, mode: 'insensitive' } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { category: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      organization: { select: { companyName: true } },
      ticketTiers: true,
    },
    orderBy: { startTime: 'asc' },
  });

  if (lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    const withDistance = events
      .map((ev) => ({
        ...ev,
        distanceKm: Number(haversineKm(lat, lng, ev.latitude, ev.longitude).toFixed(2)),
      }))
      .filter((ev) => ev.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return res.json({ events: withDistance });
  }

  return res.json({ events });
});

eventsRouter.get('/org/mine', requireAuth, requireRole(UserRole.ORGANIZATION), async (req, res) => {
  const org = await prisma.organizationProfile.findUnique({
    where: { userId: req.auth!.userId },
  });
  if (!org) {
    return res.status(404).json({ error: 'Organization profile not found' });
  }

  const events = await prisma.event.findMany({
    where: { organizationId: org.id },
    include: {
      ticketTiers: true,
      _count: { select: { bookings: true } },
    },
    orderBy: { startTime: 'desc' },
  });

  return res.json({ events });
});

eventsRouter.get('/bookings/mine', requireAuth, async (req, res) => {
  const bookings = await prisma.eventBooking.findMany({
    where: { userId: req.auth!.userId },
    include: {
      event: { select: { id: true, title: true, venueName: true, city: true, startTime: true } },
      tier: { select: { name: true, priceInPaise: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ bookings });
});

eventsRouter.get('/:id', async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    include: {
      organization: { select: { companyName: true, city: true } },
      ticketTiers: true,
    },
  });

  if (!event) {
    return res.status(404).json({ error: 'Event not found' });
  }
  return res.json({ event });
});

eventsRouter.post(
  '/',
  requireAuth,
  requireRole(UserRole.ORGANIZATION),
  requireNoRestriction(RestrictionType.NO_EVENT_POSTING),
  async (req, res) => {
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const org = await prisma.organizationProfile.findUnique({
      where: { userId: req.auth!.userId },
    });
    if (!org) {
      return res.status(404).json({ error: 'Organization profile not found' });
    }

    const data = parsed.data;
    const event = await prisma.event.create({
      data: {
        organizationId: org.id,
        title: data.title,
        description: data.description,
        category: data.category,
        bannerUrl: data.bannerUrl,
        venueName: data.venueName,
        address: data.address,
        city: data.city,
        latitude: data.latitude,
        longitude: data.longitude,
        startTime: new Date(data.startTime),
        endTime: new Date(data.endTime),
        ticketTiers: {
          create: data.ticketTiers.map((t) => ({
            name: t.name,
            priceInPaise: t.priceInPaise,
            totalSeats: t.totalSeats,
            availableSeats: t.totalSeats,
          })),
        },
      },
      include: { ticketTiers: true },
    });

    return res.status(201).json({ event });
  },
);

eventsRouter.post(
  '/:id/book',
  requireAuth,
  requireRole(UserRole.NORMAL_USER),
  requireNoRestriction(RestrictionType.NO_TICKET_BOOKING),
  async (req, res) => {
    const parsed = bookTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const { tierId, quantity } = parsed.data;
    const eventId = req.params.id;

    try {
      const booking = await prisma.$transaction(async (tx) => {
        const tier = await tx.eventTicketTier.findFirst({
          where: { id: tierId, eventId },
        });
        if (!tier) {
          throw new Error('TIER_NOT_FOUND');
        }

        const updated = await tx.eventTicketTier.updateMany({
          where: { id: tierId, availableSeats: { gte: quantity } },
          data: { availableSeats: { decrement: quantity } },
        });
        if (updated.count === 0) {
          throw new Error('INSUFFICIENT_SEATS');
        }

        return tx.eventBooking.create({
          data: {
            eventId,
            tierId,
            userId: req.auth!.userId,
            quantity,
            totalAmount: tier.priceInPaise * quantity,
            currency: tier.currency,
            qrCodeToken: `NFTKT-${uuidv4()}`,
          },
          include: {
            event: { select: { title: true, venueName: true, startTime: true } },
            tier: { select: { name: true } },
          },
        });
      });

      return res.status(201).json({ booking });
    } catch (err) {
      if (err instanceof Error && err.message === 'TIER_NOT_FOUND') {
        return res.status(404).json({ error: 'Ticket tier not found for this event' });
      }
      if (err instanceof Error && err.message === 'INSUFFICIENT_SEATS') {
        return res.status(409).json({ error: 'Not enough seats remaining in selected tier' });
      }
      throw err;
    }
  },
);
