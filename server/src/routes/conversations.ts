import crypto from "crypto";
import { Request, Response, Router } from "express";
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { db, withUserTx } from "../db";
import {
  contacts,
  conversationMembers,
  conversations,
  groupInfo,
  mediaBlobs,
  messageRecipients,
  messages,
  users,
} from "../db/schema";
import { syncChatContacts } from "../services/chatContacts";
import { requireAuth } from "../middleware/auth";
import {
  canViewSetting,
  getVisibleProfileDetails,
  isBlockedEitherWay,
} from "../services/privacy";
import { getSocketServer } from "../sockets/hub";
import { sha256Buffer } from "../utils/crypto";
import { usernameSchema } from "../utils/validation";

const conversationsRouter = Router();

conversationsRouter.use(requireAuth);

const directConvSchema = z
  .object({
    targetUserId: z.string().uuid().optional(),
    username: usernameSchema.optional(),
  })
  .refine((data) => Boolean(data.targetUserId || data.username), {
    message: "Provide targetUserId or username",
  });

const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).nullable().optional(),
  memberIds: z.array(z.string().uuid()).max(100).default([]),
  onlyAdminsPost: z.boolean().optional(),
  onlyAdminsEdit: z.boolean().optional(),
});

const updateGroupSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  iconBlobId: z.string().uuid().nullable().optional(),
  onlyAdminsPost: z.boolean().optional(),
  onlyAdminsEdit: z.boolean().optional(),
});

const addMembersSchema = z.object({
  memberIds: z.array(z.string().uuid()).min(1).max(50),
});

const membershipPatchSchema = z.object({
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  mutedUntil: z.string().datetime().nullable().optional(),
  disappearSec: z.number().int().positive().nullable().optional(),
});

function buildDirectKey(userA: string, userB: string): string {
  return userA < userB ? `${userA}:${userB}` : `${userB}:${userA}`;
}

async function notifyConversationMembers(
  conversationId: string,
  excludeUserId?: string
) {
  const io = getSocketServer();
  if (!io) return;

  const members = await db
    .select({ userId: conversationMembers.userId })
    .from(conversationMembers)
    .where(
      and(
        eq(conversationMembers.conversationId, conversationId),
        isNull(conversationMembers.leftAt)
      )
    );

  for (const m of members) {
    if (excludeUserId && m.userId === excludeUserId) continue;
    io.to(`user:${m.userId}`).emit("conversation_updated", { conversationId });
  }
}

