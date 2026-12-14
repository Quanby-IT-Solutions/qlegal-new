import { z } from "zod"

import { AppointmentNotarizationTypeEnum } from "../appointments/appointments.schema.js"
import { EnpCommissionCertificateSchema } from "../enp-commission-certificates/enp-commission-certificates.schema.js"
import { KycClientReasonCodeSchema } from "../kyc/kyc-customer-reason.js"
import { LawyerVerificationSchema } from "../lawyer-verification/lawyer-verification.schema.js"
import { CAPABILITIES } from "../shared/capabilities.js"
import {
	AccountRoleBadgeEnum,
	CertificateStatusEnum,
	HypervergeStatusEnum,
	IdentityStatusEnum,
	OnboardingStepEnum,
	UserRoleEnum,
} from "../shared/enums.js"
import { ExternalPaymentDetailsSchema } from "../shared/external-payment.schema.js"
import { CalendarYmdStringSchema, OptionalPhoneSchema, TimestampFields } from "../shared/schemas.js"
import { EnpServicesSchema } from "./enp-services.js"
import { EnpTinInputSchema, EnpVatRegistrationTypeSchema } from "./enp-tax-registration.js"
import { LegalSpecializationsSchema } from "./legal-specializations.js"
import { NotarialActRatesSchema } from "./notarial-act-rates.js"
import { collectNotarialCredentialIssues, MCLE_STATUSES } from "./notarial-credential-patterns.js"

/**
 * T-008 §3.7: "can they notarize right now?" (display mirror of the server guard). Separate from
 * the `accountRoleBadge` label; ENP portal gating reads this, never the label.
 */
export const NotarizationEligibilitySchema = z.object({
	available: z.boolean(),
	reason: z
		.enum(["not_enp", "missing_roll", "missing_npn", "commission_expired", "sc_blocked"])
		.nullable(),
})
export type NotarizationEligibilityDto = z.infer<typeof NotarizationEligibilitySchema>

