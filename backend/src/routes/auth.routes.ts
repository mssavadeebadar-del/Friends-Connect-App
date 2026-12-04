import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { AccountStatus, UserRole, VerificationStatus } from '@prisma/client';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { requireAuth, signAccessToken, signRefreshToken } from '../middleware/auth';

export const authRouter = Router();

const sendOtpSchema = z.object({
  phone: z.string().min(8).max(20),
});

const verifyOtpSchema = z.object({
  phone: z.string().min(8).max(20),
  otp: z.string().length(6),
  role: z.enum(['NORMAL_USER', 'ORGANIZATION', 'CELEBRITY']).optional(),
  displayName: z.string().min(2).max(80).optional(),
  city: z.string().max(80).optional(),
  companyName: z.string().max(120).optional(),
  stageName: z.string().max(120).optional(),
  category: z.string().max(80).optional(),
});

const staffLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

authRouter.post('/otp/send', async (req, res) => {
  const parsed = sendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const code = env.otpDevMode
    ? env.otpFixedCode
    : Math.floor(100000 + Math.random() * 900000).toString();

  const codeHash = await bcrypt.hash(code, 8);
  await prisma.otpCode.create({
    data: {
      phone: parsed.data.phone,
      codeHash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    },
  });

  return res.json({
    sent: true,
    expiresInSeconds: 300,
    ...(env.otpDevMode ? { devOtpHint: code } : {}),
  });
});

authRouter.post('/otp/verify', async (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { phone, otp, role, displayName, city, companyName, stageName, category } = parsed.data;

  const latestOtp = await prisma.otpCode.findFirst({
    where: { phone, consumed: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  if (!latestOtp || !(await bcrypt.compare(otp, latestOtp.codeHash))) {
    return res.status(401).json({ error: 'Invalid or expired OTP code' });
  }

  await prisma.otpCode.update({
    where: { id: latestOtp.id },
    data: { consumed: true },
  });

  let user = await prisma.user.findUnique({ where: { phone } });
  if (user) {
    if (user.status === AccountStatus.BLOCKED) {
      return res.status(403).json({ error: 'Account is blocked by Super Admin' });
    }
    if (user.status === AccountStatus.DELETED) {
      return res.status(403).json({ error: 'Account was deleted' });
    }
  } else {
    const requestedRole = (role as UserRole | undefined) ?? UserRole.NORMAL_USER;
    const verificationStatus =
      requestedRole === UserRole.NORMAL_USER
        ? VerificationStatus.VERIFIED
        : VerificationStatus.PENDING;

    user = await prisma.user.create({
      data: {
        phone,
        displayName: displayName ?? `User ${phone.slice(-4)}`,
        role: requestedRole,
        verificationStatus,
        city,
        ...(requestedRole === UserRole.ORGANIZATION
          ? {
              organizationProfile: {
                create: {
                  companyName: companyName ?? displayName ?? 'New Organization',
                  city,
                },
              },
            }
          : {}),
        ...(requestedRole === UserRole.CELEBRITY
          ? {
              celebrityProfile: {
                create: {
                  stageName: stageName ?? displayName ?? 'New Celebrity',
                  category: category ?? 'Creator',
                  bio: '',
                },
              },
            }
          : {}),
      },
    });
  }

  const accessToken = signAccessToken({ userId: user.id, role: user.role });
  const refreshToken = signRefreshToken({ userId: user.id, role: user.role });

  return res.json({
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      phone: user.phone,
      displayName: user.displayName,
      role: user.role,
      status: user.status,
      verificationStatus: user.verificationStatus,
      isPremium: user.isPremium,
      city: user.city,
    },
  });
});

authRouter.post('/staff/login', async (req, res) => {
  const parsed = staffLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });

  if (
    !user ||
    !user.passwordHash ||
    (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.SUPPORT_AGENT)
  ) {
    return res.status(401).json({ error: 'Invalid staff credentials' });
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid staff credentials' });
  }

  return res.json({
    accessToken: signAccessToken({ userId: user.id, role: user.role }),
    refreshToken: signRefreshToken({ userId: user.id, role: user.role }),
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      verificationStatus: user.verificationStatus,
    },
  });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.auth!.userId },
    include: {
      celebrityProfile: true,
      organizationProfile: true,
      restrictions: {
        where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      },
    },
  });

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  return res.json({
    id: user.id,
    phone: user.phone,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    verificationStatus: user.verificationStatus,
    isPremium: req.auth!.isPremium,
    premiumExpiresAt: user.premiumExpiresAt,
    city: user.city,
    latitude: user.latitude,
    longitude: user.longitude,
    celebrityProfile: user.celebrityProfile,
    organizationProfile: user.organizationProfile,
    restrictions: user.restrictions,
  });
});
