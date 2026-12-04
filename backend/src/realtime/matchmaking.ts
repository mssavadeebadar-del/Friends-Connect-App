export interface WaitingUser {
  userId: string;
  displayName: string;
  joinedAt: number;
  blockedUserIds: Set<string>;
}

/**
 * In-memory / Redis-backed matching engine for Random Friends Audio Connect.
 * Ensures a user never matches with themselves or anyone on either user's block list.
 */
export class RandomMatchmakingQueue {
  private queue: Map<string, WaitingUser> = new Map();

  enqueue(user: WaitingUser): { matched?: [WaitingUser, WaitingUser] } {
    // Remove stale entry for the same user before scanning
    this.queue.delete(user.userId);

    for (const candidate of this.queue.values()) {
      if (candidate.userId === user.userId) continue;
      if (
        user.blockedUserIds.has(candidate.userId) ||
        candidate.blockedUserIds.has(user.userId)
      ) {
        continue;
      }

      this.queue.delete(candidate.userId);
      return { matched: [candidate, user] };
    }

    this.queue.set(user.userId, user);
    return {};
  }

  leave(userId: string): boolean {
    return this.queue.delete(userId);
  }

  size(): number {
    return this.queue.size;
  }
}