async function buildConversationSummary(
  viewerId: string,
  conversationId: string
) {
  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!conv) return null;

  const memberRows = await db
    .select({
      userId: conversationMembers.userId,
      role: conversationMembers.role,
      joinedAt: conversationMembers.joinedAt,
      mutedUntil: conversationMembers.mutedUntil,
      isPinned: conversationMembers.isPinned,
      isArchived: conversationMembers.isArchived,
      disappearSec: conversationMembers.disappearSec,
      username: users.username,
      displayName: users.displayName,
      about: users.about,
      avatarBlobId: users.avatarBlobId,
    })
    .from(conversationMembers)
    .innerJoin(users, eq(users.id, conversationMembers.userId))
    .where(
      and(
        eq(conversationMembers.conversationId, conversationId),
        isNull(conversationMembers.leftAt)
      )
    );

  const myMembership = memberRows.find((m) => m.userId === viewerId);
  if (!myMembership) return null;

  let groupData: {
    name: string;
    description: string | null;
    iconBlobId: string | null;
    onlyAdminsPost: boolean;
    onlyAdminsEdit: boolean;
    keyEpoch: number;
  } | null = null;

  if (conv.type === "group") {
    const [g] = await db
      .select()
      .from(groupInfo)
      .where(eq(groupInfo.conversationId, conversationId))
      .limit(1);
    if (g) {
      groupData = {
        name: g.name,
        description: g.description,
        iconBlobId: g.iconBlobId,
        onlyAdminsPost: g.onlyAdminsPost,
        onlyAdminsEdit: g.onlyAdminsEdit,
        keyEpoch: g.keyEpoch,
      };
    }
  }

  let peerData: (Awaited<ReturnType<typeof getVisibleProfileDetails>> & {
    nickname: string | null;
  }) | null = null;

  if (conv.type === "direct") {
    const other = memberRows.find((m) => m.userId !== viewerId);
    if (other) {
      const [profile, contactRow] = await Promise.all([
        getVisibleProfileDetails(viewerId, {
          id: other.userId,
          username: other.username,
          displayName: other.displayName,
          about: other.about,
          avatarBlobId: other.avatarBlobId,
        }),
        db
          .select({ nickname: contacts.nickname })
          .from(contacts)
          .where(
            and(
              eq(contacts.ownerId, viewerId),
              eq(contacts.contactId, other.userId),
              eq(contacts.status, "accepted")
            )
          )
          .limit(1)
          .then((r) => r[0] ?? null),
      ]);
      peerData = {
        ...profile,
        nickname: contactRow?.nickname ?? null,
      };
    }
  }

  const now = new Date();
  const { lastMessage, unreadCount } = await withUserTx(viewerId, async (tx) => {
    const [latest] = await tx
      .select({
        id: messages.id,
        senderId: messages.senderId,
        kind: messages.kind,
        ciphertext: messages.ciphertext,
        deletedAt: messages.deletedAt,
        createdAt: messages.createdAt,
        wrappedKey: messageRecipients.wrappedKey,
      })
      .from(messages)
      .leftJoin(
        messageRecipients,
        and(
          eq(messageRecipients.messageId, messages.id),
          eq(messageRecipients.recipientId, viewerId)
        )
      )
      .where(
        and(
          eq(messages.conversationId, conversationId),
          or(isNull(messages.expiresAt), gt(messages.expiresAt, now))
        )
      )
      .orderBy(desc(messages.createdAt))
      .limit(1);

    const [unread] = await tx
      .select({ value: count() })
      .from(messageRecipients)
      .innerJoin(messages, eq(messages.id, messageRecipients.messageId))
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messageRecipients.recipientId, viewerId),
          isNull(messageRecipients.readAt),
          isNull(messages.deletedAt),
          ne(messages.senderId, viewerId),
          or(isNull(messages.expiresAt), gt(messages.expiresAt, now))
        )
      );

    return {
      lastMessage: latest
        ? {
            id: latest.id,
            senderId: latest.senderId,
            kind: latest.kind,
            ciphertext: latest.ciphertext.toString("base64"),
            wrappedKey: latest.wrappedKey
              ? latest.wrappedKey.toString("base64")
              : null,
            deletedAt: latest.deletedAt ? latest.deletedAt.toISOString() : null,
            createdAt: latest.createdAt.toISOString(),
          }
        : null,
      unreadCount: Number(unread?.value ?? 0),
    };
  });

  const membersWithAvatars = await Promise.all(
    memberRows.map(async (m) => {
      const canSeeAvatar =
        m.avatarBlobId &&
        (await canViewSetting(viewerId, m.userId, "profile_photo"));
      return {
        userId: m.userId,
        username: m.username,
        displayName: m.displayName,
        role: m.role,
        avatarBlobId: canSeeAvatar ? m.avatarBlobId : null,
      };
    })
  );

  return {
    id: conv.id,
    type: conv.type,
    createdAt: conv.createdAt.toISOString(),
    membership: {
      role: myMembership.role,
      mutedUntil: myMembership.mutedUntil
        ? myMembership.mutedUntil.toISOString()
        : null,
      isPinned: myMembership.isPinned,
      isArchived: myMembership.isArchived,
      disappearSec: myMembership.disappearSec,
    },
    peer: peerData,
    group: groupData,
    members: membersWithAvatars,
    lastMessage,
    unreadCount,
  };
}

