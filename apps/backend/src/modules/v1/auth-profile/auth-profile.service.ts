import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, isNull } from "drizzle-orm"

import {
	formatEnpTin,
	normalizeLegalSpecializations,
	normalizeNotarialActRates,
	resolveAccountRoleBadge,
} from "@repo/contracts"
import {
	accounts,
	clientProfiles,
	enpProfiles,
	esnappedAccounts,
	hypervergeTransactions,
	subOrgs,
	users,
} from "@repo/db/schema"

import { syncGlobalProfileEmailVerified } from "@/common/database/sync-global-profile-email-verified"
import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { formatGovernmentIdTypeLabel } from "@/services/hyperverge/government-id-type-label"
import {
	extractDecisionInputsFromLinkKycResults,
	HypervergeLivenessService,
} from "@/services/hyperverge/hyperverge-liveness.service"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { LmsSyncService } from "@/services/lms/lms-sync.service"
import { db } from "@/common/database/database.client"
import type { ActiveWorkspace, QlegalRole } from "@/common/session/qlegal-session.types"
import { resolveUserWorkspace, switchUserWorkspace } from "@/common/session/resolve-user-workspace"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { doconchainOrgEmailFallback, env } from "@/config/env.config"
import { resolveEnpCommissionValidation } from "@/modules/v1/auth-profile/lib/assert-enp-commission-active"
import {
	assertCommissionExpiryOnOrAfterRollDate,
	assertNotarialCredentialInput,
	parseProfileCalendarDate,
} from "@/modules/v1/auth-profile/lib/assert-notarial-credential-dates"
import {
	assertPlatformEntryKycVerified,
	assertProfileKycVerified,
} from "@/modules/v1/auth-profile/lib/assert-profile-kyc-verified"
import {
	effectiveAppRole,
	qlegalRoleFromProfiles,
} from "@/modules/v1/auth-profile/lib/effective-app-role"
import {
	COMMISSION_EXPIRY_REMIND_SNOOZE_HOURS,
	commissionWarningDismissKey,
	deriveEnpCommissionValidation,
} from "@/modules/v1/auth-profile/lib/enp-commission-validation"
import {
	resolveGlobalCapabilities,
	type GlobalCapabilities,
} from "@/modules/v1/auth-profile/lib/global-capabilities"
import {
	deriveGovernmentIdValidation,
	GOVERNMENT_ID_EXPIRY_REMIND_SNOOZE_HOURS,
	governmentIdWarningDismissKey,
} from "@/modules/v1/auth-profile/lib/government-id-expiry-validation"
import { isDedupeEnrolled } from "@/modules/v1/auth-profile/lib/kyc-validity-window"
import { resolveDailyLivenessProfileFields } from "@/modules/v1/auth-profile/lib/resolve-daily-liveness-profile-fields"
import { enpIdentitySeedFromClient } from "@/modules/v1/auth-profile/lib/sync-enp-identity-from-client"
import { DoconchainInviteService } from "@/modules/v1/doconchain-invite/doconchain-invite.service"
import { FirmClientInviteService } from "@/modules/v1/firm-client-invite/firm-client-invite.service"
import {
	deriveOnboardingStep,
	isEnpOnboardingComplete,
	isLmsCertificationPath,
} from "@/modules/v1/onboarding/derive-onboarding-step"
import { isHypervergeTxnPermanentlySkipped } from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"
import { isAppointmentsModuleEnabled } from "@/modules/v1/platform-modules/lib/appointments-module"
import { isCommissionApplicationsModuleEnabled } from "@/modules/v1/platform-modules/lib/commission-applications-module"
import { isNotarizeModuleEnabled } from "@/modules/v1/platform-modules/lib/notarize-module"
import { isPaymentsModuleEnabled } from "@/modules/v1/platform-modules/lib/payments-module"
import { isTokenPurchaseModuleEnabled } from "@/modules/v1/platform-modules/lib/token-purchase-module"
import { getSecretaryKind } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { isFirmEnpManagedBySubOrgAdmin } from "@/modules/v1/sub-org-tokens/lib/firm-enp-token-scope"
import { firmSubOrgIdForOwner, loadFirmBranding } from "@/modules/v1/sub-orgs/lib/firm-scope"
import { enpRequiresTokenPurchaseSupplementAcknowledgement } from "@/modules/v1/tokens/lib/token-purchase-supplement"
import { TokensService } from "@/modules/v1/tokens/tokens.service"
import { calendarYmdFromDate, dateToIsoOrEpoch, dateToIsoOrNull } from "@/utils/safe-timestamp"

type UserProfileDto = V1Outputs["authProfile"]["me"]
type SessionBootstrapDto = V1Outputs["authProfile"]["bootstrap"]
type HypervergeTransactionDto = V1Outputs["authProfile"]["identityHistory"][number]

type UpdateProfileInput = V1Inputs["authProfile"]["update"]
type BootstrapRoleInput = V1Inputs["authProfile"]["bootstrapRole"]
type SwitchWorkspaceInput = V1Inputs["authProfile"]["switchWorkspace"]
type DismissCommissionExpiryWarningInput = V1Inputs["authProfile"]["dismissCommissionExpiryWarning"]

const DEFAULT_PLATFORM_ID = "qlegal"

type IdentityStatusApi = UserProfileDto["identityStatus"]
type CertificateStatusApi = UserProfileDto["certificateStatus"]
type UserRoleApi = UserProfileDto["role"]
type HypervergeStatusApi = HypervergeTransactionDto["status"]

function parseOptionalProfileDate(ymd: string | undefined, fieldLabel: string): Date | null {
	if (!ymd?.trim()) return null
	return parseProfileCalendarDate(ymd, fieldLabel)
}

function mapEnpNotarialSealProfileFields(
	enp: Pick<
		typeof enpProfiles.$inferSelect,
		| "rollDate"
		| "ptrLocation"
		| "ptrDate"
		| "ibpDate"
		| "ibpChapter"
		| "mcleStatus"
		| "mclePeriod"
		| "mcleDate"
		| "ulasCompliance"
	>
) {
	return {
		rollDate: calendarYmdFromDate(enp.rollDate ?? undefined),
		ptrLocation: enp.ptrLocation ?? null,
		ptrDate: calendarYmdFromDate(enp.ptrDate ?? undefined),
		ibpDate: enp.ibpDate ?? null,
		ibpChapter: enp.ibpChapter ?? null,
		mcleStatus: enp.mcleStatus ?? null,
		mclePeriod: enp.mclePeriod ?? null,
		mcleDate: calendarYmdFromDate(enp.mcleDate ?? undefined),
		ulasCompliance: enp.ulasCompliance ?? null,
	}
}

function mapIdentityFromEnp(
	dbStatus: "unverified" | "pending" | "verified" | "failed"
): IdentityStatusApi {
	switch (dbStatus) {
		case "unverified":
			return "unverified"
		case "pending":
			return "pending"
		case "verified":
			return "verified"
		case "failed":
			return "rejected"
		default:
			return "unverified"
	}
}

function mapEffectiveIdentityStatus(
	dbStatus: "unverified" | "pending" | "verified" | "failed" | undefined,
	kycBypass: boolean
): IdentityStatusApi {
	if (kycBypass) return "verified"
	return dbStatus ? mapIdentityFromEnp(dbStatus) : "unverified"
}

function mapGlobalEffectiveIdentityStatus(
	dbStatus: "unverified" | "pending" | "verified" | "failed" | undefined,
	kycBypass: boolean,
	globalCapabilities: GlobalCapabilities
): IdentityStatusApi {
	if (globalCapabilities.kycBypass || globalCapabilities.identityStatus === "verified") {
		return "verified"
	}
	return mapEffectiveIdentityStatus(dbStatus, kycBypass)
}

function mapCertificateFromEnp(db: "none" | "certified" | "revoked"): CertificateStatusApi {
	switch (db) {
		case "none":
			return "none"
		case "certified":
			return "active"
		case "revoked":
			return "revoked"
		default:
			return "none"
	}
}

function splitDisplayName(name: string): {
	firstName: string
	middleName: string
	lastName: string
} {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "User", middleName: "", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, middleName: "", lastName: "." }
	if (parts.length === 2) return { firstName: parts[0]!, middleName: "", lastName: parts[1]! }
	return {
		firstName: parts[0]!,
		middleName: parts.slice(1, -1).join(" "),
		lastName: parts[parts.length - 1]!,
	}
}

function composeDisplayName(parts: {
	firstName: string
	middleName?: string | null
	lastName: string
}): string {
	return [parts.firstName.trim(), parts.middleName?.trim() ?? "", parts.lastName.trim()]
		.filter(Boolean)
		.join(" ")
}

async function mapCommissionValidation(
	userId: string,
	enp: Pick<
		typeof enpProfiles.$inferSelect,
		| "certificateStatus"
		| "commissionValidUntil"
		| "commissionExpiryNoticeDismissals"
		| "commissionExpiryNoticeSnoozeUntil"
		| "scCommissionStatus"
	>
): Promise<UserProfileDto["commissionValidation"]> {
	return resolveEnpCommissionValidation(userId, {
		certificateStatus: enp.certificateStatus,
		commissionValidUntil: enp.commissionValidUntil,
		commissionExpiryNoticeDismissals: enp.commissionExpiryNoticeDismissals ?? [],
		commissionExpiryNoticeSnoozeUntil: enp.commissionExpiryNoticeSnoozeUntil ?? null,
		scCommissionStatus: enp.scCommissionStatus ?? null,
	})
}

function mapGovernmentIdValidation(
	row: Pick<
		typeof enpProfiles.$inferSelect | typeof clientProfiles.$inferSelect,
		| "governmentIdValidUntil"
		| "governmentIdExpiryNoticeDismissals"
		| "governmentIdExpiryNoticeSnoozeUntil"
	>
): UserProfileDto["governmentIdValidation"] {
	return deriveGovernmentIdValidation({
		governmentIdValidUntil: row.governmentIdValidUntil ?? null,
		governmentIdExpiryNoticeDismissals: row.governmentIdExpiryNoticeDismissals ?? [],
		governmentIdExpiryNoticeSnoozeUntil: row.governmentIdExpiryNoticeSnoozeUntil ?? null,
	})
}

