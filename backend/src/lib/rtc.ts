import { AccessToken } from 'livekit-server-sdk';
import { CallType } from '@prisma/client';
import { env } from '../config/env';

export interface RtcGrantPolicy {
  canPublishAudio: boolean;
  canPublishVideo: boolean;
  canPublishData: boolean;
}

/**
 * Enforces platform communication policy server-side:
 * - Normal users random connect: Audio ONLY (video disabled)
 * - Customer support calls: Audio ONLY (video disabled)
 * - Celebrity audio calls: Audio ONLY
 * - Celebrity video calls (Premium): Two-way Audio & Video enabled
 */
export function getRtcPolicyForCallType(callType: CallType): RtcGrantPolicy {
  switch (callType) {
    case CallType.CELEBRITY_VIDEO:
      return {
        canPublishAudio: true,
        canPublishVideo: true,
        canPublishData: true,
      };
    case CallType.RANDOM_FRIEND_AUDIO:
    case CallType.CELEBRITY_AUDIO:
    case CallType.SUPPORT_AUDIO:
    default:
      return {
        canPublishAudio: true,
        canPublishVideo: false,
        canPublishData: true,
      };
  }
}

export async function createScopedRtcToken(params: {
  roomId: string;
  participantIdentity: string;
  participantName: string;
  callType: CallType;
}): Promise<{ token: string; serverUrl: string; policy: RtcGrantPolicy }> {
  const policy = getRtcPolicyForCallType(params.callType);

  const at = new AccessToken(env.livekitApiKey, env.livekitApiSecret, {
    identity: params.participantIdentity,
    name: params.participantName,
    ttl: '2h',
  });

  at.addGrant({
    roomJoin: true,
    room: params.roomId,
    canPublish: true,
    canSubscribe: true,
    canPublishData: policy.canPublishData,
    canPublishSources: policy.canPublishVideo
      ? ['microphone', 'camera']
      : ['microphone'],
  });

  return {
    token: await at.toJwt(),
    serverUrl: env.livekitUrl,
    policy,
  };
}
