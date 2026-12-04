import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole, VerificationStatus, CelebrityAvailability, MediaType } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash('Admin@12345', 10);
  const supportPasswordHash = await bcrypt.hash('Support@12345', 10);

  await prisma.user.upsert({
    where: { email: 'admin@newfriends.app' },
    update: {},
    create: {
      email: 'admin@newfriends.app',
      passwordHash: adminPasswordHash,
      displayName: 'Platform Super Admin',
      role: UserRole.SUPER_ADMIN,
      verificationStatus: VerificationStatus.VERIFIED,
    },
  });

  await prisma.user.upsert({
    where: { email: 'support@newfriends.app' },
    update: {},
    create: {
      email: 'support@newfriends.app',
      passwordHash: supportPasswordHash,
      displayName: 'Customer Care Lead',
      role: UserRole.SUPPORT_AGENT,
      verificationStatus: VerificationStatus.VERIFIED,
    },
  });

  const celebUser = await prisma.user.upsert({
    where: { phone: '+919999000001' },
    update: {},
    create: {
      phone: '+919999000001',
      displayName: 'Aarav Menon',
      role: UserRole.CELEBRITY,
      verificationStatus: VerificationStatus.VERIFIED,
      city: 'Kochi',
    },
  });

  const celebProfile = await prisma.celebrityProfile.upsert({
    where: { userId: celebUser.id },
    update: {},
    create: {
      userId: celebUser.id,
      stageName: 'Aarav Menon',
      category: 'Film & Music',
      bio: 'Playback singer & actor. Available for Premium Audio & Video fan calls.',
      availability: CelebrityAvailability.ONLINE,
      acceptsAudioCalls: true,
      acceptsVideoCalls: true,
      slotDurationMin: 10,
    },
  });

  const mediaCount = await prisma.celebrityMedia.count({ where: { celebrityId: celebProfile.id } });
  if (mediaCount === 0) {
    await prisma.celebrityMedia.createMany({
      data: [
        {
          celebrityId: celebProfile.id,
          mediaType: MediaType.PHOTO,
          mediaUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=900',
          caption: 'Studio rehearsal session',
        },
        {
          celebrityId: celebProfile.id,
          mediaType: MediaType.VIDEO,
          mediaUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
          thumbnailUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=900',
          caption: 'Backstage acoustic clip',
        },
      ],
    });
  }

  const orgUser = await prisma.user.upsert({
    where: { phone: '+919999000002' },
    update: {},
    create: {
      phone: '+919999000002',
      displayName: 'Malabar Live Events',
      role: UserRole.ORGANIZATION,
      verificationStatus: VerificationStatus.VERIFIED,
      city: 'Kochi',
    },
  });

  const orgProfile = await prisma.organizationProfile.upsert({
    where: { userId: orgUser.id },
    update: {},
    create: {
      userId: orgUser.id,
      companyName: 'Malabar Live Events Pvt Ltd',
      description: 'Live concerts, tech meetups, and cultural festivals across Kerala.',
      city: 'Kochi',
    },
  });

  const eventCount = await prisma.event.count({ where: { organizationId: orgProfile.id } });
  if (eventCount === 0) {
    await prisma.event.create({
      data: {
        organizationId: orgProfile.id,
        title: 'Kochi Indie Music & Creators Fest',
        description: 'Live indie bands, creator meetups, and food stalls near Marine Drive.',
        category: 'Music',
        bannerUrl: 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?w=1200',
        venueName: 'Marine Drive Ground',
        address: 'Marine Drive, Ernakulam, Kochi',
        city: 'Kochi',
        latitude: 9.9772,
        longitude: 76.2773,
        startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
        ticketTiers: {
          create: [
            { name: 'General Pass', priceInPaise: 49900, totalSeats: 200, availableSeats: 200 },
            { name: 'VIP Front Row', priceInPaise: 149900, totalSeats: 50, availableSeats: 50 },
          ],
        },
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
