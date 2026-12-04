import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

export const subscriptionsRouter = Router();

const PLANS = [
  {
    code: 'PREMIUM_MONTHLY',
    name: 'Premium Monthly',
    priceInPaise: 49900,
    currency: 'INR',
    durationDays: 30,
    features: [
      'Unlock Celebrity Audio Calls',
      'Unlock Celebrity HD Video Calls',
      'Priority Customer Support',
    ],
  },
  {
    code: 'PREMIUM_YEARLY',
    name: 'Premium Yearly',
    priceInPaise: 399900,
    currency: 'INR',
    durationDays: 365,
    features: [
      'All Monthly Premium Benefits',
      '33% Annual Savings',
      'Early Access to VIP Event Drops',
    ],
  },
];

const checkoutSchema = z.object({
  planCode: z.enum(['PREMIUM_MONTHLY', 'PREMIUM_YEARLY']),
  provider: z.enum(['RAZORPAY', 'STRIPE', 'APPLE_IAP', 'GOOGLE_PLAY']),
  externalId: z.string().optional(),
});

subscriptionsRouter.get('/plans', (_req, res) => {
  return res.json({ plans: PLANS });
});

subscriptionsRouter.post(
  '/checkout',
  requireAuth,
  requireRole(UserRole.NORMAL_USER),
  async (req, res) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const plan = PLANS.find((p) => p.code === parsed.data.planCode);
    if (!plan) {
      return res.status(404).json({ error: 'Plan not found' });
    }

    const expiresAt = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);

    const [subscription, updatedUser] = await prisma.$transaction([
      prisma.subscription.create({
        data: {
          userId: req.auth!.userId,
          planCode: plan.code,
          amount: plan.priceInPaise,
          currency: plan.currency,
          provider: parsed.data.provider,
          externalId: parsed.data.externalId,
          expiresAt,
        },
      }),
      prisma.user.update({
        where: { id: req.auth!.userId },
        data: {
          isPremium: true,
          premiumExpiresAt: expiresAt,
        },
        select: {
          id: true,
          isPremium: true,
          premiumExpiresAt: true,
        },
      }),
    ]);

    return res.status(201).json({ subscription, user: updatedUser });
  },
);