conversationsRouter.get("/", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  try {
    const myMemberships = await db
      .select({ conversationId: conversationMembers.conversationId })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.userId, userId),
          isNull(conversationMembers.leftAt)
        )
      );

    const summaries = (
      await Promise.all(
        myMemberships.map((m) =>
          buildConversationSummary(userId, m.conversationId)
        )
      )
    ).filter((item): item is NonNullable<typeof item> => item !== null);

    summaries.sort((a, b) => {
      if (a.membership.isPinned !== b.membership.isPinned) {
        return a.membership.isPinned ? -1 : 1;
      }
      const aTime = a.lastMessage?.createdAt || a.createdAt;
      const bTime = b.lastMessage?.createdAt || b.createdAt;
      return bTime.localeCompare(aTime);
    });

    res.status(200).json({ conversations: summaries });
  } catch (err) {
    console.error("List conversations error:", err);
    res.status(500).json({ error: "Unable to load conversations" });
  }
});

conversationsRouter.post("/direct", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = directConvSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid direct chat request",
    });
    return;
  }

  try {
    const [target] = await db
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(
        parsed.data.targetUserId
          ? eq(users.id, parsed.data.targetUserId)
          : eq(users.username, parsed.data.username!)
      )
      .limit(1);

    if (!target || !target.isActive) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    if (target.id === userId) {
      res.status(400).json({ error: "Cannot start a direct chat with yourself" });
      return;
    }

    if (await isBlockedEitherWay(userId, target.id)) {
      res.status(403).json({ error: "Cannot message this user" });
      return;
    }

    const directKey = buildDirectKey(userId, target.id);

    const { convId, addedContact } = await withUserTx(userId, async (tx) => {
      const [existing] = await tx
        .select({ id: conversations.id })
        .from(conversations)
        .where(eq(conversations.directKey, directKey))
        .limit(1);

      let id = existing?.id;
      if (!id) {
        const [created] = await tx
          .insert(conversations)
          .values({
            type: "direct",
            directKey,
            createdBy: userId,
          })
          .onConflictDoNothing({ target: conversations.directKey })
          .returning({ id: conversations.id });

        if (created) {
          id = created.id;
        } else {
          const [refetched] = await tx
            .select({ id: conversations.id })
            .from(conversations)
            .where(eq(conversations.directKey, directKey))
            .limit(1);
          id = refetched.id;
        }
      }

      await tx
        .insert(conversationMembers)
        .values([
          { conversationId: id, userId, role: "member", leftAt: null },
          { conversationId: id, userId: target.id, role: "member", leftAt: null },
        ])
        .onConflictDoUpdate({
          target: [
            conversationMembers.conversationId,
            conversationMembers.userId,
          ],
          set: { leftAt: null },
        });

      const addedContact = await syncChatContacts(tx, userId, id);
      return { convId: id, addedContact };
    });

    if (addedContact) getSocketServer()?.to(`user:${userId}`).emit("contacts_updated");
    const summary = await buildConversationSummary(userId, convId);
    void notifyConversationMembers(convId, userId);

    res.status(200).json({ conversation: summary });
  } catch (err) {
    console.error("Create direct conversation error:", err);
    res.status(500).json({ error: "Unable to create direct conversation" });
  }
});