export const UserProfileSchema = z.object({
	id: z.string(),
	email: z.string().email(),
	emailVerified: z.boolean(),
	name: z.string(),
	firstName: z.string().optional(),
	middleName: z.string().optional(),
	lastName: z.string().optional(),
	role: UserRoleEnum,
	/**
	 * Display badge: Client | Lawyer | ENP.
	 * Lawyer = applied as ENP but cannot notarize (missing Roll/NPN or blocked commission).
	 */
	accountRoleBadge: AccountRoleBadgeEnum,
	/** T-008 §3.7: notarization capability; optional so stale cached payloads still parse. */
	notarization: NotarizationEligibilitySchema.optional(),
	complianceAuditAccess: z.boolean(),
	avatarUrl: z.string().nullable(),
	phone: z.string().nullable(),
	/** Client-only; null when not a client or unset */
	organization: z.string().nullable(),
	position: z.string().nullable(),
	/** ENP name prefix (Atty., etc.); null for clients */
	namePrefix: z.string().nullable(),
	/** Generational suffix (III, Jr.); null when the profile has none */
	nameSuffix: z.string().nullable().optional(),
	/** Name printed on the electronic notarial seal. Null uses first name and surname. */
	sealDisplayName: z.string().nullable().optional(),
	/** IBP roll number (ENP onboarding) */
	rollNumber: z.string().nullable(),
	/** Roll of Attorneys admission date (`YYYY-MM-DD`) for notarial seal */
	rollDate: z.string().nullable(),
	/** Region / province / city (ENP) */
	regionProvinceCity: z.string().nullable(),
	/** Full office address for notarial practice (ENP) */
	officeAddress: z.string().nullable(),
	identityStatus: IdentityStatusEnum,
	/**
	 * True for enp/client when identity is verified — UI should prompt for today's
	 * HyperVerge liveness if `dailyLivenessComplete` is false.
	 */
	dailyLivenessRequired: z.boolean(),
	/** True when a pass exists for today's Asia/Manila calendar date (or not required). */
	dailyLivenessComplete: z.boolean(),
	/** Today's YMD when complete; otherwise null (or today when required but incomplete). */
	dailyLivenessValidForDate: z.string().nullable(),
	certificateStatus: CertificateStatusEnum,
	onboardingStep: OnboardingStepEnum,
	commissionNumber: z.string().nullable(),
	commissionExpiry: z.string().nullable(),
	/** Professional Tax Receipt number (ENP) */
	ptrNumber: z.string().nullable(),
	/** PTR place of issuance (ENP notarial seal) */
	ptrLocation: z.string().nullable(),
	/** PTR date of issuance (`YYYY-MM-DD`) */
	ptrDate: z.string().nullable(),
	/** Integrated Bar of the Philippines membership number (ENP) */
	ibpNumber: z.string().nullable(),
	/** IBP membership date or validity note for notarial seal */
	ibpDate: z.string().nullable(),
	/** IBP chapter membership printed on the notarial certificate (e.g. `Albay Chapter`) */
	ibpChapter: z.string().nullable().optional(),
	/** Newly admitted lawyer vs practicing lawyer — drives the certificate MCLE line */
	mcleStatus: z.enum(MCLE_STATUSES).nullable().optional(),
	/** MCLE compliance note for notarial seal (e.g. `Valid until 12/30/2026`) */
	mclePeriod: z.string().nullable(),
	/** MCLE compliance number (ENP), e.g. `VIII-0012345` */
	mcleNumber: z.string().nullable(),
	/** Date of MCLE compliance, or date of admission when newly admitted (`YYYY-MM-DD`) */
	mcleDate: z.string().nullable(),
	/** ULAS compliance printed on the notarial certificate (`N/A` when none yet) */
	ulasCompliance: z.string().nullable().optional(),
	/** ULAS compliance note — an exemption, or the period the compliance covers. */
	ulasNote: z.string().nullable().optional(),
	/** Date the ULAS compliance was certified (`YYYY-MM-DD`). */
	ulasDate: z.string().nullable().optional(),
	/** Home / residential address (client principals and ENP) */
	residentialAddress: z.string().nullable(),
	/** Client principal barangay (SC ENF(P) `principalAddress.barangay`) */
	residentialBarangay: z.string().nullable().optional(),
	/** Client principal city / province (SC ENF(P) `principalAddress.cityProvince`) */
	residentialCityProvince: z.string().nullable().optional(),
	/** Notarial commission jurisdiction (ENP); stored with region/city */
	commissionArea: z.string().nullable(),
	/** Issued ENP certificate public id (e.g. QL-ENP-…); null until certified */
	certificateId: z.string().nullable(),
	subOrgId: z.string().nullable(),
	/** Firm sub-organization name when this ENP belongs to a firm; null for independent ENPs. */
	subOrgName: z.string().nullable().optional(),
	/** True when partner group was set via invite link and cannot be changed in the UI. */
	enpOnboardingSubOrgLocked: z.boolean().optional(),
	/** ISO timestamp when identity last lapsed (post-expiry notice); cleared on dismiss or new verification */
	identityLastExpiredAt: z.string().nullable(),
	/** Face is enrolled in HyperVerge dedupe: liveness runs face auth against it. */
	identityDedupeEnrolled: z.boolean().optional(),
	/** Identity blocked: the KYC face is already registered to another account (or blocklisted). KYC cannot be retried. */
	identityReviewReason: z.enum(["dedupe_match"]).nullable().optional(),
	/** Client-safe decline code. Null while verified, in progress, or before a decision is stored. */
	identityDeclineReason: KycClientReasonCodeSchema.nullable().optional(),
	/** `manual_review` waits on a person. `processing` is still with HyperVerge. */
	identityPendingKind: z.enum(["manual_review", "processing"]).nullable().optional(),
	/** Identity was reset because a new verification flow was introduced. */
	identityReverifyReason: z.enum(["flow_upgrade"]).nullable().optional(),
	/** HyperVerge transaction ID of the blocked KYC attempt, for support; only set while blocked. */
	identityBlockedReference: z.string().nullable().optional(),
	/** True after the first successful KYC until the user confirms the captured name. */
	kycNameReviewRequired: z.boolean().optional(),
	/** False while the ID name for that first KYC is still being read. */
	kycNameCaptureSettled: z.boolean().optional(),
	/** True when `enp_profiles` exists (ENP setup started or complete) */
	hasEnpProfile: z.boolean(),
	/** Commission status certificate uploaded during ENP onboarding; null when not applying. */
	enpCommissionCertificate: EnpCommissionCertificateSchema.nullable().optional(),
	/** Lawyer credential verification (IBP card, MCLE cert, PTR receipt); null when not applying. */
	lawyerVerification: LawyerVerificationSchema.nullable().optional(),
	/** Acts this ENP offers in the directory; empty means all SC acts. ENP-only. */
	directorySpecializations: z.array(AppointmentNotarizationTypeEnum).optional(),
	/** Areas of law the ENP practices (e.g. Corporate Law). ENP-only. */
	/** Services this ENP / lawyer offers; see `ENP_SERVICES`. */
	servicesProvided: z.array(z.string()).default([]),
	legalSpecializations: z.array(z.string()).optional(),
	/** Short biography shown on the profile and on Book a Consultation. */
	bionote: z.string().nullable().optional(),
	/** ENP payment and cancellation policy. Null or empty means none is stored. */
	paymentCancellationPolicy: z.string().nullable().optional(),
	/** Default fee per notarial act in PHP; pre-fills the fee when sending quotes. ENP-only. */
	notarialActRates: NotarialActRatesSchema.optional(),
	/** BIR VAT registration; VAT is added to client quotes only when `vat`. ENP-only. */
	vatRegistrationType: EnpVatRegistrationTypeSchema.optional(),
	/** BIR Taxpayer Identification Number. ENP-only. */
	tin: z.string().nullable().optional(),
	/** Last GCash / Maya / bank details used on an external-payment quote. ENP-only. */
	externalPaymentDetails: ExternalPaymentDetailsSchema.nullable().optional(),
	/** Secretary accounts only: `enp` (signing prep) or `enterprise` (view-only). */
	secretaryKind: z.enum(["enp", "enterprise"]).nullable().optional(),
	/** True when backend QLearn LMS integration is configured (`LMS_INTEGRATION_BASE_URL`). */
	lmsCertificationEnabled: z.boolean(),
	/** ISO timestamp when the user accepted the T&C / Data Privacy Act consent. Null = not yet accepted. */
	termsAcceptedAt: z.string().nullable(),
	/**
	 * Whether the Commission Applications module is enabled platform-wide.
	 * When false, accreditation/application ENP blocks are lifted and apply/queue UIs should hide.
	 */
	commissionApplicationsModuleEnabled: z.boolean(),
	/**
	 * Whether client Notarize (`/book-appointments`) is enabled platform-wide.
	 * When false, the page shows a paused message and new booking/review creates are rejected.
	 */
	notarizeModuleEnabled: z.boolean(),
	/**
	 * Whether ENP Appointments (`/appointments`) is enabled platform-wide.
	 * When false, the hub shows a paused message and new appointment creates are rejected.
	 */
	appointmentsModuleEnabled: z.boolean(),
	/**
	 * Whether buying tokens is enabled platform-wide.
	 * When false, purchase UIs show Coming soon and create-purchase APIs reject.
	 */
	tokenPurchaseModuleEnabled: z.boolean(),
	/**
	 * True when this ENP is in firm workspace and belongs to a firm owned by a
	 * sub-org admin. Those ENPs request tokens from the admin instead of buying.
	 * False in personal workspace (solo-style purchase / available-soon UI).
	 */
	tokenGrantFromSubOrg: z.boolean().default(false),
	/**
	 * True when this ENP must read and acknowledge the QLegal Supplement PDF
	 * before their first self-serve Qredit purchase. ENP-only.
	 */
	requiresTokenPurchaseSupplementAcknowledgement: z.boolean().optional(),
	/**
	 * White-label colors and logo when this user is in a firm workspace (`kind = firm`).
	 * Null in personal workspace, for independent ENPs/clients, and platform admins without a firm.
	 */
	firmBranding: z
		.object({
			subOrgId: z.string(),
			name: z.string(),
			primaryColor: z.string().nullable(),
			accentColor: z.string().nullable(),
			logoUrl: z.string().nullable(),
			dashboardHeadline: z.string().nullable().optional(),
			dashboardTagline: z.string().nullable().optional(),
		})
		.nullable()
		.default(null),
	/**
	 * Active Personal vs Firm workspace for this session.
	 * Firm branding and firm-scoped data apply only when `activeContext` is `firm`.
	 */
	activeContext: z.enum(["personal", "firm"]),
	availableContexts: z.object({
		personal: z.boolean(),
		firm: z
			.object({
				subOrgId: z.string(),
				name: z.string(),
			})
			.nullable(),
	}),
	/**
	 * Whether online session/booking payments are enabled platform-wide.
	 * When false, payment UIs show Coming soon and payment create APIs reject.
	 */
	paymentsModuleEnabled: z.boolean(),
	/** ENP commission validation for expiry warnings and notarial-act blocking; null for clients. */
	commissionValidation: z
		.object({
			status: z.enum(["active", "expiring", "blocked"]),
			blockCategory: z
				.enum([
					"expired",
					"revoked",
					"cancelled",
					"disqualified",
					"inactive",
					"unknown",
					"accreditation_pending",
					"pending_hearing",
					"application_rejected",
				])
				.nullable(),
			daysRemaining: z.number().int().nullable(),
			warningTier: z
				.union([
					z.literal(30),
					z.literal(20),
					z.literal(10),
					z.literal(5),
					z.literal(3),
					z.literal(1),
				])
				.nullable(),
			blocked: z.boolean(),
			blockReason: z.string().nullable(),
			commissionExpiry: z.string().nullable(),
		})
		.nullable(),
	/** Government-issued ID expiration (`YYYY-MM-DD`); ENP and client (principal/witness) profiles. */
	governmentIdExpiry: z.string().nullable(),
	/** Human-readable ID type from HyperVerge (e.g. Philippine National ID). */
	governmentIdType: z.string().nullable(),
	/**
	 * How expiry applies for the verified ID:
	 * - dated: OCR produced an expiration date
	 * - none: ID type does not carry an expiration
	 * - unknown: OCR did not yield an expiration for an ID that usually has one
	 */
	governmentIdExpiryKind: z.enum(["dated", "none", "unknown"]).nullable(),
	/** Proactive government ID expiry warnings and notarial-act blocking; null when no expiry on file. */
	governmentIdValidation: z
		.object({
			status: z.enum(["active", "expiring", "blocked"]),
			daysRemaining: z.number().int().nullable(),
			warningTier: z
				.union([
					z.literal(30),
					z.literal(20),
					z.literal(10),
					z.literal(5),
					z.literal(3),
					z.literal(1),
				])
				.nullable(),
			blocked: z.boolean(),
			blockReason: z.string().nullable(),
			governmentIdExpiry: z.string().nullable(),
		})
		.nullable(),
	/**
	 * ISO timestamp strings. Plain `z.string()` (no `.transform`) — Zod 4 unidirectional
	 * transforms break oRPC output `encode` with "Output validation failed".
	 */
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const DismissCommissionExpiryWarningSchema = z.object({
	warningDay: z.union([
		z.literal(30),
		z.literal(20),
		z.literal(10),
		z.literal(5),
		z.literal(3),
		z.literal(1),
	]),
})

export type DismissCommissionExpiryWarning = z.infer<typeof DismissCommissionExpiryWarningSchema>

export const SnoozeCommissionExpiryWarningSchema = z.object({
	/** Hours to hide the pop-up (default 24). */
	hours: z.number().int().min(1).max(336).optional(),
})

export type SnoozeCommissionExpiryWarning = z.infer<typeof SnoozeCommissionExpiryWarningSchema>

export const DismissGovernmentIdExpiryWarningSchema = z.object({
	warningDay: z.union([
		z.literal(30),
		z.literal(20),
		z.literal(10),
		z.literal(5),
		z.literal(3),
		z.literal(1),
	]),
})
export type DismissGovernmentIdExpiryWarning = z.infer<
	typeof DismissGovernmentIdExpiryWarningSchema
>

export const SnoozeGovernmentIdExpiryWarningSchema = SnoozeCommissionExpiryWarningSchema
export type SnoozeGovernmentIdExpiryWarning = z.infer<typeof SnoozeGovernmentIdExpiryWarningSchema>

const NAME_PATTERN = /^[\p{L}\s'.-]+$/u
const OptionalNameSchema = z
	.string()
	.max(255)
	.regex(NAME_PATTERN, "Only letters are allowed")
	.optional()
	.or(z.literal(""))

export const UpdateProfileSchema = z
	.object({
		name: z.string().min(1).max(255).optional(),
		firstName: OptionalNameSchema,
		middleName: OptionalNameSchema,
		lastName: OptionalNameSchema,
		suffix: OptionalNameSchema,
		phone: OptionalPhoneSchema.optional(),
		avatarUrl: z.string().url().optional(),
		organization: z.string().max(500).optional(),
		position: z.string().max(255).optional(),
		namePrefix: z.string().max(64).optional(),
		sealDisplayName: z
			.string()
			.max(120)
			.regex(NAME_PATTERN, "Only letters are allowed")
			.optional()
			.or(z.literal("")),
		rollNumber: z.string().max(128).optional(),
		rollDate: CalendarYmdStringSchema.optional(),
		commissionNumber: z.string().max(128).optional(),
		commissionExpiry: CalendarYmdStringSchema.optional(),
		regionProvinceCity: z.string().max(500).optional(),
		officeAddress: z.string().max(2000).optional(),
		ptrNumber: z.string().max(128).optional(),
		ptrLocation: z.string().max(255).optional(),
		ptrDate: CalendarYmdStringSchema.optional(),
		ibpNumber: z.string().max(128).optional(),
		ibpDate: z.string().max(128).optional(),
		ibpChapter: z.string().max(255).optional(),
		mcleStatus: z.enum(MCLE_STATUSES).optional(),
		mclePeriod: z.string().max(255).optional(),
		mcleNumber: z.string().max(128).optional(),
		mcleDate: CalendarYmdStringSchema.optional(),
		residentialAddress: z.string().max(2000).optional(),
		residentialBarangay: z.string().max(255).optional(),
		residentialCityProvince: z.string().max(255).optional(),
		commissionArea: z.string().max(500).optional(),
		ulasCompliance: z.string().max(255).optional(),
		ulasNote: z.string().max(500).optional(),
		ulasDate: z
			.union([CalendarYmdStringSchema, z.literal("")])
			.optional()
			.nullable(),
		governmentIdExpiry: CalendarYmdStringSchema.optional(),
		servicesProvided: EnpServicesSchema.optional(),
		legalSpecializations: LegalSpecializationsSchema.optional(),
		bionote: z.string().max(2000).optional(),
		paymentCancellationPolicy: z.string().max(2000).optional(),
		notarialActRates: NotarialActRatesSchema.optional(),
		vatRegistrationType: EnpVatRegistrationTypeSchema.optional(),
		tin: EnpTinInputSchema.optional(),
	})
	.superRefine((data, ctx) => {
		for (const issue of collectNotarialCredentialIssues(data)) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: issue.message,
				path: [issue.field],
			})
		}
	})

export const EnpOnboardingSubOrgPublicSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
})

export const EnpOnboardingSubOrgListResultSchema = z.object({
	items: z.array(EnpOnboardingSubOrgPublicSchema),
})

/** First-time OAuth: create ENP or client profile when none exists yet. */
export const BootstrapRoleSchema = z.object({
	role: z.enum(["enp", "client"]),
	/** Firm sub-organization selected during ENP onboarding (from ENP Onboarding admin). */
	enpOnboardingSubOrgId: z.string().min(1).optional(),
	/** When true, sub-org was set via invite QR and is locked in the UI. */
	enpOnboardingSubOrgLocked: z.boolean().optional(),
})

export const HypervergeTransactionSchema = z.object({
	id: z.string(),
	userId: z.string(),
	status: HypervergeStatusEnum,
	transactionId: z.string(),
	documentType: z.string(),
	confidence: z.number().min(0).max(100).nullable(),
	reason: z.string().nullable(),
	...TimestampFields,
})

/** HyperVerge QC dashboard "Flags From Workflow" for the latest onboarding attempt. */
export const IdentityLatestWorkflowFlagsSchema = z.object({
	workflowFlags: z.array(z.string()),
})

/**
 * Read-only shell payload for authenticated layouts. No invite claiming, SC sync, or other writes.
 */
