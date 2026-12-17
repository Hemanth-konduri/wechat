import type { DecryptedMessageItem } from "../types/messaging";

export interface PollTally {
  optionCounts: number[];
  totalVoters: number;
  myVoteIndexes: number[];
}

export function tallyPollVotes(
  messages: DecryptedMessageItem[],
  pollMessageId: string,
  optionCount: number,
  currentUserId: string,
  allowMultiple = true
): PollTally {
  const latestVoteByUser = new Map<string, number[]>();

  for (const msg of messages) {
    if (msg.deletedAt || msg.kind !== "poll_vote") continue;
    const vote = msg.decryptedPayload?.pollVote;
    if (!vote || vote.pollMessageId !== pollMessageId) continue;
    if (!Array.isArray(vote.optionIndexes)) continue;
    const valid = [...new Set(vote.optionIndexes.filter(i => Number.isInteger(i) && i >= 0 && i < optionCount))];
    if (!valid.length) latestVoteByUser.delete(msg.senderId);
    else latestVoteByUser.set(msg.senderId, allowMultiple ? valid : valid.slice(0, 1));
  }

  const optionCounts = new Array<number>(optionCount).fill(0);
  for (const indexes of latestVoteByUser.values()) {
    for (const idx of indexes) {
      if (idx >= 0 && idx < optionCount) {
        optionCounts[idx] += 1;
      }
    }
  }

  return {
    optionCounts,
    totalVoters: latestVoteByUser.size,
    myVoteIndexes: latestVoteByUser.get(currentUserId) ?? [],
  };
}

export interface EventRsvpTally {
  going: number;
  maybe: number;
  declined: number;
  myStatus: "going" | "maybe" | "declined" | null;
}

export function tallyEventRsvps(
  messages: DecryptedMessageItem[],
  eventMessageId: string,
  currentUserId: string
): EventRsvpTally {
  const latestByUser = new Map<string, "going" | "maybe" | "declined">();

  for (const msg of messages) {
    if (msg.deletedAt || msg.kind !== "event_rsvp") continue;
    const rsvp = msg.decryptedPayload?.eventRsvp;
    if (!rsvp || rsvp.eventMessageId !== eventMessageId) continue;
    latestByUser.set(msg.senderId, rsvp.status);
  }

  let going = 0;
  let maybe = 0;
  let declined = 0;
  for (const status of latestByUser.values()) {
    if (status === "going") going += 1;
    else if (status === "maybe") maybe += 1;
    else if (status === "declined") declined += 1;
  }

  return {
    going,
    maybe,
    declined,
    myStatus: latestByUser.get(currentUserId) ?? null,
  };
}