conversationsRouter.post("/group", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid group payload",
    });
    return;
  }

  const { name, description, memberIds, onlyAdminsPost, onlyAdminsEdit } =
    parsed.data;
  const uniqueCandidateIds = Array.from(new Set(memberIds)).filter(
    (id) => id !== userId
  );

  try {
    const allowedMembers: string[] = [];
    const skippedMemberIds: string[] = [];

    if (uniqueCandidateIds.length > 0) {
      const activeUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(
          and(inArray(users.id, uniqueCandidateIds), eq(users.isActive, true))
        );

      const activeSet = new Set(activeUsers.map((u) => u.id));
      for (const candidateId of uniqueCandidateIds) {
        if (!activeSet.has(candidateId)) {
          skippedMemberIds.push(candidateId);
          continue;
        }
        const canAdd = await canViewSetting(userId, candidateId, "groups_add");
        if (canAdd) {
          allowedMembers.push(candidateId);
        } else {
          skippedMemberIds.push(candidateId);
        }
      }
    }

    const convId = await db.transaction(async (tx) => {
      const [conv] = await tx
        .insert(conversations)
        .values({
          type: "group",
          directKey: null,
          createdBy: userId,
        })
        .returning({ id: conversations.id });

      await tx.insert(groupInfo).values({
        conversationId: conv.id,
        name,
        description: description ?? null,
        onlyAdminsPost: onlyAdminsPost ?? false,
        onlyAdminsEdit: onlyAdminsEdit ?? true,
      });

      await tx.insert(conversationMembers).values([
        { conversationId: conv.id, userId, role: "owner" },
        ...allowedMembers.map((memberId) => ({
          conversationId: conv.id,
          userId: memberId,
          role: "member" as const,
        })),
      ]);

      return conv.id;
    });

    const summary = await buildConversationSummary(userId, convId);
    void notifyConversationMembers(convId, userId);

    res.status(201).json({
      conversation: summary,
      skippedMemberIds,
    });
  } catch (err) {
    console.error("Create group error:", err);
    res.status(500).json({ error: "Unable to create group" });
  }
});

conversationsRouter.post(
  "/join-by-invite",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsed = z
      .object({ inviteToken: z.string().trim().min(10) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid invite token" });
      return;
    }

    try {
      const inviteHash = sha256Buffer(parsed.data.inviteToken);
      const [group] = await db
        .select({ conversationId: groupInfo.conversationId })
        .from(groupInfo)
        .where(eq(groupInfo.inviteHash, inviteHash))
        .limit(1);

      if (!group) {
        res.status(404).json({ error: "Invite link is invalid or expired" });
        return;
      }

      await db
        .insert(conversationMembers)
        .values({
          conversationId: group.conversationId,
          userId,
          role: "member",
          leftAt: null,
        })
        .onConflictDoUpdate({
          target: [
            conversationMembers.conversationId,
            conversationMembers.userId,
          ],
          set: { leftAt: null },
        });

      const summary = await buildConversationSummary(
        userId,
        group.conversationId
      );
      void notifyConversationMembers(group.conversationId, userId);

      res.status(200).json({ conversation: summary });
    } catch (err) {
      console.error("Join by invite error:", err);
      res.status(500).json({ error: "Unable to join group" });
    }
  }
);

conversationsRouter.get("/:id", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  try {
    const summary = await buildConversationSummary(userId, parsedId.data);
    if (!summary) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    res.status(200).json({ conversation: summary });
  } catch (err) {
    console.error("Get conversation error:", err);
    res.status(500).json({ error: "Unable to load conversation" });
  }
});

