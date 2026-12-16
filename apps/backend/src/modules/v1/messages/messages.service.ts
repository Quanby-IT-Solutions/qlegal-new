import { ForbiddenException, Injectable, Logger, NotFoundException, Optional } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import {
	and,
	count,
	desc,
	eq,
	gt,
	ilike,
	inArray,
	isNull,
	lt,
	ne,
	notInArray,
	or,
	sql,
} from "drizzle-orm"

import { DM_MESSAGES_DEFAULT_PAGE_SIZE, formatTicketCode } from "@repo/contracts"
import {
	auditEvents,
	clientProfiles,
	dmConversations,
	dmConversationStaffReads,
	dmMessages,
	dmMessageUserDeletions,
	enpProfiles,
	fileObjects,
	pendingGuestInviteQchatMessages,
	sessionRoomGuestInvites,
	tickets,
	users,
	userWorkspacePresence,
} from "@repo/db/schema"

import { brandForUser, stampSignupBrand } from "@/common/brand/brand-account"
import { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"
import {
	qlegalSessionFallback,
	type QlegalSessionContext,
} from "@/common/session/qlegal-session.types"
import {
	buildDocumentReadyDmBody,
	QUANBY_LEGAL_SYSTEM_SENDER,
	type NotarizationModeLabel,
} from "@/utils/quanby-legal-document-password-message"
import {
	getOrCreateQuanbyLegalSystemUserId,
	isQuanbyLegalSystemUserId,
	QUANBY_LEGAL_SYSTEM_USER_ID,
} from "@/utils/quanby-legal-system-user"

import { EnpPresenceService } from "../events/enp-presence.service"
import { EventsService } from "../events/events.service"
import { isOnlineInWorkspace } from "../events/lib/enp-presence"
import { FilesService } from "../files/files.service"
import { PushSubscriptionsService } from "../push-subscriptions/push-subscriptions.service"
import { dmFileUrlObjectId, dmFileUrlSqlPattern } from "../files/lib/dm-file-url"
import {
	assertClientEnaDmAllowed,
	assertClientEnaDmAllowedForKinds,
	classifyDmParticipant,
	isClientEnaDmPair,
	resolveDmParticipantKind,
	resolveDmParticipantKinds,
	type DmParticipantKind,
} from "./lib/assert-client-ena-dm-allowed"
import { loadDmAudiences, loadDmViewerProjection, loadPlatformRole } from "./lib/dm-pair-projection"
import {
	buildGuestInviteQchatContent,
	guestInviteQchatDedupeKey,
	normalizeInviteEmail,
} from "./lib/guest-invite-qchat"
import { qChatGreetingFor } from "./lib/qchat-greeting"
import {
	buildDmViewerProjection,
	CLIENT_VIEW,
	deskAliasForRole,
	deskRoleForAlias,
	groupConversationsByDeskAlias,
	isDeskPlatformRole,
	isDmStaffAudience,
	isQlegalTeamPeerId,
	isStaffPlatformRole,
	isTeamPlatformRole,
	projectDmDisplayName,
	projectDmMessage,
	projectDmPeerEmail,
	projectDmSenderName,
	projectDmUserId,
	QLEGAL_TEAM_PEER_ID,
	UNKNOWN_PEER_USER_ID,
	type DeskRole,
	type DmAudienceConversation,
	type DmViewerProjection,
} from "./lib/staff-projection"
import {
	QUANBY_TECH_SUPPORT_DISPLAY_NAME,
	resolveSupportPeerDisplayName,
	resolveSupportPeerTag,
} from "./lib/support-peer-display"
import {
	canAccessConversation,
	contentForViewer,
	conversationPeerFor,
	customerAttachmentFileName,
	isFilenameOnlyCaption,
	isTeamSideViewer,
	manilaYmd,
	previewForViewer,
	projectReplyTo,
	projectTeamMessageFields,
	staffSenderSnapshot,
} from "./lib/team-thread"

const MESSAGE_BLOCKED_ERROR_CODE = "MESSAGE_BLOCKED"

/** One-shot identity for the welcome DM. Never derived from the words (`SET-3`). */
const WELCOME_DEDUPE_KEY = "welcome"
const QCHAT_GREETING_DEDUPE_KEY = "qchat-greeting"
const QCHAT_GREETING_REPEAT_AFTER_MS = 30 * 60 * 1000

const QCHAT_FAQ_ANSWERS: Record<string, string> = {
	"What happens if an ENP's commission expires, is suspended, or revoked?":
		"QLegal Partner status and platform authority depend on maintaining an active ENP commission. If an ENP's commission expires, is suspended, or revoked, QLegal may place the ENP's electronic notarization access on hold until the applicable requirements are satisfied. Please contact the Electronic Notarial Admin for case-specific guidance.",
	"What factors can cause delays in the processing time of a notarization?":
		"Processing times can vary based on document complexity, identity and document verification requirements, ENP availability, and whether the initial submission is complete. Providing complete and accurate information helps avoid additional back-and-forth.",
	"Are Qredits refundable if a session is cancelled?":
		"Once payment has been made, the platform fee and applicable eDST fees are non-refundable. Notarial service fees are also non-refundable; however, you may reschedule your appointment or choose another service offered by your ENP and apply your payment toward the new booking. Check the Payment Instructions & Policy of the ENP when you Review Quote.",
	"Are QRedits refundable if a session is cancelled?":
		"Once payment has been made, the platform fee and applicable eDST fees are non-refundable. Notarial service fees are also non-refundable; however, you may reschedule your appointment or choose another service offered by your ENP and apply your payment toward the new booking. Check the Payment Instructions & Policy of the ENP when you Review Quote.",
	"What should a user do if they encounter identity verification or liveness check issues?":
		"The system uses secure KYC and liveness checks to confirm that the user is a live individual who matches their identification. If you encounter an issue, check your camera, lighting, connection, and ID image, then retry. Human ENPs remain essential for validating identity, so contact the ENP or support team if the issue continues.",
	"Can a notarization session still proceed if a participant or witness is located outside the Philippines?":
		"It may be possible, but it depends on applicable Supreme Court rules, successful identity verification, the ENP's authority, and the ENP's acceptance of the arrangement. Please confirm the circumstances with the ENP before proceeding.",
}

function sortedUserPair(a: string, b: string): [string, string] {
	return a < b ? [a, b] : [b, a]
}

function convKeyFor(a: string, b: string): string {
	const [l, h] = sortedUserPair(a, b)
	return `${l}:${h}`
}

function isCompleteEmail(value: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

/** Name or email suggestions. Two characters avoids listing the whole directory. */
function memberSearchPattern(query: string): string | null {
	const term = query
		.trim()
		.toLowerCase()
		.replace(/[%_\\]/g, "")
	if (term.length < 2) return null
	return `%${term}%`
}

function isScAccredited(status: string | null | undefined): boolean {
	const value = status?.trim().toLowerCase() ?? ""
	return value === "active" || value === "accredited"
}

function profileLocation(cityProvince: string | null | undefined): string {
	const trimmed = cityProvince?.trim()
	return trimmed || "Philippines"
}

@Injectable()
export class MessagesService {
	private readonly logger = new Logger(MessagesService.name)

	constructor(
		private readonly events: EventsService,
		private readonly contentFilter: ContentFilterService,
		@Optional() private readonly enpPresence?: EnpPresenceService,
		/** Shared-document attachments: whether the sender may open the file (reviewer MED). */
		@Optional() private readonly files?: FilesService,
		/** Closed-tab Web Push for new messages (off when the VAPID env vars are unset). */
		@Optional() private readonly push?: PushSubscriptionsService
	) {}

	getFilterTerms() {
		return this.contentFilter.getActiveTerms()
	}

	/**
	 * Unread counts for many conversations in one grouped query (the per-conversation
	 * variant was an N+1 on GET /conversations). The viewer's last-read column depends
	 * on which side of the pair they are, so the cutoff is a per-row CASE.
	 */
	private async unreadCountsFor(
		conversationIds: string[],
		viewerUserId: string
	): Promise<Map<string, number>> {
		if (conversationIds.length === 0) return new Map()
		const rows = await db
			.select({ conversationId: dmMessages.conversationId, n: count() })
			.from(dmMessages)
			.innerJoin(dmConversations, eq(dmConversations.id, dmMessages.conversationId))
			.where(
				and(
					inArray(dmMessages.conversationId, conversationIds),
					or(
						ne(dmMessages.senderUserId, viewerUserId),
						eq(dmMessages.type, "system"),
						eq(dmMessages.type, "notification")
					),
					// T-008 §6.2: on a team thread staff count only customer messages (team-side
					// replies, including a teammate's, are never "unread" for staff).
					sql`(${dmConversations.kind} <> 'team' or ${dmConversations.customerUserId} = ${viewerUserId} or ${dmMessages.senderUserId} = ${dmConversations.customerUserId})`,
					gt(
						dmMessages.createdAt,
						sql`coalesce(case when ${dmConversations.kind} = 'team' and ${dmConversations.customerUserId} <> ${viewerUserId} then (select ${dmConversationStaffReads.lastReadAt} from ${dmConversationStaffReads} where ${dmConversationStaffReads.conversationId} = ${dmConversations.id} and ${dmConversationStaffReads.staffUserId} = ${viewerUserId}) when ${dmConversations.lowUserId} = ${viewerUserId} then ${dmConversations.lowUserLastReadAt} else ${dmConversations.highUserLastReadAt} end, 'epoch'::timestamp)`
					)
				)
			)
			.groupBy(dmMessages.conversationId)
		return new Map(rows.map(row => [row.conversationId, Number(row.n)]))
	}

	/** Message ids the viewer deleted for themselves; fetched once per request, not per conversation. */
	private async hiddenMessageIdsFor(viewerUserId: string): Promise<string[]> {
		const rows = await db
			.select({ messageId: dmMessageUserDeletions.messageId })
			.from(dmMessageUserDeletions)
			.where(eq(dmMessageUserDeletions.userId, viewerUserId))
		return rows.map(row => row.messageId)
	}

	/** Newest message each conversation still shows the viewer, one DISTINCT ON query for all. */
	private async lastVisibleMessagesFor(
		conversationIds: string[],
		hiddenMessageIds: string[]
	): Promise<Map<string, { content: string; customerFileName: string | null; createdAt: Date }>> {
		if (conversationIds.length === 0) return new Map()
		const rows = await db
			.selectDistinctOn([dmMessages.conversationId], {
				conversationId: dmMessages.conversationId,
				content: dmMessages.content,
				customerFileName: dmMessages.customerFileName,
				createdAt: dmMessages.createdAt,
			})
			.from(dmMessages)
			.where(
				and(
					inArray(dmMessages.conversationId, conversationIds),
					hiddenMessageIds.length > 0 ? notInArray(dmMessages.id, hiddenMessageIds) : undefined
				)
			)
			.orderBy(dmMessages.conversationId, desc(dmMessages.createdAt))
		return new Map(
			rows.map(row => [
				row.conversationId,
				{ content: row.content, customerFileName: row.customerFileName, createdAt: row.createdAt },
			])
		)
	}

	private async assertSuperAdmin(userId: string): Promise<void> {
		const [user] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (user?.platformRole !== "super_admin") {
			throw new ForbiddenException("Only Superadmin can manage QChat conversations and messages")
		}
	}

	/**
	 * T-008 §6.1: loads a conversation the viewer may use. Direct threads: the two participants.
	 * Team threads: the customer or any current super_admin / Operations Admin.
	 */
	private async loadAccessibleConversation(viewerUserId: string, conversationId: string) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.id, conversationId))
			.limit(1)
		if (!conv) throw new NotFoundException(`Conversation ${conversationId} not found`)
		const platformRole = conv.kind === "team" ? await loadPlatformRole(viewerUserId) : null
		if (!canAccessConversation({ userId: viewerUserId, platformRole }, conv)) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}
		return conv
	}

	/** Active super admins and Operations Admins (team-thread fan-out, T-008 §6.3). */
	/**
	 * T-008: whether `userId` may still see `conv` with their current DB role. Direct threads are
	 * the pair's by definition; a team thread re-checks the role (a demoted staff member can't).
	 */
	private async stillHasAccess(
		userId: string,
		conv: Parameters<typeof canAccessConversation>[1]
	): Promise<boolean> {
		if (conv.kind !== "team") return true
		// Runs after the message is stored: a lookup failure means "no access" (fail closed), logged,
		// never an error for the sender.
		try {
			return canAccessConversation({ userId, platformRole: await loadPlatformRole(userId) }, conv)
		} catch (error) {
			this.logger.warn(
				`QChat access re-check failed for ${userId}; skipping their team-thread event: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
			return false
		}
	}

	private async teamStaffUserIds(): Promise<string[]> {
		const rows = await db
			.select({ id: users.id })
			.from(users)
			.where(and(isNull(users.deletedAt), inArray(users.platformRole, ["super_admin", "maxwell"])))
		return rows.map(row => row.id)
	}

	/**
	 * Team-thread read state. Staff use their own cursor; the customer sees an aggregate "seen
	 * by the team" (latest staff read, no reader id).
	 */
	private async teamReadThrough(
		conv: typeof dmConversations.$inferSelect,
		viewerUserId: string
	): Promise<{ mine: Date; peer: Date }> {
		const customerCursor =
			(conv.customerUserId === conv.lowUserId ? conv.lowUserLastReadAt : conv.highUserLastReadAt) ??
			new Date(0)
		const reads = await db
			.select({
				staffUserId: dmConversationStaffReads.staffUserId,
				lastReadAt: dmConversationStaffReads.lastReadAt,
			})
			.from(dmConversationStaffReads)
			.where(eq(dmConversationStaffReads.conversationId, conv.id))
		if (conv.customerUserId === viewerUserId) {
			const latest = reads.reduce(
				(max, r) => (r.lastReadAt > max ? r.lastReadAt : max),
				new Date(0)
			)
			return { mine: customerCursor, peer: latest }
		}
		const own = reads.find(r => r.staffUserId === viewerUserId)?.lastReadAt ?? new Date(0)
		return { mine: own, peer: customerCursor }
	}

	private systemMessageSenderName(type: (typeof dmMessages.$inferSelect)["type"]): string | null {
		return type === "system" || type === "notification" ? QUANBY_LEGAL_SYSTEM_SENDER : null
	}

	private async ensureConversationForUsers(
		userA: string,
		userB: string
	): Promise<typeof dmConversations.$inferSelect> {
		// Support conversations are one shared room per customer. The first staff account
		// remains in low/high for legacy pair semantics, while the team fields make every
		// current superadmin and Operations Admin an audience of the same room.
		const participantRows = await db
			.select({ id: users.id, platformRole: users.platformRole })
			.from(users)
			.where(inArray(users.id, [userA, userB]))
		const roleById = new Map(participantRows.map(row => [row.id, row.platformRole] as const))
		const userARole = roleById.get(userA)
		const userBRole = roleById.get(userB)
		// Exactly one side must be team staff. Two team staff (super admin <-> Operations Admin)
		// keep a private direct thread; they already share every customer's team thread.
		const userAIsTeam = isTeamPlatformRole(userARole)
		const userBIsTeam = isTeamPlatformRole(userBRole)
		const customerUserId =
			userAIsTeam && !userBIsTeam ? userB : userBIsTeam && !userAIsTeam ? userA : null
		const findTeamConversation = async () => {
			if (!customerUserId) return undefined
			const [teamConversation] = await db
				.select()
				.from(dmConversations)
				.where(
					and(
						eq(dmConversations.kind, "team"),
						eq(dmConversations.customerUserId, customerUserId),
						isNull(dmConversations.mergedIntoConversationId)
					)
				)
				.limit(1)
			return teamConversation
		}
		const teamConversation = await findTeamConversation()
		if (teamConversation) return teamConversation

		const key = convKeyFor(userA, userB)
		const findByKey = async () => {
			const [row] = await db
				.select()
				.from(dmConversations)
				.where(eq(dmConversations.convKey, key))
				.limit(1)
			return row
		}
		const existing = await findByKey()
		if (existing) {
			if (customerUserId && existing.kind === "direct") {
				try {
					const [converted] = await db
						.update(dmConversations)
						.set({ kind: "team", customerUserId, updatedAt: new Date() })
						.where(eq(dmConversations.id, existing.id))
						.returning()
					return converted ?? existing
				} catch (error) {
					// Another staff member's request made this customer's team thread first.
					if (!isUniqueViolation(error)) throw error
					return (await findTeamConversation()) ?? existing
				}
			}
			return existing
		}

		const now = new Date()
		const [low, high] = sortedUserPair(userA, userB)
		const [inserted] = await db
			.insert(dmConversations)
			.values({
				convKey: key,
				lowUserId: low,
				highUserId: high,
				...(customerUserId ? { kind: "team" as const, customerUserId } : {}),
				createdAt: now,
				updatedAt: now,
			})
			// Two staff opening the same customer's Tech Support at once race on the one-team-
			// thread-per-customer index (or the pair key): the loser reuses the winner's row
			// instead of surfacing a unique-violation 500.
			.onConflictDoNothing()
			.returning()
		if (inserted) return inserted
		const winner = (await findTeamConversation()) ?? (await findByKey())
		if (!winner) throw new Error("Failed to create DM conversation")
		return winner
	}

	/** Creates the private contact relationship used by QChat. */
	async ensureDirectContact(userA: string, userB: string): Promise<void> {
		if (!userA || !userB || userA === userB) return
		await this.ensureConversationForUsers(userA, userB)
	}

	private async assertDirectPeerAllowed(viewerUserId: string, peerUserId: string): Promise<void> {
		// Registered members can message each other. ENA and secretary limits still apply.
		await assertClientEnaDmAllowed(viewerUserId, peerUserId)
	}

	/**
	 * T-008 QA: a team thread is gated by canAccessConversation (loadAccessibleConversation), so the
	 * client/ENA pair rule doesn't apply there: it refused e.g. a maxwell with a client profile
	 * posting to a firm sub_org_admin customer. The secretary limit still applies (unchanged from
	 * dev). Direct threads keep the full pair rule.
	 */
	private async assertConversationPeerAllowed(
		conv: { kind: string },
		viewerUserId: string,
		peerUserId: string
	): Promise<void> {
		if (conv.kind === "team") {
			const kinds = await resolveDmParticipantKinds([viewerUserId, peerUserId])
			if (kinds.get(viewerUserId) !== "secretary" && kinds.get(peerUserId) !== "secretary") return
		}
		await this.assertDirectPeerAllowed(viewerUserId, peerUserId)
	}

	/**
	 * Notify ENP + principal that a notarized document is ready in Signed.
	 * No open-password is included — sealed PDFs are not password-protected in-app.
	 */
	async postDocumentReadySystemMessage(args: {
		enpUserId: string
		principalUserId: string | null
		documentTitle: string
		notarizationMode?: NotarizationModeLabel | null
		isPreSigned?: boolean | null
		/** When set, dedupes per project so body copy changes do not re-post. */
		projectId?: string | null
	}): Promise<boolean> {
		const enpUserId = args.enpUserId.trim()
		const principalUserId = args.principalUserId?.trim() || ""
		const projectId = args.projectId?.trim() || ""

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		const content = buildDocumentReadyDmBody(args.documentTitle, {
			notarizationMode: args.notarizationMode,
			isPreSigned: args.isPreSigned,
		})
		const dedupeKey = projectId ? `notarized-document-ready:${projectId}` : undefined

		const recipients = new Set<string>()
		if (enpUserId) recipients.add(enpUserId)
		if (principalUserId) recipients.add(principalUserId)

		let posted = false
		for (const recipientUserId of recipients) {
			if (!recipientUserId || recipientUserId === systemUserId) continue
			const delivered = await this.postQuanbyLegalSystemDm({
				systemUserId,
				recipientUserId,
				content,
				dedupeKey,
			})
			posted = posted || delivered
		}

		return posted
	}

	/** @deprecated Use {@link postDocumentReadySystemMessage}. */
	async postDocumentPasswordSystemMessage(args: {
		enpUserId: string
		principalUserId: string | null
		documentTitle: string
		documentPassword?: string
		notarizationMode?: NotarizationModeLabel | null
		isPreSigned?: boolean | null
		projectId?: string | null
	}): Promise<boolean> {
		return this.postDocumentReadySystemMessage(args)
	}

	/**
	 * T-015: tell the ENP and the principal that a corrected copy was issued (reason, new code,
	 * verify link). The issuer is never named. Idempotent per content, like the password notice.
	 */
	async postDocumentRevisionSystemMessage(args: {
		enpUserId: string
		principalUserId: string | null
		documentTitle: string
		reason: string
		newCode: string
		previousCode: string
		verifyUrl: string
		/** T-015b (D5): changed certificate field names only, never values. */
		certificateLine?: string | null
	}): Promise<boolean> {
		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		const title = args.documentTitle.trim() || "Notarized document"
		const content = [
			"Corrected copy issued",
			"",
			`A corrected copy of "${title}" was issued.`,
			...(args.certificateLine ? [args.certificateLine] : []),
			`Reason: ${args.reason.trim()}`,
			`New verification code: ${args.newCode}`,
			args.verifyUrl,
			"",
			`The previous copy ${args.previousCode} remains on record and now shows as superseded.`,
		].join("\n")
		const recipients = new Set<string>()
		if (args.enpUserId.trim()) recipients.add(args.enpUserId.trim())
		if (args.principalUserId?.trim()) recipients.add(args.principalUserId.trim())
		let posted = false
		for (const recipientUserId of recipients) {
			if (recipientUserId === systemUserId) continue
			const delivered = await this.postQuanbyLegalSystemDm({
				systemUserId,
				recipientUserId,
				content,
			})
			posted = posted || delivered
		}
		return posted
	}

	/** System DM with the commission hearing lobby link (Quanby Legal chat parity). */
	async postCommissionHearingInviteSystemMessage(args: {
		applicantUserId: string
		enaName: string
		lobbyUrl: string
		scheduledAtLabel?: string | null
		/** `scheduled` = ENA just booked the hearing; `join` = session open / invite to enter. */
		kind?: "scheduled" | "join"
	}): Promise<boolean> {
		const recipientUserId = args.applicantUserId.trim()
		const lobbyUrl = args.lobbyUrl.trim()
		if (!recipientUserId || !lobbyUrl) return false

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		if (recipientUserId === systemUserId) return false

		const when = args.scheduledAtLabel?.trim()
		const kind = args.kind ?? "join"
		const title =
			kind === "scheduled"
				? "Commission summary hearing scheduled"
				: "Commission summary hearing invite"
		const lead =
			kind === "scheduled"
				? `${args.enaName.trim() || "Your Electronic Notary Administrator"} scheduled your virtual summary hearing.`
				: `${args.enaName.trim() || "Your Electronic Notary Administrator"} invited you to join your virtual summary hearing.`
		const content = [
			title,
			"",
			lead,
			when ? `Scheduled for: ${when}` : "The hearing session is open — join when you are ready.",
			"",
			"Open the lobby, complete identity and location checks, then enter the hearing:",
			lobbyUrl,
		].join("\n")

		return this.postQuanbyLegalSystemDm({
			systemUserId,
			recipientUserId,
			content,
		})
	}

	/**
	 * One-time welcome notification DM, in the brand the user came through (`SET-3`).
	 * Called after MFA success or MFA-free login; the `welcome` key keeps it one-shot.
	 * Returns true only when a new DM was inserted (caller may then send welcome email).
	 */
	async postWelcomeSystemMessage(recipientUserId: string): Promise<boolean> {
		const userId = recipientUserId.trim()
		if (!userId) return false

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		if (userId === systemUserId) return false

		// The door this account arrived through, remembered for the work that happens later
		// with no request attached to read it from.
		const brand = await brandForUser(userId)
		await stampSignupBrand(userId, brand)

		// The words are free to change: `dedupeKey` is what makes this one-shot, not the text.
		const content = [
			`Welcome to ${brand.name}.`,
			"",
			"Thank you for signing up. Your account is ready — you can book notarization sessions, manage documents, and more from your dashboard.",
		].join("\n")

		return this.postQuanbyLegalSystemDm({
			systemUserId,
			recipientUserId: userId,
			content,
			dedupeKey: WELCOME_DEDUPE_KEY,
		})
	}

	/**
	 * Sends a normal (non-system) DM from one user to another, creating the
	 * conversation if needed. Used when an ENP should message a principal from
	 * their own chat account (e.g. IEN signing links).
	 */
	async sendDirectTextMessage(args: {
		senderUserId: string
		recipientUserId: string
		content: string
	}): Promise<boolean> {
		const senderUserId = args.senderUserId.trim()
		const recipientUserId = args.recipientUserId.trim()
		const content = args.content.trim()
		if (!senderUserId || !recipientUserId || !content) return false
		if (senderUserId === recipientUserId) return false
		if (isQuanbyLegalSystemUserId(senderUserId) || isQuanbyLegalSystemUserId(recipientUserId)) {
			return false
		}

		const [peer] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.id, recipientUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!peer) return false

		const conv = await this.ensureConversationForUsers(senderUserId, recipientUserId)
		await this.sendMessage(senderUserId, {
			conversationId: conv.id,
			content,
			type: "text",
		})
		return true
	}

	/**
	 * Sends the invite link as a text DM from the inviter, or stores it as pending
	 * when the invitee does not yet have an account. Idempotent per dedupe key.
	 */
	async deliverGuestInviteLink(args: {
		senderUserId: string
		recipientEmail: string
		appointmentId: string
		appointmentTitle?: string | null
		intendedRole?: "principal" | "witness"
		inviteKind: "meeting" | "signing"
		joinUrl: string
		rescheduled?: boolean
	}): Promise<"sent" | "pending" | "skipped"> {
		const senderUserId = args.senderUserId.trim()
		const recipientEmail = normalizeInviteEmail(args.recipientEmail)
		const joinUrl = args.joinUrl.trim()
		if (!senderUserId || !recipientEmail || !joinUrl || !args.appointmentId.trim()) {
			return "skipped"
		}
		if (isQuanbyLegalSystemUserId(senderUserId)) return "skipped"

		const content = buildGuestInviteQchatContent({
			appointmentTitle: args.appointmentTitle,
			intendedRole: args.intendedRole,
			joinUrl,
			rescheduled: args.rescheduled,
		})
		const dedupeKey = guestInviteQchatDedupeKey({
			appointmentId: args.appointmentId,
			recipientEmail,
			inviteKind: args.inviteKind,
			joinUrl,
		})

		const [recipient] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(sql`lower(${users.email}) = ${recipientEmail}`, isNull(users.deletedAt)))
			.limit(1)

		if (recipient) {
			if (recipient.id === senderUserId) return "skipped"
			const [sender] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, senderUserId))
				.limit(1)
			const posted = await this.postAutomatedQChatMessage({
				senderUserId,
				recipientUserId: recipient.id,
				senderName: sender?.name?.trim() || "Someone",
				content,
				dedupeKey,
				type: "text",
			})
			return posted ? "sent" : "skipped"
		}

		await db
			.insert(pendingGuestInviteQchatMessages)
			.values({
				recipientEmail,
				senderUserId,
				appointmentId: args.appointmentId,
				joinUrl,
				content,
				dedupeKey,
				intendedRole: args.intendedRole ?? null,
			})
			.onConflictDoNothing({ target: pendingGuestInviteQchatMessages.dedupeKey })
		return "pending"
	}

	/** Delivers any pending invite-link DMs after the invitee signs up or signs in. */
	async deliverPendingGuestInviteQchat(userId: string, email: string): Promise<number> {
		const recipientUserId = userId.trim()
		if (!recipientUserId || isQuanbyLegalSystemUserId(recipientUserId)) return 0

		const [account] = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(and(eq(users.id, recipientUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!account) return 0

		const emails = [
			...new Set(
				[normalizeInviteEmail(email), normalizeInviteEmail(account.email)].filter(Boolean)
			),
		]
		if (emails.length === 0) return 0

		const pending = await db
			.select()
			.from(pendingGuestInviteQchatMessages)
			.where(
				and(
					isNull(pendingGuestInviteQchatMessages.deliveredAt),
					inArray(pendingGuestInviteQchatMessages.recipientEmail, emails)
				)
			)

		let delivered = 0
		for (const row of pending) {
			if (row.senderUserId === recipientUserId) {
				await db
					.update(pendingGuestInviteQchatMessages)
					.set({ deliveredAt: new Date() })
					.where(eq(pendingGuestInviteQchatMessages.id, row.id))
				continue
			}
			try {
				const [sender] = await db
					.select({ name: users.name })
					.from(users)
					.where(eq(users.id, row.senderUserId))
					.limit(1)
				await this.postAutomatedQChatMessage({
					senderUserId: row.senderUserId,
					recipientUserId,
					senderName: sender?.name?.trim() || "Someone",
					content: row.content,
					dedupeKey: row.dedupeKey,
					type: "text",
				})
				await db
					.update(pendingGuestInviteQchatMessages)
					.set({ deliveredAt: new Date() })
					.where(eq(pendingGuestInviteQchatMessages.id, row.id))
				delivered += 1
			} catch {
				// Leave the row pending so a later login can retry.
			}
		}

		const now = new Date()
		await db
			.update(sessionRoomGuestInvites)
			.set({ inviteeUserId: recipientUserId, updatedAt: now })
			.where(
				and(
					isNull(sessionRoomGuestInvites.inviteeUserId),
					inArray(sessionRoomGuestInvites.inviteeEmail, emails)
				)
			)

		return delivered
	}

	private async postQuanbyLegalSystemDm(args: {
		systemUserId: string
		recipientUserId: string
		content: string
		/**
		 * What this message *is* — `welcome`, and whatever follows it (`SET-3`).
		 *
		 * **The identity of a one-shot message, which its words are not.** Dedupe used to
		 * compare `content`, so any edit to the text re-delivered the message to every user
		 * who already had it: a typo fix, a punctuation change, or naming the brand the user
		 * signed up under would each have greeted everyone a second time. Omitted for
		 * messages that are not one-shot, which keep comparing content — two identical
		 * hearing invites really are the same invite.
		 */
		dedupeKey?: string
	}): Promise<boolean> {
		const conv = await this.ensureConversationForUsers(args.systemUserId, args.recipientUserId)

		const [existing] = await db
			.select({ id: dmMessages.id })
			.from(dmMessages)
			.where(
				and(
					eq(dmMessages.conversationId, conv.id),
					eq(dmMessages.senderUserId, args.systemUserId),
					eq(dmMessages.type, "notification"),
					args.dedupeKey
						? eq(dmMessages.dedupeKey, args.dedupeKey)
						: eq(dmMessages.content, args.content)
				)
			)
			.limit(1)
		if (existing) return false

		const now = new Date()
		const [inserted] = await db
			.insert(dmMessages)
			.values({
				conversationId: conv.id,
				senderUserId: args.systemUserId,
				type: "notification",
				content: args.content,
				fileUrl: null,
				dedupeKey: args.dedupeKey ?? null,
				senderKind: "automation",
				createdAt: now,
			})
			.returning()
		if (!inserted) return false

		const preview = args.content.length > 100 ? `${args.content.slice(0, 100)}…` : args.content
		await db
			.update(dmConversations)
			.set({
				lastMessagePreview: preview,
				lastMessageAt: now,
				updatedAt: now,
			})
			.where(eq(dmConversations.id, conv.id))

		const dto = {
			id: inserted.id,
			conversationId: conv.id,
			senderId: args.systemUserId,
			senderName: QUANBY_LEGAL_SYSTEM_SENDER,
			type: inserted.type,
			content: inserted.content,
			fileUrl: null,
			ticketId: null,
			ticketCode: null,
			isRead: false,
			isDeletedForEveryone: false,
			replyTo: null,
			createdAt: inserted.createdAt.toISOString(),
			updatedAt: inserted.createdAt.toISOString(),
		}

		this.events.emitToDm(conv.id, "dm:message", dto)
		for (const participantId of [conv.lowUserId, conv.highUserId]) {
			this.events.emitToUser(participantId, "dm:conversation-updated", {
				conversationId: conv.id,
				lastMessagePreview: preview,
				lastMessageAt: now.toISOString(),
			})
		}

		return true
	}

	private mapConversation(
		conv: typeof dmConversations.$inferSelect,
		names: Map<string, string>,
		verifiedByUserId: Map<string, boolean>,
		supportTagsByUserId: Map<string, string | null>,
		kindsByUserId: Map<string, DmParticipantKind>,
		unreadCount: number,
		lastVisibleMessage: {
			content: string
			customerFileName?: string | null
			createdAt: Date
		} | null,
		// T-009 L1: fail closed. Without an explicit projection this is the client view.
		projection: DmViewerProjection = CLIENT_VIEW
	): {
		id: string
		participantIds: string[]
		participantNames: string[]
		participantSupportTags: (string | null)[]
		participantKinds: DmParticipantKind[]
		participantVerified: boolean[]
		lastMessagePreview: string | null
		lastMessageAt: string | null
		superAdminArchivedAt: string | null
		superAdminDeletedAt: string | null
		unreadCount: number
		kind: "direct" | "team"
		createdAt: string
		updatedAt: string
	} {
		return {
			id: conv.id,
			participantIds: [
				projectDmUserId(conv.lowUserId, projection),
				projectDmUserId(conv.highUserId, projection),
			],
			// T-008 (Ken): a team thread's team side is the team for a customer-side viewer.
			participantNames: [
				projectDmDisplayName(conv.lowUserId, names.get(conv.lowUserId) ?? "User", projection),
				projectDmDisplayName(conv.highUserId, names.get(conv.highUserId) ?? "User", projection),
			],
			participantSupportTags: [
				supportTagsByUserId.get(conv.lowUserId) ?? null,
				supportTagsByUserId.get(conv.highUserId) ?? null,
			],
			participantKinds: [
				kindsByUserId.get(conv.lowUserId) ?? "other",
				kindsByUserId.get(conv.highUserId) ?? "other",
			],
			participantVerified: [
				verifiedByUserId.get(conv.lowUserId) ?? false,
				verifiedByUserId.get(conv.highUserId) ?? false,
			],
			// T-008 review M1: a customer sees the client-facing file name here too.
			lastMessagePreview: lastVisibleMessage
				? contentForViewer(lastVisibleMessage, projection.viewerIsStaff)
				: null,
			lastMessageAt: lastVisibleMessage?.createdAt.toISOString() ?? null,
			// T-008 §6.3: a team thread's archive is team-wide.
			superAdminArchivedAt:
				(conv.kind === "team" ? conv.teamArchivedAt : conv.superAdminArchivedAt)?.toISOString() ??
				null,
			superAdminDeletedAt: conv.superAdminDeletedAt?.toISOString() ?? null,
			unreadCount,
			kind: conv.kind,
			createdAt: conv.createdAt.toISOString(),
			updatedAt: conv.updatedAt.toISOString(),
		}
	}

	/** Single-conversation variant for open/create flows: same lookups, one conversation. */
	private async loadAndMapConversation(
		conv: typeof dmConversations.$inferSelect,
		viewerUserId: string,
		names: Map<string, string>,
		verifiedByUserId: Map<string, boolean>,
		supportTagsByUserId: Map<string, string | null>,
		kindsByUserId: Map<string, DmParticipantKind>,
		rolesByUserId?: Map<string, (typeof users.$inferSelect)["platformRole"] | null>
	) {
		// T-009 L1: fail closed. Without roles from the caller, load them so desk ids are aliased
		// and an unknown viewer gets the client view, never the staff view.
		const projection =
			rolesByUserId &&
			[viewerUserId, conv.lowUserId, conv.highUserId].every(id => rolesByUserId.has(id))
				? buildDmViewerProjection(viewerUserId, rolesByUserId, conv)
				: await loadDmViewerProjection(viewerUserId, [conv.lowUserId, conv.highUserId], conv)
		const [unreadCounts, hiddenMessageIds] = await Promise.all([
			this.unreadCountsFor([conv.id], viewerUserId),
			this.hiddenMessageIdsFor(viewerUserId),
		])
		const lastMessages = await this.lastVisibleMessagesFor([conv.id], hiddenMessageIds)
		return this.mapConversation(
			conv,
			names,
			verifiedByUserId,
			supportTagsByUserId,
			kindsByUserId,
			unreadCounts.get(conv.id) ?? 0,
			lastMessages.get(conv.id) ?? null,
			projection
		)
	}

	private mapDmPeer(
		peer: {
			id: string
			name: string
			email: string
			platformRole: (typeof users.$inferSelect)["platformRole"] | null
			clientIdentityStatus: string | null
			enpIdentityStatus: string | null
		},
		existingConversationId: string | null,
		// T-009 L1: fail closed. Without an explicit projection this is the client view.
		projection: DmViewerProjection = CLIENT_VIEW
	) {
		// T-009 M3: a non-staff viewer sees every desk account under its desk alias id.
		const deskAlias = projection.viewerIsStaff ? null : deskAliasForRole(peer.platformRole)
		return {
			id: deskAlias ?? peer.id,
			name: resolveSupportPeerDisplayName(peer.platformRole, peer.name),
			email: projectDmPeerEmail(peer.email, peer.platformRole, projection),
			isVerified: Boolean(
				peer.clientIdentityStatus === "verified" || peer.enpIdentityStatus === "verified"
			),
			existingConversationId,
			supportTag: resolveSupportPeerTag(peer.platformRole),
		}
	}

	private async getUsersMeta(userIds: string[]) {
		if (userIds.length === 0) {
			return {
				namesByUserId: new Map<string, string>(),
				verifiedByUserId: new Map<string, boolean>(),
				supportTagsByUserId: new Map<string, string | null>(),
				kindsByUserId: new Map<string, DmParticipantKind>(),
				rolesByUserId: new Map<string, (typeof users.$inferSelect)["platformRole"] | null>(),
			}
		}

		const rows = await db
			.select({
				id: users.id,
				name: users.name,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
				hasClientProfile: clientProfiles.userId,
				hasEnpProfile: enpProfiles.userId,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(inArray(users.id, userIds))

		const namesByUserId = new Map(
			rows.map(row => [
				row.id,
				isQuanbyLegalSystemUserId(row.id)
					? QUANBY_LEGAL_SYSTEM_SENDER
					: resolveSupportPeerDisplayName(row.platformRole, row.name),
			])
		)
		const supportTagsByUserId = new Map(
			rows.map(row => [row.id, resolveSupportPeerTag(row.platformRole)])
		)
		const verifiedByUserId = new Map(
			rows.map(row => [
				row.id,
				Boolean(row.clientIdentityStatus === "verified" || row.enpIdentityStatus === "verified"),
			])
		)
		const kindsByUserId = new Map(
			rows.map(
				row =>
					[
						row.id,
						isQuanbyLegalSystemUserId(row.id) ? "other" : classifyDmParticipant(row),
					] as const
			)
		)

		const rolesByUserId = new Map<string, (typeof users.$inferSelect)["platformRole"] | null>(
			rows.map(row => [row.id, row.platformRole])
		)

		return { namesByUserId, verifiedByUserId, supportTagsByUserId, kindsByUserId, rolesByUserId }
	}

	/** Who `viewerUserId` is, and which of `otherUserIds` are super admins (T-009 Fix A). */
	private dmProjectionFor(
		viewerUserId: string,
		otherUserIds: string[],
		conv?: DmAudienceConversation
	): Promise<DmViewerProjection> {
		return loadDmViewerProjection(viewerUserId, otherUserIds, conv)
	}

	async listConversations(viewerUserId: string) {
		const [viewer] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, viewerUserId))
			.limit(1)
		const isSuperAdmin = viewer?.platformRole === "super_admin"
		const isTeamStaff = isSuperAdmin || viewer?.platformRole === "maxwell"
		const fetched = await db
			.select()
			.from(dmConversations)
			.where(
				and(
					// T-008 §6.4: legacy threads merged into a team thread are read through it.
					isNull(dmConversations.mergedIntoConversationId),
					or(
						eq(dmConversations.lowUserId, viewerUserId),
						eq(dmConversations.highUserId, viewerUserId),
						eq(dmConversations.customerUserId, viewerUserId),
						isTeamStaff ? eq(dmConversations.kind, "team") : undefined
					)
				)
			)
			.orderBy(desc(dmConversations.lastMessageAt), desc(dmConversations.updatedAt))
		const rows = fetched.filter(row =>
			canAccessConversation({ userId: viewerUserId, platformRole: viewer?.platformRole }, row)
		)
		const peerIds = [...new Set(rows.map(row => conversationPeerFor(viewerUserId, row)))]
		// One batched lookup for viewer + every peer — this was an N+1 (one query per peer,
		// then two more per conversation inside the allowed-peer check).
		const peerKindById = await resolveDmParticipantKinds([viewerUserId, ...peerIds])
		const viewerKind = peerKindById.get(viewerUserId) ?? "other"
		const visibleRows = rows.filter(row => {
			if (isSuperAdmin && row.superAdminDeletedAt) return false
			// T-008 QA: no client/ENA pair rule in team threads (canAccessConversation gates them).
			if (row.kind === "team") return true
			const peerId = conversationPeerFor(viewerUserId, row)
			const peerKind = peerKindById.get(peerId) ?? "other"
			return !isClientEnaDmPair(viewerKind, peerKind)
		})
		const allowedRows: typeof rows = []
		for (const row of visibleRows) {
			const peerId = conversationPeerFor(viewerUserId, row)
			// …but the secretary limit still applies there, as on dev.
			if (
				row.kind === "team" &&
				viewerKind !== "secretary" &&
				peerKindById.get(peerId) !== "secretary"
			) {
				allowedRows.push(row)
				continue
			}
			try {
				await assertClientEnaDmAllowedForKinds(
					viewerKind,
					peerKindById.get(peerId) ?? "other",
					viewerUserId,
					peerId
				)
				allowedRows.push(row)
			} catch {
				// Existing conversations remain in the database, but hidden once access is revoked.
			}
		}

		const userIds = new Set<string>()
		for (const r of allowedRows) {
			userIds.add(r.lowUserId)
			userIds.add(r.highUserId)
		}
		if ([...userIds].some(id => isQuanbyLegalSystemUserId(id))) {
			await getOrCreateQuanbyLegalSystemUserId()
		}
		const { namesByUserId, verifiedByUserId, supportTagsByUserId, kindsByUserId, rolesByUserId } =
			await this.getUsersMeta([...userIds, viewerUserId])
		const projection = buildDmViewerProjection(viewerUserId, rolesByUserId)

		// Three batched lookups for the whole list — previously three queries per conversation.
		const conversationIds = allowedRows.map(row => row.id)
		const [unreadCounts, hiddenMessageIds] = await Promise.all([
			this.unreadCountsFor(conversationIds, viewerUserId),
			this.hiddenMessageIdsFor(viewerUserId),
		])
		const lastMessages = await this.lastVisibleMessagesFor(conversationIds, hiddenMessageIds)

		const mapped = allowedRows.map(row =>
			this.mapConversation(
				row,
				namesByUserId,
				verifiedByUserId,
				supportTagsByUserId,
				kindsByUserId,
				unreadCounts.get(row.id) ?? 0,
				lastMessages.get(row.id) ?? null,
				// T-008 (Ken): a team thread's audience is decided per thread.
				row.kind === "team" ? buildDmViewerProjection(viewerUserId, rolesByUserId, row) : projection
			)
		)
		return projection.viewerIsStaff ? mapped : groupConversationsByDeskAlias(mapped, viewerUserId)
	}

	async getMessages(
		viewerUserId: string,
		conversationId: string,
		options: { limit?: number; before?: string } = {}
	) {
		const conv = await this.loadAccessibleConversation(viewerUserId, conversationId)
		const peerUserId = conversationPeerFor(viewerUserId, conv)
		await this.assertConversationPeerAllowed(conv, viewerUserId, peerUserId)

		const limit = Math.min(options.limit ?? DM_MESSAGES_DEFAULT_PAGE_SIZE, 100)
		let beforeCreatedAt: Date | null = null
		let beforeId: string | null = null

		if (options.before) {
			const [cursor] = await db
				.select({ createdAt: dmMessages.createdAt, id: dmMessages.id })
				.from(dmMessages)
				.where(
					and(eq(dmMessages.id, options.before), eq(dmMessages.conversationId, conversationId))
				)
				.limit(1)
			if (cursor) {
				beforeCreatedAt = cursor.createdAt
				beforeId = cursor.id
			}
		}

		const whereParts = [eq(dmMessages.conversationId, conversationId)]
		const hiddenForViewer = await db
			.select({ messageId: dmMessageUserDeletions.messageId })
			.from(dmMessageUserDeletions)
			.where(eq(dmMessageUserDeletions.userId, viewerUserId))
		if (hiddenForViewer.length > 0) {
			whereParts.push(
				notInArray(
					dmMessages.id,
					hiddenForViewer.map(row => row.messageId)
				)
			)
		}
		if (beforeCreatedAt && beforeId) {
			whereParts.push(
				or(
					lt(dmMessages.createdAt, beforeCreatedAt),
					and(eq(dmMessages.createdAt, beforeCreatedAt), lt(dmMessages.id, beforeId))
				)!
			)
		}

		const rows = await db
			.select()
			.from(dmMessages)
			.where(and(...whereParts))
			.orderBy(desc(dmMessages.createdAt), desc(dmMessages.id))
			.limit(limit + 1)

		const hasMore = rows.length > limit
		const pageRows = hasMore ? rows.slice(0, limit) : rows
		const chronological = [...pageRows].reverse()
		const ticketIds = [
			...new Set(
				chronological.flatMap(message => (message.ticketId === null ? [] : [message.ticketId]))
			),
		]
		const linkedTickets =
			ticketIds.length === 0
				? []
				: await db
						.select({ id: tickets.id, category: tickets.category })
						.from(tickets)
						.where(inArray(tickets.id, ticketIds))
		const ticketCodeById = new Map(
			linkedTickets.map(ticket => [ticket.id, formatTicketCode(ticket.category, ticket.id)])
		)

		const senderIds = [...new Set(chronological.map(m => m.senderUserId))]
		const senders =
			senderIds.length === 0
				? []
				: await db
						.select({ id: users.id, name: users.name, platformRole: users.platformRole })
						.from(users)
						.where(inArray(users.id, senderIds))
		const senderNames = new Map(
			senders.map(s => [
				s.id,
				isQuanbyLegalSystemUserId(s.id)
					? QUANBY_LEGAL_SYSTEM_SENDER
					: resolveSupportPeerDisplayName(s.platformRole, s.name),
			])
		)

		const teamRead = conv.kind === "team" ? await this.teamReadThrough(conv, viewerUserId) : null
		const myReadThrough =
			teamRead?.mine ??
			(viewerUserId === conv.lowUserId ? conv.lowUserLastReadAt : conv.highUserLastReadAt) ??
			new Date(0)
		const peerReadThrough =
			teamRead?.peer ??
			(viewerUserId === conv.lowUserId ? conv.highUserLastReadAt : conv.lowUserLastReadAt) ??
			new Date(0)
		// On a team thread "mine" is the whole team side for a staff viewer.
		const isOwnSide = (senderUserId: string) =>
			isTeamSideViewer(viewerUserId, conv)
				? senderUserId !== conv.customerUserId
				: senderUserId === viewerUserId

		const replyToMap = await this.loadReplyToMap(
			chronological.flatMap(m => (m.replyToMessageId ? [m.replyToMessageId] : []))
		)

		// Every id in the page is projected, including team-thread staff outside the pair (§6.2).
		const projection = await this.dmProjectionFor(
			viewerUserId,
			[
				conv.lowUserId,
				conv.highUserId,
				...senderIds,
				...[...replyToMap.values()].flatMap(reply => (reply?.senderId ? [reply.senderId] : [])),
			],
			conv
		)
		const items = chronological.map(m => ({
			id: m.id,
			conversationId,
			senderId: m.senderUserId,
			senderName: this.systemMessageSenderName(m.type) ?? senderNames.get(m.senderUserId) ?? "User",
			type: m.type,
			content: m.content,
			fileUrl: m.fileUrl ?? null,
			isDeletedForEveryone: Boolean(m.deletedForEveryoneAt),
			ticketId: m.ticketId ?? null,
			ticketCode: m.ticketId === null ? null : (ticketCodeById.get(m.ticketId) ?? null),
			replyTo: m.replyToMessageId
				? projectReplyTo(
						replyToMap.get(m.replyToMessageId) ?? this.unavailableReplyTo(m.replyToMessageId),
						projection.viewerIsStaff
					)
				: null,
			isRead:
				m.type === "system" || m.type === "notification"
					? m.createdAt <= myReadThrough
					: isOwnSide(m.senderUserId)
						? m.createdAt <= peerReadThrough
						: m.createdAt <= myReadThrough,
			createdAt: m.createdAt.toISOString(),
			updatedAt: m.createdAt.toISOString(),
			...projectTeamMessageFields(m, projection.viewerIsStaff),
		}))

		return {
			items: items.map(item => projectDmMessage(item, projection)),
			hasMore,
			nextCursor: hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null,
		}
	}

	/**
	 * A profile QR is a public invite to message that ENP or lawyer.
	 * Creating the conversation first satisfies the later contact check.
	 */
	private async allowProfileQrConversation(
		viewerUserId: string,
		peerUserId: string
	): Promise<void> {
		await assertClientEnaDmAllowed(viewerUserId, peerUserId)
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, peerUserId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "This QR code is only for messaging a listed ENP or lawyer.",
			})
		}
		await this.ensureConversationForUsers(viewerUserId, peerUserId)
	}

	async openConversation(viewerUserId: string, requestedPeerUserId: string, source?: "profile_qr") {
		// T-009 Fix A / M3: clients open a desk by its alias id, never a staff id. A real desk id
		// from a non-staff viewer is treated exactly like an unknown id (L2).
		const peerUserId = await this.resolveRequestedPeerId(viewerUserId, requestedPeerUserId)
		if (viewerUserId === peerUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "Cannot open a conversation with yourself" })
		}
		if (isQuanbyLegalSystemUserId(peerUserId)) {
			const conv = await this.ensureConversationForUsers(
				viewerUserId,
				await getOrCreateQuanbyLegalSystemUserId()
			)
			const meta = await this.getUsersMeta([conv.lowUserId, conv.highUserId])
			await this.postQuanbyLegalSystemDm({
				systemUserId: QUANBY_LEGAL_SYSTEM_USER_ID,
				recipientUserId: viewerUserId,
				content: qChatGreetingFor(meta.kindsByUserId.get(viewerUserId)),
				dedupeKey: QCHAT_GREETING_DEDUPE_KEY,
			})
			return this.loadAndMapConversation(
				conv,
				viewerUserId,
				meta.namesByUserId,
				meta.verifiedByUserId,
				meta.supportTagsByUserId,
				meta.kindsByUserId,
				meta.rolesByUserId
			)
		}
		if (source === "profile_qr") {
			await this.allowProfileQrConversation(viewerUserId, peerUserId)
		}
		await this.assertDirectPeerAllowed(viewerUserId, peerUserId)
		const [peer] = await db
			.select({ id: users.id, name: users.name, platformRole: users.platformRole })
			.from(users)
			.where(and(eq(users.id, peerUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!peer) throw new NotFoundException("Peer user not found")

		const conv = await this.ensureConversationForUsers(viewerUserId, peerUserId)

		const { namesByUserId, verifiedByUserId, supportTagsByUserId, kindsByUserId, rolesByUserId } =
			await this.getUsersMeta([conv.lowUserId, conv.highUserId])
		if (isTeamPlatformRole(peer.platformRole)) {
			await this.postAutomatedQChatMessage({
				senderUserId: peer.id,
				recipientUserId: viewerUserId,
				senderName: resolveSupportPeerDisplayName(peer.platformRole, peer.name),
				content: qChatGreetingFor(kindsByUserId.get(viewerUserId)),
				dedupeKey: this.qChatGreetingDedupeKey(conv.lastMessageAt),
				type: "text",
			})
		}
		return this.loadAndMapConversation(
			conv,
			viewerUserId,
			namesByUserId,
			verifiedByUserId,
			supportTagsByUserId,
			kindsByUserId,
			rolesByUserId
		)
	}

	/**
	 * T-009 L2/M3: the real user id behind what a viewer asked for.
	 * - A desk alias resolves to that desk's account for this viewer.
	 * - For a non-staff viewer, a real desk account id resolves to an id no user has, so every
	 *   later step behaves exactly as for an unknown id (doesn't confirm the id is staff).
	 * - Anything else is returned as is.
	 */
	private async resolveRequestedPeerId(
		viewerUserId: string,
		requestedPeerUserId: string
	): Promise<string> {
		const deskRole = deskRoleForAlias(requestedPeerUserId)
		if (deskRole) return this.resolveDeskPeerFor(viewerUserId, deskRole)
		const [rows, viewerRole] = await Promise.all([
			db
				.select({ platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, requestedPeerUserId))
				.limit(1),
			loadPlatformRole(viewerUserId),
		])
		if (!isStaffPlatformRole(viewerRole) && isDeskPlatformRole(rows[0]?.platformRole)) {
			return UNKNOWN_PEER_USER_ID
		}
		return requestedPeerUserId
	}

	/**
	 * The account behind a desk alias for this viewer: the one they last talked to, else the
	 * first active account of that desk (the same order the support list uses).
	 */
	private async resolveDeskPeerFor(viewerUserId: string, deskRole: DeskRole): Promise<string> {
		const conversations = await db
			.select()
			.from(dmConversations)
			.where(
				or(
					eq(dmConversations.lowUserId, viewerUserId),
					eq(dmConversations.highUserId, viewerUserId)
				)
			)
			.orderBy(desc(dmConversations.lastMessageAt), desc(dmConversations.updatedAt))
		const peerIds = conversations.map(row =>
			row.lowUserId === viewerUserId ? row.highUserId : row.lowUserId
		)
		const deskRoles: Array<DeskRole | "maxwell"> =
			deskRole === "super_admin" ? ["super_admin", "maxwell"] : [deskRole]
		const teamPeers =
			peerIds.length === 0
				? []
				: await db
						.select({ id: users.id })
						.from(users)
						.where(
							and(
								inArray(users.id, peerIds),
								inArray(users.platformRole, deskRoles),
								isNull(users.deletedAt)
							)
						)
		const teamIds = new Set(teamPeers.map(row => row.id))
		const recent = peerIds.find(id => teamIds.has(id))
		if (recent) return recent
		const [first] = await db
			.select({ id: users.id })
			.from(users)
			.where(
				and(
					inArray(users.platformRole, deskRoles),
					isNull(users.deletedAt),
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID)
				)
			)
			.orderBy(users.name, users.id)
			.limit(1)
		if (!first) {
			throw new NotFoundException(
				`${resolveSupportPeerDisplayName(deskRole, "This desk")} is not available right now`
			)
		}
		return first.id
	}

	async resolvePeerByEmail(viewerUserId: string, email: string) {
		const normalized = email.trim().toLowerCase()
		if (!isCompleteEmail(normalized)) return null

		const [peer] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(
				and(
					sql`lower(${users.email}) = ${normalized}`,
					isNull(users.deletedAt),
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID)
				)
			)
			.limit(1)

		if (!peer) return null
		if (isQuanbyLegalSystemUserId(peer.id)) return null
		// T-009 Fix A: a non-staff viewer can't look up (or confirm) a staff member's email.
		const projection = await this.dmProjectionFor(viewerUserId, [peer.id])
		if (!projection.viewerIsStaff && isStaffPlatformRole(peer.platformRole)) return null

		try {
			await this.assertDirectPeerAllowed(viewerUserId, peer.id)
		} catch {
			return null
		}

		const [existingConversation] = await db
			.select({ id: dmConversations.id })
			.from(dmConversations)
			.where(eq(dmConversations.convKey, convKeyFor(viewerUserId, peer.id)))
			.limit(1)

		return this.mapDmPeer(peer, existingConversation?.id ?? null, projection)
	}

	async searchPeers(viewerUserId: string, query: string) {
		const pattern = memberSearchPattern(query)
		if (!pattern) return []
		// T-009 Fix A / L7: non-staff viewers reach staff through the support list, not by search.
		// The staff filter runs in SQL, before the LIMIT, so staff rows can't crowd out results.
		const projection = await this.dmProjectionFor(viewerUserId, [])

		const peers = await db
			.selectDistinct({
				id: users.id,
				name: users.name,
				email: users.email,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(
				and(
					isNull(users.deletedAt),
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID),
					or(ilike(users.name, pattern), ilike(users.email, pattern)),
					projection.viewerIsStaff ? undefined : eq(users.platformRole, "none")
				)
			)
			.orderBy(users.name)
			.limit(8)

		if (peers.length === 0) return []
		const searchable = projection.viewerIsStaff
			? peers
			: peers.filter(peer => !isStaffPlatformRole(peer.platformRole))

		const allowedPeers: typeof peers = []
		for (const peer of searchable) {
			try {
				await this.assertDirectPeerAllowed(viewerUserId, peer.id)
				allowedPeers.push(peer)
			} catch {
				// Search only returns peers the viewer may start or continue messaging.
			}
		}
		if (allowedPeers.length === 0) return []

		const keys = allowedPeers.map(peer => convKeyFor(viewerUserId, peer.id))
		const existingConversations = await db
			.select({ id: dmConversations.id, key: dmConversations.convKey })
			.from(dmConversations)
			.where(inArray(dmConversations.convKey, keys))

		const conversationByKey = new Map(existingConversations.map(row => [row.key, row.id]))

		return allowedPeers.map(peer =>
			this.mapDmPeer(
				peer,
				conversationByKey.get(convKeyFor(viewerUserId, peer.id)) ?? null,
				projection
			)
		)
	}

	async listSupportPeers(viewerUserId: string) {
		const viewerKind = await resolveDmParticipantKind(viewerUserId)
		// Clients: tech + sales + accounting + warehouse. ENPs/operators also get ENA/admin.
		// Ordered: tech support, legal/ENA, sales, accounting, warehouse.
		const allowedRoles =
			viewerKind === "client"
				? (["super_admin", "maxwell", "sales", "accounting", "warehouse"] as const)
				: (["super_admin", "maxwell", "admin", "sales", "accounting", "warehouse"] as const)

		// Capped per role so a long list of one role cannot hide the others.
		const peersByRole = await Promise.all(
			allowedRoles.map(role =>
				db
					.select({
						id: users.id,
						name: users.name,
						email: users.email,
						platformRole: users.platformRole,
						clientIdentityStatus: clientProfiles.identityStatus,
						enpIdentityStatus: enpProfiles.identityStatus,
					})
					.from(users)
					.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
					.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
					.where(
						and(
							isNull(users.deletedAt),
							ne(users.id, viewerUserId),
							ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID),
							eq(users.platformRole, role)
						)
					)
					.orderBy(users.name)
					.limit(10)
			)
		)
		const ordered = peersByRole.flat()

		const keys = ordered.map(peer => convKeyFor(viewerUserId, peer.id))
		const existingConversations = keys.length
			? await db
					.select({ id: dmConversations.id, key: dmConversations.convKey })
					.from(dmConversations)
					.where(inArray(dmConversations.convKey, keys))
			: []

		const conversationByKey = new Map(existingConversations.map(row => [row.key, row.id]))
		const projection = await this.dmProjectionFor(viewerUserId, [])

		const result = ordered.map(peer =>
			this.mapDmPeer(
				peer,
				conversationByKey.get(convKeyFor(viewerUserId, peer.id)) ?? null,
				projection
			)
		)
		if (projection.viewerIsStaff) return result

		// T-009 Fix A / M3: one entry per desk (alias id) instead of each desk account, pointing at
		// the conversation the viewer last used with any account of that desk.
		const lastAtById = new Map(
			existingConversations.length === 0
				? []
				: (
						await db
							.select({ id: dmConversations.id, lastMessageAt: dmConversations.lastMessageAt })
							.from(dmConversations)
							.where(
								inArray(
									dmConversations.id,
									existingConversations.map(row => row.id)
								)
							)
					).map(row => [row.id, row.lastMessageAt?.getTime() ?? 0] as const)
		)
		const grouped: typeof result = []
		const indexById = new Map<string, number>()
		for (const peer of result) {
			const at = indexById.get(peer.id)
			if (at === undefined) {
				indexById.set(peer.id, grouped.length)
				grouped.push(peer)
				continue
			}
			const kept = grouped[at]!
			const keptAt = kept.existingConversationId
				? (lastAtById.get(kept.existingConversationId) ?? 0)
				: -1
			const peerAt = peer.existingConversationId
				? (lastAtById.get(peer.existingConversationId) ?? 0)
				: -1
			if (peerAt > keptAt)
				grouped[at] = { ...kept, existingConversationId: peer.existingConversationId }
		}
		return grouped
	}

	async getPeerProfile(viewerUserId: string, requestedPeerUserId: string) {
		const projection = await this.dmProjectionFor(viewerUserId, [])
		// T-009 L2: a real desk id from a non-staff viewer behaves exactly like an unknown id.
		const peerUserId = await this.resolveRequestedPeerId(viewerUserId, requestedPeerUserId).catch(
			() => null
		)
		if (!peerUserId) return null
		const profile = await this.loadPeerProfile(viewerUserId, peerUserId)
		if (!profile) return profile
		// T-008 (Ken): the customer side of a team thread (a firm sub_org_admin or secretary
		// included) gets the team profile, never the staff member's own.
		if (await this.isTeamThreadPeerForCustomer(viewerUserId, requestedPeerUserId, peerUserId)) {
			return {
				...profile,
				id: QLEGAL_TEAM_PEER_ID,
				name: QUANBY_TECH_SUPPORT_DISPLAY_NAME,
				email: null,
				image: null,
				role: "Admin" as const,
				supportTag: resolveSupportPeerTag("super_admin"),
				bio: "Chat here for platform and technical issues (login, bugs, app access).",
				joinedAt: null,
				isVerified: false,
				location: null,
				isOnline: false,
				legalSpecializations: [],
				scAccredited: false,
				commissionNo: null,
			}
		}
		if (projection.viewerIsStaff) return profile
		// T-009 Fix A / M3: a non-staff viewer sees a desk's alias id and desk name for any desk
		// account, and no staff member's email or photo.
		const [peerRole] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, peerUserId))
			.limit(1)
		if (!isStaffPlatformRole(peerRole?.platformRole)) return profile
		const deskAlias = deskAliasForRole(peerRole?.platformRole)
		return {
			...profile,
			id: deskAlias ?? profile.id,
			name: deskAlias
				? resolveSupportPeerDisplayName(peerRole?.platformRole, profile.name)
				: profile.name,
			email: null,
			image: null,
		}
	}

	/**
	 * T-008: whether `peerUserId` is the team side of a team thread in which the viewer is the
	 * customer audience (asked for by the team alias, or by the pair's own id).
	 */
	private async isTeamThreadPeerForCustomer(
		viewerUserId: string,
		requestedPeerUserId: string,
		peerUserId: string
	): Promise<boolean> {
		const threads = await db
			.select({
				kind: dmConversations.kind,
				customerUserId: dmConversations.customerUserId,
			})
			.from(dmConversations)
			.where(
				and(
					eq(dmConversations.kind, "team"),
					eq(dmConversations.customerUserId, viewerUserId),
					isNull(dmConversations.mergedIntoConversationId),
					isQlegalTeamPeerId(requestedPeerUserId)
						? undefined
						: eq(dmConversations.convKey, convKeyFor(viewerUserId, peerUserId))
				)
			)
			.limit(1)
		if (threads.length === 0) return false
		const viewerRole = await loadPlatformRole(viewerUserId)
		return threads.some(conv => !isDmStaffAudience(viewerUserId, viewerRole, conv))
	}

	private async loadPeerProfile(viewerUserId: string, peerUserId: string) {
		if (peerUserId === viewerUserId) return null

		if (isQuanbyLegalSystemUserId(peerUserId)) {
			const brand = await brandForUser(viewerUserId)
			return {
				id: peerUserId,
				name: QUANBY_LEGAL_SYSTEM_SENDER,
				email: "notices@quanby.legal",
				image: null,
				role: "System" as const,
				isVerified: true,
				bio: `Automated answers to common notarization questions, document passwords, and platform notices from ${brand.shortName}.`,
				joinedAt: new Date(0).toISOString(),
			}
		}

		const [peer] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				image: users.image,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				createdAt: users.createdAt,
				hasClientProfile: clientProfiles.userId,
				hasEnpProfile: enpProfiles.userId,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
				enpPrefix: enpProfiles.prefix,
				enpFirstName: enpProfiles.firstName,
				enpLastName: enpProfiles.lastName,
				cityProvince: enpProfiles.cityProvince,
				legalSpecializations: enpProfiles.legalSpecializations,
				bionote: enpProfiles.bionote,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				scCommissionStatus: enpProfiles.scCommissionStatus,
				enpSubOrgId: enpProfiles.subOrgId,
				lastSeenAt: userWorkspacePresence.lastSeenAt,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.leftJoin(
				userWorkspacePresence,
				and(
					eq(userWorkspacePresence.userId, users.id),
					eq(userWorkspacePresence.workspaceSubOrgId, enpProfiles.subOrgId)
				)
			)
			.where(and(eq(users.id, peerUserId), isNull(users.deletedAt)))
			.limit(1)

		if (!peer) return null
		try {
			await assertClientEnaDmAllowed(viewerUserId, peerUserId)
		} catch {
			return null
		}

		const role: "ENP" | "Client" | "Admin" | "Sales" | "Accounting" | "Warehouse" | "User" =
			peer.platformRole === "admin" ||
			peer.platformRole === "super_admin" ||
			peer.platformRole === "sub_org_admin"
				? "Admin"
				: peer.platformRole === "sales"
					? "Sales"
					: peer.platformRole === "accounting"
						? "Accounting"
						: peer.platformRole === "warehouse"
							? "Warehouse"
							: classifyDmParticipant({
										platformRole: peer.platformRole,
										hasClientProfile: peer.hasClientProfile,
										hasEnpProfile: peer.hasEnpProfile,
										courseCompletedAt: peer.courseCompletedAt,
										commissionCertificateStatus: peer.commissionCertificateStatus,
								  }) === "enp"
								? "ENP"
								: peer.hasClientProfile
									? "Client"
									: "User"

		const supportPresentation =
			peer.platformRole === "admin" ||
			peer.platformRole === "super_admin" ||
			peer.platformRole === "sales" ||
			peer.platformRole === "accounting" ||
			peer.platformRole === "warehouse"
				? {
						name: resolveSupportPeerDisplayName(peer.platformRole, peer.name),
						supportTag: resolveSupportPeerTag(peer.platformRole),
					}
				: null

		const live = this.enpPresence
			? await this.enpPresence.liveWorkspaceByUser([peer.id])
			: new Map<string, string>()
		const enpName = [peer.enpPrefix, peer.enpFirstName, peer.enpLastName]
			.map(part => part?.trim())
			.filter(Boolean)
			.join(" ")
		const bionote = peer.bionote?.trim() || null

		return {
			id: peer.id,
			name: supportPresentation?.name ?? (enpName || peer.name),
			email: peer.email,
			image: peer.image ?? null,
			role,
			supportTag: supportPresentation?.supportTag ?? null,
			isVerified: Boolean(
				peer.clientIdentityStatus === "verified" || peer.enpIdentityStatus === "verified"
			),
			bio:
				peer.platformRole === "super_admin"
					? "Chat here for platform and technical issues (login, bugs, app access)."
					: peer.platformRole === "admin"
						? "Chat here for notarial and legal matters with the Electronic Notarial Admin."
						: peer.platformRole === "sales"
							? "Chat here for enterprise plans, demos, and sales questions."
							: peer.platformRole === "accounting"
								? "Chat here for billing, payments, refunds, and token purchases."
								: peer.platformRole === "warehouse"
									? "Chat here for token supply, stock, and token request questions."
									: role === "ENP"
										? bionote
										: null,
			joinedAt: peer.createdAt.toISOString(),
			location: peer.hasEnpProfile ? profileLocation(peer.cityProvince) : null,
			isOnline: peer.hasEnpProfile
				? isOnlineInWorkspace(peer.lastSeenAt, live.get(peer.id), peer.enpSubOrgId)
				: false,
			legalSpecializations: peer.legalSpecializations ?? [],
			scAccredited: peer.hasEnpProfile ? isScAccredited(peer.scCommissionStatus) : false,
			commissionNo: peer.npnCommissionNo?.trim() || null,
		}
	}

	private unavailableReplyTo(replyToMessageId: string) {
		return {
			id: replyToMessageId,
			senderId: "",
			senderName: "Unknown",
			type: "text" as const,
			content: "",
			customerFileName: null as string | null,
			fileUrl: null,
			isDeletedForEveryone: false,
			unavailable: true,
		}
	}

	private async buildReplyToDto(
		replyToMessageId: string | null | undefined,
		expectedConversationId?: string
	) {
		if (!replyToMessageId) return null
		const [parent] = await db
			.select()
			.from(dmMessages)
			.where(eq(dmMessages.id, replyToMessageId))
			.limit(1)
		if (!parent) return this.unavailableReplyTo(replyToMessageId)
		if (expectedConversationId && parent.conversationId !== expectedConversationId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "You can only reply to a message in the same conversation",
			})
		}
		const [sender] = await db
			.select({ id: users.id, name: users.name, platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, parent.senderUserId))
			.limit(1)
		const senderName =
			this.systemMessageSenderName(parent.type) ??
			(sender
				? isQuanbyLegalSystemUserId(sender.id)
					? QUANBY_LEGAL_SYSTEM_SENDER
					: resolveSupportPeerDisplayName(sender.platformRole, sender.name)
				: "User")
		return {
			id: parent.id,
			senderId: parent.senderUserId,
			senderName,
			type: parent.type,
			content: parent.content,
			// Internal: projectReplyTo swaps it in for a customer and strips it (T-008 review M1).
			customerFileName: parent.customerFileName,
			fileUrl: parent.fileUrl ?? null,
			isDeletedForEveryone: Boolean(parent.deletedForEveryoneAt),
			unavailable: false,
		}
	}

	private async loadReplyToMap(messageIds: string[]) {
		const uniqueIds = [...new Set(messageIds.filter(Boolean))]
		if (uniqueIds.length === 0)
			return new Map<string, Awaited<ReturnType<MessagesService["buildReplyToDto"]>>>()
		const parents = await db.select().from(dmMessages).where(inArray(dmMessages.id, uniqueIds))
		const byId = new Map(parents.map(parent => [parent.id, parent]))
		const senderIds = [...new Set(parents.map(parent => parent.senderUserId))]
		const senders =
			senderIds.length === 0
				? []
				: await db
						.select({ id: users.id, name: users.name, platformRole: users.platformRole })
						.from(users)
						.where(inArray(users.id, senderIds))
		const senderNames = new Map(
			senders.map(s => [
				s.id,
				isQuanbyLegalSystemUserId(s.id)
					? QUANBY_LEGAL_SYSTEM_SENDER
					: resolveSupportPeerDisplayName(s.platformRole, s.name),
			])
		)
		const map = new Map<
			string,
			NonNullable<Awaited<ReturnType<MessagesService["buildReplyToDto"]>>>
		>()
		for (const id of uniqueIds) {
			const parent = byId.get(id)
			if (!parent) {
				map.set(id, this.unavailableReplyTo(id))
				continue
			}
			map.set(id, {
				id: parent.id,
				senderId: parent.senderUserId,
				senderName:
					this.systemMessageSenderName(parent.type) ??
					senderNames.get(parent.senderUserId) ??
					"User",
				type: parent.type,
				content: parent.content,
				customerFileName: parent.customerFileName,
				fileUrl: parent.fileUrl ?? null,
				isDeletedForEveryone: Boolean(parent.deletedForEveryoneAt),
				unavailable: false,
			})
		}
		return map
	}

	async sendMessage(
		senderUserId: string,
		data: {
			conversationId: string
			content: string
			type?: string
			fileUrl?: string
			ticketId?: number
			replyToMessageId?: string
		},
		/** The sender's session (tenancy scope), for a shared-document attachment. */
		fileAccessCtx?: QlegalSessionContext | null
	) {
		const conv = await this.loadAccessibleConversation(senderUserId, data.conversationId)
		const peerUserId = conversationPeerFor(senderUserId, conv)
		if (!isQuanbyLegalSystemUserId(peerUserId)) {
			await this.assertConversationPeerAllowed(conv, senderUserId, peerUserId)
		}
		if (data.fileUrl) {
			await this.assertAttachmentAllowed(senderUserId, conv.id, data.fileUrl, fileAccessCtx)
		}
		// T-008 AC-20: no ticket linking in team threads, for any role.
		if (conv.kind === "team" && data.ticketId !== undefined) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Tickets can't be linked in a QLegal Tech Team conversation",
			})
		}
		const ticketLink = await this.resolveTicketLink(senderUserId, peerUserId, data.ticketId)
		const replyTo = data.replyToMessageId
			? await this.buildReplyToDto(data.replyToMessageId, data.conversationId)
			: null
		if (data.replyToMessageId && replyTo?.unavailable) {
			throw new ORPCError("BAD_REQUEST", {
				message: "The message you are replying to could not be found",
			})
		}

		const verdict = this.contentFilter.scan(data.content)
		if (verdict.blocked.length > 0) {
			throw new ORPCError("FORBIDDEN", {
				message: "Your message contains terms that are not allowed.",
				data: {
					code: MESSAGE_BLOCKED_ERROR_CODE,
					blocked: verdict.blocked.map(item => item.term),
				},
			})
		}
		const safeContent =
			verdict.maskedText.trim().length > 0
				? verdict.maskedText
				: data.fileUrl
					? "Shared a file"
					: verdict.maskedText
		if (!safeContent.trim() && !data.fileUrl) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Message content or an attachment is required",
			})
		}

		const now = new Date()
		const msgType = (data.fileUrl ? "file" : (data.type ?? "text")) as
			| "text"
			| "file"
			| "system"
			| "notification"
		const [sender] = await db
			.select({ name: users.name, email: users.email, platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, senderUserId))
			.limit(1)
		const teamSide = isTeamSideViewer(senderUserId, conv)
		const customerFileName =
			teamSide && data.fileUrl
				? await this.nextCustomerFileName(conv.id, data.fileUrl, safeContent, now)
				: null
		const peer = await this.findAutomationPeer(peerUserId)
		const isTechTeamPeer = isTeamPlatformRole(peer?.platformRole)
		const messageAudiences = await loadDmAudiences(conv, [
			senderUserId,
			...(replyTo?.senderId ? [replyTo.senderId] : []),
		])
		const {
			message: m,
			preview,
			staffPreview,
		} = await db.transaction(async tx => {
			const [inserted] = await tx
				.insert(dmMessages)
				.values({
					conversationId: data.conversationId,
					senderUserId,
					type: msgType,
					content: safeContent,
					fileUrl: data.fileUrl ?? null,
					ticketId: ticketLink?.id ?? null,
					replyToMessageId: data.replyToMessageId ?? null,
					// T-008 §6.1: staff see who replied, even after a rename or role change.
					...(teamSide
						? staffSenderSnapshot(sender ?? { email: null, name: null, platformRole: null })
						: {}),
					customerFileName,
					createdAt: now,
				})
				.returning()
			if (!inserted) throw new Error("Failed to store QChat message")

			// T-008 review M1: the stored and customer-facing preview never carries a staff file name.
			const preview = previewForViewer({ content: safeContent, customerFileName }, false)
			const staffPreview = previewForViewer({ content: safeContent, customerFileName }, true)
			await tx
				.update(dmConversations)
				.set({
					lastMessagePreview: preview,
					lastMessageAt: now,
					updatedAt: now,
					// T-008 §6.3: a new customer message unarchives the team thread for everyone.
					...(conv.kind === "team" && !teamSide
						? { teamArchivedAt: null, teamArchivedByUserId: null }
						: {}),
				})
				.where(eq(dmConversations.id, data.conversationId))
			return { message: inserted, preview, staffPreview }
		})
		const dto = {
			id: m.id,
			conversationId: data.conversationId,
			senderId: senderUserId,
			// Desks by desk name, as in getMessages; never a staff member's own name (T-009).
			senderName: projectDmSenderName(sender?.name, sender?.platformRole),
			type: m.type,
			content: m.content,
			fileUrl: m.fileUrl ?? null,
			ticketId: m.ticketId ?? ticketLink?.id ?? null,
			ticketCode: ticketLink?.ticketCode ?? null,
			isRead: false,
			isDeletedForEveryone: false,
			replyTo,
			createdAt: m.createdAt.toISOString(),
			updatedAt: m.createdAt.toISOString(),
		}

		const peerId = peerUserId
		const updatedFor = (staffView: boolean) => ({
			conversationId: data.conversationId,
			lastMessagePreview: staffView ? staffPreview : preview,
			lastMessageAt: now.toISOString(),
		})
		const isStaffRecipient = (userId: string) => isTeamSideViewer(userId, conv)
		try {
			await this.emitDmMessagePerAudience(conv, dto, m, messageAudiences)
			// T-008 (Guard MED): a pair staff member who has lost their team role gets nothing.
			if (await this.stillHasAccess(peerId, conv)) {
				this.events.emitToUser(
					peerId,
					"dm:conversation-updated",
					updatedFor(isStaffRecipient(peerId))
				)
			}
			this.events.emitToUser(
				senderUserId,
				"dm:conversation-updated",
				updatedFor(isStaffRecipient(senderUserId))
			)
			// T-008 §6.3: every other active staff member sees the team thread move (in-app only).
			if (conv.kind === "team") {
				for (const staffId of await this.teamStaffUserIds()) {
					if (staffId !== senderUserId && staffId !== peerId) {
						this.events.emitToUser(staffId, "dm:conversation-updated", updatedFor(true))
					}
				}
			}
		} catch (error) {
			this.logger.error(
				`QChat message ${m.id} was stored, but realtime delivery failed: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}

		// Closed-tab Web Push to the recipient (never the sender). Not awaited: a push failure
		// never breaks sending, and the service itself never throws.
		if (this.push && !isQuanbyLegalSystemUserId(peerId)) {
			void this.push.sendChatMessagePush({
				recipientUserIds: [peerId],
				senderUserId,
				payload: {
					title: dto.senderName || "New message",
					body: String((isStaffRecipient(peerId) ? staffPreview : preview) ?? ""),
					url: `/qchat?conversation=${encodeURIComponent(data.conversationId)}`,
					tag: `qchat-${data.conversationId}`,
					conversationId: data.conversationId,
				},
			})
		}

		if (isQuanbyLegalSystemUserId(peerId) || isTechTeamPeer) {
			try {
				await this.postAutomatedQChatMessage({
					senderUserId: peerId,
					recipientUserId: senderUserId,
					senderName: isTechTeamPeer
						? resolveSupportPeerDisplayName(
								peer?.platformRole,
								peer?.name ?? QUANBY_LEGAL_SYSTEM_SENDER
							)
						: QUANBY_LEGAL_SYSTEM_SENDER,
					content:
						QCHAT_FAQ_ANSWERS[safeContent.trim()] ??
						"Thank you for your question. Our team will review the details and assist you shortly. Please include any relevant document links or additional context in this chat.",
					type: isTechTeamPeer ? "text" : "notification",
				})
			} catch (error) {
				this.logger.error(
					`QChat message ${m.id} was stored, but the automated reply failed: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		// The sender's own copy: a client's own message never names or ids staff either way. The
		// quoted sender is loaded too, so a quoted teammate outside the pair is aliased (T-008).
		const [senderAudience] = messageAudiences.filter(
			audience => audience.viewerUserId === senderUserId
		)
		if (!senderAudience) {
			return {
				...dto,
				replyTo: projectReplyTo(replyTo, true),
				...projectTeamMessageFields(m, true),
			}
		}
		const senderIsStaff = senderAudience.projection.viewerIsStaff
		return projectDmMessage(
			{
				...dto,
				replyTo: projectReplyTo(replyTo, senderIsStaff),
				...projectTeamMessageFields(m, senderIsStaff),
			},
			senderAudience.projection
		)
	}

	/** One `dm:message` copy per participant, each in that participant's projection. */
	private async emitDmMessagePerAudience(
		conv: { id: string; lowUserId: string; highUserId: string } & DmAudienceConversation,
		dto: {
			senderId: string
			content: string
			replyTo?: { senderId: string; content: string; customerFileName?: string | null } | null
		},
		/** The stored row, for team-thread fields (T-008 §3.6); omitted for system messages. */
		row?: Parameters<typeof projectTeamMessageFields>[0],
		audiences?: Awaited<ReturnType<typeof loadDmAudiences>>
	): Promise<void> {
		const inFrame = [dto.senderId, ...(dto.replyTo?.senderId ? [dto.replyTo.senderId] : [])]
		for (const audience of audiences ?? (await loadDmAudiences(conv, inFrame))) {
			const staffView = audience.projection.viewerIsStaff
			const team = row ? projectTeamMessageFields(row, staffView) : {}
			const replyTo = dto.replyTo ? projectReplyTo(dto.replyTo, staffView) : dto.replyTo
			this.events.emitToDmAudience(
				conv.id,
				staffView,
				audience.otherUserId,
				"dm:message",
				projectDmMessage({ ...dto, replyTo, ...team }, audience.projection)
			)
		}
	}

	private async findAutomationPeer(peerUserId: string) {
		try {
			const [peer] = await db
				.select({ name: users.name, platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, peerUserId))
				.limit(1)
			return peer ?? null
		} catch (error) {
			// Keep the service test double-compatible when no peer lookup is configured.
			if (error instanceof TypeError) return null
			throw error
		}
	}

	private qChatGreetingDedupeKey(lastMessageAt: Date | null): string {
		if (!lastMessageAt || Date.now() - lastMessageAt.getTime() < QCHAT_GREETING_REPEAT_AFTER_MS) {
			return QCHAT_GREETING_DEDUPE_KEY
		}
		return `${QCHAT_GREETING_DEDUPE_KEY}:${Date.now()}`
	}

	private async postAutomatedQChatMessage(args: {
		senderUserId: string
		recipientUserId: string
		senderName: string
		content: string
		dedupeKey?: string
		type?: "text" | "notification"
	}): Promise<boolean> {
		const conv = await this.ensureConversationForUsers(args.senderUserId, args.recipientUserId)
		const messageType = args.type ?? "notification"
		const [existing] = await db
			.select({ id: dmMessages.id })
			.from(dmMessages)
			.where(
				and(
					eq(dmMessages.conversationId, conv.id),
					eq(dmMessages.senderUserId, args.senderUserId),
					eq(dmMessages.type, messageType),
					args.dedupeKey
						? eq(dmMessages.dedupeKey, args.dedupeKey)
						: eq(dmMessages.content, args.content)
				)
			)
			.limit(1)
		if (existing) return false

		const now = new Date()
		const [inserted] = await db
			.insert(dmMessages)
			.values({
				conversationId: conv.id,
				senderUserId: args.senderUserId,
				content: args.content,
				fileUrl: null,
				type: messageType,
				dedupeKey: args.dedupeKey ?? null,
				// T-008 §6.3: credited to the team, never to a person.
				senderKind: "automation",
				createdAt: now,
			})
			.returning()
		if (!inserted) return false

		const preview = args.content.length > 100 ? `${args.content.slice(0, 100)}…` : args.content
		await db
			.update(dmConversations)
			.set({ lastMessagePreview: preview, lastMessageAt: now, updatedAt: now })
			.where(eq(dmConversations.id, conv.id))

		const automationSenderRole = await loadPlatformRole(args.senderUserId)
		const dto = {
			id: inserted.id,
			conversationId: conv.id,
			senderId: args.senderUserId,
			senderName: projectDmSenderName(args.senderName, automationSenderRole),
			type: inserted.type,
			content: inserted.content,
			fileUrl: null,
			ticketId: null,
			ticketCode: null,
			isRead: false,
			isDeletedForEveryone: false,
			replyTo: null,
			createdAt: inserted.createdAt.toISOString(),
			updatedAt: inserted.createdAt.toISOString(),
		}
		await this.emitDmMessagePerAudience(conv, dto)
		for (const participantId of [conv.lowUserId, conv.highUserId]) {
			this.events.emitToUser(participantId, "dm:conversation-updated", {
				conversationId: conv.id,
				lastMessagePreview: preview,
				lastMessageAt: now.toISOString(),
			})
		}
		return true
	}

	private async resolveTicketLink(senderUserId: string, peerUserId: string, ticketId?: number) {
		if (ticketId === undefined) return null

		const [sender] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, senderUserId))
			.limit(1)
		if (sender?.platformRole !== "super_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only superadmins can associate messages with support tickets",
			})
		}

		const [ticket] = await db
			.select({ id: tickets.id, authorId: tickets.authorId, category: tickets.category })
			.from(tickets)
			.where(eq(tickets.id, ticketId))
			.limit(1)
		if (!ticket) {
			throw new ORPCError("BAD_REQUEST", { message: "Ticket not found" })
		}
		if (ticket.authorId !== peerUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "The ticket author must be the other participant in this conversation",
			})
		}

		return { ...ticket, ticketCode: formatTicketCode(ticket.category, ticket.id) }
	}

	private async getSuperAdminConversation(viewerUserId: string, conversationId: string) {
		await this.assertSuperAdmin(viewerUserId)
		const [conversation] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.id, conversationId))
			.limit(1)
		if (!conversation) throw new NotFoundException(`Conversation ${conversationId} not found`)
		return conversation
	}

	async setConversationArchive(viewerUserId: string, conversationId: string, archived: boolean) {
		const [target] = await db
			.select({ kind: dmConversations.kind })
			.from(dmConversations)
			.where(eq(dmConversations.id, conversationId))
			.limit(1)
		if (target?.kind === "team") {
			return this.setTeamConversationArchive(viewerUserId, conversationId, archived)
		}
		await this.getSuperAdminConversation(viewerUserId, conversationId)
		const archivedAt = archived ? new Date() : null
		await db
			.update(dmConversations)
			.set({ superAdminArchivedAt: archivedAt, updatedAt: new Date() })
			.where(eq(dmConversations.id, conversationId))
		this.events.emitToUser(viewerUserId, "dm:conversation-updated", {
			conversationId,
			archived,
		})
		return { ok: true as const, archived }
	}

	/**
	 * T-008 §6.3: archiving a team thread hides it for every staff member (`qchat.archive`), is
	 * audited, and is cleared by the next customer message.
	 */
	private async setTeamConversationArchive(
		viewerUserId: string,
		conversationId: string,
		archived: boolean
	) {
		const role = await loadPlatformRole(viewerUserId)
		if (role !== "super_admin" && role !== "maxwell") {
			throw new ForbiddenException("Only the QLegal team can archive team conversations")
		}
		const now = new Date()
		await db.transaction(async tx => {
			// T-008 review: only a live (unmerged) team thread; nothing is audited otherwise.
			const [updated] = await tx
				.update(dmConversations)
				.set({
					teamArchivedAt: archived ? now : null,
					teamArchivedByUserId: archived ? viewerUserId : null,
					updatedAt: now,
				})
				.where(
					and(
						eq(dmConversations.id, conversationId),
						eq(dmConversations.kind, "team"),
						isNull(dmConversations.mergedIntoConversationId)
					)
				)
				.returning({ id: dmConversations.id })
			if (!updated) throw new NotFoundException(`Conversation ${conversationId} not found`)
			await tx.insert(auditEvents).values({
				actorUserId: viewerUserId,
				eventType: archived ? "qchat_team_thread_archived" : "qchat_team_thread_restored",
				targetTable: "dm_conversations",
				targetId: conversationId,
				payload: { actorRole: role, archived },
			})
		})
		for (const staffId of await this.teamStaffUserIds()) {
			this.events.emitToUser(staffId, "dm:conversation-updated", { conversationId, archived })
		}
		return { ok: true as const, archived }
	}

	/**
	 * Reviewer MED (T-008): an attachment must be a file the sender may put in this thread, checked
	 * before anything is stored.
	 * - A QChat upload (`dm_attachment`): the sender uploaded it, and it hasn't been posted to
	 *   another conversation (a legacy thread merged into this one counts as this one). Staff upload
	 *   and post under their own user id, team threads included, so team-side uploads pass.
	 * - Any other file (a secretary sharing a review, appointment or QuickSign document): the sender
	 *   owns it or can already open it without chat. Chat never grants access to such a file.
	 * A malformed link or a missing or deleted file is BAD_REQUEST; anything else is FORBIDDEN.
	 */
	private async assertAttachmentAllowed(
		senderUserId: string,
		conversationId: string,
		fileUrl: string,
		fileAccessCtx?: QlegalSessionContext | null
	): Promise<void> {
		const fileId = dmFileUrlObjectId(fileUrl)
		if (!fileId) {
			throw new ORPCError("BAD_REQUEST", { message: "This attachment link isn't valid." })
		}
		const [file] = await db
			.select({
				id: fileObjects.id,
				ownerUserId: fileObjects.ownerUserId,
				purpose: fileObjects.purpose,
			})
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This attachment couldn't be found. Upload it again.",
			})
		}
		if (file.purpose === "dm_attachment") {
			if (file.ownerUserId !== senderUserId) {
				throw new ORPCError("FORBIDDEN", { message: "You can only attach files you uploaded." })
			}
			const [elsewhere] = await db
				.select({ id: dmMessages.id })
				.from(dmMessages)
				.innerJoin(dmConversations, eq(dmConversations.id, dmMessages.conversationId))
				.where(
					and(
						sql`${dmMessages.fileUrl} ~ ${dmFileUrlSqlPattern(fileId)}`,
						ne(dmMessages.conversationId, conversationId),
						or(
							isNull(dmConversations.mergedIntoConversationId),
							ne(dmConversations.mergedIntoConversationId, conversationId)
						)
					)
				)
				.limit(1)
			if (elsewhere) {
				throw new ORPCError("FORBIDDEN", {
					message: "This file belongs to another conversation. Upload it again here.",
				})
			}
			return
		}
		if (file.ownerUserId === senderUserId) return
		const ctx =
			fileAccessCtx?.userId === senderUserId
				? fileAccessCtx
				: qlegalSessionFallback({ userId: senderUserId })
		if (this.files && (await this.files.getActiveRecordForUser(fileId, ctx))) return
		throw new ORPCError("FORBIDDEN", { message: "You can't share this file here." })
	}

	/**
	 * Rev 1 R5: the stored client-facing name of a team-side attachment, numbered per Manila day
	 * in this thread. Only the file's MIME and extension are read, never its original name text.
	 */
	private async nextCustomerFileName(
		conversationId: string,
		fileUrl: string,
		caption: string,
		at: Date
	) {
		const fileId = dmFileUrlObjectId(fileUrl) ?? ""
		const [file] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, fileId))
			.limit(1)
		const day = manilaYmd(at)
		const [prior] = await db
			.select({ n: count() })
			.from(dmMessages)
			.where(
				and(
					eq(dmMessages.conversationId, conversationId),
					sql`${dmMessages.customerFileName} is not null`,
					sql`to_char(${dmMessages.createdAt} + interval '8 hours', 'YYYY-MM-DD') = ${day}`
				)
			)
		return customerAttachmentFileName({
			createdAt: at,
			sameDayOrdinal: Number(prior?.n ?? 0) + 1,
			// Only the extension of a filename-only caption is used (never its text).
			originalName: isFilenameOnlyCaption(caption) ? caption : null,
			mime: file?.mime ?? null,
		})
	}

	/**
	 * Marks only this conversation read for the viewer. T-009 L-b: a non-staff viewer's other
	 * threads with the same desk are NOT marked read here; the grouped desk row
	 * (`groupConversationsByDeskAlias`) keeps their unread in its total and next opens the most
	 * recent desk thread that still has unread messages.
	 */
	async markRead(viewerUserId: string, conversationId: string) {
		const conv = await this.loadAccessibleConversation(viewerUserId, conversationId)
		const now = new Date()
		if (isTeamSideViewer(viewerUserId, conv)) {
			// T-008 §6.2: per-staff cursor; the customer's cursor and other staff are untouched.
			await db
				.insert(dmConversationStaffReads)
				.values({ conversationId, staffUserId: viewerUserId, lastReadAt: now, updatedAt: now })
				.onConflictDoUpdate({
					target: [dmConversationStaffReads.conversationId, dmConversationStaffReads.staffUserId],
					set: { lastReadAt: now, updatedAt: now },
				})
		} else {
			const patch =
				viewerUserId === conv.lowUserId
					? { lowUserLastReadAt: now, updatedAt: now }
					: { highUserLastReadAt: now, updatedAt: now }
			await db.update(dmConversations).set(patch).where(eq(dmConversations.id, conversationId))
		}

		// Per audience: a client learns "the team read it", never which staff member (T-009).
		const peerId = conversationPeerFor(viewerUserId, conv)
		// T-008 (Guard MED): a pair staff member who has lost their team role gets no receipt.
		const peerHasAccess = await this.stillHasAccess(peerId, conv)
		for (const audience of await loadDmAudiences(conv, [viewerUserId])) {
			const frame = {
				conversationId,
				readerUserId: projectDmUserId(viewerUserId, audience.projection),
				readAt: now.toISOString(),
			}
			this.events.emitToDmAudience(
				conversationId,
				audience.projection.viewerIsStaff,
				audience.otherUserId,
				"dm:read",
				frame
			)
			if (audience.viewerUserId === peerId && peerHasAccess) {
				this.events.emitToUser(peerId, "dm:read", frame)
			}
		}

		return { ok: true as const }
	}
}

/** Postgres unique_violation (23505), also when drizzle wraps the driver error in `cause`. */
function isUniqueViolation(error: unknown): boolean {
	for (let e: unknown = error, depth = 0; e && depth < 4; depth += 1) {
		if (typeof e === "object" && (e as { code?: unknown }).code === "23505") return true
		e = typeof e === "object" ? (e as { cause?: unknown }).cause : undefined
	}
	return false
}
