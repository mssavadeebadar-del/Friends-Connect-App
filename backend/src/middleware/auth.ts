import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AccountStatus, RestrictionType, UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';

export interface AuthContext {
  userId: string;
  role: UserRole;
  isPremium: boolean;
  restrictions: RestrictionType[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function signAccessToken(payload: { userId: string; role: UserRole }): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '7d' });
}

export function signRefreshToken(payload: { userId: string; role: UserRole }): string {
  return jwt.sign(payload, env.jwtRefreshSecret, { expiresIn: '30d' });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication token required' });
    }

    const token = header.slice(7);
    const decoded = jwt.verify(token, env.jwtSecret) as { userId: string; role: UserRole };

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: {
        restrictions: {
          where: {
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
        },
      },
    });

    if (!user || user.status === AccountStatus.DELETED) {
      return res.status(401).json({ error: 'Account no longer exists' });
    }

    if (user.status === AccountStatus.BLOCKED) {
      return res.status(403).json({ error: 'Account is blocked by Super Admin' });
    }

    const isPremiumActive =
      user.isPremium && (!user.premiumExpiresAt || user.premiumExpiresAt > new Date());

    req.auth = {
      userId: user.id,
      role: user.role,
      isPremium: isPremiumActive,
      restrictions: user.restrictions.map((r) => r.restrictionType),
    };

    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'Insufficient role permissions' });
    }
    next();
  };
}

export function requireNoRestriction(restriction: RestrictionType) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.auth?.restrictions.includes(restriction)) {
      return res.status(403).json({
        error: `Action restricted by Super Admin (${restriction})`,
        restriction,
      });
    }
    next();
  };
}