conversationsRouter.patch("/:id/group", async (req: Request, res: Response) => {
  const { userId } = req.auth!;
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsedBody = updateGroupSchema.safeParse(req.body);
  if (!parsedId.success || !parsedBody.success) {
    res.status(400).json({ error: "Invalid group update payload" });
    return;
  }
  const conversationId = parsedId.data;

  try {
    const [membership] = await db
      .select({ role: conversationMembers.role })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          eq(conversationMembers.userId, userId),
          isNull(conversationMembers.leftAt)
        )
      )
      .limit(1);

    if (!membership) {
      res.status(404).json({ error: "Group not found" });
      return;
    }

    const [group] = await db
      .select()
      .from(groupInfo)
      .where(eq(groupInfo.conversationId, conversationId))
      .limit(1);

    if (!group) {
      res.status(400).json({ error: "Not a group conversation" });
      return;
    }

    if (
      group.onlyAdminsEdit &&
      membership.role !== "owner" &&
      membership.role !== "admin"
    ) {
      res.status(403).json({ error: "Only group admins can edit group info" });
      return;
    }

    if (parsedBody.data.iconBlobId) {
      const [blob] = await db
        .select({ id: mediaBlobs.id })
        .from(mediaBlobs)
        .where(
          and(
            eq(mediaBlobs.id, parsedBody.data.iconBlobId),
            eq(mediaBlobs.ownerId, userId)
          )
        )
        .limit(1);

      if (!blob) {
        res.status(404).json({ error: "Group icon media blob not found" });
        return;
      }
    }

    await db
      .update(groupInfo)
      .set(parsedBody.data)
      .where(eq(groupInfo.conversationId, conversationId));

    const summary = await buildConversationSummary(userId, conversationId);
    void notifyConversationMembers(conversationId);

    res.status(200).json({ conversation: summary });
  } catch (err) {
    console.error("Update group error:", err);
    res.status(500).json({ error: "Unable to update group" });
  }
});

conversationsRouter.post(
  "/:id/members",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.id);
    const parsedBody = addMembersSchema.safeParse(req.body);
    if (!parsedId.success || !parsedBody.success) {
      res.status(400).json({ error: "Invalid members payload" });
      return;
    }
    const conversationId = parsedId.data;

    try {
      const [membership] = await db
        .select({ role: conversationMembers.role })
        .from(conversationMembers)
        .where(
          and(
            eq(conversationMembers.conversationId, conversationId),
            eq(conversationMembers.userId, userId),
            isNull(conversationMembers.leftAt)
          )
        )
        .limit(1);

      if (
        !membership ||
        (membership.role !== "owner" && membership.role !== "admin")
      ) {
        res.status(403).json({ error: "Only group admins can add members" });
        return;
      }

      const added: string[] = [];
      const skipped: string[] = [];

      for (const candidateId of Array.from(new Set(parsedBody.data.memberIds))) {
        const canAdd = await canViewSetting(userId, candidateId, "groups_add");
        if (!canAdd) {
          skipped.push(candidateId);
          continue;
        }
        await db
          .insert(conversationMembers)
          .values({
            conversationId,
            userId: candidateId,
            role: "member",
            leftAt: null,
          })
          .onConflictDoUpdate({
            target: [
              conversationMembers.conversationId,
              conversationMembers.userId,
            ],
            set: { leftAt: null },
          });
        added.push(candidateId);
      }

      const summary = await buildConversationSummary(userId, conversationId);
      void notifyConversationMembers(conversationId);

      res.status(200).json({
        conversation: summary,
        addedMemberIds: added,
        skippedMemberIds: skipped,
      });
    } catch (err) {
      console.error("Add group members error:", err);
      res.status(500).json({ error: "Unable to add members" });
    }
  }
);

conversationsRouter.delete(
  "/:id/members/:targetUserId",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedConvId = z.string().uuid().safeParse(req.params.id);
    const parsedTargetId = z.string().uuid().safeParse(req.params.targetUserId);
    if (!parsedConvId.success || !parsedTargetId.success) {
      res.status(400).json({ error: "Invalid IDs" });
      return;
    }

    const conversationId = parsedConvId.data;
    const targetUserId = parsedTargetId.data;

    try {
      const [actor] = await db
        .select({ role: conversationMembers.role })
        .from(conversationMembers)
        .where(
          and(
            eq(conversationMembers.conversationId, conversationId),
            eq(conversationMembers.userId, userId),
            isNull(conversationMembers.leftAt)
          )
        )
        .limit(1);

      if (!actor) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }

      if (
        targetUserId !== userId &&
        actor.role !== "owner" &&
        actor.role !== "admin"
      ) {
        res.status(403).json({ error: "Only admins can remove other members" });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(conversationMembers)
          .set({ leftAt: new Date() })
          .where(
            and(
              eq(conversationMembers.conversationId, conversationId),
              eq(conversationMembers.userId, targetUserId)
            )
          );

        await tx
          .update(groupInfo)
          .set({ keyEpoch: sql`${groupInfo.keyEpoch} + 1` })
          .where(eq(groupInfo.conversationId, conversationId));
      });

      void notifyConversationMembers(conversationId);
      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Remove member error:", err);
      res.status(500).json({ error: "Unable to remove member" });
    }
  }
);

