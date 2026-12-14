import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, isNull, sql } from "drizzle-orm"

import { claimPendingSubOrgAdminInvite } from "@repo/auth"
import {
	capabilitiesFor,
	evaluateNotarizationEligibility,
	formatEnpTin,
	normalizeEnpServices,
	normalizeLegalSpecializations,
	normalizeNotarialActRates,
	resolveAccountRoleBadge,
	roleLabel,
} from "@repo/contracts"
import {
	accounts,
	clientProfiles,
	enpProfiles,
	hypervergeTransactions,
	subOrgs,
	userIdentityNames,
	users,
} from "@repo/db/schema"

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
	canonicalNameFromProfile,
	composeCanonicalDisplayName,
	parseLegacyDisplayName,
	type CanonicalUserName,
} from "@/modules/v1/auth-profile/lib/canonical-user-name"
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
	deriveGovernmentIdValidation,
	GOVERNMENT_ID_EXPIRY_REMIND_SNOOZE_HOURS,
	governmentIdWarningDismissKey,
} from "@/modules/v1/auth-profile/lib/government-id-expiry-validation"
import {
	identityDeclineReasonForProfile,
	identityPendingKind,
} from "@/modules/v1/auth-profile/lib/identity-customer-fields"
import { identityStatusForProfile } from "@/modules/v1/auth-profile/lib/identity-status-for-profile"
import { isDedupeEnrolled } from "@/modules/v1/auth-profile/lib/kyc-validity-window"
import { profileBrandingFirmId } from "@/modules/v1/auth-profile/lib/profile-branding-firm"
import { resolveDailyLivenessProfileFields } from "@/modules/v1/auth-profile/lib/resolve-daily-liveness-profile-fields"
import { resolveDoconchainName } from "@/modules/v1/auth-profile/lib/resolve-doconchain-name"
import { resolveEffectiveIdentityStatus } from "@/modules/v1/auth-profile/lib/resolve-effective-identity-status"
import { enpIdentitySeedFromClient } from "@/modules/v1/auth-profile/lib/sync-enp-identity-from-client"
import { DoconchainInviteService } from "@/modules/v1/doconchain-invite/doconchain-invite.service"
import { FirmClientInviteService } from "@/modules/v1/firm-client-invite/firm-client-invite.service"
import {
	deriveOnboardingStep,
	isEnpOnboardingComplete,
	isLmsCertificationPath,
} from "@/modules/v1/onboarding/derive-onboarding-step"
import { healDisplayedIdentityFromSiblingReview } from "@/modules/v1/onboarding/lib/displayed-kyc-identity"
import { isHypervergeTxnPermanentlySkipped } from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"
import { buildConfirmedNamePersistence } from "@/modules/v1/onboarding/lib/kyc-name-review"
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
		| "ulasNote"
		| "ulasDate"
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
		ulasNote: enp.ulasNote ?? null,
		ulasDate: calendarYmdFromDate(enp.ulasDate ?? undefined),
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

function accountNameFromRows(
	canonical: typeof userIdentityNames.$inferSelect | undefined,
	userName: string
): CanonicalUserName {
	if (canonical) return canonicalNameFromProfile(canonical)
	return parseLegacyDisplayName(userName)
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

/** Latest KYC row for the profile, used for the support reference and the pending kind. */
async function loadLatestKycTxn(txnId: string | null | undefined): Promise<{
	hvTransactionId: string | null
	status: string
} | null> {
	if (!txnId) return null
	const [txn] = await db
		.select({
			hvTransactionId: hypervergeTransactions.hvTransactionId,
			status: hypervergeTransactions.status,
		})
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.id, txnId))
		.limit(1)
	return txn ?? null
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

/**
 * The active certificate revocation as the ENP sees it (T-007): when and why, never who. Stays
 * set through a pending or rejected replacement; a superadmin re-approval clears it.
 */
function applicantCommissionRevocation(enp: {
	commissionCertificateRevokedAt: Date | null
	commissionCertificateRevocationReason: string | null
}): { revokedAt: string; reason: string } | null {
	if (!enp.commissionCertificateRevokedAt) return null
	return {
		revokedAt: enp.commissionCertificateRevokedAt.toISOString(),
		reason: enp.commissionCertificateRevocationReason ?? "",
	}
}

/**
 * When a superadmin uploaded (and so approved) the current certificate for this user (T-007 upload
 * on behalf). Never says which admin.
 */