function mapHypervergeStatus(
	db: "started" | "success" | "fail" | "needs_review"
): HypervergeStatusApi {
	switch (db) {
		case "started":
			return "in_progress"
		case "success":
			return "approved"
		case "fail":
			return "rejected"
		case "needs_review":
			return "needs_review"
		default:
			return "pending"
	}
}

function readTxnMeta(raw: unknown): {
	documentType?: string
	confidence?: number | null
	reason?: string | null
} {
	if (!raw || typeof raw !== "object") return {}
	const o = raw as Record<string, unknown>
	const documentType = typeof o.documentType === "string" ? o.documentType : undefined
	const confidence = typeof o.confidence === "number" ? o.confidence : null
	const reason = typeof o.reason === "string" ? o.reason : null
	return { documentType, confidence, reason }
}

/** KYC reference shown to a user whose identity is blocked as a duplicate. */
async function loadIdentityBlockedReference(
	row:
		| { identityReviewReason: "dedupe_match" | null; latestHypervergeTxnId: string | null }
		| undefined
): Promise<string | null> {
	if (row?.identityReviewReason !== "dedupe_match" || !row.latestHypervergeTxnId) return null
	const [txn] = await db
		.select({ hvTransactionId: hypervergeTransactions.hvTransactionId })
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.id, row.latestHypervergeTxnId))
		.limit(1)
	return txn?.hvTransactionId ?? null
}

export type DoconchainParentOrgSyncStatus =
	| "joined"
	| "already_member"
	| "skipped_not_configured"
	| "skipped_no_email"
	| "failed"

export interface DoconchainParentOrgSyncResult {
	email: string
	status: DoconchainParentOrgSyncStatus
	message: string | null
	organizationId: string | null
}

@Injectable()
export class AuthProfileService {
	private readonly log = new Logger(AuthProfileService.name)
	/** Skip repeat successful DocOnChain auto-join for this long per email. */
	private readonly doconchainAutoJoinSuccessUntil = new Map<string, number>()
	/** Back off failed auto-join attempts (seat limits, DC outages) without blocking forever. */
	private readonly doconchainAutoJoinFailureUntil = new Map<string, number>()
	/** `/me` and bootstrap fire together on page load; concurrent joins create duplicate DC members. */
	private readonly doconchainAutoJoinInflight = new Map<
		string,
		Promise<DoconchainParentOrgSyncResult>
	>()

	constructor(
		private readonly dc: DoconchainAdapterService,
		private readonly tokens: TokensService,
		private readonly doconchainInvites: DoconchainInviteService,
		private readonly lmsSync: LmsSyncService,
		private readonly firmClients: FirmClientInviteService,
		private readonly hypervergeLiveness: HypervergeLivenessService
	) {}

	async listEnpOnboardingSubOrgs() {
		const rows = await db
			.select({ id: subOrgs.id, name: subOrgs.name })
			.from(subOrgs)
			.where(and(eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.orderBy(subOrgs.name)
		return { items: rows }
	}

	private async resolveFirmSubOrgForEnpOnboarding(
		subOrgId: string | undefined | null,
		platformId = DEFAULT_PLATFORM_ID
	) {
		const trimmed = subOrgId?.trim()
		if (!trimmed) return null
		const [row] = await db
			.select({ id: subOrgs.id, name: subOrgs.name })
			.from(subOrgs)
			.where(
				and(
					eq(subOrgs.id, trimmed),
					eq(subOrgs.platformId, platformId),
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.deletedAt)
				)
			)
			.limit(1)
		return row ?? null
	}

	private async tryAutoJoinDoconchainOrganization(user: typeof users.$inferSelect): Promise<void> {
		await this.syncDoconchainParentOrgMembershipForUser(user)
	}

	/** Join a QLegal user into the configured DocOnChain parent org (prelive/staging). */
	async syncDoconchainParentOrgMembershipForUser(
		user: Pick<typeof users.$inferSelect, "email" | "name">,
		options?: { bypassCooldown?: boolean }
	): Promise<DoconchainParentOrgSyncResult> {
		const emailKey = user.email?.trim().toLowerCase() ?? ""
		if (!emailKey) return this.syncDoconchainParentOrgMembershipUncoalesced(user, options)
		const inflight = this.doconchainAutoJoinInflight.get(emailKey)
		if (inflight) return inflight
		const work = this.syncDoconchainParentOrgMembershipUncoalesced(user, options).finally(() => {
			this.doconchainAutoJoinInflight.delete(emailKey)
		})
		this.doconchainAutoJoinInflight.set(emailKey, work)
		return work
	}

	private async syncDoconchainParentOrgMembershipUncoalesced(
		user: Pick<typeof users.$inferSelect, "email" | "name">,
		options?: { bypassCooldown?: boolean }
	): Promise<DoconchainParentOrgSyncResult> {
		const email = user.email?.trim() ?? ""
		const emailKey = email.toLowerCase()
		const organizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim() ?? null

		if (!organizationId || !this.dc.isConfigured()) {
			return {
				email,
				status: "skipped_not_configured",
				message: "DocOnChain parent org is not configured on this backend",
				organizationId,
			}
		}
		if (!emailKey) {
			return {
				email,
				status: "skipped_no_email",
				message: "User email is required",
				organizationId,
			}
		}

		const now = Date.now()
		if (!options?.bypassCooldown) {
			const successUntil = this.doconchainAutoJoinSuccessUntil.get(emailKey) ?? 0
			if (now < successUntil) {
				return {
					email,
					status: "already_member",
					message: "Skipped — recently synced",
					organizationId,
				}
			}
			const failureUntil = this.doconchainAutoJoinFailureUntil.get(emailKey) ?? 0
			if (now < failureUntil) {
				return {
					email,
					status: "failed",
					message: "Skipped — cooling down after a recent failure",
					organizationId,
				}
			}
		}

		const orgEmail = doconchainOrgEmailFallback()?.trim()
		if (!orgEmail) {
			const message =
				"DOCONCHAIN_ORGANIZATION_ID is set but neither DOCONCHAIN_ORG_EMAIL nor DOCONCHAIN_EMAIL is set"
			this.log.warn(`${message}; skipping auto-join for ${email}`)
			return { email, status: "skipped_not_configured", message, organizationId }
		}

		const { firstName, lastName } = splitDisplayName(user.name)
		const role = env.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE?.trim() || "Member"

		try {
			const membership = await this.dc.isEmailMemberOfConfiguredParentOrganization(email)
			if (membership === true) {
				this.doconchainAutoJoinSuccessUntil.set(emailKey, now + 24 * 60 * 60_000)
				this.doconchainAutoJoinFailureUntil.delete(emailKey)
				this.log.debug(
					`Doconchain auto-join skipped for ${email}: already a member of org ${organizationId}`
				)
				return {
					email,
					status: "already_member",
					message: `Already a member of org ${organizationId}`,
					organizationId,
				}
			}

			const result = await this.dc.autoJoinMemberToOrganization({
				email,
				firstName,
				lastName,
				role,
				organizationId,
			})
			this.doconchainAutoJoinSuccessUntil.set(emailKey, now + 24 * 60 * 60_000)
			this.doconchainAutoJoinFailureUntil.delete(emailKey)
			if (result.alreadyMember) {
				this.log.debug(`Doconchain auto-join: ${email} already in org ${organizationId}`)
				return {
					email,
					status: "already_member",
					message: `Already in org ${organizationId}`,
					organizationId,
				}
			}
			this.log.log(`Doconchain auto-joined ${email} into org ${organizationId}`)
			return {
				email,
				status: "joined",
				message: `Joined org ${organizationId}`,
				organizationId,
			}
		} catch (error) {
			const msg = error instanceof Error ? error.message : String(error)
			this.doconchainAutoJoinFailureUntil.set(emailKey, now + 2 * 60_000)
			this.log.warn(`Doconchain auto-join failed for ${email}: ${msg}`)
			return { email, status: "failed", message: msg, organizationId }
		}
	}

	async ensureClientProfile(userId: string, platformId?: string | null): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")
		// Invited secretaries sign up through the public register form but are staff, not clients.
		if (userRow.platformRole === "secretary") return this.getProfile(userId, "none")
		const profilePlatformId = platformId ?? userRow.platformId ?? DEFAULT_PLATFORM_ID

		const [existing] = await db
			.select()
			.from(clientProfiles)
			.where(
				and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
			)
			.limit(1)
		if (!existing) {
			await this.firmClients.claimPendingInvitesForUser(userId, userRow.email)
			const [afterClaim] = await db
				.select()
				.from(clientProfiles)
				.where(
					and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
				)
				.limit(1)
			if (!afterClaim) {
				const { firstName, middleName, lastName } = splitDisplayName(userRow.name)
				const now = new Date()
				await db.insert(clientProfiles).values({
					platformId: profilePlatformId,
					userId,
					firstName,
					middleName,
					lastName,
					createdAt: now,
					updatedAt: now,
				})
				await this.tryAutoJoinDoconchainOrganization(userRow)
			}
		}

		return this.getProfile(userId, "none")
	}

	async bootstrapRole(
		userId: string,
		input: BootstrapRoleInput,
		platformId?: string | null
	): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")
		const profilePlatformId = platformId ?? userRow.platformId ?? DEFAULT_PLATFORM_ID

		if (input.role === "client") {
			return this.ensureClientProfile(userId, profilePlatformId)
		}