conversationsRouter.patch(
  "/:id/membership",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.id);
    const parsedBody = membershipPatchSchema.safeParse(req.body);
    if (!parsedId.success || !parsedBody.success) {
      res.status(400).json({ error: "Invalid membership update" });
      return;
    }

    const updateSet: Partial<typeof conversationMembers.$inferInsert> = {};
    if (parsedBody.data.isPinned !== undefined) {
      updateSet.isPinned = parsedBody.data.isPinned;
    }
    if (parsedBody.data.isArchived !== undefined) {
      updateSet.isArchived = parsedBody.data.isArchived;
    }
    if (parsedBody.data.disappearSec !== undefined) {
      updateSet.disappearSec = parsedBody.data.disappearSec;
    }
    if (parsedBody.data.mutedUntil !== undefined) {
      updateSet.mutedUntil = parsedBody.data.mutedUntil
        ? new Date(parsedBody.data.mutedUntil)
        : null;
    }

    try {
      await db
        .update(conversationMembers)
        .set(updateSet)
        .where(
          and(
            eq(conversationMembers.conversationId, parsedId.data),
            eq(conversationMembers.userId, userId),
            isNull(conversationMembers.leftAt)
          )
        );

      const summary = await buildConversationSummary(userId, parsedId.data);
      res.status(200).json({ conversation: summary });
    } catch (err) {
      console.error("Update membership error:", err);
      res.status(500).json({ error: "Unable to update conversation settings" });
    }
  }
);

conversationsRouter.post(
  "/:id/invite",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid conversation ID" });
      return;
    }

    try {
      const [actor] = await db
        .select({ role: conversationMembers.role })
        .from(conversationMembers)
        .where(
          and(
            eq(conversationMembers.conversationId, parsedId.data),
            eq(conversationMembers.userId, userId),
            isNull(conversationMembers.leftAt)
          )
        )
        .limit(1);

      if (!actor || (actor.role !== "owner" && actor.role !== "admin")) {
        res.status(403).json({ error: "Only group admins can create invites" });
        return;
      }

      const inviteToken = crypto.randomBytes(18).toString("base64url");
      const inviteHash = sha256Buffer(inviteToken);

      await db
        .update(groupInfo)
        .set({ inviteHash })
        .where(eq(groupInfo.conversationId, parsedId.data));

      res.status(200).json({ inviteToken });
    } catch (err) {
      console.error("Create invite link error:", err);
      res.status(500).json({ error: "Unable to generate invite" });
    }
  }
);

conversationsRouter.post(
  "/:id/read",
  async (req: Request, res: Response) => {
    const { userId } = req.auth!;
    const parsedId = z.string().uuid().safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({ error: "Invalid conversation ID" });
      return;
    }

    try {
      const now = new Date();
      await withUserTx(userId, async (tx) => {
        const convMsgs = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.conversationId, parsedId.data));

        if (convMsgs.length === 0) return;

        await tx
          .update(messageRecipients)
          .set({
            deliveredAt: sql`COALESCE(${messageRecipients.deliveredAt}, ${now})`,
            readAt: now,
          })
          .where(
            and(
              eq(messageRecipients.recipientId, userId),
              isNull(messageRecipients.readAt),
              inArray(
                messageRecipients.messageId,
                convMsgs.map((m) => m.id)
              )
            )
          );
      });

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("Mark conversation read error:", err);
      res.status(500).json({ error: "Unable to mark conversation read" });
    }
  }
);

export default conversationsRouter;
