import { CallType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { getRtcPolicyForCallType } from '../src/lib/rtc';
import { RandomMatchmakingQueue } from '../src/realtime/matchmaking';

describe('RTC Call Mode Policy', () => {
  it('enforces Audio-Only for Random Friend Connect and Customer Support', () => {
    expect(getRtcPolicyForCallType(CallType.RANDOM_FRIEND_AUDIO)).toEqual({
      canPublishAudio: true,
      canPublishVideo: false,
      canPublishData: true,
    });

    expect(getRtcPolicyForCallType(CallType.SUPPORT_AUDIO)).toEqual({
      canPublishAudio: true,
      canPublishVideo: false,
      canPublishData: true,
    });
  });

  it('enables both Audio and Video for Premium Celebrity Video calls', () => {
    expect(getRtcPolicyForCallType(CallType.CELEBRITY_VIDEO)).toEqual({
      canPublishAudio: true,
      canPublishVideo: true,
      canPublishData: true,
    });
  });
});

describe('RandomMatchmakingQueue', () => {
  it('pairs two unblocked users and leaves blocked users waiting', () => {
    const queue = new RandomMatchmakingQueue();

    const first = queue.enqueue({
      userId: 'u1',
      displayName: 'User 1',
      joinedAt: 1,
      blockedUserIds: new Set(['u2']),
    });
    expect(first.matched).toBeUndefined();

    // u2 is blocked by u1, so should not pair
    const second = queue.enqueue({
      userId: 'u2',
      displayName: 'User 2',
      joinedAt: 2,
      blockedUserIds: new Set(),
    });
    expect(second.matched).toBeUndefined();
    expect(queue.size()).toBe(2);

    // u3 has no block overlap with u1 -> pairs with u1
    const third = queue.enqueue({
      userId: 'u3',
      displayName: 'User 3',
      joinedAt: 3,
      blockedUserIds: new Set(),
    });
    expect(third.matched?.map((u) => u.userId)).toEqual(['u1', 'u3']);
    expect(queue.size()).toBe(1);
  });
});