		const [enpBefore] = await db
			.select()
			.from(enpProfiles)
			.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId)))
			.limit(1)
		if (enpBefore) {
			const selectedSubOrg = await this.resolveFirmSubOrgForEnpOnboarding(
				input.enpOnboardingSubOrgId,
				profilePlatformId
			)
			if (input.enpOnboardingSubOrgId?.trim() && !selectedSubOrg) {
				throw new BadRequestException("Unknown or inactive ENP onboarding group")
			}
			if (
				selectedSubOrg &&
				!isEnpOnboardingComplete(enpBefore) &&
				!enpBefore.onboardingPartnerLocked
			) {
				const now = new Date()
				const previousSubOrgId = enpBefore.subOrgId
				await db.transaction(async tx => {
					let personalId = previousSubOrgId
					const [personalOrg] = await tx
						.select({ id: subOrgs.id, kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
						.from(subOrgs)
						.where(eq(subOrgs.id, previousSubOrgId))
						.limit(1)
					if (!personalOrg || personalOrg.kind !== "personal" || personalOrg.deletedAt) {
						const [created] = await tx
							.insert(subOrgs)
							.values({
								platformId: profilePlatformId,
								ownerId: userId,
								name:
									`${enpBefore.firstName ?? ""} ${enpBefore.lastName ?? ""}`.trim() ||
									"ENP workspace",
								kind: "personal",
								createdAt: now,
								updatedAt: now,
							})
							.returning({ id: subOrgs.id })
						if (!created) throw new NotFoundException("Failed to create personal workspace")
						personalId = created.id
					}
					await tx
						.update(enpProfiles)
						.set({
							subOrgId: personalId,
							firmSubOrgId: selectedSubOrg.id,
							onboardingPartnerLocked: Boolean(input.enpOnboardingSubOrgLocked),
							updatedAt: now,
						})
						.where(
							and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId))
						)
					await tx
						.update(users)
						.set({ activeWorkspace: "firm", updatedAt: now })
						.where(eq(users.id, userId))
				})
			}
			await this.tryAutoJoinDoconchainOrganization(userRow)
			const [clientRow] = await db
				.select()
				.from(clientProfiles)
				.where(
					and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
				)
				.limit(1)
			return this.getProfile(
				userId,
				qlegalRoleFromProfiles(userRow.platformRole, enpBefore, clientRow)
			)
		}

		await this.ensureClientProfile(userId, profilePlatformId)

		const kyc = await assertProfileKycVerified(userId, "client", "applyEnp")
		if (!kyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: kyc.detail })
		}

		const { firstName, middleName, lastName } = splitDisplayName(userRow.name)
		const now = new Date()
		const [clientBeforeEnp] = await db
			.select()
			.from(clientProfiles)
			.where(
				and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
			)
			.limit(1)
		const identitySeed = enpIdentitySeedFromClient(clientBeforeEnp ?? null, now)
		const firmClaim = await this.doconchainInvites.findPendingFirmClaimForEmail(userRow.email)

		const selectedSubOrg = await this.resolveFirmSubOrgForEnpOnboarding(
			input.enpOnboardingSubOrgId,
			profilePlatformId
		)
		if (input.enpOnboardingSubOrgId?.trim() && !selectedSubOrg) {
			throw new BadRequestException("Unknown or inactive ENP onboarding group")
		}
		const subOrgLocked = Boolean(input.enpOnboardingSubOrgLocked)

		await db.transaction(async tx => {
			let personalId: string
			let firmSubOrgId: string | null = null

			if (firmClaim || selectedSubOrg) {
				firmSubOrgId = firmClaim?.qlegalSubOrgId ?? selectedSubOrg!.id
				const [personal] = await tx
					.insert(subOrgs)
					.values({
						platformId: profilePlatformId,
						ownerId: userId,
						name: `${firstName} ${lastName}`.trim() || "ENP workspace",
						kind: "personal",
						createdAt: now,
						updatedAt: now,
					})
					.returning()
				if (!personal) throw new NotFoundException("Failed to create sub-organization for ENP")
				personalId = personal.id
			} else {
				const [sub] = await tx
					.insert(subOrgs)
					.values({
						platformId: profilePlatformId,
						ownerId: userId,
						name: `${firstName} ${lastName}`.trim() || "ENP workspace",
						kind: "personal",
						createdAt: now,
						updatedAt: now,
					})
					.returning()
				if (!sub) throw new NotFoundException("Failed to create sub-organization for ENP")
				personalId = sub.id
			}

			await tx.insert(enpProfiles).values({
				platformId: profilePlatformId,
				userId,
				subOrgId: personalId,
				firmSubOrgId,
				firstName,
				middleName,
				lastName,
				onboardingPartnerLocked: subOrgLocked,
				...(identitySeed ?? {}),
				createdAt: now,
				updatedAt: now,
			})
			if (firmSubOrgId) {
				await tx
					.update(users)
					.set({ activeWorkspace: "firm", updatedAt: now })
					.where(eq(users.id, userId))
			}
		})

		if (firmClaim) {
			await this.doconchainInvites.markClaimClaimed(firmClaim.claimId, userId)
		}

		/** Profile KYC is free — never charge on ENP bootstrap; grant welcome Qredits if missing. */
		await this.tokens.ensurePersonalSignupBonus(userId)

		await this.tryAutoJoinDoconchainOrganization(userRow)
		const [enpAfter] = await db
			.select()
			.from(enpProfiles)
			.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId)))
			.limit(1)
		const [clientAfter] = await db
			.select()
			.from(clientProfiles)
			.where(
				and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
			)
			.limit(1)
		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(userRow.platformRole, enpAfter, clientAfter)
		)
	}

	/**
	 * Removes incomplete ENP setup so the account returns to client-only (dashboard, no /onboarding redirect).
	 */
	async cancelEnpOnboarding(userId: string): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")
		const profilePlatformId = userRow.platformId ?? DEFAULT_PLATFORM_ID

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId)))
			.limit(1)
		if (!enp) {
			throw new NotFoundException("No ENP profile found")
		}
		if (isEnpOnboardingComplete(enp)) {
			throw new BadRequestException(
				"ENP setup cannot be cancelled after certification is complete. Contact support if you need help."
			)
		}

		const subOrgId = enp.subOrgId
		const now = new Date()

		await db.transaction(async tx => {
			await tx
				.delete(enpProfiles)
				.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId)))
			await tx
				.update(subOrgs)
				.set({ deletedAt: now, updatedAt: now })
				.where(
					and(
						eq(subOrgs.id, subOrgId),
						eq(subOrgs.ownerId, userId),
						eq(subOrgs.kind, "personal"),
						isNull(subOrgs.deletedAt)
					)
				)
		})

		await this.ensureClientProfile(userId, profilePlatformId)
		const [clientRow] = await db
			.select()
			.from(clientProfiles)
			.where(
				and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
			)
			.limit(1)
		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(userRow.platformRole, undefined, clientRow)
		)
	}

	private async projectGlobalEnpCapability(
		userRow: Pick<
			typeof users.$inferSelect,
			"id" | "name" | "email" | "globalProfileId" | "phoneE164"
		>,
		profilePlatformId: string
	): Promise<void> {
		const globalCapabilities = await resolveGlobalCapabilities(userRow.id)
		if (globalCapabilities.enpStatus !== "active") return
		if (!userRow.globalProfileId) return

		const [existing] = await db
			.select({ userId: enpProfiles.userId, platformId: enpProfiles.platformId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userRow.id))
			.limit(1)
		const [source] = await db
			.select({
				sourceUser: {
					id: users.id,
					globalProfileId: users.globalProfileId,
				},
				sourceEnp: {
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					middleName: enpProfiles.middleName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
					phoneE164: enpProfiles.phoneE164,
					rollNo: enpProfiles.rollNo,
					rollDate: enpProfiles.rollDate,
					npnCommissionNo: enpProfiles.npnCommissionNo,
					commissionValidUntil: enpProfiles.commissionValidUntil,
					scCommissionStatus: enpProfiles.scCommissionStatus,
					scCommissionStatusSyncedAt: enpProfiles.scCommissionStatusSyncedAt,
					scCommissionStatusAdminOverride: enpProfiles.scCommissionStatusAdminOverride,
					ptrNo: enpProfiles.ptrNo,
					ptrLocation: enpProfiles.ptrLocation,
					ptrDate: enpProfiles.ptrDate,
					ibpNo: enpProfiles.ibpNo,
					ibpDate: enpProfiles.ibpDate,
					mcleNo: enpProfiles.mcleNo,
					mclePeriod: enpProfiles.mclePeriod,
					mcleDate: enpProfiles.mcleDate,
					notaryAddress: enpProfiles.notaryAddress,
					homeStreet: enpProfiles.homeStreet,
					barangay: enpProfiles.barangay,
					cityProvince: enpProfiles.cityProvince,
					certificateStatus: enpProfiles.certificateStatus,
					certificateId: enpProfiles.certificateId,
					certificateFileObjectId: enpProfiles.certificateFileObjectId,
					retakeCount: enpProfiles.retakeCount,
					directoryBaseFeePhp: enpProfiles.directoryBaseFeePhp,
					directorySpecializations: enpProfiles.directorySpecializations,
					legalSpecializations: enpProfiles.legalSpecializations,
					notarialActRates: enpProfiles.notarialActRates,
					directoryOfferedModes: enpProfiles.directoryOfferedModes,
					courseCompletedAt: enpProfiles.courseCompletedAt,
					tokenPurchaseSupplementAcknowledgedAt: enpProfiles.tokenPurchaseSupplementAcknowledgedAt,
					openAvailabilityJson: enpProfiles.openAvailabilityJson,
					weeklyAvailabilityJson: enpProfiles.weeklyAvailabilityJson,
				},
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(users.globalProfileId, userRow.globalProfileId))
			.orderBy(desc(enpProfiles.updatedAt))
			.limit(1)

		const sourceEnp = source?.sourceEnp
		const fallbackParts = splitDisplayName(userRow.name)
		const firstName = sourceEnp?.firstName ?? fallbackParts.firstName
		const middleName = sourceEnp?.middleName ?? fallbackParts.middleName
		const lastName = sourceEnp?.lastName ?? fallbackParts.lastName
		const now = new Date()

		await db.transaction(async tx => {
			if (existing) {
				if (sourceEnp) {
					await tx
						.update(enpProfiles)
						.set({
							platformId: profilePlatformId,
							rollNo: sourceEnp.rollNo ?? null,
							rollDate: sourceEnp.rollDate ?? null,
							npnCommissionNo: sourceEnp.npnCommissionNo ?? null,
							commissionValidUntil: sourceEnp.commissionValidUntil ?? null,
							scCommissionStatus: sourceEnp.scCommissionStatus ?? null,
							scCommissionStatusSyncedAt: sourceEnp.scCommissionStatusSyncedAt ?? null,
							scCommissionStatusAdminOverride: sourceEnp.scCommissionStatusAdminOverride ?? false,
							ptrNo: sourceEnp.ptrNo ?? null,
							ptrLocation: sourceEnp.ptrLocation ?? null,
							ptrDate: sourceEnp.ptrDate ?? null,
							ibpNo: sourceEnp.ibpNo ?? null,
							ibpDate: sourceEnp.ibpDate ?? null,
							mcleNo: sourceEnp.mcleNo ?? null,
							mclePeriod: sourceEnp.mclePeriod ?? null,
							mcleDate: sourceEnp.mcleDate ?? null,
							notaryAddress: sourceEnp.notaryAddress ?? null,
							homeStreet: sourceEnp.homeStreet ?? null,
							barangay: sourceEnp.barangay ?? null,
							cityProvince: sourceEnp.cityProvince ?? null,
							certificateStatus: sourceEnp.certificateStatus ?? "certified",
							certificateId: sourceEnp.certificateId ?? null,
							certificateFileObjectId: sourceEnp.certificateFileObjectId ?? null,
							retakeCount: sourceEnp.retakeCount ?? 0,
							directoryBaseFeePhp: sourceEnp.directoryBaseFeePhp ?? 500,
							directorySpecializations: sourceEnp.directorySpecializations ?? [],
							legalSpecializations: sourceEnp.legalSpecializations ?? [],
							notarialActRates: sourceEnp.notarialActRates ?? {},
							directoryOfferedModes: sourceEnp.directoryOfferedModes ?? [
								"remote",
								"in_person",
								"hybrid",
							],
							courseCompletedAt: sourceEnp.courseCompletedAt ?? now,
							tokenPurchaseSupplementAcknowledgedAt:
								sourceEnp.tokenPurchaseSupplementAcknowledgedAt ?? now,
							openAvailabilityJson: sourceEnp.openAvailabilityJson ?? null,
							weeklyAvailabilityJson: sourceEnp.weeklyAvailabilityJson ?? null,
							updatedAt: now,
						})
						.where(eq(enpProfiles.userId, userRow.id))
				}
				await this.projectEsnappedAccount(tx, userRow.globalProfileId, userRow.id, now)
				return
			}

			const [personal] = await tx
				.insert(subOrgs)
				.values({
					platformId: profilePlatformId,
					ownerId: userRow.id,
					name: `${firstName} ${lastName}`.trim() || "ENP workspace",
					kind: "personal",
					createdAt: now,
					updatedAt: now,
				})
				.returning({ id: subOrgs.id })
			if (!personal) throw new NotFoundException("Failed to create personal ENP workspace")

			await tx.insert(enpProfiles).values({
				platformId: profilePlatformId,
				userId: userRow.id,
				subOrgId: personal.id,
				firmSubOrgId: null,
				prefix: sourceEnp?.prefix ?? null,
				firstName,
				middleName,
				lastName,
				suffix: sourceEnp?.suffix ?? null,
				phoneE164: sourceEnp?.phoneE164 ?? userRow.phoneE164 ?? null,
				rollNo: sourceEnp?.rollNo ?? null,
				rollDate: sourceEnp?.rollDate ?? null,
				npnCommissionNo: sourceEnp?.npnCommissionNo ?? null,
				commissionValidUntil: sourceEnp?.commissionValidUntil ?? null,
				scCommissionStatus: sourceEnp?.scCommissionStatus ?? null,
				scCommissionStatusSyncedAt: sourceEnp?.scCommissionStatusSyncedAt ?? null,
				scCommissionStatusAdminOverride: sourceEnp?.scCommissionStatusAdminOverride ?? false,
				ptrNo: sourceEnp?.ptrNo ?? null,
				ptrLocation: sourceEnp?.ptrLocation ?? null,
				ptrDate: sourceEnp?.ptrDate ?? null,
				ibpNo: sourceEnp?.ibpNo ?? null,
				ibpDate: sourceEnp?.ibpDate ?? null,
				mcleNo: sourceEnp?.mcleNo ?? null,
				mclePeriod: sourceEnp?.mclePeriod ?? null,
				mcleDate: sourceEnp?.mcleDate ?? null,
				notaryAddress: sourceEnp?.notaryAddress ?? null,
				homeStreet: sourceEnp?.homeStreet ?? null,
				barangay: sourceEnp?.barangay ?? null,
				cityProvince: sourceEnp?.cityProvince ?? null,
				identityStatus: globalCapabilities.identityStatus === "verified" ? "verified" : "pending",
				identityVerifiedAt: globalCapabilities.identityStatus === "verified" ? now : null,
				certificateStatus: sourceEnp?.certificateStatus ?? "certified",
				certificateId: sourceEnp?.certificateId ?? null,
				certificateFileObjectId: sourceEnp?.certificateFileObjectId ?? null,
				retakeCount: sourceEnp?.retakeCount ?? 0,
				directoryBaseFeePhp: sourceEnp?.directoryBaseFeePhp ?? 500,
				directorySpecializations: sourceEnp?.directorySpecializations ?? [],
				legalSpecializations: sourceEnp?.legalSpecializations ?? [],
				notarialActRates: sourceEnp?.notarialActRates ?? {},
				directoryOfferedModes: sourceEnp?.directoryOfferedModes ?? [
					"remote",
					"in_person",
					"hybrid",
				],
				courseCompletedAt: sourceEnp?.courseCompletedAt ?? now,
				tokenPurchaseSupplementAcknowledgedAt:
					sourceEnp?.tokenPurchaseSupplementAcknowledgedAt ?? now,
				openAvailabilityJson: sourceEnp?.openAvailabilityJson ?? null,
				weeklyAvailabilityJson: sourceEnp?.weeklyAvailabilityJson ?? null,
				createdAt: now,
				updatedAt: now,
			})

			await this.projectEsnappedAccount(tx, userRow.globalProfileId, userRow.id, now)
		})
	}

	private async projectEsnappedAccount(
		tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
		globalProfileId: string | null,
		targetUserId: string,
		now: Date
	): Promise<void> {
		if (!globalProfileId) return

		const [targetAccount] = await tx
			.select({ id: esnappedAccounts.id })
			.from(esnappedAccounts)
			.where(and(eq(esnappedAccounts.enpUserId, targetUserId), isNull(esnappedAccounts.deletedAt)))
			.limit(1)
		if (targetAccount) return

		const [sourceAccount] = await tx
			.select({
				username: esnappedAccounts.username,
				passwordEncrypted: esnappedAccounts.passwordEncrypted,
				hmacSecretEncrypted: esnappedAccounts.hmacSecretEncrypted,
				status: esnappedAccounts.status,
				verifiedAt: esnappedAccounts.verifiedAt,
				lastError: esnappedAccounts.lastError,
			})
			.from(esnappedAccounts)
			.innerJoin(users, eq(users.id, esnappedAccounts.enpUserId))
			.where(
				and(
					eq(users.globalProfileId, globalProfileId),
					isNull(users.deletedAt),
					isNull(esnappedAccounts.deletedAt)
				)
			)
			.orderBy(desc(esnappedAccounts.updatedAt))
			.limit(1)
		if (!sourceAccount) return

		await tx.insert(esnappedAccounts).values({
			enpUserId: targetUserId,
			username: sourceAccount.username,
			passwordEncrypted: sourceAccount.passwordEncrypted,
			hmacSecretEncrypted: sourceAccount.hmacSecretEncrypted,
			status: sourceAccount.status,
			verifiedAt: sourceAccount.verifiedAt,
			lastError: sourceAccount.lastError,
			createdAt: now,
			updatedAt: now,
		})
	}

	async getProfile(
		userId: string,
		_qlegalRole: QlegalRole,
		sessionActiveWorkspace?: ActiveWorkspace | null
	): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")
		const profilePlatformId = userRow.platformId ?? DEFAULT_PLATFORM_ID
		await this.projectGlobalEnpCapability(userRow, profilePlatformId)
		const globalCapabilities = await resolveGlobalCapabilities(userId)

		// Fire-and-forget: returning users (e.g. after staging→prelive) join the configured
		// DocOnChain parent org on sign-in profile load. Membership is checked first; failures
		// are logged only. Never await — keeps GET /me fast (see get-profile.spec).
		void this.tryAutoJoinDoconchainOrganization(userRow)

		// Google OAuth users should be treated as verified. Persist off the request path.
		let emailVerified = Boolean(userRow.emailVerified)
		if (!emailVerified) {
			const [google] = await db
				.select({ id: accounts.accountId })
				.from(accounts)
				.where(and(eq(accounts.userId, userId), eq(accounts.providerId, "google")))
				.limit(1)
			if (google) {
				emailVerified = true
				void db
					.update(users)
					.set({ emailVerified: true, updatedAt: new Date() })
					.where(eq(users.id, userId))
					// PAL-111: this write bypasses Better Auth, so mirror it onto the global profile.
					.then(() => syncGlobalProfileEmailVerified(db, userId, true))
					.catch(() => undefined)
			}
		}

		const [[enpRow], [clientRow], workspace] = await Promise.all([
			db
				.select()
				.from(enpProfiles)
				.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId)))
				.limit(1),
			db
				.select()
				.from(clientProfiles)
				.where(
					and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
				)
				.limit(1),
			resolveUserWorkspace(userId, sessionActiveWorkspace),
		])

		const role = effectiveAppRole(userRow.platformRole, enpRow, clientRow) as UserRoleApi
		const kycBypass = userRow.kycBypass === true || globalCapabilities.kycBypass
		const [enpBlockedReference, clientBlockedReference] = await Promise.all([
			loadIdentityBlockedReference(enpRow),
			loadIdentityBlockedReference(clientRow),
		])
		const onboardingStep = deriveOnboardingStep(enpRow, clientRow)
		const hasEnpProfile = Boolean(enpRow)
		const accountRoleBadge = resolveAccountRoleBadge({
			hasEnpProfile,
			rollNumber: enpRow?.rollNo ?? null,
			npnCommissionNo: enpRow?.npnCommissionNo ?? null,
			scCommissionStatus: enpRow?.scCommissionStatus ?? null,
			commissionValidUntil: enpRow?.commissionValidUntil ?? null,
		})
		const lmsCertificationEnabled = isLmsCertificationPath()
		const [
			commissionApplicationsModuleEnabled,
			notarizeModuleEnabled,
			appointmentsModuleEnabled,
			tokenPurchaseModuleEnabled,
			paymentsModuleEnabled,
		] = await Promise.all([
			isCommissionApplicationsModuleEnabled(),
			isNotarizeModuleEnabled(),
			isAppointmentsModuleEnabled(),
			isTokenPurchaseModuleEnabled(),
			isPaymentsModuleEnabled(),
		])
		const firmManaged = Boolean(enpRow) && (await isFirmEnpManagedBySubOrgAdmin(userId))
		const tokenGrantFromSubOrg = firmManaged && workspace.activeContext === "firm"
		const requiresTokenPurchaseSupplementAcknowledgement =
			enpRow && !tokenGrantFromSubOrg
				? await enpRequiresTokenPurchaseSupplementAcknowledgement(userId)
				: false

		const ownedFirmId = role === "sub_org_admin" ? await firmSubOrgIdForOwner(userId) : null
		const membershipFirmId = workspace.firmSubOrgId ?? ownedFirmId
		const firmBranding =
			workspace.activeContext === "firm" ? await loadFirmBranding(membershipFirmId) : null
		const subOrgName = firmBranding?.name ?? workspace.availableContexts.firm?.name ?? null
		const workspaceFields = {
			activeContext: workspace.activeContext,
			availableContexts: workspace.availableContexts,
		}

		if (role === "enp" && enpRow) {
			const identityStatus = mapGlobalEffectiveIdentityStatus(
				enpRow.identityStatus,
				kycBypass,
				globalCapabilities
			)
			const dailyLiveness = await resolveDailyLivenessProfileFields({
				userId,
				role,
				identityStatus,
			})
			return {
				id: userRow.id,
				email: userRow.email,
				emailVerified,
				name: userRow.name,
				firstName: enpRow.firstName,
				middleName: enpRow.middleName,
				lastName: enpRow.lastName,
				role,
				accountRoleBadge,
				complianceAuditAccess: userRow.complianceAuditAccess ?? false,
				avatarUrl: userRow.image ?? null,
				phone: enpRow.phoneE164 ?? null,
				organization: null,
				position: null,
				namePrefix: enpRow.prefix ?? null,
				rollNumber: enpRow.rollNo ?? null,
				...mapEnpNotarialSealProfileFields(enpRow),
				regionProvinceCity: enpRow.cityProvince ?? null,
				officeAddress: enpRow.notaryAddress ?? null,
				ptrNumber: enpRow.ptrNo ?? null,
				ibpNumber: enpRow.ibpNo ?? null,
				mcleNumber: enpRow.mcleNo ?? null,
				residentialAddress: enpRow.homeStreet ?? null,
				commissionArea: enpRow.cityProvince ?? null,
				identityStatus,
				...dailyLiveness,
				certificateStatus: mapCertificateFromEnp(enpRow.certificateStatus),
				onboardingStep,
				commissionNumber: enpRow.npnCommissionNo ?? null,
				commissionExpiry: calendarYmdFromDate(enpRow.commissionValidUntil ?? undefined),
				certificateId: enpRow.certificateId ?? null,
				subOrgId: enpRow.subOrgId,
				subOrgName,
				enpOnboardingSubOrgLocked: enpRow.onboardingPartnerLocked,
				identityLastExpiredAt: dateToIsoOrNull(enpRow.identityLastExpiredAt ?? undefined),
				identityDedupeEnrolled: isDedupeEnrolled(enpRow),
				identityReviewReason: enpRow.identityReviewReason ?? null,
				identityReverifyReason: enpRow.identityReverifyReason ?? null,
				identityBlockedReference: enpBlockedReference,
				hasEnpProfile,
				directorySpecializations: (enpRow.directorySpecializations ??
					[]) as UserProfileDto["directorySpecializations"],
				legalSpecializations: enpRow.legalSpecializations ?? [],
				notarialActRates: normalizeNotarialActRates(enpRow.notarialActRates),
				vatRegistrationType: enpRow.vatRegistrationType,
				tin: enpRow.tin ?? null,
				externalPaymentDetails: enpRow.externalPaymentDetails ?? null,
				lmsCertificationEnabled,
				commissionApplicationsModuleEnabled,
				notarizeModuleEnabled,
				appointmentsModuleEnabled,
				tokenPurchaseModuleEnabled,
				tokenGrantFromSubOrg,
				requiresTokenPurchaseSupplementAcknowledgement,
				firmBranding,
				...workspaceFields,
				paymentsModuleEnabled,
				commissionValidation: await mapCommissionValidation(userId, enpRow),
				governmentIdExpiry: calendarYmdFromDate(enpRow.governmentIdValidUntil ?? undefined),
				governmentIdType: formatGovernmentIdTypeLabel(enpRow.governmentIdType) ?? null,
				governmentIdExpiryKind: enpRow.governmentIdExpiryKind ?? "unknown",
				governmentIdValidation: mapGovernmentIdValidation(enpRow),
				termsAcceptedAt: dateToIsoOrNull(userRow.termsAcceptedAt ?? undefined),
				createdAt: dateToIsoOrEpoch(userRow.createdAt),
				updatedAt: dateToIsoOrEpoch(userRow.updatedAt),
			}
		}

		if (clientRow) {
			const enpInProgress = Boolean(enpRow && !isEnpOnboardingComplete(enpRow))
			const sealFields =
				enpInProgress && enpRow
					? mapEnpNotarialSealProfileFields(enpRow)
					: {
							rollDate: null,
							ptrLocation: null,
							ptrDate: null,
							ibpDate: null,
							ibpChapter: null,
							mcleStatus: null,
							mclePeriod: null,
							mcleDate: null,
							ulasCompliance: null,
						}
			const identityStatus = mapGlobalEffectiveIdentityStatus(
				clientRow.identityStatus,
				kycBypass,
				globalCapabilities
			)
			const dailyLiveness = await resolveDailyLivenessProfileFields({
				userId,
				role,
				identityStatus,
			})
			return {
				id: userRow.id,
				email: userRow.email,
				emailVerified,
				name: userRow.name,
				firstName: clientRow.firstName,
				middleName: clientRow.middleName,
				lastName: clientRow.lastName,
				role,
				accountRoleBadge,
				complianceAuditAccess: userRow.complianceAuditAccess ?? false,
				avatarUrl: userRow.image ?? null,
				phone: clientRow.phoneE164 ?? null,
				organization: clientRow.organization ?? null,
				position: clientRow.position ?? null,
				namePrefix: enpInProgress ? (enpRow?.prefix ?? null) : null,
				rollNumber: enpInProgress ? (enpRow?.rollNo ?? null) : null,
				...sealFields,
				regionProvinceCity: enpInProgress ? (enpRow?.cityProvince ?? null) : null,
				officeAddress: enpInProgress ? (enpRow?.notaryAddress ?? null) : null,
				ptrNumber: enpInProgress ? (enpRow?.ptrNo ?? null) : null,
				ibpNumber: enpInProgress ? (enpRow?.ibpNo ?? null) : null,
				mcleNumber: enpInProgress ? (enpRow?.mcleNo ?? null) : null,
				residentialAddress: enpInProgress
					? (enpRow?.homeStreet ?? null)
					: (clientRow.homeStreet ?? null),
				residentialBarangay: enpInProgress ? null : (clientRow.barangay ?? null),
				residentialCityProvince: enpInProgress ? null : (clientRow.cityProvince ?? null),
				commissionArea: enpInProgress ? (enpRow?.cityProvince ?? null) : null,
				// Always surface the client workspace KYC while role is still `client`.
				// ENP onboarding KYC lives on the ENP profile and is checked in onboarding,
				// not via this badge / client booking gates.
				identityStatus,
				...dailyLiveness,
				certificateStatus:
					enpInProgress && enpRow ? mapCertificateFromEnp(enpRow.certificateStatus) : "none",
				onboardingStep,
				commissionNumber: null,
				commissionExpiry: null,
				certificateId: null,
				subOrgId: clientRow.subOrgId ?? null,
				subOrgName,
				identityLastExpiredAt: dateToIsoOrNull(clientRow.identityLastExpiredAt ?? undefined),
				identityDedupeEnrolled: isDedupeEnrolled(clientRow),
				identityReviewReason: clientRow.identityReviewReason ?? null,
				identityReverifyReason: clientRow.identityReverifyReason ?? null,
				identityBlockedReference: clientBlockedReference,
				hasEnpProfile,
				enpCommissionCertificate:
					enpInProgress && enpRow
						? {
								status: enpRow.commissionCertificateStatus,
								fileObjectId: enpRow.commissionCertificateFileObjectId ?? null,
								submittedAt: dateToIsoOrNull(enpRow.commissionCertificateSubmittedAt ?? undefined),
								reviewedAt: dateToIsoOrNull(enpRow.commissionCertificateReviewedAt ?? undefined),
								rejectionReason: enpRow.commissionCertificateRejectionReason ?? null,
							}
						: null,
				lmsCertificationEnabled,
				commissionApplicationsModuleEnabled,
				notarizeModuleEnabled,
				appointmentsModuleEnabled,
				tokenPurchaseModuleEnabled,
				tokenGrantFromSubOrg,
				firmBranding,
				...workspaceFields,
				paymentsModuleEnabled,
				commissionValidation:
					enpInProgress && enpRow ? await mapCommissionValidation(userId, enpRow) : null,
				governmentIdExpiry: calendarYmdFromDate(clientRow.governmentIdValidUntil ?? undefined),
				governmentIdType: formatGovernmentIdTypeLabel(clientRow.governmentIdType) ?? null,
				governmentIdExpiryKind: clientRow.governmentIdExpiryKind ?? "unknown",
				governmentIdValidation: mapGovernmentIdValidation(clientRow),
				termsAcceptedAt: dateToIsoOrNull(userRow.termsAcceptedAt ?? undefined),
				createdAt: dateToIsoOrEpoch(userRow.createdAt),
				updatedAt: dateToIsoOrEpoch(userRow.updatedAt),
			}
		}

		const fallbackNameParts = splitDisplayName(userRow.name)
		const identityStatus = mapGlobalEffectiveIdentityStatus(
			undefined,
			kycBypass,
			globalCapabilities
		)
		const dailyLiveness = await resolveDailyLivenessProfileFields({
			userId,
			role,
			identityStatus,
		})
		return {
			id: userRow.id,
			email: userRow.email,
			emailVerified,
			name: userRow.name,
			firstName: fallbackNameParts.firstName,
			middleName: fallbackNameParts.middleName,
			lastName: fallbackNameParts.lastName,
			role,
			accountRoleBadge,
			complianceAuditAccess: userRow.complianceAuditAccess ?? false,
			avatarUrl: userRow.image ?? null,
			phone: userRow.phoneE164 ?? null,
			organization: null,
			position: null,
			namePrefix: null,
			rollNumber: null,
			rollDate: null,
			regionProvinceCity: null,
			officeAddress: null,
			ptrNumber: null,
			ptrLocation: null,
			ptrDate: null,
			ibpNumber: null,
			ibpDate: null,
			mclePeriod: null,
			mcleNumber: null,
			mcleDate: null,
			residentialAddress: null,
			commissionArea: null,
			identityStatus,
			...dailyLiveness,
			certificateStatus: "none",
			onboardingStep: "complete",
			commissionNumber: null,
			commissionExpiry: null,
			certificateId: null,
			subOrgId: membershipFirmId,
			subOrgName,
			identityLastExpiredAt: null,
			identityDedupeEnrolled: false,
			identityReviewReason: null,
			identityReverifyReason: null,
			identityBlockedReference: null,
			hasEnpProfile: false,
			secretaryKind: role === "secretary" ? await getSecretaryKind(userId) : null,
			lmsCertificationEnabled,
			commissionApplicationsModuleEnabled,
			notarizeModuleEnabled,
			appointmentsModuleEnabled,
			tokenPurchaseModuleEnabled,
			tokenGrantFromSubOrg,
			firmBranding,
			...workspaceFields,
			paymentsModuleEnabled,
			commissionValidation: null,
			governmentIdExpiry: null,
			governmentIdType: null,
			governmentIdExpiryKind: null,
			governmentIdValidation: null,
			termsAcceptedAt: dateToIsoOrNull(userRow.termsAcceptedAt ?? undefined),
			createdAt: dateToIsoOrEpoch(userRow.createdAt),
			updatedAt: dateToIsoOrEpoch(userRow.updatedAt),
		}
	}

	/** Read-only shell payload — no invite claims, SC sync, or schema mutations. */
	async getBootstrap(
		userId: string,
		sessionActiveWorkspace?: ActiveWorkspace | null
	): Promise<SessionBootstrapDto> {
		const [userRow] = await db
			.select({
				id: users.id,
				email: users.email,
				name: users.name,
				image: users.image,
				platformId: users.platformId,
				globalProfileId: users.globalProfileId,
				platformRole: users.platformRole,
				complianceAuditAccess: users.complianceAuditAccess,
				kycBypass: users.kycBypass,
				phoneE164: users.phoneE164,
				termsAcceptedAt: users.termsAcceptedAt,
				deletedAt: users.deletedAt,
			})
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")
		const profilePlatformId = userRow.platformId ?? DEFAULT_PLATFORM_ID
		await this.projectGlobalEnpCapability(userRow, profilePlatformId)
		const globalCapabilities = await resolveGlobalCapabilities(userId)

		// Fire-and-forget: site layout loads bootstrap on every authenticated page — covers
		// clients who never hit GET /profile/me (appointments shell, nav-only pages, etc.).
		void this.tryAutoJoinDoconchainOrganization({
			email: userRow.email,
			name: userRow.name,
		} as typeof users.$inferSelect)

		// Not awaited: the web layout time-boxes this endpoint, so a healed firm membership
		// shows up on the next bootstrap instead of delaying (or timing out) this one.
		void this.doconchainInvites
			.healFirmMembershipFromInviteClaims(userId, userRow.email)
			.catch((error: unknown) => {
				this.log.warn(
					`Firm membership heal failed for ${userId}: ${error instanceof Error ? error.message : String(error)}`
				)
			})

		const [
			[enpRow],
			[clientRow],
			workspace,
			commissionApplicationsModuleEnabled,
			notarizeModuleEnabled,
			appointmentsModuleEnabled,
			tokenPurchaseModuleEnabled,
			paymentsModuleEnabled,
		] = await Promise.all([
			db
				.select()
				.from(enpProfiles)
				.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, profilePlatformId)))
				.limit(1),
			db
				.select()
				.from(clientProfiles)
				.where(
					and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, profilePlatformId))
				)
				.limit(1),
			resolveUserWorkspace(userId, sessionActiveWorkspace),
			isCommissionApplicationsModuleEnabled(),
			isNotarizeModuleEnabled(),
			isAppointmentsModuleEnabled(),
			isTokenPurchaseModuleEnabled(),
			isPaymentsModuleEnabled(),
		])

		const role = effectiveAppRole(userRow.platformRole, enpRow, clientRow) as UserRoleApi
		const kycBypass = userRow.kycBypass === true || globalCapabilities.kycBypass
		const hasEnpProfile = Boolean(enpRow)
		const accountRoleBadge = resolveAccountRoleBadge({
			hasEnpProfile,
			rollNumber: enpRow?.rollNo ?? null,
			npnCommissionNo: enpRow?.npnCommissionNo ?? null,
			scCommissionStatus: enpRow?.scCommissionStatus ?? null,
			commissionValidUntil: enpRow?.commissionValidUntil ?? null,
		})
		const ownedFirmId = role === "sub_org_admin" ? await firmSubOrgIdForOwner(userId) : null
		const membershipFirmId = workspace.firmSubOrgId ?? ownedFirmId
		const firmBranding =
			workspace.activeContext === "firm" ? await loadFirmBranding(membershipFirmId) : null
		const identityStatus =
			role === "enp" && enpRow
				? mapGlobalEffectiveIdentityStatus(enpRow.identityStatus, kycBypass, globalCapabilities)
				: clientRow
					? mapGlobalEffectiveIdentityStatus(
							clientRow.identityStatus,
							kycBypass,
							globalCapabilities
						)
					: mapGlobalEffectiveIdentityStatus(undefined, kycBypass, globalCapabilities)
		const [dailyLiveness, secretaryKind] = await Promise.all([
			resolveDailyLivenessProfileFields({
				userId,
				role,
				identityStatus,
			}),
			role === "secretary" ? getSecretaryKind(userId) : Promise.resolve(null),
		])

		return {
			id: userRow.id,
			email: userRow.email,
			name: userRow.name,
			role,
			accountRoleBadge,
			secretaryKind,
			avatarUrl: userRow.image ?? null,
			termsAcceptedAt: dateToIsoOrNull(userRow.termsAcceptedAt ?? undefined),
			hasEnpProfile,
			onboardingStep: deriveOnboardingStep(enpRow, clientRow),
			identityStatus,
			...dailyLiveness,
			complianceAuditAccess: userRow.complianceAuditAccess ?? false,
			commissionApplicationsModuleEnabled,
			notarizeModuleEnabled,
			appointmentsModuleEnabled,
			tokenPurchaseModuleEnabled,
			paymentsModuleEnabled,
			firmBranding,
			activeContext: workspace.activeContext,
			availableContexts: workspace.availableContexts,
		}
	}

	async switchWorkspace(
		userId: string,
		sessionId: string,
		input: SwitchWorkspaceInput
	): Promise<UserProfileDto> {
		await switchUserWorkspace(userId, sessionId, input.context)
		return this.getProfile(userId, "none", input.context)
	}

	private async firmSubOrgNameFor(subOrgId: string | null | undefined): Promise<string | null> {
		const id = subOrgId?.trim()
		if (!id) return null
		const [org] = await db
			.select({ name: subOrgs.name, kind: subOrgs.kind })
			.from(subOrgs)
			.where(eq(subOrgs.id, id))
			.limit(1)
		if (!org || org.kind !== "firm") return null
		return org.name
	}

	async acceptTerms(userId: string): Promise<{ acceptedAt: string }> {
		const kyc = await assertPlatformEntryKycVerified(userId)
		if (!kyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: kyc.detail })
		}

		const now = new Date()
		await db.update(users).set({ termsAcceptedAt: now, updatedAt: now }).where(eq(users.id, userId))
		return { acceptedAt: now.toISOString() }
	}

	async updateProfile(userId: string, data: UpdateProfileInput): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")

		const now = new Date()
		const userPatch: Partial<typeof users.$inferInsert> = { updatedAt: now }
		const hasSeparatedNamePatch =
			data.firstName !== undefined || data.middleName !== undefined || data.lastName !== undefined
		const hasNamePatch = hasSeparatedNamePatch || data.name !== undefined
		let normalizedNameParts:
			| {
					firstName: string
					middleName: string
					lastName: string
			  }
			| undefined

		const [enpBefore] = await db
			.select({ identityStatus: enpProfiles.identityStatus })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [clientBefore] = await db
			.select({ identityStatus: clientProfiles.identityStatus })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const identityVerified =
			enpBefore?.identityStatus === "verified" || clientBefore?.identityStatus === "verified"

		if (hasNamePatch && identityVerified) {
			const existingParts = splitDisplayName(userRow.name)
			const incoming = hasSeparatedNamePatch
				? {
						firstName: (data.firstName ?? existingParts.firstName).trim(),
						middleName: (data.middleName ?? existingParts.middleName).trim(),
						lastName: (data.lastName ?? existingParts.lastName).trim(),
					}
				: splitDisplayName(data.name ?? userRow.name)
			const incomingDisplay = composeDisplayName(incoming)
			const existingDisplay = composeDisplayName(existingParts)
			if (
				incomingDisplay.replace(/\s+/g, " ").toLowerCase() !==
				existingDisplay.replace(/\s+/g, " ").toLowerCase()
			) {
				throw new BadRequestException(
					"Your legal name is locked after identity verification. Complete a new KYC only if your ID name must change."
				)
			}
			// Same name — ignore patch so phone/address saves still work.
		} else if (hasSeparatedNamePatch) {
			const existingParts = splitDisplayName(userRow.name)
			const firstName = (data.firstName ?? existingParts.firstName).trim()
			const middleName = (data.middleName ?? existingParts.middleName).trim()
			const lastName = (data.lastName ?? existingParts.lastName).trim()
			if (!firstName || !lastName) {
				throw new BadRequestException("First name and last name are required.")
			}
			normalizedNameParts = { firstName, middleName, lastName }
			userPatch.name = composeDisplayName(normalizedNameParts)
		} else if (data.name !== undefined) {
			const trimmedName = data.name.trim()
			if (!trimmedName) {
				throw new BadRequestException("Full name is required.")
			}
			normalizedNameParts = splitDisplayName(trimmedName)
			userPatch.name = trimmedName
		}
		if (data.avatarUrl !== undefined) userPatch.image = data.avatarUrl

		if (Object.keys(userPatch).length > 1) {
			await db.update(users).set(userPatch).where(eq(users.id, userId))
		}

		const [enpRow] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [clientRow] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)

		if (normalizedNameParts) {
			const { firstName, middleName, lastName } = normalizedNameParts
			if (enpRow) {
				await db
					.update(enpProfiles)
					.set({ firstName, middleName, lastName, updatedAt: now })
					.where(eq(enpProfiles.userId, userId))
			}
			if (clientRow) {
				await db
					.update(clientProfiles)
					.set({ firstName, middleName, lastName, updatedAt: now })
					.where(eq(clientProfiles.userId, userId))
			}
		}

		if (data.phone !== undefined) {
			if (enpRow) {
				await db
					.update(enpProfiles)
					.set({ phoneE164: data.phone || null, updatedAt: now })
					.where(eq(enpProfiles.userId, userId))
			}
			if (clientRow) {
				await db
					.update(clientProfiles)
					.set({ phoneE164: data.phone || null, updatedAt: now })
					.where(eq(clientProfiles.userId, userId))
			}
			/** Platform roles (sub_org_admin, etc.) have no ENP/client row — persist on users. */
			if (!enpRow && !clientRow) {
				await db
					.update(users)
					.set({ phoneE164: data.phone || null, updatedAt: now })
					.where(eq(users.id, userId))
			}
		}

		if (data.governmentIdExpiry !== undefined && (enpRow || clientRow)) {
			throw new BadRequestException(
				"Government ID expiration is set from identity verification and cannot be edited manually."
			)
		}

		if (clientRow) {
			const clientPatch: Partial<typeof clientProfiles.$inferInsert> = { updatedAt: now }
			let clientDirty = false
			if (data.organization !== undefined) {
				clientPatch.organization = data.organization || null
				clientDirty = true
			}
			if (data.position !== undefined) {
				clientPatch.position = data.position || null
				clientDirty = true
			}
			if (data.residentialAddress !== undefined) {
				clientPatch.homeStreet = data.residentialAddress || null
				clientDirty = true
			}
			if (data.residentialBarangay !== undefined) {
				clientPatch.barangay = data.residentialBarangay.trim() || null
				clientDirty = true
			}
			if (data.residentialCityProvince !== undefined) {
				clientPatch.cityProvince = data.residentialCityProvince.trim() || null
				clientDirty = true
			}
			if (clientDirty) {
				await db.update(clientProfiles).set(clientPatch).where(eq(clientProfiles.userId, userId))
			}
		}

		if (enpRow) {
			assertNotarialCredentialInput({
				rollNumber: data.rollNumber,
				rollDate: data.rollDate,
				commissionNumber: data.commissionNumber,
				commissionExpiry: data.commissionExpiry,
				ptrNumber: data.ptrNumber,
				ptrLocation: data.ptrLocation,
				ptrDate: data.ptrDate,
				ibpNumber: data.ibpNumber,
				ibpDate: data.ibpDate,
				ibpChapter: data.ibpChapter,
				mcleStatus: data.mcleStatus,
				mclePeriod: data.mclePeriod,
				mcleNumber: data.mcleNumber,
				mcleDate: data.mcleDate,
				officeAddress: data.officeAddress,
				commissionArea: data.commissionArea,
				ulasCompliance: data.ulasCompliance,
			})

			const nextRollYmd =
				data.rollDate !== undefined
					? data.rollDate.trim() || null
					: calendarYmdFromDate(enpRow.rollDate ?? undefined)
			const nextCommissionYmd =
				data.commissionExpiry !== undefined
					? data.commissionExpiry.trim() || null
					: calendarYmdFromDate(enpRow.commissionValidUntil ?? undefined)
			if (data.rollDate !== undefined || data.commissionExpiry !== undefined) {
				assertCommissionExpiryOnOrAfterRollDate(nextRollYmd, nextCommissionYmd)
			}

			const enpPatch: Partial<typeof enpProfiles.$inferInsert> = { updatedAt: now }
			let dirty = false
			if (data.namePrefix !== undefined) {
				enpPatch.prefix = data.namePrefix || null
				dirty = true
			}
			if (data.rollNumber !== undefined) {
				enpPatch.rollNo = data.rollNumber || null
				dirty = true
			}
			if (data.commissionNumber !== undefined) {
				enpPatch.npnCommissionNo = data.commissionNumber || null
				dirty = true
			}
			if (data.regionProvinceCity !== undefined) {
				enpPatch.cityProvince = data.regionProvinceCity || null
				dirty = true
			}
			if (data.commissionArea !== undefined) {
				enpPatch.cityProvince = data.commissionArea || null
				dirty = true
			}
			if (data.officeAddress !== undefined) {
				enpPatch.notaryAddress = data.officeAddress || null
				dirty = true
			}
			if (data.rollDate !== undefined) {
				enpPatch.rollDate = parseOptionalProfileDate(data.rollDate, "Roll date")
				dirty = true
			}
			if (data.ptrNumber !== undefined) {
				enpPatch.ptrNo = data.ptrNumber || null
				dirty = true
			}
			if (data.ptrLocation !== undefined) {
				enpPatch.ptrLocation = data.ptrLocation || null
				dirty = true
			}
			if (data.ptrDate !== undefined) {
				enpPatch.ptrDate = parseOptionalProfileDate(data.ptrDate, "PTR date")
				dirty = true
			}
			if (data.ibpNumber !== undefined) {
				enpPatch.ibpNo = data.ibpNumber || null
				dirty = true
			}
			if (data.ibpDate !== undefined) {
				enpPatch.ibpDate = data.ibpDate?.trim() || null
				dirty = true
			}
			if (data.ibpChapter !== undefined) {
				enpPatch.ibpChapter = data.ibpChapter.trim() || null
				dirty = true
			}
			if (data.mcleStatus !== undefined) {
				enpPatch.mcleStatus = data.mcleStatus
				dirty = true
			}
			if (data.mclePeriod !== undefined) {
				enpPatch.mclePeriod = data.mclePeriod || null
				dirty = true
			}
			if (data.mcleNumber !== undefined) {
				enpPatch.mcleNo = data.mcleNumber.trim().toUpperCase() || null
				dirty = true
			}
			if (data.mcleDate !== undefined) {
				enpPatch.mcleDate = parseOptionalProfileDate(data.mcleDate, "MCLE date")
				dirty = true
			}
			if (data.ulasCompliance !== undefined) {
				enpPatch.ulasCompliance = data.ulasCompliance.trim() || null
				dirty = true
			}
			if (data.residentialAddress !== undefined) {
				enpPatch.homeStreet = data.residentialAddress || null
				dirty = true
			}
			if (data.legalSpecializations !== undefined) {
				enpPatch.legalSpecializations = normalizeLegalSpecializations(data.legalSpecializations)
				dirty = true
			}
			if (data.notarialActRates !== undefined) {
				enpPatch.notarialActRates = normalizeNotarialActRates(data.notarialActRates)
				dirty = true
			}
			if (data.vatRegistrationType !== undefined) {
				enpPatch.vatRegistrationType = data.vatRegistrationType
				dirty = true
			}
			if (data.tin !== undefined) {
				enpPatch.tin = data.tin.trim() ? formatEnpTin(data.tin) : null
				dirty = true
			}
			if (data.commissionExpiry !== undefined) {
				const nextUntil = parseOptionalProfileDate(data.commissionExpiry, "Commission valid until")
				const prevYmd = calendarYmdFromDate(enpRow?.commissionValidUntil ?? undefined)
				if (prevYmd !== (data.commissionExpiry || null)) {
					enpPatch.commissionExpiryNoticeDismissals = []
					enpPatch.commissionExpiryNoticeSnoozeUntil = null
				}
				enpPatch.commissionValidUntil = nextUntil
				dirty = true
			}
			if (dirty) {
				await db.update(enpProfiles).set(enpPatch).where(eq(enpProfiles.userId, userId))
			}
		}

		const [enpAfter] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [clientAfter] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const [uAfter] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)

		if (enpAfter) {
			void this.lmsSync.syncEnpProfileToQlearn(userId)
		}

		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(uAfter?.platformRole ?? "none", enpAfter, clientAfter)
		)
	}

	async dismissIdentityExpiryNotice(userId: string): Promise<{ ok: true }> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const now = new Date()
		if (enp) {
			await db
				.update(enpProfiles)
				.set({ identityLastExpiredAt: null, identityReverifyReason: null, updatedAt: now })
				.where(eq(enpProfiles.userId, userId))
			return { ok: true as const }
		}
		if (client) {
			await db
				.update(clientProfiles)
				.set({ identityLastExpiredAt: null, identityReverifyReason: null, updatedAt: now })
				.where(eq(clientProfiles.userId, userId))
			return { ok: true as const }
		}
		throw new NotFoundException("Profile not found")
	}

	async dismissCommissionExpiryWarning(
		userId: string,
		input: DismissCommissionExpiryWarningInput
	): Promise<UserProfileDto> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) throw new NotFoundException("ENP profile not found")

		const validation = deriveEnpCommissionValidation({
			certificateStatus: enp.certificateStatus,
			commissionValidUntil: enp.commissionValidUntil,
			commissionExpiryNoticeDismissals: enp.commissionExpiryNoticeDismissals ?? [],
			commissionExpiryNoticeSnoozeUntil: enp.commissionExpiryNoticeSnoozeUntil ?? null,
			scCommissionStatus: enp.scCommissionStatus ?? null,
		})

		if (!validation.commissionExpiry || validation.warningTier !== input.warningDay) {
			throw new BadRequestException("No commission expiry warning is active for this tier.")
		}

		const key = commissionWarningDismissKey(validation.commissionExpiry, input.warningDay)
		const dismissals = enp.commissionExpiryNoticeDismissals ?? []
		if (!dismissals.includes(key)) {
			const now = new Date()
			await db
				.update(enpProfiles)
				.set({
					commissionExpiryNoticeDismissals: [...dismissals, key],
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, userId))
		}

		const [u] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const [enpAfter] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [clientAfter] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(u?.platformRole ?? "none", enpAfter, clientAfter)
		)
	}

	async snoozeCommissionExpiryWarning(
		userId: string,
		input?: { hours?: number }
	): Promise<UserProfileDto> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) throw new NotFoundException("ENP profile not found")

		const validation = deriveEnpCommissionValidation({
			certificateStatus: enp.certificateStatus,
			commissionValidUntil: enp.commissionValidUntil,
			commissionExpiryNoticeDismissals: enp.commissionExpiryNoticeDismissals ?? [],
			commissionExpiryNoticeSnoozeUntil: enp.commissionExpiryNoticeSnoozeUntil ?? null,
			scCommissionStatus: enp.scCommissionStatus ?? null,
		})

		if (validation.warningTier === null || validation.blocked) {
			throw new BadRequestException("No commission expiry warning is active to snooze.")
		}

		const hours = input?.hours ?? COMMISSION_EXPIRY_REMIND_SNOOZE_HOURS
		if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 14) {
			throw new BadRequestException("Snooze hours must be between 1 and 336.")
		}

		const snoozeUntil = new Date(Date.now() + hours * 60 * 60 * 1000)
		await db
			.update(enpProfiles)
			.set({
				commissionExpiryNoticeSnoozeUntil: snoozeUntil,
				updatedAt: new Date(),
			})
			.where(eq(enpProfiles.userId, userId))

		const [u] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const [enpAfter] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [clientAfter] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(u?.platformRole ?? "none", enpAfter, clientAfter)
		)
	}

	async dismissGovernmentIdExpiryWarning(
		userId: string,
		input: V1Inputs["authProfile"]["dismissGovernmentIdExpiryWarning"]
	): Promise<UserProfileDto> {
		const profile = await this.loadGovernmentIdProfileRow(userId)
		const validation = deriveGovernmentIdValidation({
			governmentIdValidUntil: profile.row.governmentIdValidUntil,
			governmentIdExpiryNoticeDismissals: profile.row.governmentIdExpiryNoticeDismissals ?? [],
			governmentIdExpiryNoticeSnoozeUntil: profile.row.governmentIdExpiryNoticeSnoozeUntil ?? null,
		})

		if (!validation.governmentIdExpiry || validation.warningTier !== input.warningDay) {
			throw new BadRequestException("No government ID expiry warning is active for this tier.")
		}

		const key = governmentIdWarningDismissKey(validation.governmentIdExpiry, input.warningDay)
		const dismissals = profile.row.governmentIdExpiryNoticeDismissals ?? []
		if (!dismissals.includes(key)) {
			const now = new Date()
			const patch = {
				governmentIdExpiryNoticeDismissals: [...dismissals, key],
				updatedAt: now,
			}
			if (profile.kind === "enp") {
				await db.update(enpProfiles).set(patch).where(eq(enpProfiles.userId, userId))
			} else {
				await db.update(clientProfiles).set(patch).where(eq(clientProfiles.userId, userId))
			}
		}

		return this.reloadProfileAfterGovIdMutation(userId)
	}

	async snoozeGovernmentIdExpiryWarning(
		userId: string,
		input?: V1Inputs["authProfile"]["snoozeGovernmentIdExpiryWarning"]
	): Promise<UserProfileDto> {
		const profile = await this.loadGovernmentIdProfileRow(userId)
		const validation = deriveGovernmentIdValidation({
			governmentIdValidUntil: profile.row.governmentIdValidUntil,
			governmentIdExpiryNoticeDismissals: profile.row.governmentIdExpiryNoticeDismissals ?? [],
			governmentIdExpiryNoticeSnoozeUntil: profile.row.governmentIdExpiryNoticeSnoozeUntil ?? null,
		})

		if (validation.warningTier === null || validation.blocked) {
			throw new BadRequestException("No government ID expiry warning is active to snooze.")
		}

		const hours = input?.hours ?? GOVERNMENT_ID_EXPIRY_REMIND_SNOOZE_HOURS
		if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 14) {
			throw new BadRequestException("Snooze hours must be between 1 and 336.")
		}

		const snoozeUntil = new Date(Date.now() + hours * 60 * 60 * 1000)
		const patch = {
			governmentIdExpiryNoticeSnoozeUntil: snoozeUntil,
			updatedAt: new Date(),
		}
		if (profile.kind === "enp") {
			await db.update(enpProfiles).set(patch).where(eq(enpProfiles.userId, userId))
		} else {
			await db.update(clientProfiles).set(patch).where(eq(clientProfiles.userId, userId))
		}

		return this.reloadProfileAfterGovIdMutation(userId)
	}

	private async loadGovernmentIdProfileRow(userId: string): Promise<
		| {
				kind: "enp"
				row: Pick<
					typeof enpProfiles.$inferSelect,
					| "governmentIdValidUntil"
					| "governmentIdExpiryNoticeDismissals"
					| "governmentIdExpiryNoticeSnoozeUntil"
				>
		  }
		| {
				kind: "client"
				row: Pick<
					typeof clientProfiles.$inferSelect,
					| "governmentIdValidUntil"
					| "governmentIdExpiryNoticeDismissals"
					| "governmentIdExpiryNoticeSnoozeUntil"
				>
		  }
	> {
		const [enp] = await db
			.select({
				governmentIdValidUntil: enpProfiles.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: enpProfiles.governmentIdExpiryNoticeDismissals,
				governmentIdExpiryNoticeSnoozeUntil: enpProfiles.governmentIdExpiryNoticeSnoozeUntil,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (enp) return { kind: "enp", row: enp }

		const [client] = await db
			.select({
				governmentIdValidUntil: clientProfiles.governmentIdValidUntil,
				governmentIdExpiryNoticeDismissals: clientProfiles.governmentIdExpiryNoticeDismissals,
				governmentIdExpiryNoticeSnoozeUntil: clientProfiles.governmentIdExpiryNoticeSnoozeUntil,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (client) return { kind: "client", row: client }

		throw new NotFoundException("Profile not found")
	}

	private async reloadProfileAfterGovIdMutation(userId: string): Promise<UserProfileDto> {
		const [u] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const [enpAfter] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [clientAfter] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(u?.platformRole ?? "none", enpAfter, clientAfter)
		)
	}

	async getIdentityHistory(userId: string): Promise<HypervergeTransactionDto[]> {
		const rows = await db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(eq(hypervergeTransactions.userId, userId), isNull(hypervergeTransactions.deletedAt))
			)
			.orderBy(desc(hypervergeTransactions.createdAt))

		return rows.map(row => {
			const meta = readTxnMeta(row.rawResponseJson)
			return {
				id: row.id,
				userId: row.userId,
				status: mapHypervergeStatus(row.status),
				transactionId: row.hvTransactionId ?? row.id,
				documentType: meta.documentType ?? "Identity verification",
				confidence: meta.confidence ?? null,
				reason: meta.reason ?? null,
				createdAt: row.createdAt,
				updatedAt: row.updatedAt,
			}
		})
	}

	async getIdentityLatestWorkflowFlags(
		userId: string
	): Promise<V1Outputs["authProfile"]["identityLatestWorkflowFlags"]> {
		const rows = await db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(eq(hypervergeTransactions.userId, userId), isNull(hypervergeTransactions.deletedAt))
			)
			.orderBy(desc(hypervergeTransactions.createdAt))
			.limit(12)

		for (const row of rows) {
			if (isLivenessWorkflowKind(workflowKindFromTxnRaw(row.rawResponseJson))) continue
			if (row.status !== "fail" && row.status !== "needs_review") continue
			if (isHypervergeTxnPermanentlySkipped(row.rawResponseJson)) continue

			const transactionId = row.hvTransactionId?.trim()
			if (!transactionId) continue

			try {
				const logs = await this.hypervergeLiveness.getLinkKycResults(transactionId)
				const inputs = extractDecisionInputsFromLinkKycResults(logs)
				const workflowFlags = inputs?.workflowFlags ?? []
				if (workflowFlags.length > 0) {
					return { workflowFlags }
				}
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error)
				this.log.warn(
					`Could not load HyperVerge workflow flags for user ${userId} transaction ${transactionId}: ${msg}`
				)
			}
		}

		return { workflowFlags: [] }
	}
}