export const SessionBootstrapSchema = z.object({
	/** Account access state. Older bootstrap/profile payloads may omit this and are active by default. */
	accountStatus: z.enum(["active", "deactivated"]).optional(),
	id: z.string(),
	email: z.string().email(),
	name: z.string(),
	role: UserRoleEnum,
	/**
	 * T-008 §3.1: display label for `role` from the shared role-label map. Render this, never the
	 * raw `role` (the internal Operations Admin value is never shown).
	 */
	roleLabel: z.string().optional(),
	/** T-008 §3.2: server-computed capabilities; nav, page guards and buttons read these. */
	capabilities: z.array(z.enum(CAPABILITIES)).optional(),
	/**
	 * Display badge: Client | Lawyer | ENP.
	 * Lawyer = applied as ENP but cannot notarize (missing Roll/NPN or blocked commission).
	 */
	accountRoleBadge: AccountRoleBadgeEnum,
	/** T-008 §3.7: notarization capability; optional so stale cached payloads still parse. */
	notarization: NotarizationEligibilitySchema.optional(),
	avatarUrl: z.string().nullable(),
	termsAcceptedAt: z.string().nullable(),
	hasEnpProfile: z.boolean(),
	onboardingStep: OnboardingStepEnum,
	identityStatus: IdentityStatusEnum,
	dailyLivenessRequired: z.boolean(),
	dailyLivenessComplete: z.boolean(),
	dailyLivenessValidForDate: z.string().nullable(),
	complianceAuditAccess: z.boolean(),
	commissionApplicationsModuleEnabled: z.boolean(),
	notarizeModuleEnabled: z.boolean(),
	appointmentsModuleEnabled: z.boolean(),
	tokenPurchaseModuleEnabled: z.boolean(),
	paymentsModuleEnabled: z.boolean(),
	secretaryKind: z.enum(["enp", "enterprise"]).nullable().optional(),
	firmBranding: z
		.object({
			subOrgId: z.string(),
			name: z.string(),
			primaryColor: z.string().nullable(),
			accentColor: z.string().nullable(),
			logoUrl: z.string().nullable(),
			dashboardHeadline: z.string().nullable().optional(),
			dashboardTagline: z.string().nullable().optional(),
		})
		.nullable()
		.default(null),
	activeContext: z.enum(["personal", "firm"]),
	availableContexts: z.object({
		personal: z.boolean(),
		firm: z
			.object({
				subOrgId: z.string(),
				name: z.string(),
			})
			.nullable(),
	}),
})

export const SwitchWorkspaceSchema = z.object({
	context: z.enum(["personal", "firm"]),
})

export type UserProfile = z.infer<typeof UserProfileSchema>
export type SessionBootstrap = z.infer<typeof SessionBootstrapSchema>
export type SwitchWorkspace = z.infer<typeof SwitchWorkspaceSchema>
export type UpdateProfile = z.infer<typeof UpdateProfileSchema>
export type BootstrapRole = z.infer<typeof BootstrapRoleSchema>
export type HypervergeTransaction = z.infer<typeof HypervergeTransactionSchema>
export type IdentityLatestWorkflowFlags = z.infer<typeof IdentityLatestWorkflowFlagsSchema>