function applicantCommissionUploadedForYouAt(
	userId: string,
	enp: {
		commissionCertificateUploadedByUserId: string | null
		commissionCertificateReviewedAt: Date | null
	}
): string | null {
	const by = enp.commissionCertificateUploadedByUserId
	if (!by || by === userId || !enp.commissionCertificateReviewedAt) return null
	return enp.commissionCertificateReviewedAt.toISOString()
}

/** T-014: staff accounts never attach to an enterprise as its notary (as transferMember/DocOnChain). */
export const STAFF_FIRM_ENP_MESSAGE = "Staff accounts can't join an enterprise as its notary."

type AuthProfileTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * T-014: lock the account row (FOR UPDATE, the same lock every promotion/join takes) and refuse a
 * firm attach for a staff account, so a concurrent promotion can't slip in between check and write.
 */
async function lockAccountForFirmEnpAttach(tx: AuthProfileTx, userId: string): Promise<void> {
	const [account] = await tx
		.select({ platformRole: users.platformRole, deletedAt: users.deletedAt })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
		.for("update")
	if (!account || account.deletedAt) throw new NotFoundException("User profile not found")
	if (account.platformRole && account.platformRole !== "none") {
		throw new ForbiddenException(STAFF_FIRM_ENP_MESSAGE)
	}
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

	private async resolveFirmSubOrgForEnpOnboarding(subOrgId: string | undefined | null) {
		const trimmed = subOrgId?.trim()
		if (!trimmed) return null
		const [row] = await db
			.select({ id: subOrgs.id, name: subOrgs.name })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, trimmed), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.limit(1)
		return row ?? null
	}

	private async tryAutoJoinDoconchainOrganization(user: typeof users.$inferSelect): Promise<void> {
		if (!user.id) {
			await this.syncDoconchainParentOrgMembershipForUser(user)
			return
		}
		const [[enp], [client], [canonical]] = await Promise.all([
			db.select().from(enpProfiles).where(eq(enpProfiles.userId, user.id)).limit(1),
			db.select().from(clientProfiles).where(eq(clientProfiles.userId, user.id)).limit(1),
			db.select().from(userIdentityNames).where(eq(userIdentityNames.userId, user.id)).limit(1),
		])
		const structured = resolveDoconchainName({
			userName: user.name,
			enp: enp ? canonicalNameFromProfile(enp) : null,
			canonical: canonical ? canonicalNameFromProfile(canonical) : null,
			client: client ? canonicalNameFromProfile(client) : null,
		})
		await this.syncDoconchainParentOrgMembershipForUser(user, { nameParts: structured })
	}

	/** Join a QLegal user into the configured DocOnChain parent org (prelive/staging). */
	async syncDoconchainParentOrgMembershipForUser(
		user: Pick<typeof users.$inferSelect, "email" | "name">,
		options?: {
			bypassCooldown?: boolean
			nameParts?: { firstName: string; lastName: string }
		}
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
		options?: {
			bypassCooldown?: boolean
			nameParts?: { firstName: string; lastName: string }
		}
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

		const { firstName, lastName } = options?.nameParts ?? splitDisplayName(user.name)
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

	async ensureClientProfile(userId: string): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")
		if (userRow.platformRole === "none") {
			try {
				await claimPendingSubOrgAdminInvite(db, {
					userId,
					email: userRow.email,
					name: userRow.name,
				})
			} catch {
				// Registration still finishes; the session resolver retries the claim.
			}
		}
		const [roleRow] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		// Invited enterprise admins and secretaries sign up through the public register form but are staff, not clients.
		if (roleRow?.platformRole === "secretary" || roleRow?.platformRole === "sub_org_admin") {
			return this.getProfile(userId, "none")
		}

		const [existing] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (!existing) {
			await this.firmClients.claimPendingInvitesForUser(userId, userRow.email)
			const [afterClaim] = await db
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, userId))
				.limit(1)
			if (!afterClaim) {
				const { firstName, middleName, lastName } = splitDisplayName(userRow.name)
				const now = new Date()
				await db.insert(clientProfiles).values({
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

	async bootstrapRole(userId: string, input: BootstrapRoleInput): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")

		if (input.role === "client") {
			return this.ensureClientProfile(userId)
		}

		const [enpBefore] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (enpBefore) {
			const selectedSubOrg = await this.resolveFirmSubOrgForEnpOnboarding(
				input.enpOnboardingSubOrgId
			)
			if (input.enpOnboardingSubOrgId?.trim() && !selectedSubOrg) {
				throw new BadRequestException("Unknown or inactive ENP onboarding group")
			}
			if (
				selectedSubOrg &&
				!isEnpOnboardingComplete(enpBefore) &&
				!enpBefore.onboardingPartnerLocked
			) {
				if (userRow.platformRole && userRow.platformRole !== "none") {
					throw new ForbiddenException(STAFF_FIRM_ENP_MESSAGE)
				}
				const now = new Date()
				const previousSubOrgId = enpBefore.subOrgId
				await db.transaction(async tx => {
					await lockAccountForFirmEnpAttach(tx, userId)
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
						.where(eq(enpProfiles.userId, userId))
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
				.where(eq(clientProfiles.userId, userId))
				.limit(1)
			return this.getProfile(
				userId,
				qlegalRoleFromProfiles(userRow.platformRole, enpBefore, clientRow)
			)
		}

		const isStaff = Boolean(userRow.platformRole && userRow.platformRole !== "none")
		// T-014: refuse a staff account's firm pick before any write (client profile, KYC).
		if (isStaff && input.enpOnboardingSubOrgId?.trim()) {
			throw new ForbiddenException(STAFF_FIRM_ENP_MESSAGE)
		}

		await this.ensureClientProfile(userId)

		const kyc = await assertProfileKycVerified(userId, "client", "applyEnp")
		if (!kyc.ok) {
			throw new ORPCError("FORBIDDEN", { message: kyc.detail })
		}

		const { firstName, middleName, lastName } = splitDisplayName(userRow.name)
		const now = new Date()
		const [clientBeforeEnp] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const identitySeed = enpIdentitySeedFromClient(clientBeforeEnp ?? null, now)
		// T-014: a staff account's pending DocOnChain firm claim is skipped (as attachEnpUserToFirm
		// does); an explicitly chosen firm was refused with 403 above.
		const firmClaim = isStaff
			? null
			: await this.doconchainInvites.findPendingFirmClaimForEmail(userRow.email)

		const selectedSubOrg = await this.resolveFirmSubOrgForEnpOnboarding(input.enpOnboardingSubOrgId)
		if (input.enpOnboardingSubOrgId?.trim() && !selectedSubOrg) {
			throw new BadRequestException("Unknown or inactive ENP onboarding group")
		}
		const subOrgLocked = Boolean(input.enpOnboardingSubOrgLocked)

		await db.transaction(async tx => {
			let personalId: string
			let firmSubOrgId: string | null = null

			if (firmClaim || selectedSubOrg) {
				await lockAccountForFirmEnpAttach(tx, userId)
				firmSubOrgId = firmClaim?.qlegalSubOrgId ?? selectedSubOrg!.id
				const [personal] = await tx
					.insert(subOrgs)
					.values({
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
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [clientAfter] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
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

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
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
			await tx.delete(enpProfiles).where(eq(enpProfiles.userId, userId))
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

		await this.ensureClientProfile(userId)
		const [clientRow] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(userRow.platformRole, undefined, clientRow)
		)
	}

	/**
	 * Applicant withdraws a certificate still waiting for Superadmin review. Clears the pending
	 * file pointer; if a revocation is still active the status returns to `revoked`, otherwise
	 * `none`, so they can upload again.
	 */
	async cancelPendingEnpCommissionCertificate(userId: string): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")

		const [enp] = await db
			.select({
				status: enpProfiles.commissionCertificateStatus,
				revision: enpProfiles.commissionCertificateRevision,
				revokedAt: enpProfiles.commissionCertificateRevokedAt,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) throw new NotFoundException("No ENP profile found")
		if (enp.status !== "pending") {
			throw new BadRequestException(
				"Only a certificate pending review can be cancelled. Refresh the page and try again."
			)
		}

		const now = new Date()
		const nextStatus = enp.revokedAt ? ("revoked" as const) : ("none" as const)
		const [updated] = await db
			.update(enpProfiles)
			.set({
				commissionCertificateFileObjectId: null,
				commissionCertificateStatus: nextStatus,
				commissionCertificateSubmittedAt: null,
				commissionCertificateReviewedAt: null,
				commissionCertificateReviewedByUserId: null,
				commissionCertificateRejectionReason: null,
				commissionCertificateUploadedByUserId: null,
				commissionCertificateRevision: sql`${enpProfiles.commissionCertificateRevision} + 1`,
				updatedAt: now,
			})
			.where(
				and(
					eq(enpProfiles.userId, userId),
					eq(enpProfiles.commissionCertificateStatus, "pending"),
					eq(enpProfiles.commissionCertificateRevision, enp.revision ?? 0)
				)
			)
			.returning({ userId: enpProfiles.userId })
		if (!updated) {
			throw new BadRequestException(
				"Your certificate status changed while cancelling. Refresh the page and try again."
			)
		}

		const [clientRow] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const [enpAfter] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		return this.getProfile(
			userId,
			qlegalRoleFromProfiles(userRow.platformRole, enpAfter, clientRow)
		)
	}

	async getProfile(
		userId: string,
		_qlegalRole: QlegalRole,
		sessionActiveWorkspace?: ActiveWorkspace | null
	): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")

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
			}
		}

		const [[enpLoaded], [clientLoaded], [canonicalLoaded], workspace] = await Promise.all([
			db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1),
			db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1),
			db.select().from(userIdentityNames).where(eq(userIdentityNames.userId, userId)).limit(1),
			resolveUserWorkspace(userId, sessionActiveWorkspace),
		])
		const healedIdentity = await healDisplayedIdentityFromSiblingReview({
			userId,
			platformRole: userRow.platformRole,
			enp: enpLoaded,
			client: clientLoaded,
		})
		const enpRow = healedIdentity.enp
		const clientRow = healedIdentity.client
		const accountName = accountNameFromRows(canonicalLoaded, userRow.name)
		const accountDisplayName = composeCanonicalDisplayName(accountName)
		const effectiveIdentity = resolveEffectiveIdentityStatus({ enp: enpRow, client: clientRow })
		const identityStatus = identityStatusForProfile(
			userRow.kycBypass,
			mapIdentityFromEnp(effectiveIdentity.status)
		)

		const role = effectiveAppRole(userRow.platformRole, enpRow, clientRow) as UserRoleApi
		const [enpTxn, clientTxn] = await Promise.all([
			loadLatestKycTxn(enpRow?.latestHypervergeTxnId),
			loadLatestKycTxn(clientRow?.latestHypervergeTxnId),
		])
		const sourceRow = effectiveIdentity.source === "client" ? clientRow : enpRow
		const sourceTxn = effectiveIdentity.source === "client" ? clientTxn : enpTxn
		const identityCustomerFields = {
			identityDeclineReason: identityDeclineReasonForProfile({
				apiIdentityStatus: identityStatus,
				stored: sourceRow?.identityDeclineReason,
				identityReviewReason: sourceRow?.identityReviewReason,
			}),
			identityPendingKind: identityPendingKind(identityStatus, sourceTxn?.status),
		}
		const enpBlockedReference =
			enpRow?.identityReviewReason === "dedupe_match" ? (enpTxn?.hvTransactionId ?? null) : null
		const clientBlockedReference =
			clientRow?.identityReviewReason === "dedupe_match"
				? (clientTxn?.hvTransactionId ?? null)
				: null
		const onboardingStep = deriveOnboardingStep(enpRow, clientRow)
		const hasEnpProfile = Boolean(enpRow)
		const accountRoleBadge = resolveAccountRoleBadge({
			hasEnpProfile,
			rollNumber: enpRow?.rollNo ?? null,
			npnCommissionNo: enpRow?.npnCommissionNo ?? null,
			courseCompletedAt: enpRow?.courseCompletedAt ?? null,
			commissionCertificateStatus: enpRow?.commissionCertificateStatus ?? null,
			scCommissionStatus: enpRow?.scCommissionStatus ?? null,
			commissionValidUntil: enpRow?.commissionValidUntil ?? null,
			lawyerVerificationStatus: enpRow?.lawyerVerificationStatus ?? null,
		})
		// T-008 §3.7: capability, computed separately from the label (never derived from it).
		const notarization = evaluateNotarizationEligibility({
			hasEnpProfile,
			commissionCertificateStatus: enpRow?.commissionCertificateStatus ?? null,
			courseCompletedAt: enpRow?.courseCompletedAt ?? null,
			rollNumber: enpRow?.rollNo ?? null,
			npnCommissionNo: enpRow?.npnCommissionNo ?? null,
			commissionValidUntil: enpRow?.commissionValidUntil ?? null,
			scCommissionStatus: enpRow?.scCommissionStatus ?? null,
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
		const brandingFirmId = profileBrandingFirmId({
			role,
			ownedFirmId,
			workspaceActiveContext: workspace.activeContext,
			workspaceFirmSubOrgId: workspace.firmSubOrgId,
		})
		const firmBranding = brandingFirmId ? await loadFirmBranding(brandingFirmId) : null
		const subOrgName = firmBranding?.name ?? workspace.availableContexts.firm?.name ?? null
		const workspaceFields = {
			activeContext: workspace.activeContext,
			availableContexts: workspace.availableContexts,
		}
		const kycNameReviewFields = {
			kycNameReviewRequired: userRow.kycNameReviewRequired ?? false,
			kycNameCaptureSettled: userRow.kycNameCaptureSettled ?? true,
		}

		if (role === "enp" && enpRow) {
			const dailyLiveness = await resolveDailyLivenessProfileFields({
				userId,
				role,
				identityStatus,
			})
			return {
				id: userRow.id,
				email: userRow.email,
				emailVerified,
				name: accountDisplayName,
				firstName: accountName.firstName,
				middleName: accountName.middleName,
				lastName: accountName.lastName,
				role,
				accountRoleBadge,
				notarization,
				complianceAuditAccess: userRow.complianceAuditAccess ?? false,
				avatarUrl: userRow.image ?? null,
				phone: enpRow.phoneE164 ?? null,
				organization: null,
				position: null,
				namePrefix: enpRow.prefix ?? null,
				nameSuffix: accountName.suffix ?? enpRow.suffix ?? null,
				sealDisplayName: enpRow.sealDisplayName ?? null,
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
				...identityCustomerFields,
				identityReverifyReason: enpRow.identityReverifyReason ?? null,
				identityBlockedReference: enpBlockedReference,
				...kycNameReviewFields,
				hasEnpProfile,
				directorySpecializations: (enpRow.directorySpecializations ??
					[]) as UserProfileDto["directorySpecializations"],
				legalSpecializations: enpRow.legalSpecializations ?? [],
				bionote: enpRow.bionote ?? null,
				paymentCancellationPolicy: enpRow.paymentCancellationPolicy ?? null,
				servicesProvided: enpRow.servicesProvided ?? [],
				notarialActRates: normalizeNotarialActRates(enpRow.notarialActRates),
				vatRegistrationType: enpRow.vatRegistrationType,
				tin: enpRow.tin ?? null,
				externalPaymentDetails: enpRow.externalPaymentDetails ?? null,
				enpCommissionCertificate: {
					status: enpRow.commissionCertificateStatus,
					fileObjectId: enpRow.commissionCertificateFileObjectId ?? null,
					submittedAt: dateToIsoOrNull(enpRow.commissionCertificateSubmittedAt ?? undefined),
					reviewedAt: dateToIsoOrNull(enpRow.commissionCertificateReviewedAt ?? undefined),
					rejectionReason: enpRow.commissionCertificateRejectionReason ?? null,
					noticeDismissedAt: dateToIsoOrNull(
						enpRow.commissionCertificateNoticeDismissedAt ?? undefined
					),
					revocation: applicantCommissionRevocation(enpRow),
					uploadedForYouAt: applicantCommissionUploadedForYouAt(userId, enpRow),
				},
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
							ulasNote: null,
							ulasDate: null,
						}
			const dailyLiveness = await resolveDailyLivenessProfileFields({
				userId,
				role,
				identityStatus,
			})
			return {
				id: userRow.id,
				email: userRow.email,
				emailVerified,
				name: accountDisplayName,
				firstName: accountName.firstName,
				middleName: accountName.middleName,
				lastName: accountName.lastName,
				nameSuffix: accountName.suffix,
				role,
				accountRoleBadge,
				notarization,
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
				servicesProvided: enpRow?.servicesProvided ?? [],
				legalSpecializations: enpRow?.legalSpecializations ?? [],
				bionote: enpRow?.bionote ?? null,
				paymentCancellationPolicy: enpRow?.paymentCancellationPolicy ?? null,
				// Always surface the client workspace KYC while role is still `client`.
				// HyperVerge writes use this same row, so a review shows up here as pending.
				identityStatus,
				...dailyLiveness,
				certificateStatus:
					enpInProgress && enpRow ? mapCertificateFromEnp(enpRow.certificateStatus) : "none",
				onboardingStep,
				commissionNumber: enpInProgress ? (enpRow?.npnCommissionNo ?? null) : null,
				commissionExpiry: enpInProgress
					? calendarYmdFromDate(enpRow?.commissionValidUntil ?? undefined)
					: null,
				certificateId: null,
				subOrgId: clientRow.subOrgId ?? null,
				subOrgName,
				identityLastExpiredAt: dateToIsoOrNull(clientRow.identityLastExpiredAt ?? undefined),
				identityDedupeEnrolled: isDedupeEnrolled(clientRow),
				identityReviewReason: clientRow.identityReviewReason ?? null,
				...identityCustomerFields,
				identityReverifyReason: clientRow.identityReverifyReason ?? null,
				identityBlockedReference: clientBlockedReference,
				...kycNameReviewFields,
				hasEnpProfile,
				enpCommissionCertificate: enpRow
					? {
							status: enpRow.commissionCertificateStatus,
							fileObjectId: enpRow.commissionCertificateFileObjectId ?? null,
							submittedAt: dateToIsoOrNull(enpRow.commissionCertificateSubmittedAt ?? undefined),
							reviewedAt: dateToIsoOrNull(enpRow.commissionCertificateReviewedAt ?? undefined),
							rejectionReason: enpRow.commissionCertificateRejectionReason ?? null,
							noticeDismissedAt: dateToIsoOrNull(
								enpRow.commissionCertificateNoticeDismissedAt ?? undefined
							),
							revocation: applicantCommissionRevocation(enpRow),
							uploadedForYouAt: applicantCommissionUploadedForYouAt(userId, enpRow),
						}
					: null,
				lawyerVerification:
					hasEnpProfile && enpRow
						? {
								status: enpRow.lawyerVerificationStatus,
								ibpCardFileObjectId: enpRow.ibpCardFileObjectId ?? null,
								mcleCardFileObjectId: enpRow.mcleCardFileObjectId ?? null,
								ptrReceiptFileObjectId: enpRow.ptrReceiptFileObjectId ?? null,
								submittedAt: dateToIsoOrNull(enpRow.lawyerVerificationSubmittedAt ?? undefined),
								reviewedAt: dateToIsoOrNull(enpRow.lawyerVerificationReviewedAt ?? undefined),
								rejectionReason: enpRow.lawyerVerificationRejectionReason ?? null,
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

		const dailyLiveness = await resolveDailyLivenessProfileFields({
			userId,
			role,
			identityStatus: "unverified",
		})
		return {
			id: userRow.id,
			email: userRow.email,
			emailVerified,
			name: accountDisplayName,
			firstName: accountName.firstName,
			middleName: accountName.middleName,
			lastName: accountName.lastName,
			role,
			accountRoleBadge,
			notarization,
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
			servicesProvided: [],
			legalSpecializations: [],
			bionote: null,
			paymentCancellationPolicy: null,
			identityStatus: "unverified",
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
			identityDeclineReason: null,
			identityPendingKind: null,
			identityReverifyReason: null,
			identityBlockedReference: null,
			...kycNameReviewFields,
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
		const [loadedUser] = await db
			.select({
				id: users.id,
				email: users.email,
				name: users.name,
				image: users.image,
				platformRole: users.platformRole,
				complianceAuditAccess: users.complianceAuditAccess,
				termsAcceptedAt: users.termsAcceptedAt,
				kycBypass: users.kycBypass,
				deletedAt: users.deletedAt,
			})
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (!loadedUser) throw new NotFoundException("User profile not found")
		if (loadedUser.deletedAt) {
			return {
				accountStatus: "deactivated",
				id: loadedUser.id,
				email: loadedUser.email,
				name: loadedUser.name,
				role: "client",
				roleLabel: roleLabel("client"),
				capabilities: [],
				accountRoleBadge: "client",
				notarization: { available: false, reason: "not_enp" },
				avatarUrl: loadedUser.image ?? null,
				termsAcceptedAt: dateToIsoOrNull(loadedUser.termsAcceptedAt ?? undefined),
				hasEnpProfile: false,
				onboardingStep: "complete",
				identityStatus: "unverified",
				dailyLivenessRequired: false,
				dailyLivenessComplete: false,
				dailyLivenessValidForDate: null,
				complianceAuditAccess: false,
				commissionApplicationsModuleEnabled: false,
				notarizeModuleEnabled: false,
				appointmentsModuleEnabled: false,
				tokenPurchaseModuleEnabled: false,
				paymentsModuleEnabled: false,
				secretaryKind: null,
				firmBranding: null,
				activeContext: "personal",
				availableContexts: { personal: false, firm: null },
			}
		}
		let userRow = loadedUser
		if (userRow.platformRole === "none") {
			try {
				const claimed = await claimPendingSubOrgAdminInvite(db, {
					userId,
					email: userRow.email,
					name: userRow.name,
				})
				if (claimed) userRow = { ...userRow, platformRole: "sub_org_admin" }
			} catch {
				// A failed invite claim must not block the shell payload.
			}
		}

		// Fire-and-forget: site layout loads bootstrap on every authenticated page — covers
		// clients who never hit GET /profile/me (appointments shell, nav-only pages, etc.).
		void this.tryAutoJoinDoconchainOrganization({
			id: userRow.id,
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
			[enpLoaded],
			[clientLoaded],
			[canonicalLoaded],
			workspace,
			commissionApplicationsModuleEnabled,
			notarizeModuleEnabled,
			appointmentsModuleEnabled,
			tokenPurchaseModuleEnabled,
			paymentsModuleEnabled,
		] = await Promise.all([
			db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1),
			db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1),
			db.select().from(userIdentityNames).where(eq(userIdentityNames.userId, userId)).limit(1),
			resolveUserWorkspace(userId, sessionActiveWorkspace),
			isCommissionApplicationsModuleEnabled(),
			isNotarizeModuleEnabled(),
			isAppointmentsModuleEnabled(),
			isTokenPurchaseModuleEnabled(),
			isPaymentsModuleEnabled(),
		])
		const healedIdentity = await healDisplayedIdentityFromSiblingReview({
			userId,
			platformRole: userRow.platformRole,
			enp: enpLoaded,
			client: clientLoaded,
		})
		const enpRow = healedIdentity.enp
		const clientRow = healedIdentity.client
		const accountName = accountNameFromRows(canonicalLoaded, userRow.name)
		const accountDisplayName = composeCanonicalDisplayName(accountName)

		const role = effectiveAppRole(userRow.platformRole, enpRow, clientRow) as UserRoleApi
		const hasEnpProfile = Boolean(enpRow)
		const accountRoleBadge = resolveAccountRoleBadge({
			hasEnpProfile,
			rollNumber: enpRow?.rollNo ?? null,
			npnCommissionNo: enpRow?.npnCommissionNo ?? null,
			courseCompletedAt: enpRow?.courseCompletedAt ?? null,
			commissionCertificateStatus: enpRow?.commissionCertificateStatus ?? null,
			scCommissionStatus: enpRow?.scCommissionStatus ?? null,
			commissionValidUntil: enpRow?.commissionValidUntil ?? null,
			lawyerVerificationStatus: enpRow?.lawyerVerificationStatus ?? null,
		})
		// T-008 §3.7: capability, computed separately from the label (never derived from it).
		const notarization = evaluateNotarizationEligibility({
			hasEnpProfile,
			commissionCertificateStatus: enpRow?.commissionCertificateStatus ?? null,
			courseCompletedAt: enpRow?.courseCompletedAt ?? null,
			rollNumber: enpRow?.rollNo ?? null,
			npnCommissionNo: enpRow?.npnCommissionNo ?? null,
			commissionValidUntil: enpRow?.commissionValidUntil ?? null,
			scCommissionStatus: enpRow?.scCommissionStatus ?? null,
		})
		const ownedFirmId = role === "sub_org_admin" ? await firmSubOrgIdForOwner(userId) : null
		const brandingFirmId = profileBrandingFirmId({
			role,
			ownedFirmId,
			workspaceActiveContext: workspace.activeContext,
			workspaceFirmSubOrgId: workspace.firmSubOrgId,
		})
		const firmBranding = brandingFirmId ? await loadFirmBranding(brandingFirmId) : null
		const identityStatus = identityStatusForProfile(
			userRow.kycBypass,
			mapIdentityFromEnp(resolveEffectiveIdentityStatus({ enp: enpRow, client: clientRow }).status)
		)
		const [dailyLiveness, secretaryKind] = await Promise.all([
			resolveDailyLivenessProfileFields({
				userId,
				role,
				identityStatus,
			}),
			role === "secretary" ? getSecretaryKind(userId) : Promise.resolve(null),
		])

		return {
			accountStatus: "active",
			id: userRow.id,
			email: userRow.email,
			name: accountDisplayName,
			role,
			roleLabel: roleLabel(role),
			capabilities: capabilitiesFor(role),
			accountRoleBadge,
			notarization,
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
		let normalizedNameParts:
			| {
					firstName: string
					middleName: string
					lastName: string
					suffix: string | null
			  }
			| undefined

		if (hasSeparatedNamePatch) {
			const existingParts = splitDisplayName(userRow.name)
			const firstName = (data.firstName ?? existingParts.firstName).trim()
			const middleName = (data.middleName ?? existingParts.middleName).trim()
			const lastName = (data.lastName ?? existingParts.lastName).trim()
			const suffix = data.suffix !== undefined ? data.suffix.trim() || null : null
			if (!firstName || !lastName) {
				throw new BadRequestException("First name and last name are required.")
			}
			normalizedNameParts = { firstName, middleName, lastName, suffix }
			userPatch.name = composeCanonicalDisplayName(normalizedNameParts)
		} else if (data.name !== undefined) {
			const trimmedName = data.name.trim()
			if (!trimmedName) {
				throw new BadRequestException("Full name is required.")
			}
			normalizedNameParts = { ...splitDisplayName(trimmedName), suffix: null }
			userPatch.name = trimmedName
		}
		if (data.avatarUrl !== undefined) userPatch.image = data.avatarUrl

		if (Object.keys(userPatch).length > 1 && !normalizedNameParts) {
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
			const persistence = buildConfirmedNamePersistence({
				now,
				reviewRequired: hasSeparatedNamePatch && userRow.kycNameReviewRequired === true,
				displayName: userPatch.name ?? composeCanonicalDisplayName(normalizedNameParts),
				parts: normalizedNameParts,
				enpSuffix: enpRow?.suffix,
			})
			await db.transaction(async tx => {
				await tx
					.update(users)
					.set({ ...userPatch, ...persistence.user })
					.where(eq(users.id, userId))
				await tx
					.insert(userIdentityNames)
					.values({
						userId,
						...persistence.identity,
					})
					.onConflictDoUpdate({
						target: userIdentityNames.userId,
						set: persistence.identity,
					})
				if (enpRow) {
					await tx.update(enpProfiles).set(persistence.enp).where(eq(enpProfiles.userId, userId))
				}
				if (clientRow) {
					await tx
						.update(clientProfiles)
						.set(persistence.client)
						.where(eq(clientProfiles.userId, userId))
				}
			})
		}

		if (data.sealDisplayName !== undefined && enpRow) {
			const sealDisplayName = data.sealDisplayName.trim()
			await db
				.update(enpProfiles)
				.set({ sealDisplayName: sealDisplayName || null, updatedAt: now })
				.where(eq(enpProfiles.userId, userId))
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
				ulasDate: data.ulasDate ?? undefined,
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
			if (data.ulasNote !== undefined) {
				enpPatch.ulasNote = data.ulasNote.trim() || null
			}
			if (data.ulasDate !== undefined) {
				enpPatch.ulasDate = parseOptionalProfileDate(data.ulasDate ?? undefined, "ULAS date")
			}
			if (data.ulasCompliance !== undefined) {
				enpPatch.ulasCompliance = data.ulasCompliance.trim() || null
				dirty = true
			}
			if (data.residentialAddress !== undefined) {
				enpPatch.homeStreet = data.residentialAddress || null
				dirty = true
			}
			if (data.servicesProvided !== undefined) {
				enpPatch.servicesProvided = normalizeEnpServices(data.servicesProvided)
				dirty = true
			}
			if (data.legalSpecializations !== undefined) {
				enpPatch.legalSpecializations = normalizeLegalSpecializations(data.legalSpecializations)
				dirty = true
			}
			if (data.bionote !== undefined) {
				enpPatch.bionote = data.bionote.trim() || null
				dirty = true
			}
			if (data.paymentCancellationPolicy !== undefined) {
				enpPatch.paymentCancellationPolicy = data.paymentCancellationPolicy.trim() || null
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

	async dismissEnpCommissionCertificateNotice(userId: string): Promise<{ ok: true }> {
		const [updated] = await db
			.update(enpProfiles)
			.set({ commissionCertificateNoticeDismissedAt: new Date(), updatedAt: new Date() })
			.where(eq(enpProfiles.userId, userId))
			.returning({ userId: enpProfiles.userId })
		if (!updated) throw new NotFoundException("ENP profile not found")
		return { ok: true as const }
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
