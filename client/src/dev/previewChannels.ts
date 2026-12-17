import type { ChannelPostItem, ChannelSummary } from "../types/community";

const examples = [
  ["Sunday Sketch Club", "sunday_sketch", "Weekly drawing prompts and sketchbook meetups.", 128],
  ["Garden Notes", "garden_notes", "Small ideas for growing a greener home.", 847],
  ["The Listening Room", "listening_room", "New sounds from independent musicians.", 1560],
  ["Weekend Walks", "weekend_walks", "Our favourite trails around town.", 325],
  ["Little Libraries", "little_libraries", "Book swaps and reading recommendations.", 92],
  ["Coffee Break", "coffee_break", "Stories from the local coffee scene.", 487],
] as const;

export const channels: ChannelSummary[] = examples.map(([name, handle, description, followerCount], i) => ({
  id: handle, name, handle, description, followerCount, ownerId: "preview-" + i,
  iconBlobId: null, isPublic: true, createdAt: new Date().toISOString(),
  isOwner: !i, isAdmin: !i, isFollowing: i < 3, muted: i === 2,
}));

export const posts: ChannelPostItem[] = [
  "This week’s prompt is reflections. Try drawing the world in a puddle, a shop window or even the back of a spoon. ✨",
  "We’re meeting by the fountain on Sunday at 10. Bring a sketchbook and your favourite pen. I’ll bring extra pencils!",
].map((body, i) => ({
  id: String(i), channelId: channels[0].id, authorId: "preview-0", authorUsername: "alex",
  authorDisplayName: "Alex Morgan", body, mediaBlobId: null,
  createdAt: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
  reactions: { "❤️": i + 7, "👍": i + 3 }, myReaction: i ? null : "❤️",
}));
