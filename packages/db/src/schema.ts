import { defineRelations, sql } from "drizzle-orm"
import {
	check,
	index,
	pgEnum,
	primaryKey,
	uniqueIndex,
	type AnyPgColumn,
} from "drizzle-orm/pg-core"

import { createTable } from "./utils/table.js"

// ============================================================================
// BETTER AUTH TABLES
// ============================================================================

export const users = createTable("users", t => ({
	id: t.text("id").primaryKey(),
	name: t.text("name").notNull(),
	email: t.text("email").notNull().unique(),
	emailVerified: t.boolean("email_verified").default(true).notNull(),
	image: t.text("image"),
	/** Platform operators; ENP/client roles still come from profiles */
	platformRole: t
		.text("platform_role")
		.notNull()
		.default("none")
		.$type<
			| "none"
			| "admin"
			| "super_admin"
			| "maxwell"
			| "sub_org_admin"
			| "secretary"
			| "warehouse"
			| "accounting"
			| "sales"
		>(),
	/** Grant for read-only data-sharing audit access (GF-16, GF-26). NOT a role. */
	complianceAuditAccess: t.boolean("compliance_audit_access").notNull().default(false),
	/**
	 * The brand this account was first seen on (`qlegal` | `notarioph`); null predates the
	 * stamp.
	 *
	 * **A fallback, not an owner.** One database serves both front doors and `email` is
	 * unique across it, so the same person can sign in at either — the brand of anything
	 * being written is the request's. This is only consulted when there is no request:
	 * a cron, a webhook, a queued email.
	 */
	signupBrand: t.text("signup_brand"),
	/**
	 * The partner front door an account was registered through, recorded server-side at sign-up
	 * and never changed afterwards. `juannotaryo` = registered on the JuanNotario page (the
	 * JuanPay QR); `prc` = registered on the PRC page (the PRC QR); `dfa` = registered on the DFA page (the DFA QR). Null = a normal
	 * sign-up, or an account that predates the column. Plain text (no enum/check), so a new
	 * channel needs no migration.
	 *
	 * Signing in through that page later does not set it: only the sign-up does. A tagged
	 * client's completed notarized documents carry that channel's footer note.
	 */
	signupChannel: t.text("signup_channel").$type<"juannotaryo" | "prc" | "dfa">(),
	/** Timestamp when the user explicitly accepted the Terms & Conditions / Data Privacy Act consent. Null = not yet accepted. */
	termsAcceptedAt: t.timestamp("terms_accepted_at"),
	/**
	 * When true, this user must complete email OTP MFA on each new sign-in.
	 * Toggleable from Settings → Security. Defaults to on for new users.
	 */
	emailMfaEnabled: t.boolean("email_mfa_enabled").notNull().default(true),
	/**
	 * Super-admin bypass: eKYC (HyperVerge identity) and session/daily liveness are treated as
	 * passed for this account, and government-ID expiry never reverts its identity.
	 */
	kycBypass: t.boolean("kyc_bypass").notNull().default(false),
	/**
	 * Set on the first successful identity verification until the user confirms
	 * the name captured from their ID.
	 */
	kycNameReviewRequired: t.boolean("kyc_name_review_required").notNull().default(false),
	/**
	 * False only while that first verification is still reading the ID name.
	 * Existing accounts stay settled so they are not asked to confirm.
	 */
	kycNameCaptureSettled: t.boolean("kyc_name_capture_settled").notNull().default(true),
	/**
	 * Admin-assigned account label (normal or enterprise). It does not control who
	 * can offer or take consultations.
	 */
	accountTier: t.text("account_tier").notNull().default("normal").$type<"normal" | "enterprise">(),
	/**
	 * @deprecated Prefer `user_workspace_presence` (per-workspace lastSeenAt).
	 * Kept for backfill; no longer written by presence heartbeats.
	 */
	lastSeenAt: t.timestamp("last_seen_at"),
	/**
	 * Last chosen Personal vs Firm workspace for context switch.
	 * Session may mirror this; firm only valid when user has firm membership.
	 */
	activeWorkspace: t
		.text("active_workspace")
		.notNull()
		.default("personal")
		.$type<"personal" | "firm">(),
	/**
	 * Contact phone for platform roles (e.g. sub_org_admin) that have no ENP/client profile.
	 * ENP/client phones stay on their profile tables; this is the admin/ops fallback.
	 */
	phoneE164: t.text("phone_e164"),
	deletedAt: t.timestamp("deleted_at"),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

/** Application-owned structured identity name; Better Auth owns the `users` table. */
export const userIdentityNames = createTable(
	"user_identity_names",
	t => ({
		userId: t
			.text("user_id")
			.primaryKey()
			.references(() => users.id, { onDelete: "cascade" }),
		firstName: t.text("first_name").notNull(),
		middleName: t.text("middle_name").notNull().default(""),
		lastName: t.text("last_name").notNull(),
		suffix: t.text("suffix"),
		source: t
			.text("source")
			.notNull()
			.default("legacy_migrated")
			.$type<"legacy_migrated" | "user_entered" | "admin_corrected">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("user_identity_names_source_idx").on(t.source)]
)

export const sessions = createTable("sessions", t => ({
	id: t.text("id").primaryKey(),
	token: t.text("token").notNull().unique(),
	userId: t
		.text("user_id")
		.notNull()
		.references(() => users.id, { onDelete: "cascade" }),
	expiresAt: t.timestamp("expires_at").notNull(),
	ipAddress: t.text("ip_address"),
	userAgent: t.text("user_agent"),
	/** Set when this session must complete email OTP MFA before app access. */
	mfaRequiredAt: t.timestamp("mfa_required_at"),
	/** Set after email OTP MFA succeeds for this session. */
	mfaVerifiedAt: t.timestamp("mfa_verified_at"),
	/** Active Personal/Firm workspace for this login (mirrors users.active_workspace on switch). */
	activeWorkspace: t.text("active_workspace").$type<"personal" | "firm" | null>(),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

/** @deprecated Secretary scope is now derived from secretarySubOrgMemberships + enpProfiles.subOrgId. */
export const secretaryEnpAssignments = createTable(
	"secretary_enp_assignments",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		secretaryUserId: t
			.text("secretary_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		deactivatedByUserId: t.text("deactivated_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		deactivatedAt: t.timestamp("deactivated_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("secretary_enp_assignments_secretary_user_id_idx").on(t.secretaryUserId),
		index("secretary_enp_assignments_enp_user_id_idx").on(t.enpUserId),
		index("secretary_enp_assignments_active_secretary_lookup_idx")
			.on(t.secretaryUserId, t.enpUserId)
			.where(sql`${t.deactivatedAt} is null`),
		uniqueIndex("secretary_enp_assignments_active_pair_uidx")
			.on(t.secretaryUserId, t.enpUserId)
			.where(sql`${t.deactivatedAt} is null`),
	]
)

export const accounts = createTable(
	"accounts",
	t => ({
		id: t.text("id"),
		accountId: t.text("account_id").notNull(),
		providerId: t.text("provider_id").notNull(),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		accessToken: t.text("access_token"),
		refreshToken: t.text("refresh_token"),
		idToken: t.text("id_token"),
		accessTokenExpiresAt: t.timestamp("access_token_expires_at"),
		refreshTokenExpiresAt: t.timestamp("refresh_token_expires_at"),
		scope: t.text("scope"),
		password: t.text("password"), // For email/password auth
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		// Composite primary key on provider and account
		primaryKey({ columns: [t.providerId, t.accountId] }),
		index("account_user_id_idx").on(t.userId),
	]
)

export const verifications = createTable(
	"verifications",
	t => ({
		id: t.text("id"),
		identifier: t.text("identifier").notNull(),
		value: t.text("value").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		createdAt: t.timestamp("created_at").defaultNow(),
		updatedAt: t.timestamp("updated_at").defaultNow(),
	}),
	t => [
		// Composite primary key on identifier and value
		primaryKey({ columns: [t.identifier, t.value] }),
	]
)

export const emailVerificationOtps = createTable(
	"email_verification_otps",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		email: t.text("email").notNull(),
		/** SHA-256 hex of the 6-digit OTP (never store raw codes). */
		codeHash: t.text("code_hash").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		/** Non-null once an OTP is successfully used. */
		consumedAt: t.timestamp("consumed_at"),
		/** When the OTP email was last sent for this row. */
		lastSentAt: t.timestamp("last_sent_at").notNull().defaultNow(),
		/** Next time a resend is allowed (5 min window to match frontend timer). */
		resendAvailableAt: t.timestamp("resend_available_at").notNull(),
		sendCount: t.integer("send_count").notNull().default(1),
		/** Wrong codes entered for this challenge (T-008 review: step-up attempt cap). */
		failedAttempts: t.integer("failed_attempts").notNull().default(0),
		requestIp: t.text("request_ip"),
		/** Purpose of the OTP (email verification vs login MFA). */
		purpose: t
			.text("purpose")
			.notNull()
			.default("email_verification")
			.$type<"email_verification" | "login_mfa" | "mfa_step_up">(),
		sessionId: t.text("session_id"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("email_verification_otps_user_id_idx").on(t.userId),
		index("email_verification_otps_email_idx").on(t.email),
		index("email_verification_otps_expires_at_idx").on(t.expiresAt),
		index("email_verification_otps_purpose_idx").on(t.purpose),
		index("email_verification_otps_session_id_idx").on(t.sessionId),
	]
)

// ============================================================================
// TODOs
// ============================================================================

export const todos = createTable("todos", t => ({
	id: t.serial("id").primaryKey(),
	title: t.text("title").notNull(),
	completed: t.boolean("completed").notNull().default(false),
	authorId: t
		.text("author_id")
		.notNull()
		.references(() => users.id, { onDelete: "cascade" }),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

// ============================================================================
// TICKETS
// ============================================================================

export const tickets = createTable(
	"tickets",
	t => ({
		id: t.serial("id").primaryKey(),
		name: t.text("name").notNull(),
		email: t.text("email").notNull(),
		subject: t.text("subject").notNull(),
		priority: t
			.text("priority")
			.notNull()
			.default("medium")
			.$type<"low" | "medium" | "high" | "urgent">(),
		concern: t.text("concern").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("received")
			.$type<"received" | "in_progress" | "resolved" | "closed">(),
		category: t
			.text("category")
			.notNull()
			.default("other")
			.$type<
				| "auth"
				| "appointment"
				| "document"
				| "payment"
				| "kyc"
				| "technical"
				| "account"
				| "messaging"
				| "legal"
				| "other"
			>(),
		authorId: t.text("author_id").references(() => users.id, { onDelete: "set null" }),
		firstViewedAt: t.timestamp("first_viewed_at"),
		firstViewedByUserId: t
			.text("first_viewed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("tickets_author_created_at_idx").on(t.authorId, t.createdAt),
		index("tickets_authenticated_created_at_idx")
			.on(t.createdAt)
			.where(sql`${t.authorId} IS NOT NULL`),
		index("tickets_status_created_at_idx").on(t.status, t.createdAt),
		index("tickets_first_viewed_at_idx").on(t.firstViewedAt),
	]
)

// ============================================================================
// SALES LEADS (Talk to Sales)
// ============================================================================

export const salesLeads = createTable("sales_leads", t => ({
	id: t.serial("id").primaryKey(),
	firstName: t.text("first_name").notNull(),
	lastName: t.text("last_name").notNull(),
	companyName: t.text("company_name").notNull(),
	title: t.text("title").notNull(),
	email: t.text("email").notNull(),
	phone: t.text("phone"),
	helpTopic: t
		.text("help_topic")
		.notNull()
		.$type<"demo" | "enterprise" | "integration" | "partnership" | "other">(),
	helpDetails: t.text("help_details"),
	status: t
		.text("status")
		.notNull()
		.default("new")
		.$type<"new" | "contacted" | "qualified" | "closed">(),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

// ============================================================================
// SALES EVENTS (event QR sign-ins)
// ============================================================================

export const salesEvents = createTable(
	"sales_events",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		name: t.text("name").notNull(),
		description: t.text("description"),
		location: t.text("location"),
		startsAt: t.timestamp("starts_at"),
		endsAt: t.timestamp("ends_at"),
		status: t
			.text("status")
			.notNull()
			.default("draft")
			.$type<"draft" | "active" | "ended" | "archived">(),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		updatedByUserId: t.text("updated_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("sales_events_status_idx").on(t.status),
		index("sales_events_created_by_user_id_idx").on(t.createdByUserId),
		index("sales_events_starts_at_idx").on(t.startsAt),
		index("sales_events_created_at_idx").on(t.createdAt),
	]
)

export const salesEventQrCodes = createTable(
	"sales_event_qr_codes",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		eventId: t
			.text("event_id")
			.notNull()
			.references(() => salesEvents.id, { onDelete: "cascade" }),
		tokenHash: t.text("token_hash").notNull(),
		tokenCiphertext: t.text("token_ciphertext"),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		revokedAt: t.timestamp("revoked_at"),
		expiresAt: t.timestamp("expires_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("sales_event_qr_codes_token_hash_uidx").on(t.tokenHash),
		index("sales_event_qr_codes_event_id_idx").on(t.eventId),
		index("sales_event_qr_codes_expires_at_idx").on(t.expiresAt),
		uniqueIndex("sales_event_qr_codes_one_active_uidx")
			.on(t.eventId)
			.where(sql`${t.revokedAt} is null`),
	]
)

export const salesEventSignIns = createTable(
	"sales_event_sign_ins",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		eventId: t
			.text("event_id")
			.notNull()
			.references(() => salesEvents.id, { onDelete: "cascade" }),
		qrCodeId: t
			.text("qr_code_id")
			.notNull()
			.references(() => salesEventQrCodes.id, { onDelete: "restrict" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		firstSignedInAt: t.timestamp("first_signed_in_at").notNull().defaultNow(),
		lastSeenAt: t.timestamp("last_seen_at").notNull().defaultNow(),
		scanCount: t.integer("scan_count").notNull().default(1),
		firstIpAddress: t.text("first_ip_address"),
		lastIpAddress: t.text("last_ip_address"),
		firstUserAgent: t.text("first_user_agent"),
		lastUserAgent: t.text("last_user_agent"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("sales_event_sign_ins_event_user_uidx").on(t.eventId, t.userId),
		index("sales_event_sign_ins_event_id_idx").on(t.eventId),
		index("sales_event_sign_ins_user_id_idx").on(t.userId),
		index("sales_event_sign_ins_first_signed_in_at_idx").on(t.firstSignedInAt),
	]
)

// ============================================================================
// ENTERPRISE APPLICATIONS (trial signup wizard)
// ============================================================================

export const enterpriseApplications = createTable(
	"enterprise_applications",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		salesLeadId: t
			.integer("sales_lead_id")
			.references(() => salesLeads.id, { onDelete: "set null" }),
		status: t
			.text("status")
			.notNull()
			.default("new")
			.$type<"new" | "contacted" | "qualified" | "closed">(),
		registeredCorporateName: t.text("registered_corporate_name").notNull(),
		tradeDbaName: t.text("trade_dba_name"),
		secDtiRegistrationNumber: t.text("sec_dti_registration_number").notNull(),
		tin: t.text("tin").notNull(),
		taxRegistrationType: t.text("tax_registration_type").notNull().$type<"vat" | "non_vat">(),
		registeredHeadOfficeAddress: t.text("registered_head_office_address").notNull(),
		primaryCorporateWebsite: t.text("primary_corporate_website").notNull(),
		whitelistedEmailDomains: t.text("whitelisted_email_domains").notNull(),
		signatoryFullName: t.text("signatory_full_name").notNull(),
		signatoryCorporateTitle: t.text("signatory_corporate_title").notNull(),
		signatoryEmail: t.text("signatory_email").notNull(),
		signatoryPhone: t.text("signatory_phone").notNull(),
		signatoryIdTypeAndNumber: t.text("signatory_id_type_and_number").notNull(),
		adminFullName: t.text("admin_full_name").notNull(),
		adminCorporateTitle: t.text("admin_corporate_title").notNull(),
		adminEmail: t.text("admin_email").notNull(),
		adminPhone: t.text("admin_phone").notNull(),
		primaryObjective: t.text("primary_objective").notNull(),
		estimatedMonthlyVolume: t.text("estimated_monthly_volume").notNull(),
		deploymentMethodsJson: t.jsonb("deployment_methods_json").$type<string[]>().notNull(),
		inHouseLegalTeamStatus: t
			.text("in_house_legal_team_status")
			.notNull()
			.$type<"yes_in_house_enps" | "no_ondemand_network" | "hybrid_fallback_ondemand">(),
		trainingScheduleOption: t
			.text("training_schedule_option")
			.notNull()
			.$type<"standard" | "custom">(),
		standardSlotTuesday: t.boolean("standard_slot_tuesday").notNull().default(false),
		standardSlotThursday: t.boolean("standard_slot_thursday").notNull().default(false),
		standardSlotSaturday: t.boolean("standard_slot_saturday").notNull().default(false),
		customSchedule1: t.text("custom_schedule_1"),
		customSchedule2: t.text("custom_schedule_2"),
		customSchedule3: t.text("custom_schedule_3"),
		approximateAttendees: t.text("approximate_attendees").notNull(),
		signatureDataUrl: t.text("signature_data_url").notNull(),
		signatoryPrintedName: t.text("signatory_printed_name").notNull(),
		designatedCorporateTitle: t.text("designated_corporate_title").notNull(),
		signedAtDate: t.text("signed_at_date").notNull(),
		acceptedTermsAt: t.timestamp("accepted_terms_at").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enterprise_applications_sales_lead_id_idx").on(t.salesLeadId),
		index("enterprise_applications_status_idx").on(t.status),
		index("enterprise_applications_created_at_idx").on(t.createdAt),
	]
)

export const enterpriseApplicationDocuments = createTable(
	"enterprise_application_documents",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		applicationId: t
			.text("application_id")
			.references(() => enterpriseApplications.id, { onDelete: "cascade" }),
		/** Bound before conversion when a customer uploads through a prepared-form link. */
		preparedFormId: t
			.text("prepared_form_id")
			.references(() => salesPreparedEnterpriseForms.id, { onDelete: "cascade" }),
		documentType: t
			.text("document_type")
			.notNull()
			.$type<
				| "sec_dti_certificate"
				| "articles_of_incorporation"
				| "mayors_business_permit"
				| "bir_2303"
				| "secretary_certificate"
				| "signatory_government_id"
			>(),
		fileName: t.text("file_name").notNull(),
		mimeType: t.text("mime_type").notNull(),
		sizeBytes: t.integer("size_bytes").notNull(),
		/** Base64 payload for staging/submitted docs (low-volume sales intake). */
		contentBase64: t.text("content_base64").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		expiresAt: t.timestamp("expires_at"),
	}),
	t => [
		index("enterprise_application_documents_application_id_idx").on(t.applicationId),
		index("enterprise_application_documents_prepared_form_id_idx").on(t.preparedFormId),
		uniqueIndex("enterprise_application_documents_prepared_form_type_uidx")
			.on(t.preparedFormId, t.documentType)
			.where(sql`${t.preparedFormId} is not null`),
		index("enterprise_application_documents_expires_at_idx").on(t.expiresAt),
	]
)

// ============================================================================
// SALES-PREPARED ENTERPRISE FORMS
// ============================================================================

/**
 * A sales-owned draft for an enterprise prospect. New drafts are created from
 * QChat conversations; sales-lead linkage stays nullable for historical/public
 * inquiry records.
 */
export const salesPreparedEnterpriseForms = createTable(
	"sales_prepared_enterprise_forms",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		salesLeadId: t
			.integer("sales_lead_id")
			.references(() => salesLeads.id, { onDelete: "cascade" }),
		conversationId: t.text("conversation_id").references(() => dmConversations.id, {
			onDelete: "cascade",
		}),
		customerUserId: t.text("customer_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		/** Normalized, document-derived application business values. */
		valuesJson: t
			.jsonb("values_json")
			.notNull()
			.default(sql`'{}'::jsonb`)
			.$type<Record<string, unknown>>(),
		/** Customer-editable business-field keys; UI defaults to all except permanently locked. */
		editableFieldKeysJson: t
			.jsonb("editable_field_keys_json")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		status: t.text("status").notNull().default("draft").$type<"draft" | "sent" | "submitted">(),
		submittedApplicationId: t
			.text("submitted_application_id")
			.references(() => enterpriseApplications.id, { onDelete: "set null" }),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		updatedByUserId: t
			.text("updated_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		submittedAt: t.timestamp("submitted_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("sales_prepared_enterprise_forms_sales_lead_id_uidx")
			.on(t.salesLeadId)
			.where(sql`${t.salesLeadId} is not null`),
		uniqueIndex("sales_prepared_enterprise_forms_conversation_id_uidx")
			.on(t.conversationId)
			.where(sql`${t.conversationId} is not null`),
		index("sales_prepared_enterprise_forms_customer_user_id_idx").on(t.customerUserId),
		index("sales_prepared_enterprise_forms_status_idx").on(t.status),
		index("sales_prepared_enterprise_forms_submitted_application_id_idx").on(
			t.submittedApplicationId
		),
	]
)

/**
 * Opaque customer-link metadata. Only `tokenHash` is stored; raw tokens are
 * generated and returned once by the application layer.
 */
export const salesPreparedEnterpriseLinks = createTable(
	"sales_prepared_enterprise_links",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		preparedFormId: t
			.text("prepared_form_id")
			.notNull()
			.references(() => salesPreparedEnterpriseForms.id, { onDelete: "cascade" }),
		tokenHash: t.text("token_hash").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		revokedAt: t.timestamp("revoked_at"),
		lastOpenedAt: t.timestamp("last_opened_at"),
		submittedAt: t.timestamp("submitted_at"),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("sales_prepared_enterprise_links_token_hash_uidx").on(t.tokenHash),
		index("sales_prepared_enterprise_links_prepared_form_id_idx").on(t.preparedFormId),
		index("sales_prepared_enterprise_links_expires_at_idx").on(t.expiresAt),
		/** Services revoke any prior link before replacement; this is the DB backstop. */
		uniqueIndex("sales_prepared_enterprise_links_one_pending_uidx")
			.on(t.preparedFormId)
			.where(sql`${t.revokedAt} is null and ${t.submittedAt} is null`),
	]
)

// ============================================================================
// PARTNER ORDERS (Order Form)
// ============================================================================

export const partnerOrders = createTable("partner_orders", t => ({
	id: t.serial("id").primaryKey(),
	fullLegalBusinessName: t.text("full_legal_business_name").notNull(),
	businessType: t
		.text("business_type")
		.notNull()
		.$type<"law_firm" | "enp_organization" | "corporation" | "other">(),
	businessTypeOther: t.text("business_type_other"),
	address: t.text("address").notNull(),
	authorizedRepresentative: t.text("authorized_representative").notNull(),
	email: t.text("email").notNull(),
	mobile: t.text("mobile").notNull(),
	effectiveDate: t.text("effective_date").notNull(),
	initialTerm: t
		.text("initial_term")
		.notNull()
		.$type<"12_months" | "24_months" | "month_to_month" | "other">(),
	initialTermOther: t.text("initial_term_other"),
	includeWhiteLabel: t.boolean("include_white_label").notNull().default(false),
	whiteLabelPreferredDomain: t.text("white_label_preferred_domain"),
	whiteLabelDomainManagement: t.text("white_label_domain_management").$type<"quanby" | "partner">(),
	whiteLabelServiceDescription: t.text("white_label_service_description"),
	includeApiIntegration: t.boolean("include_api_integration").notNull().default(false),
	apiSystemForIntegration: t.text("api_system_for_integration"),
	apiHostingType: t.text("api_hosting_type").$type<"on_premise" | "web_based">(),
	apiPreferredDomain: t.text("api_preferred_domain"),
	apiDomainManagement: t.text("api_domain_management").$type<"quanby" | "partner">(),
	apiServiceDescription: t.text("api_service_description"),
	status: t
		.text("status")
		.notNull()
		.default("new")
		.$type<"new" | "contacted" | "qualified" | "closed">(),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

// ============================================================================
// ENP ONBOARDING PARTNERS (attribution / volume credit)
// ============================================================================

export const onboardingPartners = createTable(
	"onboarding_partners",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		slug: t.text("slug").notNull(),
		displayName: t.text("display_name").notNull(),
		/** Opaque token for promo QR URLs (`/join/enp-partner/{token}`). */
		joinToken: t.text("join_token").notNull(),
		isActive: t.boolean("is_active").notNull().default(true),
		sortOrder: t.integer("sort_order").notNull().default(0),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("onboarding_partners_slug_unique").on(t.slug),
		uniqueIndex("onboarding_partners_join_token_unique").on(t.joinToken),
		index("onboarding_partners_is_active_sort_idx").on(t.isActive, t.sortOrder),
	]
)

// ============================================================================
// ENP PARTNER NETWORK APPLICATIONS
// ============================================================================

export const enpPartnerApplications = createTable("enp_partner_applications", t => ({
	id: t.serial("id").primaryKey(),
	fullName: t.text("full_name").notNull(),
	commissionName: t.text("commission_name").notNull(),
	dateOfBirth: t.text("date_of_birth").notNull(),
	mobileNumber: t.text("mobile_number").notNull(),
	email: t.text("email").notNull(),
	residentialAddress: t.text("residential_address").notNull(),
	rollNumber: t.text("roll_number").notNull(),
	ibpChapter: t.text("ibp_chapter").notNull(),
	ibpMembershipNo: t.text("ibp_membership_no").notNull(),
	ptrNo: t.text("ptr_no").notNull(),
	mcleComplianceNo: t.text("mcle_compliance_no").notNull(),
	lawOffice: t.text("law_office").notNull(),
	lawOfficeAddress: t.text("law_office_address").notNull(),
	yearsInPractice: t.text("years_in_practice").notNull(),
	commissionedNotary: t.text("commissioned_notary").notNull().$type<"yes" | "no">(),
	electronicNotaryStatus: t
		.text("electronic_notary_status")
		.notNull()
		.$type<"yes" | "no" | "pending">(),
	notarialCommissionNo: t.text("notarial_commission_no"),
	commissionDateIssued: t.text("commission_date_issued"),
	commissionValidUntil: t.text("commission_valid_until"),
	affiliatedWithEnf: t.text("affiliated_with_enf").notNull().$type<"yes" | "no">(),
	enfName: t.text("enf_name"),
	enfAccreditation: t.text("enf_accreditation"),
	/** Firm sub-organization selected on the lead form. */
	subOrgId: t.text("sub_org_id").references(() => subOrgs.id, { onDelete: "set null" }),
	/** @deprecated Use sub_org_id — legacy partner catalog attribution. */
	onboardingPartnerId: t
		.text("onboarding_partner_id")
		.references(() => onboardingPartners.id, { onDelete: "set null" }),
	hasElectronicSeal: t.text("has_electronic_seal").notNull().$type<"yes" | "no">(),
	serviceCoverageJson: t.jsonb("service_coverage_json").notNull().$type<string[]>(),
	availabilityJson: t.jsonb("availability_json").notNull().$type<string[]>(),
	interestsJson: t.jsonb("interests_json").notNull().$type<string[]>(),
	interestOther: t.text("interest_other"),
	clientCoverageJson: t.jsonb("client_coverage_json").notNull().$type<string[]>(),
	clientCoverageOther: t.text("client_coverage_other"),
	documentsJson: t.jsonb("documents_json").notNull().$type<string[]>(),
	documentsOther: t.text("documents_other"),
	applicantFullName: t.text("applicant_full_name").notNull(),
	signature: t.text("signature").notNull(),
	declarationDate: t.text("declaration_date").notNull(),
	acceptedDeclaration: t.boolean("accepted_declaration").notNull().default(true),
	status: t
		.text("status")
		.notNull()
		.default("new")
		.$type<"new" | "under_review" | "approved" | "rejected">(),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

// ============================================================================
// CHATBOT (site assistant: knowledge base, conversation logs, OCR intake)
// ============================================================================

export const chatbotKnowledgeItems = createTable("chatbot_knowledge_items", t => ({
	id: t.serial("id").primaryKey(),
	section: t
		.text("section")
		.notNull()
		.$type<
			| "how-it-works"
			| "features"
			| "verify"
			| "compliance"
			| "faqs"
			| "contact"
			| "enp-commission"
			| "partners"
			| "about"
		>(),
	kind: t.text("kind").notNull().$type<"chunk" | "quick_answer">(),
	heading: t.text("heading").notNull(),
	question: t.text("question"),
	answerText: t.text("answer_text").notNull(),
	source: t.text("source").notNull().default("manual").$type<"manual" | "ocr">(),
	/** Shown as a suggested-question chip in the chatbot widget's greeting. quick_answer items only. */
	isFeatured: t.boolean("is_featured").notNull().default(false),
	createdBy: t.text("created_by").references(() => users.id, { onDelete: "set null" }),
	updatedBy: t.text("updated_by").references(() => users.id, { onDelete: "set null" }),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

export const chatbotConversations = createTable("chatbot_conversations", t => ({
	id: t.serial("id").primaryKey(),
	sessionId: t.text("session_id").notNull().unique(),
	ip: t.text("ip").notNull(),
	startedAt: t.timestamp("started_at").notNull().defaultNow(),
	lastMessageAt: t.timestamp("last_message_at").notNull().defaultNow(),
}))

export const chatbotMessages = createTable(
	"chatbot_messages",
	t => ({
		id: t.serial("id").primaryKey(),
		conversationId: t
			.integer("conversation_id")
			.notNull()
			.references(() => chatbotConversations.id, { onDelete: "cascade" }),
		role: t.text("role").notNull().$type<"user" | "assistant">(),
		content: t.text("content").notNull(),
		section: t.text("section"),
		matchedVia: t.text("matched_via").$type<"quick_answer" | "llm" | "out_of_scope">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [index("chatbot_messages_conversation_id_idx").on(t.conversationId)]
)

export const chatbotOcrUploads = createTable("chatbot_ocr_uploads", t => ({
	id: t.serial("id").primaryKey(),
	/**
	 * Base64-encoded source image. Never written to disk/S3 — this is a low-volume admin tool.
	 * Cleared (set to null) once the upload is approved or discarded; only extracted text and
	 * the eventual knowledge item need to persist long-term.
	 */
	imageData: t.text("image_data"),
	mimeType: t.text("mime_type").notNull(),
	extractedText: t.text("extracted_text"),
	status: t
		.text("status")
		.notNull()
		.default("pending")
		.$type<"pending" | "approved" | "discarded">(),
	reviewedBy: t.text("reviewed_by").references(() => users.id, { onDelete: "set null" }),
	knowledgeItemId: t.integer("knowledge_item_id").references(() => chatbotKnowledgeItems.id, {
		onDelete: "set null",
	}),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
}))

/**
 * Document intake queue (DOCX / Markdown / plain text) — separate from chatbot_ocr_uploads
 * on purpose. No image, no OpenAI vision call: text is extracted directly from the file.
 */
export const chatbotDocumentUploads = createTable("chatbot_document_uploads", t => ({
	id: t.serial("id").primaryKey(),
	sourceType: t.text("source_type").notNull().$type<"docx" | "markdown" | "text">(),
	fileName: t.text("file_name"),
	extractedText: t.text("extracted_text"),
	status: t
		.text("status")
		.notNull()
		.default("pending")
		.$type<"pending" | "approved" | "discarded">(),
	reviewedBy: t.text("reviewed_by").references(() => users.id, { onDelete: "set null" }),
	knowledgeItemId: t.integer("knowledge_item_id").references(() => chatbotKnowledgeItems.id, {
		onDelete: "set null",
	}),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
}))

// ============================================================================
// PHASE 0 — Foundations (D1)
// ============================================================================

/**
 * Why a client/ENP pair was allowed when a job was created (T-014):
 * `same_firm`, `enterprise_pool` (ENP's firm sits under the client's firm), `independent`
 * (neither in a firm), or `intake` (enterprise intake engagement).
 */
export type JobPairingBasis = "same_firm" | "enterprise_pool" | "independent" | "intake"

/** Max enterprise tree depth in levels (root = 1). Mirrors the `sub_orgs_prevent_cycle` trigger. */
export const ENTERPRISE_MAX_DEPTH = 3

export const subOrgs = createTable(
	"sub_orgs",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		ownerId: t
			.text("owner_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		name: t.text("name").notNull(),
		kind: t.text("kind").notNull().$type<"personal" | "firm">(),
		primaryColor: t.text("primary_color"),
		accentColor: t.text("accent_color"),
		logoFileObjectId: t
			.text("logo_file_object_id")
			.references((): AnyPgColumn => fileObjects.id, { onDelete: "set null" }),
		/** Firm-client dashboard welcome title (falls back to “Welcome back…” when null). */
		dashboardHeadline: t.text("dashboard_headline"),
		/** Firm-client dashboard supporting line under the headline. */
		dashboardTagline: t.text("dashboard_tagline"),
		/** Reusable client-join QR token (plaintext so ENPs can display the URL). */
		clientJoinToken: t.text("client_join_token"),
		/**
		 * Billeroo firm merchant code (exactly 3 alphanumeric chars) for firm-workspace Qredit buys.
		 * Shared by ENPs buying while active in this firm.
		 */
		billerooCompanyCode: t.text("billeroo_company_code"),
		/** Last successful Billeroo company upsert for this firm. */
		billerooCompanySyncedAt: t.timestamp("billeroo_company_synced_at"),
		/** Parent enterprise. Null is a root enterprise. Personal workspaces stay unparented. */
		parentId: t
			.text("parent_id")
			.references((): AnyPgColumn => subOrgs.id, { onDelete: "restrict" }),
		/** Materialized path `/rootId/childId`. A DB trigger fills this when an insert omits it. */
		path: t.text("path"),
		status: t
			.text("status")
			.notNull()
			.default("active")
			.$type<"active" | "suspended" | "archived">(),
		address: t.text("address"),
		/** Department, client, partner, or company. Null on firms created before tagging. */
		enterpriseTag: t
			.text("enterprise_tag")
			.$type<"department" | "client" | "partner" | "company">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		index("sub_orgs_owner_id_idx").on(t.ownerId),
		index("sub_orgs_kind_idx").on(t.kind),
		index("sub_orgs_parent_id_idx").on(t.parentId),
		index("sub_orgs_path_idx").on(t.path),
		index("sub_orgs_status_idx").on(t.status),
		index("sub_orgs_enterprise_tag_idx").on(t.enterpriseTag),
		uniqueIndex("sub_orgs_client_join_token_unique").on(t.clientJoinToken),
		uniqueIndex("sub_orgs_billeroo_company_code_uidx")
			.on(t.billerooCompanyCode)
			.where(sql`${t.billerooCompanyCode} is not null`),
	]
)

/**
 * Per-workspace WebSocket presence. Online = now - lastSeenAt ≤ 3 minutes
 * for that (userId, workspaceSubOrgId) only.
 */
export const userWorkspacePresence = createTable(
	"user_workspace_presence",
	t => ({
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		lastSeenAt: t.timestamp("last_seen_at").notNull(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.userId, t.workspaceSubOrgId] }),
		index("user_workspace_presence_last_seen_at_idx").on(t.lastSeenAt),
		index("user_workspace_presence_workspace_sub_org_id_idx").on(t.workspaceSubOrgId),
	]
)

/** Cached DocOnChain API credentials returned when a DC sub-org is created (admin tooling). */
export const doconchainSubOrgCredentials = createTable(
	"doconchain_sub_org_credentials",
	t => ({
		subOrganizationUuid: t.text("sub_organization_uuid").primaryKey(),
		doconchainOrganizationId: t.text("doconchain_organization_id"),
		name: t.text("name").notNull(),
		clientKey: t.text("client_key").notNull(),
		clientSecretEncrypted: t.text("client_secret_encrypted").notNull(),
		clientSecretLast4: t.text("client_secret_last4"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("doconchain_sub_org_credentials_name_idx").on(t.name)]
)

/**
 * Persisted DocOnChain `POST /api/v2/generate/token` bearers.
 * Reminting for the same api_client+email revokes the prior token (kills open plot/sign tabs).
 * Tokens are valid ~6 months on DocOnChain — reuse across process restarts / workers.
 */
export const doconchainApiTokens = createTable(
	"doconchain_api_tokens",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		email: t.text("email").notNull(),
		clientKeyFingerprint: t.text("client_key_fingerprint").notNull(),
		tokenEncrypted: t.text("token_encrypted").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("doconchain_api_tokens_email_client_fp_uidx").on(t.email, t.clientKeyFingerprint),
		index("doconchain_api_tokens_expires_at_idx").on(t.expiresAt),
	]
)

/**
 * Reusable invite token per DocOnChain sub-org (one row; QR/link can be used by many ENPs).
 * Public path: `/join/dc/{token}`
 */
export const doconchainSubOrgInvites = createTable(
	"doconchain_sub_org_invites",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrganizationUuid: t.text("sub_organization_uuid").notNull().unique(),
		doconchainOrganizationId: t.text("doconchain_organization_id").notNull(),
		qlegalSubOrgId: t
			.text("qlegal_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "restrict" }),
		name: t.text("name").notNull(),
		token: t.text("token").notNull().unique(),
		createdByUserId: t
			.text("created_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		revokedAt: t.timestamp("revoked_at"),
	}),
	t => [
		index("doconchain_sub_org_invites_token_idx").on(t.token),
		index("doconchain_sub_org_invites_uuid_idx").on(t.subOrganizationUuid),
		index("doconchain_sub_org_invites_qlegal_sub_org_idx").on(t.qlegalSubOrgId),
	]
)

/** Pending Quanby sub-org assignment after a public DocOnChain invite form submit. */
export const doconchainSubOrgInviteClaims = createTable(
	"doconchain_sub_org_invite_claims",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		inviteId: t
			.text("invite_id")
			.notNull()
			.references(() => doconchainSubOrgInvites.id, { onDelete: "cascade" }),
		email: t.text("email").notNull(),
		firstName: t.text("first_name").notNull(),
		lastName: t.text("last_name").notNull(),
		userId: t.text("user_id").references(() => users.id, { onDelete: "set null" }),
		doconchainJoinedAt: t.timestamp("doconchain_joined_at").notNull(),
		claimedAt: t.timestamp("claimed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("doconchain_sub_org_invite_claims_invite_idx").on(t.inviteId),
		index("doconchain_sub_org_invite_claims_email_idx").on(t.email),
		index("doconchain_sub_org_invite_claims_user_idx").on(t.userId),
		uniqueIndex("doconchain_sub_org_invite_claims_invite_email_unique").on(t.inviteId, t.email),
	]
)

/** Invite / placeholder for a firm admin email until they sign up (or accept the join link). */
export const subOrgAdminInvites = createTable(
	"sub_org_admin_invites",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/** Set when the admin signs up or accepts the invite; null while email is only a placeholder. */
		userId: t.text("user_id").references(() => users.id, { onDelete: "set null" }),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		email: t.text("email").notNull(),
		/** Display name captured at firm creation (before an account exists). */
		adminName: t.text("admin_name"),
		tokenHash: t.text("token_hash").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		acceptedAt: t.timestamp("accepted_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("sub_org_admin_invites_user_id_unique")
			.on(t.userId)
			.where(sql`${t.userId} is not null`),
		index("sub_org_admin_invites_sub_org_id_idx").on(t.subOrgId),
		index("sub_org_admin_invites_email_idx").on(t.email),
		uniqueIndex("sub_org_admin_invites_token_hash_unique").on(t.tokenHash),
		uniqueIndex("sub_org_admin_invites_pending_email_uidx")
			.on(t.email)
			.where(sql`${t.acceptedAt} is null`),
	]
)

/** Reusable in-house ENP join link for an enterprise. Public path: `/join/enterprise/{token}`. */
export const enterpriseEnpInvites = createTable(
	"enterprise_enp_invites",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		token: t.text("token").notNull().unique(),
		createdByUserId: t
			.text("created_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		revokedAt: t.timestamp("revoked_at"),
	}),
	t => [
		index("enterprise_enp_invites_sub_org_id_idx").on(t.subOrgId),
		uniqueIndex("enterprise_enp_invites_active_sub_org_uidx")
			.on(t.subOrgId)
			.where(sql`${t.revokedAt} is null`),
	]
)

export const secretarySubOrgMemberships = createTable(
	"secretary_sub_org_memberships",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		secretaryUserId: t
			.text("secretary_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		/**
		 * `enp` = ENP Secretary (signing prep for the sub-org's ENPs).
		 * `enterprise` = Enterprise Secretary (view-only appointments and reviews).
		 */
		kind: t.text("kind").$type<"enp" | "enterprise">().notNull().default("enp"),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("secretary_sub_org_memberships_secretary_sub_org_unique").on(
			t.secretaryUserId,
			t.subOrgId
		),
		index("secretary_sub_org_memberships_secretary_idx").on(t.secretaryUserId),
		index("secretary_sub_org_memberships_sub_org_idx").on(t.subOrgId),
	]
)

/**
 * Sub-org admin reserves a secretary email; the account is created when that email signs up
 * (email/password or Google) and is then claimed into `secretary_sub_org_memberships`.
 */
export const secretaryInvites = createTable(
	"secretary_invites",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/** Set when the invite is claimed; null while the email is only a placeholder. */
		userId: t.text("user_id").references(() => users.id, { onDelete: "set null" }),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		email: t.text("email").notNull(),
		name: t.text("name").notNull(),
		kind: t.text("kind").$type<"enp" | "enterprise">().notNull().default("enp"),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		expiresAt: t.timestamp("expires_at").notNull(),
		acceptedAt: t.timestamp("accepted_at"),
		revokedAt: t.timestamp("revoked_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("secretary_invites_sub_org_id_idx").on(t.subOrgId),
		index("secretary_invites_email_idx").on(t.email),
		uniqueIndex("secretary_invites_pending_email_uidx")
			.on(t.email)
			.where(sql`${t.acceptedAt} is null and ${t.revokedAt} is null`),
	]
)

export const firmClientInvites = createTable(
	"firm_client_invites",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		email: t.text("email").notNull(),
		tokenHash: t.text("token_hash").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		acceptedAt: t.timestamp("accepted_at"),
		userId: t.text("user_id").references(() => users.id, { onDelete: "set null" }),
		invitedByEnpUserId: t
			.text("invited_by_enp_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** Platform or enterprise admin who sent the invite (T-014). */
		invitedByUserId: t
			.text("invited_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** Set when an admin revokes a pending invite; a revoked invite can't be accepted or claimed. */
		revokedAt: t.timestamp("revoked_at"),
		/**
		 * T-014 MED1: 'admin' (admin-sent, may be auto-claimed once the email is proven) or 'qr'
		 * (anonymous QR submit, claimed only through the emailed link). NULL = legacy, link-only.
		 */
		source: t.text("source").$type<"admin" | "qr">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("firm_client_invites_sub_org_id_idx").on(t.subOrgId),
		index("firm_client_invites_email_idx").on(t.email),
		index("firm_client_invites_invited_by_enp_user_id_idx").on(t.invitedByEnpUserId),
		uniqueIndex("firm_client_invites_token_hash_unique").on(t.tokenHash),
		uniqueIndex("firm_client_invites_pending_sub_org_email_uidx")
			.on(t.subOrgId, sql`lower(${t.email})`)
			.where(sql`${t.acceptedAt} is null and ${t.revokedAt} is null`),
	]
)

/**
 * Enterprise-admin request to place a root enterprise (the child) under a parent (T-014).
 * It becomes a link only when the child's owner accepts while signed in.
 */
export const enterpriseLinkInvites = createTable(
	"enterprise_link_invites",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		parentSubOrgId: t
			.text("parent_sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		/** Null until accepted when the invite was sent by email only. */
		childSubOrgId: t.text("child_sub_org_id").references(() => subOrgs.id, { onDelete: "cascade" }),
		inviteeEmail: t.text("invitee_email").notNull(),
		tokenHash: t.text("token_hash").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<"pending" | "accepted" | "declined" | "cancelled" | "expired">(),
		expiresAt: t.timestamp("expires_at").notNull(),
		requestedByUserId: t
			.text("requested_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		decidedByUserId: t
			.text("decided_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		decidedAt: t.timestamp("decided_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("enterprise_link_invites_token_hash_unique").on(t.tokenHash),
		index("enterprise_link_invites_parent_sub_org_id_idx").on(t.parentSubOrgId),
		index("enterprise_link_invites_child_sub_org_id_idx").on(t.childSubOrgId),
		uniqueIndex("enterprise_link_invites_pending_parent_email_uidx")
			.on(t.parentSubOrgId, sql`lower(${t.inviteeEmail})`)
			.where(sql`${t.status} = 'pending'`),
	]
)

/**
 * T-014 F3: one-time consent for an ENP in another enterprise to move to `subOrgId`.
 * Public path `/join/enterprise/{token}` (same page as the standing link); only the bound ENP
 * can claim it, once, before `expiresAt`. A newer transfer for the same ENP revokes it.
 */
export const enterpriseEnpTransferConsents = createTable(
	"enterprise_enp_transfer_consents",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		inviteeEmail: t.text("invitee_email").notNull(),
		fromSubOrgId: t.text("from_sub_org_id").references(() => subOrgs.id, { onDelete: "set null" }),
		tokenHash: t.text("token_hash").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<"pending" | "accepted" | "revoked" | "expired">(),
		expiresAt: t.timestamp("expires_at").notNull(),
		requestedByUserId: t
			.text("requested_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		decidedAt: t.timestamp("decided_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("enterprise_enp_transfer_consents_token_hash_unique").on(t.tokenHash),
		index("enterprise_enp_transfer_consents_sub_org_id_idx").on(t.subOrgId),
		uniqueIndex("enterprise_enp_transfer_consents_pending_enp_target_uidx")
			.on(t.enpUserId, t.subOrgId)
			.where(sql`${t.status} = 'pending'`),
	]
)

export const enterpriseIntakeWorkflows = createTable(
	"enterprise_intake_workflows",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		legalTemplateFormId: t.text("legal_template_form_id"),
		defaultEnpUserId: t
			.text("default_enp_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		enpAssignmentStrategy: t
			.text("enp_assignment_strategy")
			.notNull()
			.default("designated")
			.$type<"designated" | "round_robin" | "open_pool">(),
		fieldsJson: t.jsonb("fields_json").notNull(),
		documentTitle: t.text("document_title").notNull(),
		notarizationType: t.text("notarization_type").notNull().default("acknowledgment"),
		enpDocumentTypeIdsJson: t.jsonb("enp_document_type_ids_json").notNull().default([]),
		downstreamKind: t
			.text("downstream_kind")
			.notNull()
			.default("document_review")
			.$type<"document_review" | "appointment">(),
		/**
		 * Admit non-ENP signers one-at-a-time into the LiveKit room (`queued_1to1`),
		 * or keep them in one shared room. Queued mode is for remote and hybrid video sessions.
		 */
		signerAdmissionMode: t
			.text("signer_admission_mode")
			.notNull()
			.default("shared_room")
			.$type<"shared_room" | "queued_1to1">(),
		isActive: t.boolean("is_active").notNull().default(true),
		lastRoundRobinEnpUserId: t.text("last_round_robin_enp_user_id"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [uniqueIndex("enterprise_intake_workflows_sub_org_id_unique").on(t.subOrgId)]
)

export const enterpriseIntakeTokens = createTable(
	"enterprise_intake_tokens",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		workflowId: t
			.text("workflow_id")
			.notNull()
			.references(() => enterpriseIntakeWorkflows.id, { onDelete: "cascade" }),
		token: t.text("token").notNull(),
		employeeLabel: t.text("employee_label").notNull(),
		overrideEnpUserId: t
			.text("override_enp_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		revokedAt: t.timestamp("revoked_at"),
		lastUsedAt: t.timestamp("last_used_at"),
		useCount: t.integer("use_count").notNull().default(0),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("enterprise_intake_tokens_token_unique").on(t.token),
		index("enterprise_intake_tokens_sub_org_id_idx").on(t.subOrgId),
		index("enterprise_intake_tokens_workflow_id_idx").on(t.workflowId),
	]
)

export const enterpriseIntakeSubmissions = createTable(
	"enterprise_intake_submissions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		tokenId: t
			.text("token_id")
			.notNull()
			.references(() => enterpriseIntakeTokens.id, { onDelete: "restrict" }),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "restrict" }),
		workflowId: t
			.text("workflow_id")
			.notNull()
			.references(() => enterpriseIntakeWorkflows.id, { onDelete: "restrict" }),
		clientUserId: t
			.text("client_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		employeeLabel: t.text("employee_label").notNull(),
		formValuesJson: t.jsonb("form_values_json").notNull(),
		renderedFileObjectId: t.text("rendered_file_object_id"),
		assignedEnpUserId: t
			.text("assigned_enp_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		documentReviewRequestId: t.text("document_review_request_id"),
		appointmentId: t.text("appointment_id"),
		status: t
			.text("status")
			.notNull()
			.default("submitted")
			.$type<"submitted" | "document_ready" | "assigned" | "completed" | "failed">(),
		errorMessage: t.text("error_message"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enterprise_intake_submissions_sub_org_id_idx").on(t.subOrgId),
		index("enterprise_intake_submissions_client_user_id_idx").on(t.clientUserId),
		uniqueIndex("enterprise_intake_submissions_client_token_unique").on(t.clientUserId, t.tokenId),
	]
)

export const fileObjects = createTable(
	"file_objects",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "restrict" }),
		ownerUserId: t
			.text("owner_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		bucket: t
			.text("bucket")
			.notNull()
			.$type<"qlegal-kyc" | "qlegal-documents" | "qlegal-sessions">(),
		s3Key: t.text("s3_key").notNull().unique(),
		mime: t.text("mime").notNull(),
		sizeBytes: t.bigint("size_bytes", { mode: "number" }).notNull(),
		sha256: t.text("sha256").notNull(),
		purpose: t
			.text("purpose")
			.notNull()
			.$type<
				| "kyc_id"
				| "kyc_liveness"
				| "kyc_national_id"
				| "qs_original"
				| "qs_signed"
				| "ai_analysis"
				| "session_recording"
				| "generated_certificate"
				| "registry_pdf"
				| "appointment_attachment"
				| "commission_application"
				| "commission_opposition"
				| "compliance_export"
				| "dm_attachment"
				| "legal_template_upload"
				| "org_logo"
				| "void_request_attachment"
				| "enp_commission_certificate"
				| "profile_photo"
				| "quote_payment_proof"
				| "qredit_purchase_proof"
				| "recording_extension_proof"
				| "postpaid_waive_refund_proof"
				| "lawyer_ibp_card"
				| "lawyer_mcle_certificate"
				| "lawyer_ptr_receipt"
			>(),
		virusScanStatus: t
			.text("virus_scan_status")
			.notNull()
			.default("pending")
			.$type<"pending" | "clean" | "infected" | "error" | "skipped">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		index("file_objects_sub_org_id_idx").on(t.subOrgId),
		index("file_objects_owner_user_id_idx").on(t.ownerUserId),
	]
)

/** One prior digital signature found in an uploaded PDF (see `presignedPdfEvidence`). */
export type PresignedPdfSignatureRecord = {
	type: "Sig" | "DocTimeStamp"
	subFilter: string | null
	signerName: string | null
	issuer: string | null
	issuerOrganization: string | null
	/** ISO 8601 (UTC), from the CMS signingTime or the signature's `/M`. */
	signingTime: string | null
	reason: string | null
	provider: string | null
	certification: boolean
	docMdpPermission: 1 | 2 | 3 | null
	coversWholeFile: boolean
}

/**
 * Evidence for a PDF that was already digitally signed elsewhere (Dropbox Sign, DocuSign, Adobe
 * Acrobat Sign, …) when it was uploaded for notarization. The untouched original bytes are kept
 * beside the upload (`original_s3_key`, same bucket) with their SHA-256, and the signatures the
 * file carried are recorded as read from it (not validated). Certified (DocMDP) files are noted.
 */
export const presignedPdfEvidence = createTable(
	"presigned_pdf_evidence",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		fileObjectId: t
			.text("file_object_id")
			.notNull()
			.unique()
			.references(() => fileObjects.id, { onDelete: "cascade" }),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "restrict" }),
		originalS3Key: t.text("original_s3_key").notNull(),
		originalSha256: t.text("original_sha256").notNull(),
		originalSizeBytes: t.bigint("original_size_bytes", { mode: "number" }).notNull(),
		signatureCount: t.integer("signature_count").notNull(),
		certified: t.boolean("certified").notNull().default(false),
		docMdpPermission: t.integer("docmdp_permission"),
		provider: t.text("provider"),
		signatures: t
			.jsonb("signatures")
			.$type<PresignedPdfSignatureRecord[]>()
			.notNull()
			.default(sql`'[]'::jsonb`),
		/** Set by the application (JS Date) when the upload was inspected. */
		detectedAt: t.timestamp("detected_at").notNull(),
	}),
	t => [
		index("presigned_pdf_evidence_sub_org_id_idx").on(t.subOrgId),
		check(
			"presigned_pdf_evidence_docmdp_permission_chk",
			sql`${t.docMdpPermission} IS NULL OR ${t.docMdpPermission} BETWEEN 1 AND 3`
		),
	]
)

/**
 * Durable, at-least-once queue for ClamAV scans.  Keeping this in Postgres means
 * uploads remain scan-able across worker deploys and Redis outages.
 */
export const fileScanJobs = createTable(
	"file_scan_jobs",
	t => ({
		id: t.serial("id").primaryKey(),
		fileObjectId: t
			.text("file_object_id")
			.notNull()
			.unique()
			.references(() => fileObjects.id, { onDelete: "cascade" }),
		status: t
			.text("status")
			.notNull()
			.default("queued")
			.$type<"queued" | "processing" | "retry" | "complete" | "failed">(),
		attempts: t.integer("attempts").notNull().default(0),
		availableAt: t.timestamp("available_at").notNull().defaultNow(),
		lockedAt: t.timestamp("locked_at"),
		lastError: t.text("last_error"),
		completedAt: t.timestamp("completed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("file_scan_jobs_claim_idx").on(t.status, t.availableAt)]
)

/** Per-user Google Calendar authorization and selected destination calendar. */
export const googleCalendarConnections = createTable(
	"google_calendar_connections",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.unique()
			.references(() => users.id, { onDelete: "cascade" }),
		googleAccountId: t.text("google_account_id"),
		googleEmail: t.text("google_email"),
		refreshTokenEncrypted: t.text("refresh_token_encrypted").notNull(),
		scopes: t
			.jsonb("scopes")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		selectedCalendarId: t.text("selected_calendar_id"),
		selectedCalendarName: t.text("selected_calendar_name"),
		selectedCalendarTimeZone: t.text("selected_calendar_time_zone"),
		status: t
			.text("status")
			.notNull()
			.default("connected")
			.$type<"connected" | "reauthorize_required" | "disconnected">(),
		lastValidatedAt: t.timestamp("last_validated_at"),
		lastError: t.text("last_error"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("google_calendar_connections_status_idx").on(t.status)]
)

/** One-time, hashed OAuth state records. The raw state is never persisted. */
export const googleCalendarOAuthStates = createTable(
	"google_calendar_oauth_states",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		stateHash: t.text("state_hash").notNull().unique(),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		returnPath: t.text("return_path").notNull().default("/settings"),
		expiresAt: t.timestamp("expires_at").notNull(),
		consumedAt: t.timestamp("consumed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [index("google_calendar_oauth_states_expiry_idx").on(t.expiresAt)]
)

/** Idempotent link between a QLegal appointment and its Google event. */
export const googleCalendarEventLinks = createTable(
	"google_calendar_event_links",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.unique()
			.references(() => appointments.id, { onDelete: "cascade" }),
		connectionId: t
			.text("connection_id")
			.notNull()
			.references(() => googleCalendarConnections.id, { onDelete: "cascade" }),
		calendarId: t.text("calendar_id").notNull(),
		eventId: t.text("event_id").notNull(),
		eventEtag: t.text("event_etag"),
		status: t.text("status").notNull().default("active").$type<"active" | "deleted" | "failed">(),
		lastSyncedAt: t.timestamp("last_synced_at"),
		lastError: t.text("last_error"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("google_calendar_event_links_connection_idx").on(t.connectionId),
		index("google_calendar_event_links_event_idx").on(t.calendarId, t.eventId),
	]
)

/** Durable at-least-once outbound Calendar queue. */
export const googleCalendarJobs = createTable(
	"google_calendar_jobs",
	t => ({
		id: t.serial("id").primaryKey(),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		operation: t.text("operation").notNull().$type<"upsert" | "delete">(),
		idempotencyKey: t.text("idempotency_key").notNull().unique(),
		status: t
			.text("status")
			.notNull()
			.default("queued")
			.$type<"queued" | "processing" | "retry" | "complete" | "failed">(),
		attempts: t.integer("attempts").notNull().default(0),
		availableAt: t.timestamp("available_at").notNull().defaultNow(),
		lockedAt: t.timestamp("locked_at"),
		lastError: t.text("last_error"),
		completedAt: t.timestamp("completed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("google_calendar_jobs_claim_idx").on(t.status, t.availableAt)]
)

export const hypervergeTransactions = createTable(
	"hyperverge_transactions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		hvTransactionId: t.text("hv_transaction_id").unique(),
		status: t.text("status").notNull().$type<"started" | "success" | "fail" | "needs_review">(),
		sdkCallbackAt: t.timestamp("sdk_callback_at"),
		webhookReceivedAt: t.timestamp("webhook_received_at"),
		rawResponseJson: t.jsonb("raw_response_json"),
		selfieFileId: t
			.text("selfie_file_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		idImageFileId: t
			.text("id_image_file_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		idImageBackFileId: t
			.text("id_image_back_file_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		ocrJson: t.jsonb("ocr_json"),
		kycArtifactsSyncedAt: t.timestamp("kyc_artifacts_synced_at"),
		/** Final HyperVerge Results payloads, keyed by lookup slot (`default`, `modules`). */
		hvResultsJson: t.jsonb("hv_results_json"),
		hvResultsFetchedAt: t.timestamp("hv_results_fetched_at"),
		/**
		 * `admin_manual`: a super admin recorded a government ID HyperVerge does not support. Such a
		 * row has no `hv_transaction_id` and is never read from or synced with HyperVerge.
		 */
		source: t
			.text("source")
			.notNull()
			.default("hyperverge")
			.$type<"hyperverge" | "admin_manual">(),
		/** Super admin who recorded a manual ID (`source = admin_manual`). */
		verifiedByUserId: t
			.text("verified_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		verifiedAt: t.timestamp("verified_at"),
		adminNotes: t.text("admin_notes"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [index("hyperverge_transactions_user_id_idx").on(t.userId)]
)

export const clientProfiles = createTable(
	"client_profiles",
	t => ({
		userId: t
			.text("user_id")
			.primaryKey()
			.references(() => users.id, { onDelete: "restrict" }),
		subOrgId: t.text("sub_org_id").references(() => subOrgs.id, { onDelete: "set null" }),
		firmSubOrgId: t.text("firm_sub_org_id").references(() => subOrgs.id, { onDelete: "set null" }),
		invitedByEnpUserId: t
			.text("invited_by_enp_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		firstName: t.text("first_name").notNull(),
		middleName: t.text("middle_name").notNull().default(""),
		lastName: t.text("last_name").notNull(),
		phoneE164: t.text("phone_e164"),
		/** Principal home / mailing address (SC ENF(P) `principalAddress` shape). */
		homeStreet: t.text("home_street"),
		barangay: t.text("barangay"),
		cityProvince: t.text("city_province"),
		organization: t.text("organization"),
		position: t.text("position"),
		identityStatus: t
			.text("identity_status")
			.notNull()
			.default("unverified")
			.$type<"unverified" | "pending" | "verified" | "failed">(),
		identityVerifiedAt: t.timestamp("identity_verified_at"),
		identityLastExpiredAt: t.timestamp("identity_last_expired_at"),
		/** Expiration date of the government-issued ID on file (`YYYY-MM-DD` in profile). */
		governmentIdValidUntil: t.timestamp("government_id_valid_until"),
		/** Human-readable ID type from HyperVerge OCR (e.g. Philippine National ID). */
		governmentIdType: t.text("government_id_type"),
		/** How expiry applies: dated (has valid_until), none (ID has no expiry), unknown (OCR miss). */
		governmentIdExpiryKind: t
			.text("government_id_expiry_kind")
			.notNull()
			.default("unknown")
			.$type<"dated" | "none" | "unknown">(),
		governmentIdExpiryNoticeDismissals: t
			.text("government_id_expiry_notice_dismissals")
			.array()
			.notNull()
			.default(sql`ARRAY[]::text[]`),
		governmentIdExpiryNoticeSnoozeUntil: t.timestamp("government_id_expiry_notice_snooze_until"),
		latestHypervergeTxnId: t
			.text("latest_hyperverge_txn_id")
			.references(() => hypervergeTransactions.id, { onDelete: "set null" }),
		kycSkippedAt: t.timestamp("kyc_skipped_at"),
		/** Set when HyperVerge dedupe enrolled this face; face auth replaces the time-based KYC window. */
		hypervergeDedupeEnrolledAt: t.timestamp("hyperverge_dedupe_enrolled_at"),
		/** Enrolled HyperVerge UID (onboarding transactionId) used as the face-auth reference. */
		hypervergeDedupeUid: t.text("hyperverge_dedupe_uid"),
		/** Why identity is held for admin review (e.g. face already enrolled on another account). */
		identityReviewReason: t.text("identity_review_reason").$type<"dedupe_match">(),
		/** HyperVerge UID of the conflicting enrolled record. */
		identityReviewMatchedUid: t.text("identity_review_matched_uid"),
		/** Why identity was reset for re-verification outside the normal validity window. */
		identityReverifyReason: t.text("identity_reverify_reason").$type<"flow_upgrade">(),
		retakeCount: t.integer("retake_count").notNull().default(0),
		/** Lifetime count of client-initiated appointment cancellations (fee after first). */
		appointmentCancellationCount: t.integer("appointment_cancellation_count").notNull().default(0),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("client_profiles_firm_sub_org_id_idx").on(t.firmSubOrgId),
		index("client_profiles_invited_by_enp_user_id_idx").on(t.invitedByEnpUserId),
	]
)

/**
 * Personal ENP client directory: clients who joined via the independent ENP invite QR/link.
 * Distinct from firm membership (`client_profiles.firm_sub_org_id`) so one client can belong
 * to multiple independent ENP directories.
 */
export const enpClientDirectory = createTable(
	"enp_client_directory",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		clientUserId: t
			.text("client_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		joinedAt: t.timestamp("joined_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("enp_client_directory_enp_client_uidx").on(t.enpUserId, t.clientUserId),
		index("enp_client_directory_enp_user_id_idx").on(t.enpUserId),
		index("enp_client_directory_client_user_id_idx").on(t.clientUserId),
	]
)

/**
 * Directed client upload (QR / directory pick) that failed before a review was created.
 * Lets the ENP follow up when a schedule conflict or similar block loses the lead.
 */
export const enpFailedUploadAttempts = createTable(
	"enp_failed_upload_attempts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		clientUserId: t.text("client_user_id").references(() => users.id, { onDelete: "set null" }),
		clientName: t.text("client_name"),
		clientEmail: t.text("client_email"),
		title: t.text("title"),
		proposedSlots: t
			.jsonb("proposed_slots")
			.$type<string[]>()
			.notNull()
			.default(sql`'[]'::jsonb`),
		failureCode: t.text("failure_code").notNull(),
		failureMessage: t.text("failure_message").notNull(),
		viaQrInvite: t.boolean("via_qr_invite").notNull().default(false),
		sessionMode: t.text("session_mode"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("enp_failed_upload_attempts_enp_user_id_idx").on(t.enpUserId),
		index("enp_failed_upload_attempts_created_at_idx").on(t.createdAt),
	]
)

export const enpProfiles = createTable(
	"enp_profiles",
	t => ({
		userId: t
			.text("user_id")
			.primaryKey()
			.references(() => users.id, { onDelete: "restrict" }),
		/** Personal practice org (kind=personal after workspace migration). */
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "restrict" }),
		/** Firm membership when ENP joined a firm; null for independent ENPs. */
		firmSubOrgId: t.text("firm_sub_org_id").references(() => subOrgs.id, { onDelete: "set null" }),
		prefix: t.text("prefix"),
		firstName: t.text("first_name").notNull(),
		middleName: t.text("middle_name").notNull().default(""),
		lastName: t.text("last_name").notNull(),
		suffix: t.text("suffix"),
		/** Name printed on the electronic notarial seal. Null uses first name and surname. */
		sealDisplayName: t.text("seal_display_name"),
		phoneE164: t.text("phone_e164"),
		rollNo: t.text("roll_no"),
		/** Date admitted to the Roll of Attorneys (DocOnChain `roll_no_date`). */
		rollDate: t.timestamp("roll_date"),
		npnCommissionNo: t.text("npn_commission_no"),
		commissionValidUntil: t.timestamp("commission_valid_until"),
		/** PNG data URL drawn once by the ENP; printed in the notarial register "ENP Digital Signature" box. */
		ledgerSignatureImageData: t.text("ledger_signature_image_data"),
		ledgerSignatureUpdatedAt: t.timestamp("ledger_signature_updated_at"),
		/** Dismissed commission expiry warnings keyed as `YYYY-MM-DD:tier`, e.g. `2027-03-13:30`. */
		commissionExpiryNoticeDismissals: t
			.text("commission_expiry_notice_dismissals")
			.array()
			.notNull()
			.default(sql`ARRAY[]::text[]`),
		/** Hide proactive expiry pop-ups until this time (`Remind me later`). */
		commissionExpiryNoticeSnoozeUntil: t.timestamp("commission_expiry_notice_snooze_until"),
		/** Last Supreme Court `/cs` commission status (active, inactive, cancelled, revoked, disqualified). */
		scCommissionStatus: t.text("sc_commission_status"),
		/** When `sc_commission_status` was last fetched from SC or set by admin. */
		scCommissionStatusSyncedAt: t.timestamp("sc_commission_status_synced_at"),
		/** When true, skip automatic SC refresh so admin override is preserved. */
		scCommissionStatusAdminOverride: t
			.boolean("sc_commission_status_admin_override")
			.notNull()
			.default(false),
		ptrNo: t.text("ptr_no"),
		ptrLocation: t.text("ptr_location"),
		ptrDate: t.timestamp("ptr_date"),
		ibpNo: t.text("ibp_no"),
		/** Display string for DocOnChain seal, e.g. `Dec 18, 2024 (for 2025)` */
		ibpDate: t.text("ibp_date"),
		/** IBP chapter the ENP belongs to (e.g. `Albay Chapter`); printed with the IBP line on the certificate. */
		ibpChapter: t.text("ibp_chapter"),
		/**
		 * `newly_admitted` → certificate prints `Newly Admitted | <date of admission>` (stored in `mcle_date`);
		 * `practicing` → `<MCLE compliance no.> | <date of MCLE compliance>`.
		 */
		mcleStatus: t.text("mcle_status").$type<"newly_admitted" | "practicing">(),
		mcleNo: t.text("mcle_no"),
		mclePeriod: t.text("mcle_period"),
		mcleDate: t.timestamp("mcle_date"),
		/**
		 * The services this ENP / lawyer offers: `notarization`, `consultation`, or both.
		 *
		 * The platform used to infer it — a commission meant notarization, enterprise tier
		 * meant consultations — so a notary who did not want consultations could not say so.
		 */
		servicesProvided: t
			.jsonb("services_provided")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		/** ULAS compliance number printed on the notarial certificate; `N/A` when not yet compliant. */
		ulasCompliance: t.text("ulas_compliance"),
		/**
		 * The rest of the ULAS membership compliance record, as the MCLE one already has.
		 *
		 * The note carries what a number cannot — an exemption, a period it is valid for —
		 * and the date is when compliance was certified. Neither is printed on the seal; they
		 * are what an ENA checks a commission against.
		 */
		ulasNote: t.text("ulas_note"),
		ulasDate: t.timestamp("ulas_date"),
		notaryAddress: t.text("notary_address"),
		homeStreet: t.text("home_street"),
		barangay: t.text("barangay"),
		cityProvince: t.text("city_province"),
		identityStatus: t
			.text("identity_status")
			.notNull()
			.default("pending")
			.$type<"unverified" | "pending" | "verified" | "failed">(),
		/** Set when Hyperverge identity verification succeeds; cleared on expiry revert (quanby kycVerifiedAt parity). */
		identityVerifiedAt: t.timestamp("identity_verified_at"),
		/** Post-expiry notice flag (quanby kycLastExpiredAt parity); cleared on dismiss or new verification. */
		identityLastExpiredAt: t.timestamp("identity_last_expired_at"),
		governmentIdValidUntil: t.timestamp("government_id_valid_until"),
		/** Human-readable ID type from HyperVerge OCR (e.g. Philippine National ID). */
		governmentIdType: t.text("government_id_type"),
		/** How expiry applies: dated (has valid_until), none (ID has no expiry), unknown (OCR miss). */
		governmentIdExpiryKind: t
			.text("government_id_expiry_kind")
			.notNull()
			.default("unknown")
			.$type<"dated" | "none" | "unknown">(),
		governmentIdExpiryNoticeDismissals: t
			.text("government_id_expiry_notice_dismissals")
			.array()
			.notNull()
			.default(sql`ARRAY[]::text[]`),
		governmentIdExpiryNoticeSnoozeUntil: t.timestamp("government_id_expiry_notice_snooze_until"),
		latestHypervergeTxnId: t
			.text("latest_hyperverge_txn_id")
			.references(() => hypervergeTransactions.id, { onDelete: "set null" }),
		/** Set when HyperVerge dedupe enrolled this face; face auth replaces the time-based KYC window. */
		hypervergeDedupeEnrolledAt: t.timestamp("hyperverge_dedupe_enrolled_at"),
		/** Enrolled HyperVerge UID (onboarding transactionId) used as the face-auth reference. */
		hypervergeDedupeUid: t.text("hyperverge_dedupe_uid"),
		/** Why identity is held for admin review (e.g. face already enrolled on another account). */
		identityReviewReason: t.text("identity_review_reason").$type<"dedupe_match">(),
		/** HyperVerge UID of the conflicting enrolled record. */
		identityReviewMatchedUid: t.text("identity_review_matched_uid"),
		/** Why identity was reset for re-verification outside the normal validity window. */
		identityReverifyReason: t.text("identity_reverify_reason").$type<"flow_upgrade">(),
		certificateStatus: t
			.text("certificate_status")
			.notNull()
			.default("none")
			.$type<"none" | "certified" | "revoked">(),
		certificateId: t.text("certificate_id").unique(),
		/** Stored ENP certification PDF (`file_objects`); legacy column — do not drop. */
		certificateFileObjectId: t
			.text("certificate_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		retakeCount: t.integer("retake_count").notNull().default(0),
		/** Public directory: base fee in PHP for “find a notary” filters */
		directoryBaseFeePhp: t.integer("directory_base_fee_php").notNull().default(500),
		/** Notarization types this ENP offers (matches API enums, snake_case) */
		directorySpecializations: t
			.text("directory_specializations")
			.array()
			.notNull()
			.default(sql`ARRAY[]::text[]`),
		/** Areas of law the ENP practices (e.g. Corporate Law); shown on profile and directory. */
		legalSpecializations: t
			.text("legal_specializations")
			.array()
			.notNull()
			.default(sql`ARRAY[]::text[]`),
		/** Short biography shown on the profile and on Book a Consultation. */
		bionote: t.text("bionote"),
		/** ENP-authored payment and cancellation policy. Null uses the platform default. */
		paymentCancellationPolicy: t.text("payment_cancellation_policy"),
		/** Default fee in PHP per notarial act (snake_case act key → whole pesos); pre-fills quotes. */
		notarialActRates: t
			.jsonb("notarial_act_rates")
			.$type<Record<string, number>>()
			.notNull()
			.default(sql`'{}'::jsonb`),
		/** BIR registration; only VAT-registered ENPs add 12% VAT to client quotes. */
		vatRegistrationType: t
			.text("vat_registration_type")
			.notNull()
			.default("non_vat")
			.$type<"vat" | "non_vat">(),
		/** BIR Taxpayer Identification Number, stored as `123-456-789` or `123-456-789-000`. */
		tin: t.text("tin"),
		/** Last GCash / Maya / bank details the ENP used on an external-payment quote (prefill). */
		externalPaymentDetails: t.jsonb("external_payment_details").$type<{
			method: "gcash" | "maya" | "bank_transfer"
			accountName: string
			accountNumber: string
			bankName?: string
			instructions?: string
		} | null>(),
		directoryOfferedModes: t
			.text("directory_offered_modes")
			.array()
			.notNull()
			.default(sql`ARRAY['remote'::text, 'in_person'::text, 'hybrid'::text]`),
		/**
		 * Reusable client invite QR token (plaintext so the ENP can display the URL).
		 * Firm ENPs use `/join/firm/{token}`; independent ENPs use `/join/enp/{token}`.
		 * Distinct from the firm-wide legacy token on `sub_orgs`.
		 */
		clientJoinToken: t.text("client_join_token").unique(),
		/**
		 * Personal-workspace QR token for ENPs who also belong to a firm (`/join/enp/{token}`).
		 * Kept separate from `clientJoinToken` so it can never resolve as a firm invite.
		 */
		personalClientJoinToken: t.text("personal_client_join_token").unique(),
		/** SHA-256 hex of the active booking invite token (nullable = no invite) */
		bookingInviteTokenHash: t.text("booking_invite_token_hash").unique(),
		bookingInviteExpiresAt: t.timestamp("booking_invite_expires_at"),
		/** Partner group that referred / owns attribution for this ENP signup. */
		onboardingPartnerId: t
			.text("onboarding_partner_id")
			.references(() => onboardingPartners.id, { onDelete: "set null" }),
		/** When true, partner was set via promo QR and must not be changed by the ENP. */
		onboardingPartnerLocked: t.boolean("onboarding_partner_locked").notNull().default(false),
		/** Current sub-organization membership start for secretary-scoped reporting. */
		subOrgJoinedAt: t.timestamp("sub_org_joined_at").notNull().defaultNow(),
		/** Set when ENP explicitly skips KYC during onboarding (can verify later). */
		kycSkippedAt: t.timestamp("kyc_skipped_at"),
		lawyerVerificationStatus: t
			.text("lawyer_verification_status")
			.notNull()
			.default("none")
			.$type<"none" | "pending" | "approved" | "rejected">(),
		lawyerVerificationSubmittedAt: t.timestamp("lawyer_verification_submitted_at"),
		lawyerVerificationReviewedAt: t.timestamp("lawyer_verification_reviewed_at"),
		lawyerVerificationReviewedByUserId: t
			.text("lawyer_verification_reviewed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		lawyerVerificationRejectionReason: t.text("lawyer_verification_rejection_reason"),
		ibpCardFileObjectId: t
			.text("ibp_card_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		mcleCardFileObjectId: t
			.text("mcle_card_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		ptrReceiptFileObjectId: t
			.text("ptr_receipt_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		/** ENP certification course (read-through modules) marked complete. */
		courseCompletedAt: t.timestamp("course_completed_at"),
		/**
		 * Commission status certificate uploaded during ENP onboarding. Admin approval marks the
		 * course complete so the applicant skips QLearn and becomes an ENP immediately.
		 */
		commissionCertificateFileObjectId: t
			.text("commission_certificate_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		commissionCertificateStatus: t
			.text("commission_certificate_status")
			.notNull()
			.default("none")
			.$type<"none" | "pending" | "approved" | "rejected" | "revoked">(),
		commissionCertificateSubmittedAt: t.timestamp("commission_certificate_submitted_at"),
		commissionCertificateReviewedAt: t.timestamp("commission_certificate_reviewed_at"),
		commissionCertificateReviewedByUserId: t
			.text("commission_certificate_reviewed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		commissionCertificateRejectionReason: t.text("commission_certificate_rejection_reason"),
		/**
		 * Bumped on every certificate transition (upload, approve, reject, revoke, commission grant).
		 * Revoke compares it so a stale admin tab can not act on a newer review cycle.
		 */
		commissionCertificateRevision: t
			.integer("commission_certificate_revision")
			.notNull()
			.default(0),
		/**
		 * Active superadmin revocation. Kept through a replacement upload and re-review; only a
		 * superadmin re-approval clears it. History lives in `audit_events`.
		 */
		commissionCertificateRevokedAt: t.timestamp("commission_certificate_revoked_at"),
		commissionCertificateRevokedByUserId: t
			.text("commission_certificate_revoked_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** Shown to the ENP; never on public pages. Separate from the ordinary rejection reason. */
		commissionCertificateRevocationReason: t.text("commission_certificate_revocation_reason"),
		/** Set once the one revocation email for the current revision has been sent. */
		commissionCertificateRevocationNotifiedAt: t.timestamp(
			"commission_certificate_revocation_notified_at"
		),
		/**
		 * A superadmin who uploaded the current certificate file for this user (T-007 upload on
		 * behalf), which approves it at once. Null when the user uploaded it themselves.
		 */
		commissionCertificateUploadedByUserId: t
			.text("commission_certificate_uploaded_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** One-time advisory dismissal for course-complete Lawyer accounts. */
		commissionCertificateNoticeDismissedAt: t.timestamp(
			"commission_certificate_notice_dismissed_at"
		),
		/** When the ENP acknowledged the QLegal Supplement before their first Qredit purchase. */
		tokenPurchaseSupplementAcknowledgedAt: t.timestamp("token_purchase_supplement_acknowledged_at"),
		/**
		 * Billeroo company code for personal/solo Qredit buys (exactly 3 alphanumeric chars).
		 * Firm-workspace buys use `sub_orgs.billeroo_company_code` instead.
		 */
		billerooCompanyCode: t.text("billeroo_company_code"),
		/** Last successful Billeroo company upsert timestamp (personal/solo path). */
		billerooCompanySyncedAt: t.timestamp("billeroo_company_synced_at"),
		/**
		 * Bookable open times by local date (`YYYY-MM-DD` → `HH:mm` strings, 30-min steps).
		 * Null = never configured (clients see default Mon–Fri 09:00–17:00).
		 * Empty array for a date = whole day unavailable.
		 */
		openAvailabilityJson: t
			.jsonb("open_availability_json")
			.$type<Record<string, string[]> | null>(),
		/**
		 * Recurring weekly schedule (`"0"` Sunday … `"6"` Saturday → `HH:mm` strings).
		 * When set, it applies to every date and takes precedence over `openAvailabilityJson`.
		 * Empty array for a weekday = closed every week on that day.
		 */
		weeklyAvailabilityJson: t
			.jsonb("weekly_availability_json")
			.$type<Record<string, string[]> | null>(),
		/**
		 * Recurring weekly hours for consultations (`"0"` Sunday … `"6"` Saturday → `HH:mm`).
		 * Null = not saved yet; booking then uses `weeklyAvailabilityJson`.
		 */
		consultationWeeklyAvailabilityJson: t
			.jsonb("consultation_weekly_availability_json")
			.$type<Record<string, string[]> | null>(),
		/**
		 * Consultation bookable open times by local date (`YYYY-MM-DD` → `HH:mm`, 30-min steps).
		 * Null = never configured for consultations at the date level.
		 * Empty array for a date = that day closed for consultations.
		 * Explicit dates win over `consultationWeeklyAvailabilityJson` / notarization weekly fallback.
		 */
		consultationOpenAvailabilityJson: t
			.jsonb("consultation_open_availability_json")
			.$type<Record<string, string[]> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enp_profiles_firm_sub_org_id_idx").on(t.firmSubOrgId),
		uniqueIndex("enp_profiles_billeroo_company_code_uidx")
			.on(t.billerooCompanyCode)
			.where(sql`${t.billerooCompanyCode} is not null`),
	]
)

/**
 * Machine credentials for external integrators calling `/api/v1/external/*`.
 * Auth uses SHA-256 `keyHash`; plaintext is also stored encrypted for admin reveal.
 */
export const integrationApiKeys = createTable(
	"integration_api_keys",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		name: t.text("name").notNull(),
		/** Public hint, e.g. `qleg_live_ab12`. */
		keyPrefix: t.text("key_prefix").notNull(),
		/** SHA-256 hex of the full plaintext API key. */
		keyHash: t.text("key_hash").notNull().unique(),
		/** Envelope-encrypted plaintext for admin reveal/copy (`DATA_ENCRYPTION_KEY`). */
		keyEncrypted: t.text("key_encrypted"),
		scopes: t
			.text("scopes")
			.array()
			.notNull()
			.default(sql`ARRAY['enps:read']::text[]`),
		/** Exact-match redirect URIs allowed for partner account linking (`/connect`). */
		redirectUris: t
			.text("redirect_uris")
			.array()
			.notNull()
			.default(sql`ARRAY[]::text[]`),
		/** HTTPS endpoint that receives signed partner webhook events. */
		webhookUrl: t.text("webhook_url"),
		/** Envelope-encrypted webhook signing secret (`DATA_ENCRYPTION_KEY`). */
		webhookSecretEncrypted: t.text("webhook_secret_encrypted"),
		/** Partner endpoint that receives notarized PDFs (`{dmsDocumentId}` is substituted). */
		documentReturnUrl: t.text("document_return_url"),
		/** Envelope-encrypted partner API key sent with document returns. */
		documentReturnApiKeyEncrypted: t.text("document_return_api_key_encrypted"),
		createdByUserId: t
			.text("created_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		lastUsedAt: t.timestamp("last_used_at"),
		expiresAt: t.timestamp("expires_at"),
		revokedAt: t.timestamp("revoked_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("integration_api_keys_key_prefix_idx").on(t.keyPrefix),
		index("integration_api_keys_revoked_at_idx").on(t.revokedAt),
	]
)

/** A QLegal user who authorized a partner (integration API key) to act on their behalf. */
export const integrationUserLinks = createTable(
	"integration_user_links",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		apiKeyId: t
			.text("api_key_id")
			.notNull()
			.references(() => integrationApiKeys.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** SHA-256 hex of the plaintext user token (`qlu_…`). */
		tokenHash: t.text("token_hash").notNull().unique(),
		tokenPrefix: t.text("token_prefix").notNull(),
		/** How the link was created: consent screen or partner-attributed registration. */
		source: t
			.text("source")
			.$type<"connect" | "registration" | "link_code">()
			.notNull()
			.default("connect"),
		documentUploadAllowed: t.boolean("document_upload_allowed").notNull().default(false),
		accessMode: t
			.text("access_mode")
			.$type<"notarization" | "connection_only">()
			.notNull()
			.default("notarization"),
		externalOrganizationId: t.text("external_organization_id"),
		externalUserId: t.text("external_user_id"),
		externalUserName: t.text("external_user_name"),
		externalUserEmail: t.text("external_user_email"),
		linkedByExternalActorId: t.text("linked_by_external_actor_id"),
		/** Last identity status pushed to the partner (`user.identity-updated`). */
		lastNotifiedIdentityStatus: t.text("last_notified_identity_status"),
		/** Server-side Better Auth session attached to delegated requests; never exposed to the partner. */
		sessionId: t.text("session_id").references(() => sessions.id, { onDelete: "set null" }),
		lastUsedAt: t.timestamp("last_used_at"),
		revokedAt: t.timestamp("revoked_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("integration_user_links_legacy_key_user_uidx")
			.on(t.apiKeyId, t.userId)
			.where(sql`${t.source} <> 'link_code'`),
		uniqueIndex("integration_user_links_dms_user_uidx")
			.on(t.apiKeyId, t.externalOrganizationId, t.externalUserId)
			.where(sql`${t.source} = 'link_code' and ${t.revokedAt} is null`),
		uniqueIndex("integration_user_links_dms_nph_uidx")
			.on(t.apiKeyId, t.externalOrganizationId, t.userId)
			.where(sql`${t.source} = 'link_code' and ${t.revokedAt} is null`),
		index("integration_user_links_user_idx").on(t.userId),
	]
)

/** Existing-account consent requests. Null target IDs are deliberately indistinguishable to partners. */
export const integrationLinkRequests = createTable(
	"integration_link_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		apiKeyId: t
			.text("api_key_id")
			.notNull()
			.references(() => integrationApiKeys.id, { onDelete: "cascade" }),
		externalOrganizationId: t.text("external_organization_id").notNull(),
		externalUserId: t.text("external_user_id").notNull(),
		externalUserName: t.text("external_user_name").notNull(),
		externalUserEmail: t.text("external_user_email").notNull(),
		externalActorId: t.text("external_actor_id").notNull(),
		targetUserId: t.text("target_user_id").references(() => users.id, { onDelete: "set null" }),
		idempotencyKey: t.text("idempotency_key").notNull(),
		inputHash: t.text("input_hash").notNull(),
		status: t
			.text("status")
			.$type<"pending" | "approved" | "confirmed" | "rejected" | "locked">()
			.notNull()
			.default("pending"),
		codeHash: t.text("code_hash"),
		codeExpiresAt: t.timestamp("code_expires_at"),
		attempts: t.integer("attempts").notNull().default(0),
		approvedAt: t.timestamp("approved_at"),
		confirmedAt: t.timestamp("confirmed_at"),
		connectionId: t
			.text("connection_id")
			.references(() => integrationUserLinks.id, { onDelete: "set null" }),
		confirmationKey: t.text("confirmation_key"),
		confirmationCodeHash: t.text("confirmation_code_hash"),
		responseEncrypted: t.text("response_encrypted"),
		responseExpiresAt: t.timestamp("response_expires_at"),
		expiresAt: t.timestamp("expires_at").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("integration_link_requests_idempotency_uidx").on(t.apiKeyId, t.idempotencyKey),
		index("integration_link_requests_target_idx").on(t.targetUserId),
		index("integration_link_requests_expiry_idx").on(t.expiresAt),
	]
)

/** Sanitized append-only lifecycle evidence; no codes, credentials, or raw request bodies. */
export const integrationLinkEvents = createTable("integration_link_events", t => ({
	id: t
		.text("id")
		.primaryKey()
		.default(sql`gen_random_uuid()::text`),
	apiKeyId: t.text("api_key_id").notNull(),
	requestId: t.text("request_id"),
	connectionId: t.text("connection_id"),
	actorId: t.text("actor_id").notNull(),
	event: t.text("event").notNull(),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
}))

/** Single-use authorization codes issued by `/connect` and exchanged for a user token. */
export const integrationAuthorizationCodes = createTable(
	"integration_authorization_codes",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		apiKeyId: t
			.text("api_key_id")
			.notNull()
			.references(() => integrationApiKeys.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		codeHash: t.text("code_hash").notNull().unique(),
		redirectUri: t.text("redirect_uri").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		usedAt: t.timestamp("used_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [index("integration_authorization_codes_expires_idx").on(t.expiresAt)]
)

export const integrationWebhookDeliveries = createTable(
	"integration_webhook_deliveries",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		apiKeyId: t
			.text("api_key_id")
			.notNull()
			.references(() => integrationApiKeys.id, { onDelete: "cascade" }),
		userId: t.text("user_id").references(() => users.id, { onDelete: "set null" }),
		event: t.text("event").notNull(),
		payload: t.jsonb("payload").notNull().$type<Record<string, unknown>>(),
		status: t
			.text("status")
			.$type<"pending" | "succeeded" | "failed">()
			.notNull()
			.default("pending"),
		attempts: t.integer("attempts").notNull().default(0),
		nextAttemptAt: t.timestamp("next_attempt_at").notNull().defaultNow(),
		lastStatusCode: t.integer("last_status_code"),
		lastError: t.text("last_error"),
		/** Envelope-encrypted secret fields merged into `payload` only at send time (e.g. `userToken`). */
		payloadSecretEncrypted: t.text("payload_secret_encrypted"),
		deliveredAt: t.timestamp("delivered_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("integration_webhook_deliveries_due_idx").on(t.status, t.nextAttemptAt),
		index("integration_webhook_deliveries_key_created_idx").on(t.apiKeyId, t.createdAt),
	]
)

/**
 * Document sent by a partner (DMS) for notarization. The user opens the handoff link,
 * the file is copied into their account as a review request, and the notarized PDF is
 * returned to the partner.
 */

export const partnerDocumentStatusEvents = createTable(
	"partner_document_status_events",
	t => ({
		id: t.text("id").primaryKey(),
		handoffId: t
			.text("handoff_id")
			.notNull()
			.references(() => partnerDocumentHandoffs.id, { onDelete: "cascade" }),
		sequence: t.integer("sequence").notNull(),
		payload: t.jsonb("payload").$type<Record<string, unknown>>().notNull(),
		status: t.text("status").notNull().default("pending"),
		attempts: t.integer("attempts").notNull().default(0),
		nextAttemptAt: t.timestamp("next_attempt_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		deliveredAt: t.timestamp("delivered_at"),
	}),
	t => [
		uniqueIndex("partner_document_status_sequence_uidx").on(t.handoffId, t.sequence),
		index("partner_document_status_due_idx").on(t.status, t.nextAttemptAt),
	]
)

/** Durable Phase 3 outbox. Metadata and snapshot are frozen before the first HTTP attempt. */
export const partnerDocumentReturns = createTable(
	"partner_document_returns",
	t => ({
		id: t.text("id").primaryKey(),
		handoffId: t
			.text("handoff_id")
			.notNull()
			.references(() => partnerDocumentHandoffs.id, { onDelete: "restrict" }),
		sourceFileObjectId: t
			.text("source_file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		artifactVersion: t.text("artifact_version").notNull(),
		snapshotKey: t.text("snapshot_key").notNull(),
		snapshotReadyAt: t.timestamp("snapshot_ready_at"),
		metadata: t.jsonb("metadata").$type<Record<string, unknown>>().notNull(),
		status: t
			.text("status")
			.$type<"preparing" | "pending" | "delivering" | "imported" | "held" | "failed">()
			.notNull()
			.default("preparing"),
		attempts: t.integer("attempts").notNull().default(0),
		nextAttemptAt: t.timestamp("next_attempt_at").defaultNow(),
		leaseToken: t.text("lease_token"),
		leaseExpiresAt: t.timestamp("lease_expires_at"),
		lastStatusCode: t.integer("last_status_code"),
		lastError: t.text("last_error"),
		receipt: t.jsonb("receipt").$type<Record<string, unknown>>(),
		deliveredAt: t.timestamp("delivered_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("partner_document_returns_artifact_uidx").on(t.handoffId, t.artifactVersion),
		uniqueIndex("partner_document_returns_file_uidx").on(t.handoffId, t.sourceFileObjectId),
		index("partner_document_returns_due_idx").on(t.status, t.nextAttemptAt),
	]
)

/** Certificate snapshots and receipts survive backend restarts and replica changes. */
export const partnerDocumentCertificateReturns = createTable(
	"partner_document_certificate_returns",
	t => ({
		deliveryId: t
			.text("delivery_id")
			.primaryKey()
			.references(() => partnerDocumentReturns.id, { onDelete: "restrict" }),
		projectId: t
			.text("project_id")
			.notNull()
			.references(() => quicksignProjects.id, { onDelete: "restrict" }),
		status: t.text("status").notNull().default("pending"),
		snapshotKey: t.text("snapshot_key"),
		checksumSha256: t.text("checksum_sha256"),
		byteSize: t.integer("byte_size"),
		attempts: t.integer("attempts").notNull().default(0),
		nextAttemptAt: t.timestamp("next_attempt_at", { withTimezone: true }).defaultNow(),
		leaseToken: t.text("lease_token"),
		leaseExpiresAt: t.timestamp("lease_expires_at", { withTimezone: true }),
		lastError: t.text("last_error"),
		receipt: t.jsonb("receipt").$type<Record<string, unknown>>(),
		createdAt: t.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
	}),
	t => [index("partner_certificate_returns_due_idx").on(t.status, t.nextAttemptAt)]
)

export const partnerDocumentReturnAttempts = createTable(
	"partner_document_return_attempts",
	t => ({
		id: t.text("id").primaryKey(),
		deliveryId: t
			.text("delivery_id")
			.notNull()
			.references(() => partnerDocumentReturns.id, { onDelete: "restrict" }),
		attempt: t.integer("attempt").notNull(),
		outcome: t.text("outcome").notNull(),
		statusCode: t.integer("status_code"),
		error: t.text("error"),
		startedAt: t.timestamp("started_at").notNull().defaultNow(),
		finishedAt: t.timestamp("finished_at"),
	}),
	t => [index("partner_document_return_attempts_delivery_idx").on(t.deliveryId, t.startedAt)]
)

export const partnerDocumentHandoffs = createTable(
	"partner_document_handoffs",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		apiKeyId: t
			.text("api_key_id")
			.notNull()
			.references(() => integrationApiKeys.id, { onDelete: "cascade" }),
		/** Partner's own document id, echoed back on return. */
		rmsDetails: t.jsonb("rms_details").$type<Record<string, string> | null>(),
		rmsStatus: t.text("rms_status"),
		rmsSequence: t.integer("rms_sequence").notNull().default(0),
		externalDocumentId: t.text("external_document_id").notNull(),
		title: t.text("title").notNull(),
		note: t.text("note"),
		sessionMode: t.text("session_mode").$type<"remote" | "in_person">().notNull().default("remote"),
		/** SHA-256 hex of the handoff link token. */
		tokenHash: t.text("token_hash").notNull().unique(),
		/** Uploaded bytes before a user claims them (logical bucket `qlegal-documents`). */
		stagedS3Key: t.text("staged_s3_key").notNull(),
		fileName: t.text("file_name").notNull(),
		mime: t.text("mime").notNull(),
		sizeBytes: t.bigint("size_bytes", { mode: "number" }).notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		claimedByUserId: t
			.text("claimed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		claimedAt: t.timestamp("claimed_at"),
		fileObjectId: t
			.text("file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		reviewRequestId: t
			.text("review_request_id")
			.references(() => documentReviewRequests.id, { onDelete: "set null" }),
		notarizedFileObjectId: t
			.text("notarized_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		notarizedAt: t.timestamp("notarized_at"),
		returnStatus: t
			.text("return_status")
			.$type<"not_ready" | "pending" | "succeeded" | "failed" | "not_configured">()
			.notNull()
			.default("not_ready"),
		returnAttempts: t.integer("return_attempts").notNull().default(0),
		nextReturnAt: t.timestamp("next_return_at"),
		lastReturnStatusCode: t.integer("last_return_status_code"),
		lastReturnError: t.text("last_return_error"),
		returnedAt: t.timestamp("returned_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("partner_rms_submission_uidx")
			.on(
				t.apiKeyId,
				sql`(${t.rmsDetails}->>'externalOrganizationId')`,
				sql`(${t.rmsDetails}->>'dmsSubmissionId')`
			)
			.where(sql`${t.rmsDetails} IS NOT NULL`),
		index("partner_document_handoffs_key_external_idx").on(t.apiKeyId, t.externalDocumentId),
		index("partner_document_handoffs_file_object_idx").on(t.fileObjectId),
		index("partner_document_handoffs_return_due_idx").on(t.returnStatus, t.nextReturnAt),
	]
)

/**
 * DMS account created for a QLegal user at email sign-up (`POST /integrations/users` on the DMS).
 * One row per user; never retried from storage because the plaintext password is not kept.
 */
export const dmsUserProvisioning = createTable("dms_user_provisioning", t => ({
	userId: t
		.text("user_id")
		.primaryKey()
		.references(() => users.id, { onDelete: "cascade" }),
	status: t.text("status").$type<"succeeded" | "conflict" | "failed">().notNull(),
	dmsUserId: t.text("dms_user_id"),
	lastStatusCode: t.integer("last_status_code"),
	lastError: t.text("last_error"),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

/**
 * Idempotency log for Notario Billing → NotarioPH invoice webhooks.
 * `event_id` is the billing system's delivery id; duplicates return 2xx without reprocessing.
 */
export const notarioBillingWebhookEvents = createTable("notario_billing_webhook_events", t => ({
	eventId: t.text("event_id").primaryKey(),
	eventType: t.text("event_type").notNull(),
	invoiceNumber: t.text("invoice_number"),
	receivedAt: t.timestamp("received_at").notNull().defaultNow(),
}))

export type NotarioBillingInvoiceStatus = "issued" | "paid" | "void" | "overdue"

/**
 * Invoices pushed from billing.notario.ph so ENPs can see and pay them in NotarioPH.
 * Source of truth for pay links / QR is billing; NotarioPH only mirrors for the dashboard.
 */
export const notarioBillingInvoices = createTable(
	"notario_billing_invoices",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/** Billing invoice number, e.g. NPH-202610-7OGUYW. Unique. */
		invoiceNumber: t.text("invoice_number").notNull().unique(),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		enpEmail: t.text("enp_email"),
		status: t.text("status").notNull().default("issued").$type<NotarioBillingInvoiceStatus>(),
		periodStart: t.timestamp("period_start"),
		periodEnd: t.timestamp("period_end"),
		dueAt: t.timestamp("due_at"),
		issuedAt: t.timestamp("issued_at"),
		/** PHP amounts keep centavos (2 dp) — Billing may send fractional pesos. */
		subtotalPhp: t.doublePrecision("subtotal_php").notNull().default(0),
		vatPhp: t.doublePrecision("vat_php").notNull().default(0),
		totalPhp: t.doublePrecision("total_php").notNull().default(0),
		currency: t.text("currency").notNull().default("PHP"),
		payUrl: t.text("pay_url"),
		qrCodeUrl: t.text("qr_code_url"),
		publicUrl: t.text("public_url"),
		lines: t
			.jsonb("lines")
			.$type<
				{
					description: string
					quantity: number
					unitPricePhp: number
					amountPhp: number
				}[]
			>()
			.notNull()
			.default(sql`'[]'::jsonb`),
		/** When Billing last sent us an `invoice.reminder` (emails are owned by Billing). */
		lastReminderSentAt: t.timestamp("last_reminder_sent_at"),
		/** When we reported a local payment to billing (`POST …/payments`). */
		paymentReportedAt: t.timestamp("payment_reported_at"),
		rawPayload: t.jsonb("raw_payload").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("notario_billing_invoices_enp_user_id_idx").on(t.enpUserId),
		index("notario_billing_invoices_status_idx").on(t.status, t.dueAt),
	]
)

export const auditEvents = createTable(
	"audit_events",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		subOrgId: t.text("sub_org_id").references(() => subOrgs.id, { onDelete: "set null" }),
		eventType: t.text("event_type").notNull(),
		targetTable: t.text("target_table"),
		targetId: t.text("target_id"),
		payload: t.jsonb("payload"),
		occurredAt: t.timestamp("occurred_at").notNull().defaultNow(),
	}),
	t => [
		index("audit_events_actor_user_id_idx").on(t.actorUserId),
		index("audit_events_sub_org_id_idx").on(t.subOrgId),
		index("audit_events_event_type_idx").on(t.eventType),
		// "Latest event of a type for a user inside a TTL" (lobby and upload location lookups).
		index("audit_events_actor_user_id_event_type_occurred_at_idx").on(
			t.actorUserId,
			t.eventType,
			t.occurredAt
		),
		index("audit_events_target_table_target_id_occurred_at_idx").on(
			t.targetTable,
			t.targetId,
			t.occurredAt
		),
	]
)

// ============================================================================
// CONTRACT COPILOT RUNS
// ============================================================================

export const contractCopilotRuns = createTable(
	"contract_copilot_runs",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		subOrgId: t.text("sub_org_id").references(() => subOrgs.id, { onDelete: "set null" }),
		action: t.text("action").notNull().$type<"chat" | "create" | "revise" | "suggest" | "review">(),
		status: t.text("status").notNull().$type<"success" | "fallback" | "error">(),
		failureReason: t.text("failure_reason"),
		inputJson: t.jsonb("input_json").notNull(),
		outputJson: t.jsonb("output_json"),
		model: t.text("model"),
		tokensUsed: t.integer("tokens_used"),
		riskLevel: t.text("risk_level").$type<"high" | "medium" | "low">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("contract_copilot_runs_user_id_idx").on(t.userId),
		index("contract_copilot_runs_sub_org_id_idx").on(t.subOrgId),
	]
)

// ============================================================================
// COMPLIANCE AUDIT — tamper-evident data-sharing access trail (GF-16, GF-26)
// Electronic Notarization Data Sharing Guidelines
// ============================================================================

/** Append-only, hash-chained. rowHash = sha256(prevHash || canonicalJson(core)). */
export const complianceAccessLog = createTable(
	"compliance_access_log",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		actorUserId: t
			.text("actor_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		/** Session role at access time: admin | sub_org_admin | client | none. */
		actorRole: t.text("actor_role"),
		/** view_commission | view_enb | request_enb_copy | view_document | view_recording | list_query | export | verify_chain */
		action: t.text("action").notNull(),
		/** enp_profile | registry_act | file_object | enb | compliance_export */
		targetType: t.text("target_type"),
		targetId: t.text("target_id"),
		/** filters, ip, userAgent, exportId, format, etc. */
		context: t.jsonb("context"),
		prevHash: t.text("prev_hash"),
		rowHash: t.text("row_hash").notNull().unique(),
		occurredAt: t.timestamp("occurred_at").notNull().defaultNow(),
	}),
	t => [
		index("compliance_access_log_actor_idx").on(t.actorUserId),
		index("compliance_access_log_action_idx").on(t.action),
		index("compliance_access_log_occurred_at_idx").on(t.occurredAt),
	]
)

/** One row per export job (S-02). The export action is also appended to the access log. */
export const complianceExports = createTable(
	"compliance_exports",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		actorUserId: t
			.text("actor_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		/** commission_records | enb | notarized_documents | av_recordings */
		dataset: t.text("dataset").notNull(),
		format: t.text("format").notNull().$type<"csv" | "json">(),
		filter: t.jsonb("filter"),
		rowCount: t.integer("row_count").notNull().default(0),
		fileObjectId: t.text("file_object_id").references(() => fileObjects.id, {
			onDelete: "set null",
		}),
		/** sha256 of the export artifact bytes */
		exportSha256: t.text("export_sha256").notNull(),
		/** access-log head rowHash at export time (binds export to the trail) */
		chainHeadHash: t.text("chain_head_hash"),
		/** HMAC of the manifest (admissibility) */
		manifestSignature: t.text("manifest_signature"),
		manifest: t.jsonb("manifest"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("compliance_exports_actor_idx").on(t.actorUserId),
		index("compliance_exports_dataset_idx").on(t.dataset),
	]
)

export const maintenanceWindows = createTable(
	"maintenance_windows",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		title: t.text("title").notNull(),
		message: t.text("message").notNull(),
		audience: t.text("audience").notNull().default("all").$type<"all" | "enp" | "client">(),
		startsAt: t.timestamp("starts_at").notNull(),
		endsAt: t.timestamp("ends_at").notNull(),
		createdByUserId: t.text("created_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		cancelledAt: t.timestamp("cancelled_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("maintenance_windows_starts_at_idx").on(t.startsAt),
		index("maintenance_windows_cancelled_at_idx").on(t.cancelledAt),
	]
)

/**
 * Resumable upload sessions (BEN-5, FR-DOC-03, NFR-OFF-02).
 *
 * `POST /files/for-open-upload` is a single multipart POST with no ranged variant, so a
 * part-sent upload cannot be continued and a large document on a slow connection starts
 * again from zero. This is the state a resumed upload needs: where the fragment lives, and
 * how much of it has arrived.
 *
 * `receivedBytes` is the **server's** count, never the client's claim. A client that could
 * assert its own offset could assert one past a gap, and the assembled file would be
 * quietly wrong — which for a notarised instrument is the worst possible kind of wrong.
 */
export const uploadSessions = createTable(
	"upload_sessions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		filename: t.text("filename").notNull(),
		mime: t.text("mime").notNull(),
		/** What the client says it will send. Checked against the assembled size at completion. */
		totalBytes: t.bigint("total_bytes", { mode: "number" }).notNull(),
		receivedBytes: t.bigint("received_bytes", { mode: "number" }).notNull().default(0),
		/** The fragment on local disk, in the same temp directory multer already uses. */
		tempPath: t.text("temp_path").notNull(),
		/** Set once the fragment has become a `file_objects` row. */
		completedFileObjectId: t.text("completed_file_object_id"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("upload_sessions_user_idx").on(t.userId),
		// Abandoned fragments are found by age. A part-sent document nobody finished is
		// still the user's data sitting on a disk.
		index("upload_sessions_updated_idx").on(t.updatedAt),
	]
)

/**
 * Per-purpose consent records (BEN-3, SEC-08, SEC-12, RA 10173).
 *
 * **One row per purpose, not one flag per user.** `users.termsAcceptedAt` is a single
 * timestamp covering terms and data-privacy consent together, which means "view your
 * consents" has nothing granular to show and "withdraw one" has nothing granular to
 * withdraw. RA 10173 consent is per purpose, and so is this.
 *
 * Withdrawal is `withdrawnAt` rather than a delete: a consent that was given and later
 * withdrawn is a different fact from one never given, and only the first is auditable.
 * The `lawfulBasis` is recorded alongside because consent is not the only basis a
 * processing purpose can rest on — and where the basis is not consent, withdrawal does not
 * stop the processing, which is a thing the user must be told rather than discover.
 */
export const consentRecords = createTable(
	"consent_records",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Machine-readable purpose key, e.g. `identity_verification`. */
		purpose: t.text("purpose").notNull(),
		/** The wording agreed to. A consent to a notice nobody can identify is not auditable. */
		noticeVersion: t.text("notice_version").notNull(),
		lawfulBasis: t
			.text("lawful_basis")
			.notNull()
			.default("consent")
			.$type<"consent" | "contract" | "legal_obligation" | "legitimate_interest">(),
		agreedAt: t.timestamp("agreed_at").notNull().defaultNow(),
		withdrawnAt: t.timestamp("withdrawn_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("consent_records_user_purpose_idx").on(t.userId, t.purpose),
		index("consent_records_user_idx").on(t.userId),
	]
)

/**
 * Data-subject requests — a copy, or erasure (BEN-3, SEC-12, FR-SET-04).
 *
 * A **reference** is the point of the row. "We got it" with nothing to quote is an
 * animation, not a receipt, and a person following up on a deletion request needs
 * something to say on the phone.
 *
 * `idempotencyKey` is unique per user, so a resubmitted request records once. Without it a
 * user who taps twice on a slow connection files two deletion requests, and somebody has to
 * work out whether that was deliberate.
 */
export const dataSubjectRequests = createTable(
	"data_subject_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		kind: t.text("kind").notNull().$type<"copy" | "deletion">(),
		/** What the user quotes. Short, opaque and stable. */
		reference: t.text("reference").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("received")
			.$type<"received" | "in_progress" | "completed" | "refused">(),
		idempotencyKey: t.text("idempotency_key"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("data_subject_requests_reference_idx").on(t.reference),
		uniqueIndex("data_subject_requests_idempotency_idx").on(t.userId, t.idempotencyKey),
		index("data_subject_requests_user_idx").on(t.userId),
	]
)

/**
 * Push notification device tokens (BEN-2, FR-NOT-01, INT-08).
 *
 * **One row per device, never accumulating.** `deviceId` is the app's own stable
 * installation identifier, and it is what `register` and `refresh` upsert on: a phone whose
 * FCM token rotates must replace its row, not add one. Accumulating rows is how a user ends
 * up receiving four copies of every notification, and how a handed-on handset keeps
 * receiving the previous owner's.
 *
 * `retiredAt` rather than a delete, so de-registration is idempotent: a token already
 * retired is a success and not a 404, which is what makes sign-out reliable even when the
 * app calls it twice. See `docs/integrations/not-1-push-contract.md`.
 */
export const pushDeviceTokens = createTable(
	"push_device_tokens",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** The app's stable per-installation id. Unique per user — the upsert key. */
		deviceId: t.text("device_id").notNull(),
		platform: t.text("platform").notNull().$type<"ios" | "android">(),
		/** The FCM or APNs token. Rotates; replaced in place rather than appended. */
		token: t.text("token").notNull(),
		/** Set on de-registration. Never deleted, so retiring twice still succeeds. */
		retiredAt: t.timestamp("retired_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("push_device_tokens_user_device_idx").on(t.userId, t.deviceId),
		index("push_device_tokens_user_idx").on(t.userId),
		index("push_device_tokens_retired_idx").on(t.retiredAt),
	]
)

/**
 * Live maintenance-mode kill switch (single row, id = "singleton").
 * When `enabled` is true, the web middleware locks non-admins to `/maintenance`
 * and the backend `MaintenanceGuard` returns 503 for non-admin routes.
 * Distinct from `maintenanceWindows` (scheduled banner notices).
 */
export const maintenanceMode = createTable("maintenance_mode", t => ({
	id: t.text("id").primaryKey().default("singleton"),
	enabled: t.boolean("enabled").notNull().default(false),
	message: t.text("message"),
	/**
	 * BEN-4 — the oldest mobile build still allowed to run, per platform (NFR-REL-02).
	 *
	 * On the singleton row rather than a table of its own, because it is read on the same
	 * public call as the kill switch: a locked-out user cannot authenticate to find out
	 * they are locked out, and two fetches would be two chances to fail.
	 *
	 * Null means **no minimum**, which is the shipped state. An absent value must let the
	 * app run: refusing over an unset field would be a total outage for every user at once.
	 */
	minimumIosVersion: t.text("minimum_ios_version"),
	minimumAndroidVersion: t.text("minimum_android_version"),
	updatedByUserId: t.text("updated_by_user_id").references(() => users.id, {
		onDelete: "set null",
	}),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

/**
 * Super-admin day when the current month's ENB may be uploaded to the Supreme Court
 * before that month ends. Single row, id = "singleton". Null keeps the month-end rule.
 */
export const scpEnbSubmitSchedule = createTable("scp_enb_submit_schedule", t => ({
	id: t.text("id").primaryKey().default("singleton"),
	/** Manila calendar day `YYYY-MM-DD`. That month's book can be submitted on or after this day. */
	enabledOn: t.text("enabled_on"),
	updatedByUserId: t.text("updated_by_user_id").references(() => users.id, {
		onDelete: "set null",
	}),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

/**
 * One row per ENP + monthly book (`YYYY-MM`) after they email ENF / upload to SCP.
 * Super-admin ENP notarial books uses this to track who has already submitted.
 */
export const enpMonthlyNotarialBookSubmissions = createTable(
	"enp_monthly_notarial_book_submissions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Calendar book key: YYYY-MM (book number = month). */
		bookYearKey: t.text("book_year_key").notNull(),
		entryCount: t.integer("entry_count").notNull().default(0),
		/** When the monthly book PDF was emailed to ENF accreditation. */
		emailedAt: t.timestamp("emailed_at"),
		/** SCP upload outcome for this book, if attempted. */
		scpStatus: t.text("scp_status").$type<"submitted" | "failed" | "skipped" | null>(),
		scpSubmittedAt: t.timestamp("scp_submitted_at"),
		scpMessage: t.text("scp_message"),
		/**
		 * When the ENP was emailed a confirmation that this monthly book was submitted.
		 * Null until sent (including rows that predate the confirmation email feature).
		 */
		confirmationEmailedAt: t.timestamp("confirmation_emailed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("enp_monthly_notarial_book_submissions_enp_book_uidx").on(
			t.enpUserId,
			t.bookYearKey
		),
		index("enp_monthly_notarial_book_submissions_book_idx").on(t.bookYearKey),
		index("enp_monthly_notarial_book_submissions_confirm_idx").on(t.confirmationEmailedAt),
	]
)

/**
 * Runtime platform module kill-switches (super_admin).
 * Distinct from compile-time `*_TEMPORARILY_DISABLED` constants.
 */
export const platformModuleFlags = createTable("platform_module_flags", t => ({
	id: t.text("id").primaryKey().default("singleton"),
	/** When false, commission apply/queue/hearing mutators are off and accreditation ENP blocks are lifted. */
	commissionApplicationsEnabled: t
		.boolean("commission_applications_enabled")
		.notNull()
		.default(false),
	/** When false, client Notarize (`/book-appointments`) and new document-review/booking creates are off. */
	notarizeEnabled: t.boolean("notarize_enabled").notNull().default(false),
	/** When false, ENP Appointments (`/appointments`) hub and new appointment creates are off. */
	appointmentsEnabled: t.boolean("appointments_enabled").notNull().default(false),
	/** When false, token buying is off and UIs show Coming soon. */
	tokenPurchaseEnabled: t.boolean("token_purchase_enabled").notNull().default(false),
	/** When false, online session/booking payments are off and UIs show Coming soon. */
	paymentsEnabled: t.boolean("payments_enabled").notNull().default(false),
	/** When false, new AltPayNet checkouts are off. Other channels stay available. */
	altpaynetEnabled: t.boolean("altpaynet_enabled").notNull().default(true),
	/**
	 * When true, ENPs may hold at most 3 concurrent open-pool exclusive approvals.
	 * When false, there is no concurrent cap (per-upload one-time approve still applies).
	 */
	enpApproveLimitEnabled: t.boolean("enp_approve_limit_enabled").notNull().default(false),
	/**
	 * When true, send-quote (and related mutators) may select queued one-at-a-time signer admission.
	 * When false, that option is hidden and API rejects `queued_1to1`.
	 */
	queuedSignerAdmissionEnabled: t
		.boolean("queued_signer_admission_enabled")
		.notNull()
		.default(false),
	/**
	 * Default email OTP MFA for new sign-ups. Toggling it also applies the value to every
	 * existing user's `users.email_mfa_enabled`; per-user overrides happen after that.
	 */
	emailMfaDefaultEnabled: t.boolean("email_mfa_default_enabled").notNull().default(true),
	/**
	 * When true, ENPs spend Qredits past their balance and are billed monthly for the usage.
	 * When false, everyone follows prepaid rules (balance required, debt blocks sessions).
	 */
	postpaidBillingEnabled: t.boolean("postpaid_billing_enabled").notNull().default(true),
	/**
	 * When true, ENPs may pay open monthly postpaid statements (bank transfer / Billeroo invoice).
	 * When false they still see usage and statements but cannot pay in-app (settle via separately
	 * sent billing statements). Default off until superadmin enables collection.
	 */
	postpaidStatementPaymentEnabled: t
		.boolean("postpaid_statement_payment_enabled")
		.notNull()
		.default(false),
	/**
	 * When true, verified ENP/client users must pass HyperVerge liveness once per Asia/Manila day.
	 * When false (default), daily liveness is not required; signup KYC stays on. Guest/witness
	 * lobby join no longer requires appointment-scoped session liveness.
	 */
	dailyLivenessEnabled: t.boolean("daily_liveness_enabled").notNull().default(false),
	/** Most postpaid Qredits an ENP may owe (unbilled plus unpaid statements) unless their wallet overrides it. */
	postpaidDefaultCreditLimitTokens: t
		.integer("postpaid_default_credit_limit_tokens")
		.notNull()
		.default(1000),
	updatedByUserId: t.text("updated_by_user_id").references(() => users.id, {
		onDelete: "set null",
	}),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

// ============================================================================
// CERT EXAM + PAYMENTS (E3)
// ============================================================================

/**
 * Per-ENP e-Snapped merchant API credentials (issued by AltPayNet, entered on the ENP profile).
 * Quote e-invoices are created, sent, and polled with the quoting ENP's account.
 */
export const esnappedAccounts = createTable(
	"esnapped_accounts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: t.text("username").notNull(),
		passwordEncrypted: t.text("password_encrypted").notNull(),
		hmacSecretEncrypted: t.text("hmac_secret_encrypted").notNull(),
		status: t.text("status").notNull().default("connected").$type<"connected" | "invalid">(),
		verifiedAt: t.timestamp("verified_at"),
		lastError: t.text("last_error"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		uniqueIndex("esnapped_accounts_enp_user_active_uidx")
			.on(t.enpUserId)
			.where(sql`${t.deletedAt} is null`),
	]
)

/**
 * Per-ENP PayMongo child account (Quanby Solutions is the parent). Linked ENPs get quote
 * checkouts created with `Account-ID: org_…`, so payments settle to their own PayMongo account.
 */
export const paymongoChildAccounts = createTable(
	"paymongo_child_accounts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** PayMongo child account id (`org_…`). */
		childAccountId: t.text("child_account_id").notNull(),
		tradeName: t.text("trade_name"),
		activationStatus: t.text("activation_status"),
		status: t.text("status").notNull().default("linked").$type<"linked" | "invalid">(),
		linkedAt: t.timestamp("linked_at").notNull().defaultNow(),
		linkedByUserId: t.text("linked_by_user_id"),
		linkSource: t.text("link_source").notNull().default("enp").$type<"enp" | "admin">(),
		verifiedAt: t.timestamp("verified_at"),
		lastError: t.text("last_error"),
		webhookId: t.text("webhook_id"),
		webhookSecretEncrypted: t.text("webhook_secret_encrypted"),
		webhookRegisteredAt: t.timestamp("webhook_registered_at"),
		webhookError: t.text("webhook_error"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		uniqueIndex("paymongo_child_accounts_enp_user_active_uidx")
			.on(t.enpUserId)
			.where(sql`${t.deletedAt} is null`),
		uniqueIndex("paymongo_child_accounts_child_active_uidx")
			.on(t.childAccountId)
			.where(sql`${t.deletedAt} is null`),
	]
)

/**
 * Web Push subscription (one per browser/device endpoint) for closed-tab QChat notifications.
 */
export const pushSubscriptions = createTable(
	"push_subscriptions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		endpoint: t.text("endpoint").notNull(),
		p256dh: t.text("p256dh").notNull(),
		auth: t.text("auth").notNull(),
		userAgent: t.text("user_agent"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		lastUsedAt: t.timestamp("last_used_at"),
	}),
	t => [
		uniqueIndex("push_subscriptions_endpoint_uidx").on(t.endpoint),
		index("push_subscriptions_user_id_idx").on(t.userId),
	]
)

/**
 * Durable outbox of HyperVerge KYC results forwarded to Quanby Hyper Bot. One row per HyperVerge
 * transaction and forwarded decision; "sent" only after a 2xx from Hyper Bot.
 */
export const hyperbotKycForwardOutbox = createTable(
	"hyperbot_kyc_forward_outbox",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		hvTransactionId: t.text("hv_transaction_id").notNull(),
		decisionStatus: t.text("decision_status").notNull(),
		applicationStatus: t.text("application_status").notNull(),
		source: t.text("source").notNull().default("live"),
		historical: t.boolean("historical").notNull().default(false),
		origin: t.text("origin"),
		payload: t.jsonb("payload").notNull(),
		state: t.text("state").notNull().default("pending"),
		attempts: t.integer("attempts").notNull().default(0),
		nextAttemptAt: t
			.timestamp("next_attempt_at")
			.notNull()
			.default(sql`(now() AT TIME ZONE 'UTC')`),
		lastAttemptAt: t.timestamp("last_attempt_at"),
		lastHttpStatus: t.integer("last_http_status"),
		lastLatencyMs: t.integer("last_latency_ms"),
		lastError: t.text("last_error"),
		sentAt: t.timestamp("sent_at"),
		failedAt: t.timestamp("failed_at"),
		alertedAt: t.timestamp("alerted_at"),
		createdAt: t
			.timestamp("created_at")
			.notNull()
			.default(sql`(now() AT TIME ZONE 'UTC')`),
		updatedAt: t
			.timestamp("updated_at")
			.notNull()
			.default(sql`(now() AT TIME ZONE 'UTC')`),
	}),
	t => [
		uniqueIndex("hyperbot_kyc_forward_outbox_txn_decision_uidx").on(
			t.hvTransactionId,
			t.decisionStatus
		),
		index("hyperbot_kyc_forward_outbox_due_idx").on(t.state, t.nextAttemptAt),
		index("hyperbot_kyc_forward_outbox_sent_at_idx").on(t.sentAt),
	]
)

export const paymentIntents = createTable(
	"payment_intents",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		amount: t.integer("amount").notNull(),
		currency: t.text("currency").notNull().default("PHP"),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<"pending" | "processing" | "succeeded" | "failed" | "refunded" | "cancelled">(),
		description: t.text("description").notNull(),
		purpose: t
			.text("purpose")
			.notNull()
			.$type<
				| "exam_retake"
				| "meeting_session"
				| "commission_hearing"
				| "ctc_request"
				| "enb_access_request"
				| "cancellation_fee"
				| "reschedule_fee"
				| "token_purchase"
				| "postpaid_statement"
				| "recording_access_extension"
				| "sub_org_token_allocation"
				| "document_upload_limit"
				| "wallet_topup"
				| "other"
			>(),
		provider: t
			.text("provider")
			.notNull()
			.default("stub")
			.$type<
				| "stub"
				| "paymongo"
				| "hitpay"
				| "tlpe"
				| "visa_src"
				| "wallet"
				| "billeroo"
				| "esnapped"
				| "external"
				| "cash"
			>(),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		hearingRoomId: t
			.text("hearing_room_id")
			.references((): AnyPgColumn => commissionHearingRooms.id, { onDelete: "set null" }),
		enbAccessRequestId: t
			.text("enb_access_request_id")
			.references((): AnyPgColumn => enbAccessRequests.id, { onDelete: "set null" }),
		externalId: t.text("external_id"),
		/**
		 * Billeroo invoice reference from POST /voucher/purchase-request (`data.reference`).
		 * Used to match inbound generate-voucher webhooks for ENP Qredit credit.
		 */
		billerooInvoiceReference: t.text("billeroo_invoice_reference"),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		paidAt: t.timestamp("paid_at"),
		paidViaAdminOverride: t.boolean("paid_via_admin_override").notNull().default(false),
		settlementStatus: t
			.text("settlement_status")
			.notNull()
			.default("not_applicable")
			.$type<"pending" | "settled" | "cancelled" | "not_applicable">(),
		settlementDueAt: t.timestamp("settlement_due_at"),
		settledAt: t.timestamp("settled_at"),
		refundedAt: t.timestamp("refunded_at"),
		refundReason: t.text("refund_reason"),
		adminActorId: t.text("admin_actor_id").references(() => users.id, { onDelete: "set null" }),
		consumedAt: t.timestamp("consumed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("payment_intents_user_id_idx").on(t.userId),
		index("payment_intents_status_idx").on(t.status),
		index("payment_intents_purpose_idx").on(t.purpose),
		index("payment_intents_appointment_id_idx").on(t.appointmentId),
		index("payment_intents_hearing_room_id_idx").on(t.hearingRoomId),
		index("payment_intents_enb_access_request_id_idx").on(t.enbAccessRequestId),
		index("payment_intents_settlement_due_idx").on(t.settlementStatus, t.settlementDueAt),
		/** PMT-1: one gateway external_id may settle at most one succeeded intent. */
		uniqueIndex("payment_intents_external_id_uidx")
			.on(t.externalId)
			.where(sql`${t.externalId} is not null and ${t.status} = 'succeeded'`),
		uniqueIndex("payment_intents_billeroo_invoice_reference_uidx")
			.on(t.billerooInvoiceReference)
			.where(
				sql`${t.billerooInvoiceReference} is not null and ${t.status} in ('pending', 'processing', 'succeeded')`
			),
	]
)

export const paymentRefundRequests = createTable(
	"payment_refund_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		paymentIntentId: t
			.text("payment_intent_id")
			.notNull()
			.references(() => paymentIntents.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		reason: t.text("reason").notNull(),
		/** Requested refund amount in PHP (may be less than the original payment). */
		amountPhp: t.integer("amount_php").notNull(),
		/** Appointment status before client cancellation; used to restore on refund rejection. */
		appointmentStatusBeforeCancel: t
			.text("appointment_status_before_cancel")
			.$type<"pending" | "quote_sent" | "confirmed" | null>(),
		requestedByUserId: t
			.text("requested_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		status: t
			.text("status")
			.notNull()
			.default("pending_approval")
			.$type<
				"pending_approval" | "approved" | "rejected" | "processing" | "completed" | "failed"
			>(),
		approvedByUserId: t
			.text("approved_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		approvedAt: t.timestamp("approved_at"),
		rejectedByUserId: t
			.text("rejected_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		rejectedAt: t.timestamp("rejected_at"),
		rejectionReason: t.text("rejection_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("payment_refund_requests_intent_idx").on(t.paymentIntentId),
		index("payment_refund_requests_status_idx").on(t.status),
		index("payment_refund_requests_appointment_idx").on(t.appointmentId),
	]
)

export const paymentRefundAttempts = createTable(
	"payment_refund_attempts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		paymentIntentId: t
			.text("payment_intent_id")
			.notNull()
			.references(() => paymentIntents.id, { onDelete: "cascade" }),
		refundRequestId: t
			.text("refund_request_id")
			.references(() => paymentRefundRequests.id, { onDelete: "set null" }),
		kind: t.text("kind").notNull().$type<"reversal" | "refund">(),
		amountPhp: t.integer("amount_php").notNull(),
		reason: t.text("reason").notNull(),
		tlpeTransactionId: t.text("tlpe_transaction_id").notNull(),
		tlpeStatusCode: t.text("tlpe_status_code"),
		tlpeStatusDescription: t.text("tlpe_status_description"),
		status: t.text("status").notNull().$type<"succeeded" | "pending" | "failed">(),
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		trigger: t.text("trigger").notNull().$type<"admin_direct" | "admin_approved_request">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("payment_refund_attempts_intent_idx").on(t.paymentIntentId),
		index("payment_refund_attempts_status_idx").on(t.status),
		index("payment_refund_attempts_request_idx").on(t.refundRequestId),
	]
)

/** Per-client QLegal Wallet balance scoped to Personal or Firm workspace. */
export const clientWallets = createTable(
	"client_wallets",
	t => ({
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Personal or firm sub-org this balance belongs to. */
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		availableBalancePhp: t.integer("available_balance_php").notNull().default(0),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.userId, t.workspaceSubOrgId] }),
		index("client_wallets_workspace_sub_org_id_idx").on(t.workspaceSubOrgId),
	]
)

export type ClientWalletLedgerEntryType =
	| "cancel_credit"
	| "cancellation_fee"
	| "quote_apply"
	| "quote_apply_reversal"
	| "refund_pending"
	| "refund_completed"
	| "refund_rejected"
	| "migration"
	| "top_up"
	| "upload_limit_purchase"
	| "ctc_fee"

/** Append-only ledger for QLegal Wallet movements. */
export const clientWalletLedger = createTable(
	"client_wallet_ledger",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "set null" }),
		/** Signed amount: positive = credit, negative = debit. */
		amountPhp: t.integer("amount_php").notNull(),
		balanceAfterPhp: t.integer("balance_after_php").notNull(),
		/**
		 * Remaining spendable amount on credit rows (cancel_credit / migration).
		 * Debit rows leave this null.
		 */
		remainingPhp: t.integer("remaining_php"),
		entryType: t.text("entry_type").notNull().$type<ClientWalletLedgerEntryType>(),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		refundRequestId: t
			.text("refund_request_id")
			.references(() => paymentRefundRequests.id, { onDelete: "set null" }),
		/** When this debit draws from a prior credit ledger row. */
		sourceLedgerId: t.text("source_ledger_id"),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("client_wallet_ledger_user_id_idx").on(t.userId),
		index("client_wallet_ledger_workspace_sub_org_id_idx").on(t.workspaceSubOrgId),
		index("client_wallet_ledger_entry_type_idx").on(t.entryType),
		index("client_wallet_ledger_payment_intent_idx").on(t.paymentIntentId),
		index("client_wallet_ledger_appointment_idx").on(t.appointmentId),
	]
)

/** Per-ENP earnings balance (e.g. client no-show fees retained from held payments). */
export const enpWallets = createTable("enp_wallets", t => ({
	userId: t
		.text("user_id")
		.primaryKey()
		.references(() => users.id, { onDelete: "cascade" }),
	availableBalancePhp: t.integer("available_balance_php").notNull().default(0),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

export type EnpWalletLedgerEntryType =
	| "no_show_fee"
	| "cancellation_fee"
	| "payout"
	/** Client refund credited to wallet for a quote the ENP collected via e-Snapped. */
	| "esnapped_refund_receivable"

/** Append-only ledger for ENP earnings movements. */
export const enpWalletLedger = createTable(
	"enp_wallet_ledger",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Signed amount: positive = credit, negative = debit. */
		amountPhp: t.integer("amount_php").notNull(),
		balanceAfterPhp: t.integer("balance_after_php").notNull(),
		entryType: t.text("entry_type").notNull().$type<EnpWalletLedgerEntryType>(),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("enp_wallet_ledger_user_id_idx").on(t.userId),
		index("enp_wallet_ledger_entry_type_idx").on(t.entryType),
		index("enp_wallet_ledger_payment_intent_idx").on(t.paymentIntentId),
		index("enp_wallet_ledger_appointment_idx").on(t.appointmentId),
	]
)

export type ClientCancellationFeeDebtReason = "client_cancel" | "client_no_show"
export type ClientCancellationFeeDebtStatus = "pending" | "collected" | "waived"

/**
 * Deferred ₱50 cancellation / no-show fees billed on the client's next paid quote.
 * Credited to the source appointment's ENP when collected.
 */
export const clientCancellationFeeDebts = createTable(
	"client_cancellation_fee_debts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		clientUserId: t
			.text("client_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		sourceAppointmentId: t
			.text("source_appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		amountPhp: t.integer("amount_php").notNull(),
		reason: t.text("reason").notNull().$type<ClientCancellationFeeDebtReason>(),
		status: t.text("status").notNull().default("pending").$type<ClientCancellationFeeDebtStatus>(),
		collectedOnAppointmentId: t
			.text("collected_on_appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("client_cancellation_fee_debts_client_status_idx").on(t.clientUserId, t.status),
		uniqueIndex("client_cancellation_fee_debts_source_uidx").on(t.sourceAppointmentId),
	]
)

/**
 * Per-user-per-workspace Qredit balance (ENP / Lawyer portal; ₱50 = 1 token).
 * Table name is historical — clients do not hold Qredits.
 */
export const clientTokenWallets = createTable(
	"client_token_wallets",
	t => ({
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Personal or firm sub-org this Qredit balance belongs to. */
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		/**
		 * Spendable Qredits. When Billeroo is configured this is
		 * `min(purchasedTokens, billerooAvailable) + bonusTokens`, recomputed on each Billeroo sync.
		 * One decimal place supported (e.g. 2.5 for OFW consultation promo).
		 */
		availableTokens: t.doublePrecision("available_tokens").notNull().default(0),
		/** Outstanding unpaid session token charges. */
		tokenDebt: t.doublePrecision("token_debt").notNull().default(0),
		/**
		 * Local-only Qredits (signup bonus, admin codes, cancel credits, reversals, firm grants):
		 * never vouchers on Billeroo, spent first.
		 */
		bonusTokens: t.doublePrecision("bonus_tokens").notNull().default(0),
		/**
		 * Billeroo-paid Qredits not yet spent, approved or not. Anything above the Billeroo
		 * voucher count is pending AltPayNet approval and not spendable.
		 */
		purchasedTokens: t.doublePrecision("purchased_tokens").notNull().default(0),
		/** Postpaid Qredits spent past the balance in the current period and not yet on a statement. */
		postpaidUnbilledTokens: t.doublePrecision("postpaid_unbilled_tokens").notNull().default(0),
		/** Set while a postpaid statement is overdue; the wallet follows prepaid rules until cleared. */
		postpaidSuspendedAt: t.timestamp("postpaid_suspended_at"),
		/** Per-wallet postpaid credit limit; null uses `platformModuleFlags.postpaidDefaultCreditLimitTokens`. */
		postpaidCreditLimitTokens: t.integer("postpaid_credit_limit_tokens"),
		/** Set when the 80% limit warning was sent; cleared once usage drops back below 80%. */
		postpaidLimitWarnedAt: t.timestamp("postpaid_limit_warned_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.userId, t.workspaceSubOrgId] }),
		index("client_token_wallets_workspace_sub_org_id_idx").on(t.workspaceSubOrgId),
	]
)

export type ClientTokenLedgerEntryType =
	| "purchase"
	| "signup_bonus"
	| "kyc"
	| "session_fee"
	| "session_liveness"
	| "session_documents"
	| "session_livekit"
	| "session_kyc"
	| "session_time"
	| "debt_repay"
	| "wallet_migration"
	| "cancel_credit"
	| "cancel_credit_migration"
	| "quote_apply"
	| "quote_apply_reversal"
	| "hearing_apply"
	| "sub_org_grant"
	| "storage_upgrade"
	| "ren_reschedule"
	| "enp_full_cancellation"
	| "enp_reschedule"
	/** RON-146: 1 Qredit when the originating ENP accepts a reproduction request. */
	| "notarial_request_processing"
	| "voucher_redeem"
	| "billeroo_sync"
	| "postpaid_settlement"
	| "signup_bonus_forfeit"
	| "admin_grant"

export type PostpaidStatementStatus =
	| "pending_issue"
	| "issued"
	| "overdue"
	| "paid"
	| "settled"
	| "void"

/** Who is billed for the statement: the ENP personally, or the firm admin for firm-workspace usage. */
export type PostpaidBillingScope = "personal" | "firm"

/** Monthly bill for postpaid Qredit usage (personal ENP wallet or firm-rolled firm-workspace usage). */
export const postpaidStatements = createTable(
	"postpaid_statements",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/**
		 * Payer / notification recipient.
		 * Personal bills: the ENP. Firm bills: the firm `sub_orgs.owner_id`.
		 */
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		/**
		 * `personal` — one ENP wallet. `firm` — all firm-workspace ENP usage for this firm,
		 * billed to the firm admin (`userId` = owner).
		 */
		billingScope: t
			.text("billing_scope")
			.notNull()
			.default("personal")
			.$type<PostpaidBillingScope>(),
		/** Inclusive start of the billed month (Asia/Manila midnight, stored as UTC). */
		periodStart: t.timestamp("period_start").notNull(),
		/** Exclusive end of the billed month. */
		periodEnd: t.timestamp("period_end").notNull(),
		usageTokens: t.integer("usage_tokens").notNull(),
		/** Net pesos before VAT (usageTokens × TOKEN_PHP_PER_TOKEN). */
		subtotalPhp: t.integer("subtotal_php").notNull().default(0),
		/** 12% VAT on subtotalPhp. */
		vatPhp: t.integer("vat_php").notNull().default(0),
		/** VAT-inclusive total owed (subtotalPhp + vatPhp). */
		amountPhp: t.integer("amount_php").notNull(),
		/** Pesos confirmed from bank-transfer proofs so far (may be partial). */
		amountPaidPhp: t.integer("amount_paid_php").notNull().default(0),
		status: t.text("status").notNull().default("pending_issue").$type<PostpaidStatementStatus>(),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		billerooInvoiceReference: t.text("billeroo_invoice_reference"),
		issuedAt: t.timestamp("issued_at"),
		dueAt: t.timestamp("due_at"),
		paidAt: t.timestamp("paid_at"),
		settledAt: t.timestamp("settled_at"),
		/** Last time the "due soon" reminder was sent, so the daily job sends it once. */
		reminderSentAt: t.timestamp("reminder_sent_at"),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("postpaid_statements_wallet_period_uidx").on(
			t.userId,
			t.workspaceSubOrgId,
			t.periodStart
		),
		index("postpaid_statements_status_idx").on(t.status, t.dueAt),
		index("postpaid_statements_payment_intent_idx").on(t.paymentIntentId),
		index("postpaid_statements_firm_period_idx").on(
			t.workspaceSubOrgId,
			t.periodStart,
			t.billingScope
		),
	]
)

export type PostpaidReloadRequestStatus = "pending" | "approved" | "rejected" | "cancelled"

/** ENP request to raise their postpaid credit limit; approval adds the Qredits to the wallet's limit. */
export const postpaidReloadRequests = createTable(
	"postpaid_reload_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		requestedTokens: t.integer("requested_tokens").notNull(),
		/** Qredits actually added on approval (the admin may change the amount). */
		approvedTokens: t.integer("approved_tokens"),
		status: t.text("status").notNull().default("pending").$type<PostpaidReloadRequestStatus>(),
		limitBeforeTokens: t.integer("limit_before_tokens"),
		limitAfterTokens: t.integer("limit_after_tokens"),
		decidedByUserId: t
			.text("decided_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		decidedAt: t.timestamp("decided_at"),
		rejectedReason: t.text("rejected_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("postpaid_reload_requests_status_idx").on(t.status, t.createdAt),
		uniqueIndex("postpaid_reload_requests_open_uidx")
			.on(t.userId, t.workspaceSubOrgId)
			.where(sql`${t.status} = 'pending'`),
	]
)

/** Super-admin issued single-use codes that grant Qredits to an ENP's personal wallet. */
export const qreditVouchers = createTable(
	"qredit_vouchers",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/** 6-char uppercase code (unambiguous alphabet). */
		code: t.text("code").notNull(),
		qredits: t.integer("qredits").notNull(),
		/** Codes generated together share a batch id. */
		batchId: t.text("batch_id").notNull(),
		label: t.text("label"),
		createdByUserId: t.text("created_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		redeemedByUserId: t.text("redeemed_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		redeemedAt: t.timestamp("redeemed_at"),
		revokedAt: t.timestamp("revoked_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("qredit_vouchers_code_uidx").on(t.code),
		index("qredit_vouchers_batch_id_idx").on(t.batchId),
		index("qredit_vouchers_created_at_idx").on(t.createdAt),
	]
)

/** Append-only ledger for user token movements (client or ENP). */
export const clientTokenLedger = createTable(
	"client_token_ledger",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "set null" }),
		/** Signed amount: positive = credit, negative = debit. One decimal place supported. */
		amountTokens: t.doublePrecision("amount_tokens").notNull(),
		balanceAfterTokens: t.doublePrecision("balance_after_tokens").notNull(),
		entryType: t.text("entry_type").notNull().$type<ClientTokenLedgerEntryType>(),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		appointmentId: t
			.text("appointment_id")
			.references((): AnyPgColumn => appointments.id, { onDelete: "set null" }),
		hypervergeTransactionId: t
			.text("hyperverge_transaction_id")
			.references(() => hypervergeTransactions.id, { onDelete: "set null" }),
		/** Original PHP value represented by a reusable cancelled-booking credit row. */
		creditValuePhp: t.integer("credit_value_php"),
		/** Remaining PHP value still reusable on future quotes for credit rows. */
		remainingValuePhp: t.integer("remaining_value_php"),
		sourceLedgerId: t
			.text("source_ledger_id")
			.references((): AnyPgColumn => clientTokenLedger.id, { onDelete: "set null" }),
		/** Part of this debit that went to postpaid usage instead of the balance. */
		postpaidTokens: t.doublePrecision("postpaid_tokens").notNull().default(0),
		/** Statement that billed `postpaidTokens`; null while the usage is unbilled. */
		postpaidStatementId: t
			.text("postpaid_statement_id")
			.references(() => postpaidStatements.id, { onDelete: "set null" }),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("client_token_ledger_user_id_idx").on(t.userId),
		index("client_token_ledger_postpaid_idx").on(
			t.userId,
			t.workspaceSubOrgId,
			t.postpaidStatementId
		),
		index("client_token_ledger_workspace_sub_org_id_idx").on(t.workspaceSubOrgId),
		index("client_token_ledger_entry_type_idx").on(t.entryType),
		uniqueIndex("client_token_ledger_payment_intent_uidx").on(t.paymentIntentId),
		uniqueIndex("client_token_ledger_appt_user_type_uidx")
			.on(t.appointmentId, t.userId, t.entryType)
			.where(
				sql`${t.appointmentId} is not null and ${t.entryType} in ('session_fee', 'session_liveness', 'session_documents', 'session_livekit', 'session_kyc')`
			),
		uniqueIndex("client_token_ledger_hyperverge_txn_uidx").on(t.hypervergeTransactionId),
		uniqueIndex("client_token_ledger_signup_bonus_uidx")
			.on(t.userId)
			.where(sql`${t.entryType} = 'signup_bonus'`),
		uniqueIndex("client_token_ledger_signup_bonus_forfeit_uidx")
			.on(t.userId)
			.where(sql`${t.entryType} = 'signup_bonus_forfeit'`),
		index("client_token_ledger_remaining_value_idx").on(t.userId, t.entryType, t.createdAt),
		index("client_token_ledger_billeroo_redeem_ref_idx")
			.on(sql`(${t.metadata} ->> 'billerooRedeemReference')`)
			.where(sql`${t.metadata} ->> 'billerooRedeemReference' is not null`),
	]
)

export type PostpaidWaiveRequestStatus = "pending" | "approved" | "rejected" | "cancelled"

/**
 * ENP request to waive the billable postpaid portion of one usage ledger row.
 * Superadmin approval zeros `client_token_ledger.postpaid_tokens` and adjusts unbilled/statement totals.
 */
export const postpaidWaiveRequests = createTable(
	"postpaid_waive_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		ledgerEntryId: t
			.text("ledger_entry_id")
			.notNull()
			.references(() => clientTokenLedger.id, { onDelete: "cascade" }),
		/** Snapshot of `postpaid_tokens` on the ledger row at request time. */
		requestedTokens: t.integer("requested_tokens").notNull(),
		status: t.text("status").notNull().default("pending").$type<PostpaidWaiveRequestStatus>(),
		reason: t.text("reason").notNull(),
		/** ENP asserts they already refunded the client out-of-band. */
		enpRefundedClient: t.boolean("enp_refunded_client").notNull().default(false),
		/** Proof of that client refund (required when `enpRefundedClient` is true). */
		refundProofFileObjectId: t
			.text("refund_proof_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		decidedByUserId: t
			.text("decided_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		decidedAt: t.timestamp("decided_at"),
		/** Admin remarks recorded when approving (shown to the ENP). */
		approvedReason: t.text("approved_reason"),
		rejectedReason: t.text("rejected_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("postpaid_waive_requests_status_idx").on(t.status, t.createdAt),
		index("postpaid_waive_requests_ledger_idx").on(t.ledgerEntryId),
		uniqueIndex("postpaid_waive_requests_ledger_active_uidx")
			.on(t.ledgerEntryId)
			.where(sql`${t.status} in ('pending', 'approved')`),
	]
)

/** Shared token inventory for a firm sub-org (stocked by the sub-org admin, granted to member ENPs). */
export const subOrgTokenWallets = createTable("sub_org_token_wallets", t => ({
	subOrgId: t
		.text("sub_org_id")
		.primaryKey()
		.references(() => subOrgs.id, { onDelete: "cascade" }),
	availableTokens: t.integer("available_tokens").notNull().default(0),
	/**
	 * Firm-wide postpaid credit limit for firm-workspace ENP spends.
	 * Null uses `platformModuleFlags.postpaidDefaultCreditLimitTokens`.
	 */
	postpaidCreditLimitTokens: t.integer("postpaid_credit_limit_tokens"),
	/** Set when the firm-level 80% limit warning was sent; cleared below 80%. */
	postpaidLimitWarnedAt: t.timestamp("postpaid_limit_warned_at"),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

export type SubOrgTokenAllocationRequestStatus =
	| "pending"
	| "quoted"
	| "rejected"
	| "cancelled"
	| "paid"
	| "approved"

/** Sub-org admin request for tokens from the NotarioPH pool; superadmin approves and transfers. */
export const subOrgTokenAllocationRequests = createTable(
	"sub_org_token_allocation_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		requestedByUserId: t
			.text("requested_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		requestedTokens: t.integer("requested_tokens").notNull(),
		quotedAmountPhp: t.integer("quoted_amount_php"),
		quotedByUserId: t
			.text("quoted_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		quotedAt: t.timestamp("quoted_at"),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<SubOrgTokenAllocationRequestStatus>(),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		rejectedReason: t.text("rejected_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("sub_org_token_allocation_requests_sub_org_id_idx").on(t.subOrgId),
		index("sub_org_token_allocation_requests_status_idx").on(t.status),
		uniqueIndex("sub_org_token_allocation_requests_open_uidx")
			.on(t.subOrgId)
			.where(sql`${t.status} = 'pending'`),
		index("sub_org_token_allocation_requests_payment_intent_idx").on(t.paymentIntentId),
	]
)

export type EnpTokenGrantRequestStatus = "pending" | "approved" | "rejected" | "cancelled"

/** Firm ENP request for tokens from their sub-org admin (filled from the org inventory). */
export const enpTokenGrantRequests = createTable(
	"enp_token_grant_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		requestedTokens: t.integer("requested_tokens").notNull(),
		status: t.text("status").notNull().default("pending").$type<EnpTokenGrantRequestStatus>(),
		decidedByUserId: t
			.text("decided_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		decidedAt: t.timestamp("decided_at"),
		rejectedReason: t.text("rejected_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enp_token_grant_requests_sub_org_id_idx").on(t.subOrgId),
		index("enp_token_grant_requests_enp_user_id_idx").on(t.enpUserId),
		index("enp_token_grant_requests_status_idx").on(t.status),
		uniqueIndex("enp_token_grant_requests_open_uidx")
			.on(t.enpUserId)
			.where(sql`${t.status} = 'pending'`),
	]
)

export type SubOrgTokenLedgerEntryType = "allocation_purchase" | "enp_grant" | "enp_grant_reversal"

/** Append-only ledger for sub-org token inventory movements. */
export const subOrgTokenLedger = createTable(
	"sub_org_token_ledger",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		amountTokens: t.integer("amount_tokens").notNull(),
		balanceAfterTokens: t.integer("balance_after_tokens").notNull(),
		entryType: t.text("entry_type").notNull().$type<SubOrgTokenLedgerEntryType>(),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		allocationRequestId: t
			.text("allocation_request_id")
			.references(() => subOrgTokenAllocationRequests.id, { onDelete: "set null" }),
		grantRequestId: t
			.text("grant_request_id")
			.references(() => enpTokenGrantRequests.id, { onDelete: "set null" }),
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		enpUserId: t.text("enp_user_id").references(() => users.id, { onDelete: "set null" }),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("sub_org_token_ledger_sub_org_id_idx").on(t.subOrgId),
		index("sub_org_token_ledger_entry_type_idx").on(t.entryType),
		uniqueIndex("sub_org_token_ledger_payment_intent_uidx").on(t.paymentIntentId),
	]
)

/** Singleton warehouse inventory (source of tokens supplied to NotarioPH). */
export const WAREHOUSE_TOKEN_WALLET_ID = "default"

export const warehouseTokenWallets = createTable("warehouse_token_wallets", t => ({
	id: t.text("id").primaryKey().default(WAREHOUSE_TOKEN_WALLET_ID),
	availableTokens: t.integer("available_tokens").notNull().default(0),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

/** Singleton NotarioPH (superadmin) token inventory, stocked by the warehouse. */
export const PLATFORM_TOKEN_WALLET_ID = "notarioph"

export const platformTokenWallets = createTable("platform_token_wallets", t => ({
	id: t.text("id").primaryKey().default(PLATFORM_TOKEN_WALLET_ID),
	availableTokens: t.integer("available_tokens").notNull().default(0),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

export type PlatformTokenSupplyRequestStatus = "pending" | "approved" | "rejected" | "cancelled"

/** Superadmin request for tokens from the warehouse. */
export const platformTokenSupplyRequests = createTable(
	"platform_token_supply_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		requestedByUserId: t
			.text("requested_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		requestedTokens: t.integer("requested_tokens").notNull(),
		status: t.text("status").notNull().default("pending").$type<PlatformTokenSupplyRequestStatus>(),
		decidedByUserId: t
			.text("decided_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		decidedAt: t.timestamp("decided_at"),
		rejectedReason: t.text("rejected_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("platform_token_supply_requests_status_idx").on(t.status),
		index("platform_token_supply_requests_requested_by_idx").on(t.requestedByUserId),
	]
)

export type WarehouseTokenLedgerEntryType = "mint" | "supply" | "supply_reversal"

export const warehouseTokenLedger = createTable(
	"warehouse_token_ledger",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		amountTokens: t.integer("amount_tokens").notNull(),
		balanceAfterTokens: t.integer("balance_after_tokens").notNull(),
		entryType: t.text("entry_type").notNull().$type<WarehouseTokenLedgerEntryType>(),
		supplyRequestId: t
			.text("supply_request_id")
			.references(() => platformTokenSupplyRequests.id, { onDelete: "set null" }),
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("warehouse_token_ledger_entry_type_idx").on(t.entryType),
		index("warehouse_token_ledger_created_at_idx").on(t.createdAt),
		uniqueIndex("warehouse_token_ledger_supply_request_uidx")
			.on(t.supplyRequestId)
			.where(sql`${t.supplyRequestId} is not null`),
	]
)

export type PlatformTokenLedgerEntryType = "warehouse_supply" | "sub_org_allocation"

export const platformTokenLedger = createTable(
	"platform_token_ledger",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		amountTokens: t.integer("amount_tokens").notNull(),
		balanceAfterTokens: t.integer("balance_after_tokens").notNull(),
		entryType: t.text("entry_type").notNull().$type<PlatformTokenLedgerEntryType>(),
		supplyRequestId: t
			.text("supply_request_id")
			.references(() => platformTokenSupplyRequests.id, { onDelete: "set null" }),
		allocationRequestId: t
			.text("allocation_request_id")
			.references(() => subOrgTokenAllocationRequests.id, { onDelete: "set null" }),
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		metadata: t.jsonb("metadata").$type<Record<string, unknown> | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("platform_token_ledger_entry_type_idx").on(t.entryType),
		index("platform_token_ledger_created_at_idx").on(t.createdAt),
		uniqueIndex("platform_token_ledger_supply_request_uidx")
			.on(t.supplyRequestId)
			.where(sql`${t.supplyRequestId} is not null`),
		uniqueIndex("platform_token_ledger_allocation_uidx")
			.on(t.allocationRequestId)
			.where(sql`${t.allocationRequestId} is not null`),
	]
)

export const examVersions = createTable(
	"exam_versions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		title: t.text("title").notNull(),
		durationMinutes: t.integer("duration_minutes").notNull().default(60),
		passingScorePct: t.integer("passing_score_pct").notNull().default(70),
		sectionCount: t.integer("section_count").notNull().default(5),
		questionsPerSection: t.integer("questions_per_section").notNull().default(10),
		isActive: t.boolean("is_active").notNull().default(true),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [index("exam_versions_is_active_idx").on(t.isActive)]
)

export const examQuestions = createTable(
	"exam_questions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		examVersionId: t
			.text("exam_version_id")
			.notNull()
			.references(() => examVersions.id, { onDelete: "cascade" }),
		legacyStableId: t.text("legacy_stable_id").notNull(),
		sectionIndex: t.integer("section_index").notNull(),
		displayOrder: t.integer("display_order").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("exam_questions_version_idx").on(t.examVersionId),
		uniqueIndex("exam_questions_version_stable_uidx").on(t.examVersionId, t.legacyStableId),
	]
)

export const examQuestionRevisions = createTable(
	"exam_question_revisions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		questionId: t
			.text("question_id")
			.notNull()
			.references(() => examQuestions.id, { onDelete: "cascade" }),
		promptText: t.text("prompt_text").notNull(),
		choicesJson: t.jsonb("choices_json").notNull().$type<[string, string, string, string]>(),
		correctChoiceIndex: t.integer("correct_choice_index").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [index("exam_question_revisions_question_idx").on(t.questionId)]
)

export const examAttempts = createTable(
	"exam_attempts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		examVersionId: t
			.text("exam_version_id")
			.notNull()
			.references(() => examVersions.id, { onDelete: "restrict" }),
		status: t
			.text("status")
			.notNull()
			.default("in_progress")
			.$type<"in_progress" | "submitted" | "expired" | "abandoned">(),
		startedAt: t.timestamp("started_at").notNull().defaultNow(),
		expiresAt: t.timestamp("expires_at").notNull(),
		resumeTokenHash: t.text("resume_token_hash"),
		resumeUsed: t.boolean("resume_used").notNull().default(false),
		sectionsCompleted: t.integer("sections_completed").notNull().default(0),
		score: t.integer("score"),
		passed: t.boolean("passed"),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		completedAt: t.timestamp("completed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("exam_attempts_user_id_idx").on(t.userId),
		index("exam_attempts_version_idx").on(t.examVersionId),
		index("exam_attempts_status_idx").on(t.status),
	]
)

// ============================================================================
// APPOINTMENTS (E4)
// ============================================================================

export const appointments = createTable(
	"appointments",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		clientUserId: t
			.text("client_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		/** Personal or firm workspace this booking belongs to (client active context at create). */
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "set null" }),
		/** The ENP's firm when the job was created (T-014); keeps pool jobs visible to the ENP's firm. */
		enpFirmSubOrgId: t
			.text("enp_firm_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "set null" }),
		/** Why this client/ENP pair was allowed at create (T-014). Null on jobs created before T-014. */
		pairingBasis: t.text("pairing_basis").$type<JobPairingBasis>(),
		title: t.text("title").notNull(),
		description: t.text("description"),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<
				"pending" | "quote_sent" | "confirmed" | "in_session" | "ended" | "declined" | "cancelled"
			>(),
		scheduledAt: t.timestamp("scheduled_at").notNull(),
		durationMinutes: t.integer("duration_minutes").notNull().default(60),
		location: t.text("location"),
		meetingUrl: t.text("meeting_url"),
		notes: t.text("notes"),
		kind: t
			.text("kind")
			.notNull()
			.default("standard")
			.$type<"standard" | "quicksign" | "commission_hearing">(),
		notarizationType: t
			.text("notarization_type")
			.notNull()
			.$type<
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
				| "inspection_request"
				| "reproduction_request"
			>(),
		sessionMode: t.text("session_mode").notNull().$type<"remote" | "in_person" | "hybrid">(),
		/**
		 * Hybrid only: booking principal appearance preference (in_person | remote).
		 * Null for remote / in-person sessions.
		 */
		clientAppearanceMode: t.text("client_appearance_mode").$type<"in_person" | "remote" | null>(),
		/** Hybrid only: the ENP's own IEN/REN choice (video is still required if any signer is REN). */
		enpAppearanceMode: t.text("enp_appearance_mode").$type<"in_person" | "remote" | null>(),
		/** Hybrid: when the booking client's IEN signing link was emailed/messaged (cleared on REN). */
		hybridClientLinkSentAt: t.timestamp("hybrid_client_link_sent_at"),
		/** Hybrid: set when the ENP confirms plotting is done; signer IEN/REN modes are frozen after. */
		hybridSignersLockedAt: t.timestamp("hybrid_signers_locked_at"),
		/** Notarization (DocOnChain/signing) vs consultation (view-only documents in REN). */
		appointmentPurpose: t
			.text("appointment_purpose")
			.notNull()
			.default("notarization")
			.$type<"notarization" | "consultation">(),
		/** Client opted into LiveKit room recording (requires their tab/screen share in REN). */
		clientRecordingRequested: t.boolean("client_recording_requested").notNull().default(false),
		/** ENP opted into LiveKit room recording (requires their tab/screen share in REN). */
		enpRecordingRequested: t.boolean("enp_recording_requested").notNull().default(false),
		declineReason: t.text("decline_reason"),
		/** Who cancelled the appointment when status is cancelled. */
		cancelledBy: t.text("cancelled_by").$type<"client" | "enp" | null>(),
		/**
		 * Stable cancel-reason code for analytics (e.g. schedule_conflict, other).
		 * Human-readable text stays in decline_reason.
		 */
		cancelReasonCode: t.text("cancel_reason_code"),
		/** Set when a secretary closes an ENP cancellation without requesting reassignment. */
		reassignmentClosedAt: t.timestamp("reassignment_closed_at"),
		/** When the ENP sent a per-document booking quote to the client. */
		quoteSentAt: t.timestamp("quote_sent_at"),
		/**
		 * When the client must finish paying. Null until the ENP starts a deadline, so a quote
		 * stays open with no countdown.
		 */
		quoteExpiresAt: t.timestamp("quote_expires_at"),
		/** ENP VAT status captured when the quote was sent; drives VAT on the client total. */
		quoteVatApplied: t.boolean("quote_vat_applied").notNull().default(false),
		quoteNotes: t.text("quote_notes"),
		/** Secretary the client should call after uploading proof of payment. */
		quoteSecretaryName: t.text("quote_secretary_name"),
		quoteSecretaryPhone: t.text("quote_secretary_phone"),
		/**
		 * Fee the client already paid outside QLegal when the platform quote total is ₱0.
		 * Not charged again on the platform.
		 */
		quoteExternalPaidFeePhp: t.integer("quote_external_paid_fee_php"),
		/**
		 * Company billing account drawn for a billing-arrangement (monthly retainer) quote.
		 * Points at `client_billing_accounts.id` for a company-scoped account.
		 */
		quoteBillingCompanyId: t
			.text("quote_billing_company_id")
			.references(() => clientBillingAccounts.id, { onDelete: "set null" }),
		/**
		 * `paymongo` bills via platform PayMongo payment links; `altpaynet` via e-Snapped e-invoice;
		 * `external` means the client pays the ENP directly; `cash` means the client pays the notary
		 * in cash; `billing_arrangement` is ₱0 on the platform and paid outside QLegal; `waived`
		 * collects nothing and records ₱0 on the notarial book.
		 * Null = ENP left the method open for the client to choose after quote send.
		 */
		quotePaymentChannel: t
			.text("quote_payment_channel")
			.default("altpaynet")
			.$type<
				"paymongo" | "altpaynet" | "external" | "cash" | "billing_arrangement" | "waived" | null
			>(),
		/** How the client committed to pay session fees when accepting the booking quote. */
		bookingPaymentMethod: t
			.text("booking_payment_method")
			.$type<"cash" | "online" | "billed" | "waived" | null>(),
		/**
		 * Staff (sales/superadmin) who created an OFW/international consultation booking.
		 * Null for client/ENP/secretary-created appointments.
		 */
		scheduledByUserId: t
			.text("scheduled_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/**
		 * Multiplier on consultation *time* Qredits (e.g. 0.5 for sales OFW promo).
		 * Null means full price (1.0). Add-ons are not multiplied.
		 */
		qreditTimeMultiplier: t.doublePrecision("qredit_time_multiplier"),
		/**
		 * Explicit client location for Qredit rate. Staff OFW bookings force false.
		 * Null falls back to upload-audit / PH default on other paths.
		 */
		clientIsInPhilippines: t.boolean("client_is_in_philippines"),
		/** Origin of the booking for analytics (e.g. sales_ofw_international). */
		bookingSource: t.text("booking_source").$type<"sales_ofw_international" | null>(),
		confirmedAt: t.timestamp("confirmed_at"),
		/** Last time the ENP moved this booking's signer schedule after it was set. */
		rescheduledAt: t.timestamp("rescheduled_at"),
		/** Assigned ENP saved View Details (eDST receipts); gates starting a session with an IEN leg. */
		detailsReviewedAt: t.timestamp("details_reviewed_at"),
		canStart: t.boolean("can_start").notNull().default(false),
		canRejoin: t.boolean("can_rejoin").notNull().default(false),
		/** Section 4 ENB principal e-sign phase before session may end. */
		enbSigningStatus: t
			.text("enb_signing_status")
			.notNull()
			.default("not_started")
			.$type<"not_started" | "active" | "completed">(),
		enbSigningStartedAt: t.timestamp("enb_signing_started_at"),
		enbSigningCompletedAt: t.timestamp("enb_signing_completed_at"),
		/** IEN ENB: witness signing-link emails sent after principal ENB entries are signed. */
		enbWitnessInvitesSentAt: t.timestamp("enb_witness_invites_sent_at"),
		/** Client-declared total signers in session (includes ENP + principal + co-signers). */
		expectedSessionSignerCount: t.integer("expected_session_signer_count").notNull().default(2),
		/** ENP-assigned role for each expected session signer (enp, principal, witness). */
		sessionSignerRoles: t
			.jsonb("session_signer_roles")
			.notNull()
			.default(sql`'["enp","principal"]'::jsonb`)
			.$type<("enp" | "principal" | "witness")[]>(),
		/**
		 * Per-signer role + schedule for when they sign.
		 * Empty until a quote sets slots; otherwise derived from sessionSignerRoles + scheduledAt.
		 */
		sessionSignerSlots: t
			.jsonb("session_signer_slots")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<{ role: "enp" | "principal" | "witness"; scheduledAt: string }[]>(),
		/**
		 * How non-ENP signers join LiveKit. `queued_1to1` admits them one at a time
		 * on remote and hybrid video sessions. Default `shared_room` keeps everyone together.
		 */
		signerAdmissionMode: t
			.text("signer_admission_mode")
			.notNull()
			.default("shared_room")
			.$type<"shared_room" | "queued_1to1">(),
		/**
		 * When REN signer schedules differ, child meetings point at the parent booking/quote appointment.
		 */
		parentAppointmentId: t
			.text("parent_appointment_id")
			.references((): AnyPgColumn => appointments.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("appointments_client_user_id_idx").on(t.clientUserId),
		index("appointments_enp_user_id_idx").on(t.enpUserId),
		index("appointments_workspace_sub_org_id_idx").on(t.workspaceSubOrgId),
		index("appointments_enp_firm_sub_org_id_idx").on(t.enpFirmSubOrgId),
		index("appointments_status_idx").on(t.status),
		index("appointments_scheduled_at_idx").on(t.scheduledAt),
		index("appointments_kind_idx").on(t.kind),
		index("appointments_cancel_reason_code_idx").on(t.cancelReasonCode),
		index("appointments_status_cancelled_by_idx").on(t.status, t.cancelledBy),
		index("appointments_parent_appointment_id_idx").on(t.parentAppointmentId),
		index("appointments_scheduled_by_user_id_idx").on(t.scheduledByUserId),
		index("appointments_booking_source_idx").on(t.bookingSource),
	]
)

export type AppointmentReassignmentProposalStatus =
	| "pending"
	| "accepted"
	| "denied"
	| "withdrawn"
	| "expired"

export const appointmentReassignmentProposals = createTable(
	"appointment_reassignment_proposals",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		originalEnpUserId: t
			.text("original_enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		proposedEnpUserId: t
			.text("proposed_enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		requestedByUserId: t
			.text("requested_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<AppointmentReassignmentProposalStatus>(),
		secretaryNote: t.text("secretary_note"),
		clientDecisionReason: t.text("client_decision_reason"),
		acceptedReplacementAppointmentId: t
			.text("accepted_replacement_appointment_id")
			.references((): AnyPgColumn => appointments.id, { onDelete: "set null" }),
		decidedByUserId: t.text("decided_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		decidedAt: t.timestamp("decided_at"),
		expiresAt: t.timestamp("expires_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("appointment_reassignment_proposals_appointment_idx").on(t.appointmentId),
		index("appointment_reassignment_proposals_original_enp_idx").on(t.originalEnpUserId),
		index("appointment_reassignment_proposals_proposed_enp_idx").on(t.proposedEnpUserId),
		index("appointment_reassignment_proposals_requested_by_idx").on(t.requestedByUserId),
		index("appointment_reassignment_proposals_status_idx").on(t.status),
		uniqueIndex("appointment_reassignment_proposals_pending_appointment_uidx")
			.on(t.appointmentId)
			.where(sql`${t.status} = 'pending'`),
	]
)

/** Per-appointment HyperVerge hosted liveness face auth (`workflow_liveness_faceauth`). */
export const livenessValidations = createTable(
	"liveness_validations",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		transactionId: t.text("transaction_id").notNull().unique(),
		attemptNumber: t.integer("attempt_number").notNull().default(1),
		status: t.text("status").notNull().$type<"pending" | "pass" | "fail">(),
		errorMessage: t.text("error_message"),
		decisionJson: t.jsonb("decision_json"),
		rawResultJson: t.jsonb("raw_result_json"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("liveness_validations_user_id_idx").on(t.userId),
		index("liveness_validations_appointment_id_idx").on(t.appointmentId),
		index("liveness_validations_user_appointment_idx").on(t.userId, t.appointmentId),
	]
)

/**
 * Once-per-calendar-day HyperVerge liveness for ENP / client profiles (Asia/Manila date).
 * Guests continue to use appointment-scoped `liveness_validations`.
 */
export const dailyLivenessValidations = createTable(
	"daily_liveness_validations",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Calendar day in Asia/Manila (`YYYY-MM-DD`) this pass covers. */
		validForDate: t.text("valid_for_date").notNull(),
		transactionId: t.text("transaction_id").notNull().unique(),
		attemptNumber: t.integer("attempt_number").notNull().default(1),
		status: t.text("status").notNull().$type<"pending" | "pass" | "fail">(),
		errorMessage: t.text("error_message"),
		decisionJson: t.jsonb("decision_json"),
		rawResultJson: t.jsonb("raw_result_json"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("daily_liveness_validations_user_id_idx").on(t.userId),
		index("daily_liveness_validations_user_date_idx").on(t.userId, t.validForDate),
	]
)

/**
 * Per-party point-in-time verified presence for the in-person QuickSign presence gate.
 * One current row per (appointmentId, userId) — a fresh capture upserts the row. The
 * haversine distance between the two parties' fresh captures drives the hard mutual gate
 * that blocks signing until both are nearby + liveness-pass.
 */
export const sessionPresenceCaptures = createTable(
	"session_presence_captures",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Captured from the appointment row at gate time. */
		role: t.text("role").notNull().$type<"enp" | "client">(),
		latitude: t.doublePrecision("latitude").notNull(),
		longitude: t.doublePrecision("longitude").notNull(),
		accuracyMeters: t.doublePrecision("accuracy_meters"),
		/** Snapshot booleans at capture time (preconditions verified server-side). */
		locationVerified: t.boolean("location_verified").notNull().default(false),
		livenessPassed: t.boolean("liveness_passed").notNull().default(false),
		/** Distance to the counterpart's latest fresh capture, computed at capture/poll time. */
		distanceToCounterpartM: t.doublePrecision("distance_to_counterpart_m"),
		withinRadius: t.boolean("within_radius"),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<"pending" | "ready" | "stale" | "failed">(),
		capturedAt: t.timestamp("captured_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("session_presence_appt_user_uq").on(t.appointmentId, t.userId),
		index("session_presence_appointment_idx").on(t.appointmentId),
		index("session_presence_captured_at_idx").on(t.capturedAt),
	]
)

export const sessionPresenceAnchors = createTable(
	"session_presence_anchors",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		latitude: t.doublePrecision("latitude").notNull(),
		longitude: t.doublePrecision("longitude").notNull(),
		accuracyMeters: t.doublePrecision("accuracy_meters"),
		locationVerified: t.boolean("location_verified").notNull().default(false),
		livenessPassed: t.boolean("liveness_passed").notNull().default(false),
		status: t.text("status").notNull().default("active").$type<"active" | "stale" | "replaced">(),
		capturedAt: t.timestamp("captured_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("session_presence_anchor_appointment_uq").on(t.appointmentId),
		index("session_presence_anchor_enp_idx").on(t.enpUserId),
		index("session_presence_anchor_captured_at_idx").on(t.capturedAt),
	]
)

// ============================================================================
// QUICKSIGN + DOCONCHAIN (E6)
// ============================================================================

export const quicksignProjects = createTable(
	"quicksign_projects",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		documentFileObjectId: t
			.text("document_file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		title: t.text("title").notNull(),
		description: t.text("description"),
		/** Cancellation audit for zero-fee IEN sessions before an appointment exists. */
		cancelReason: t.text("cancel_reason"),
		cancelReasonCode: t.text("cancel_reason_code"),
		status: t
			.text("status")
			.notNull()
			.default("draft")
			.$type<
				"draft" | "pending_signatures" | "partially_signed" | "completed" | "expired" | "cancelled"
			>(),
		signingMode: t.text("signing_mode").notNull().default("live").$type<"live" | "pre_signed">(),
		doconchainProjectUuid: t.text("doconchain_project_uuid"),
		/** Last DocOnChain webhook project status (`completed` | `signed` | `validated` | raw status). */
		doconchainRemoteStatus: t.text("doconchain_remote_status"),
		/** When we last applied a DocOnChain project webhook for this row. */
		doconchainWebhookReceivedAt: t.timestamp("doconchain_webhook_received_at"),
		/** Last processed DocOnChain event id for this project. */
		doconchainLastEventId: t.text("doconchain_last_event_id"),
		/** Password for opening the sealed notarized PDF (DocOnChain `document_password`). */
		documentPassword: t.text("document_password"),
		/** Sealed notarized PDF copied from DocOnChain vault into our object storage. */
		notarizedFileObjectId: t
			.text("notarized_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		plotCompletedAt: t.timestamp("plot_completed_at"),
		/** When the ENP explicitly saved the meeting signer list via Add Signers. */
		signersConfirmedAt: t.timestamp("signers_confirmed_at"),
		/** IEN live signing: principal turn email/DM sent after ENP anchor capture. */
		principalSigningInviteSentAt: t.timestamp("principal_signing_invite_sent_at"),
		/** IEN live signing: witness turn emails sent after principal signs. */
		witnessSigningInvitesSentAt: t.timestamp("witness_signing_invites_sent_at"),
		/** IEN live signing: ENP turn email sent after principal and witnesses sign. */
		enpSigningInviteSentAt: t.timestamp("enp_signing_invite_sent_at"),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		expiresAt: t.timestamp("expires_at"),
		completedAt: t.timestamp("completed_at"),
		/** Set after principal/witness notarized PDF delivery emails are sent. */
		notarizedPdfEmailedAt: t.timestamp("notarized_pdf_emailed_at"),
		/**
		 * Who runs signing for this project. Null means legacy resolution from existing columns.
		 * New writes pass a JS Date for timestamps; this column is text.
		 */
		signingProvider: t.text("signing_provider").$type<"doconchain" | "docusign" | "qsign" | null>(),
		/** SHA-256 of the stored notarized PDF package. Null until qsign seals it. */
		notarizedPdfSha256: t.text("notarized_pdf_sha256"),
		sealedAt: t.timestamp("sealed_at"),
		/**
		 * T-015: the first sealed package, kept before any corrected copy moves
		 * `notarizedFileObjectId` (which stays THE current pointer every reader joins through).
		 */
		originalNotarizedFileObjectId: t
			.text("original_notarized_file_object_id")
			.references((): AnyPgColumn => fileObjects.id, { onDelete: "restrict" }),
		/** T-015: 0 for the original; N after the Nth published corrected copy. */
		currentRevisionNumber: t.integer("current_revision_number").notNull().default(0),
		/** T-015: when the latest corrected copy was published. Null for the original. */
		revisedAt: t.timestamp("revised_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("quicksign_projects_enp_user_id_idx").on(t.enpUserId),
		index("quicksign_projects_doconchain_uuid_idx").on(t.doconchainProjectUuid),
		index("quicksign_projects_notarized_file_object_id_idx").on(t.notarizedFileObjectId),
		index("quicksign_projects_appointment_id_idx").on(t.appointmentId),
		index("quicksign_projects_doconchain_remote_status_idx").on(t.doconchainRemoteStatus),
		check(
			"quicksign_projects_signing_provider_chk",
			sql`${t.signingProvider} IS NULL OR ${t.signingProvider} IN ('doconchain', 'docusign', 'qsign')`
		),
	]
)

export const quicksignSigners = createTable(
	"quicksign_signers",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		projectId: t
			.text("project_id")
			.notNull()
			.references(() => quicksignProjects.id, { onDelete: "cascade" }),
		firstName: t.text("first_name").notNull(),
		lastName: t.text("last_name").notNull(),
		email: t.text("email").notNull(),
		role: t.text("role").notNull().$type<"principal" | "witness" | "notary">().default("principal"),
		sequenceOrder: t.integer("sequence_order").notNull().default(1),
		/**
		 * The platform user this signer is for, written when a meeting roster syncs
		 * meeting_signature_requests onto the project. A meeting-scope Complete uses it
		 * to stamp `signedAt` here. Null for standalone QuickSign signers and for rows
		 * created before this column existed. Never derive it from `email`.
		 */
		userId: t.text("user_id").references(() => users.id, { onDelete: "set null" }),
		signedAt: t.timestamp("signed_at"),
		/**
		 * Bumped every time this slot is reassigned to a different email (QUA-711).
		 * Ceremony access is only ever granted on the current generation: an invite
		 * token minted for an earlier one can never verify again, because the stored
		 * hash binds the generation (see `lib/signer-invite-token.ts`).
		 */
		accessGeneration: t.integer("access_generation").notNull().default(1),
		/**
		 * Hash of the current invite secret, never the secret itself. Null for slots
		 * that have not been issued a token. Compared with a constant-time helper.
		 */
		inviteTokenHash: t.text("invite_token_hash"),
		inviteTokenIssuedAt: t.timestamp("invite_token_issued_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("quicksign_signers_project_id_idx").on(t.projectId),
		index("quicksign_signers_email_idx").on(t.email),
		index("quicksign_signers_project_user_idx").on(t.projectId, t.userId),
	]
)

export const quicksignProjectDocumentTypes = createTable(
	"quicksign_project_document_types",
	t => ({
		projectId: t
			.text("project_id")
			.notNull()
			.references(() => quicksignProjects.id, { onDelete: "cascade" }),
		enpDocumentTypeId: t
			.text("enp_document_type_id")
			.notNull()
			.references(() => enpDocumentTypes.id, { onDelete: "restrict" }),
		/** Freeze the price at QuickSign creation time for auditability. */
		pricePhpSnapshot: t.integer("price_php_snapshot").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.projectId, t.enpDocumentTypeId] }),
		index("quicksign_project_document_types_project_id_idx").on(t.projectId),
	]
)

/** IEN checkbox acknowledgments captured before DocOnChain signing (ENP, principal, witness). */
export const ienNotarialAttestations = createTable(
	"ien_notarial_attestations",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		quicksignProjectId: t
			.text("quicksign_project_id")
			.notNull()
			.references(() => quicksignProjects.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "cascade" }),
		documentFileObjectId: t
			.text("document_file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		role: t.text("role").notNull().$type<"enp" | "principal" | "witness">(),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		signerEmail: t.text("signer_email").notNull(),
		signerName: t.text("signer_name").notNull().default(""),
		acknowledgmentText: t.text("acknowledgment_text").notNull().default(""),
		confirmedAt: t.timestamp("confirmed_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("ien_notarial_attestations_project_id_idx").on(t.quicksignProjectId),
		index("ien_notarial_attestations_appointment_id_idx").on(t.appointmentId),
		uniqueIndex("ien_notarial_attestations_project_role_user_uidx").on(
			t.quicksignProjectId,
			t.role,
			t.userId
		),
	]
)

export const enpNotarialAttestationTemplates = createTable(
	"enp_notarial_attestation_templates",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		notarizationType: t
			.text("notarization_type")
			.notNull()
			.$type<
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
				| "inspection_request"
				| "reproduction_request"
			>(),
		sessionMode: t.text("session_mode").notNull().$type<"remote" | "in_person" | "hybrid">(),
		signingMode: t.text("signing_mode").notNull().$type<"live" | "pre_signed">(),
		role: t.text("role").notNull().$type<"enp" | "principal" | "witness">(),
		signerCount: t
			.text("signer_count")
			.notNull()
			.default("individual")
			.$type<"individual" | "multiple">(),
		principalCapacity: t
			.text("principal_capacity")
			.notNull()
			.default("individual")
			.$type<"individual" | "representative">(),
		content: t.text("content").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enp_notarial_attestation_templates_enp_user_id_idx").on(t.enpUserId),
		uniqueIndex("enp_notarial_attestation_templates_key_uidx").on(
			t.enpUserId,
			t.notarizationType,
			t.sessionMode,
			t.signingMode,
			t.role,
			t.signerCount,
			t.principalCapacity
		),
	]
)

/** In-session signing state: one row per (appointment, document file, signer user). Status pending | signed. */
export const meetingSignatureRequests = createTable(
	"meeting_signature_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		documentFileObjectId: t
			.text("document_file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "cascade" }),
		signerUserId: t
			.text("signer_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		signerRole: t
			.text("signer_role")
			.notNull()
			.default("principal")
			.$type<"notary" | "principal" | "witness">(),
		/** Hybrid sessions: how this signer appears. Null for IEN-only / REN-only appointments. */
		appearanceMode: t.text("appearance_mode").$type<"in_person" | "remote" | null>(),
		signingOrder: t.integer("signing_order").notNull().default(1),
		status: t.text("status").notNull().default("pending").$type<"pending" | "signed">(),
		signedAt: t.timestamp("signed_at"),
		/** When this signer is allowed to open their signing link (IEN schedule gate). */
		scheduledAt: t.timestamp("scheduled_at"),
		/** Null means legacy resolution from existing columns. */
		signingProvider: t.text("signing_provider").$type<"doconchain" | "docusign" | "qsign" | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("meeting_sig_req_appt_doc_idx").on(t.appointmentId, t.documentFileObjectId),
		check(
			"meeting_sig_req_signing_provider_chk",
			sql`${t.signingProvider} IS NULL OR ${t.signingProvider} IN ('doconchain', 'docusign', 'qsign')`
		),
		uniqueIndex("meeting_sig_req_meeting_doc_signer_uidx").on(
			t.appointmentId,
			t.documentFileObjectId,
			t.signerUserId
		),
	]
)

/** Placed signature, initials, date, or text box for an in-house signing ceremony. */
export const signingDocumentFields = createTable(
	"signing_document_fields",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		quicksignProjectId: t
			.text("quicksign_project_id")
			.references(() => quicksignProjects.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "cascade" }),
		documentFileObjectId: t
			.text("document_file_object_id")
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		quicksignSignerId: t
			.text("quicksign_signer_id")
			.references(() => quicksignSigners.id, { onDelete: "cascade" }),
		signerUserId: t.text("signer_user_id").references(() => users.id, { onDelete: "restrict" }),
		role: t.text("role").notNull().$type<"principal" | "witness" | "notary">(),
		type: t.text("type").notNull().$type<"signature" | "initials" | "date" | "text">(),
		page: t.integer("page").notNull(),
		x: t.doublePrecision("x").notNull(),
		y: t.doublePrecision("y").notNull(),
		width: t.doublePrecision("width").notNull(),
		height: t.doublePrecision("height").notNull(),
		rotation: t.integer("rotation").notNull().default(0),
		label: t.text("label"),
		/**
		 * Server-owned slot role. `notary_certificate_signature` is the locked ink
		 * rectangle on the composed certificate page — placement cannot move it.
		 */
		purpose: t.text("purpose").$type<"notary_certificate_signature" | null>(),
		signatureValue: t.text("signature_value"),
		signatureType: t.text("signature_type"),
		signedAt: t.timestamp("signed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("signing_document_fields_quicksign_project_id_idx").on(t.quicksignProjectId),
		index("signing_document_fields_appointment_doc_idx").on(
			t.appointmentId,
			t.documentFileObjectId
		),
		index("signing_document_fields_quicksign_signer_id_idx").on(t.quicksignSignerId),
		index("signing_document_fields_signer_user_id_idx").on(t.signerUserId),
		check("signing_document_fields_role_chk", sql`${t.role} IN ('principal', 'witness', 'notary')`),
		check(
			"signing_document_fields_type_chk",
			sql`${t.type} IN ('signature', 'initials', 'date', 'text')`
		),
		check(
			"signing_document_fields_purpose_chk",
			sql`${t.purpose} IS NULL OR ${t.purpose} IN ('notary_certificate_signature')`
		),
		check(
			"signing_document_fields_scope_chk",
			sql`(
				(${t.quicksignProjectId} IS NOT NULL AND ${t.appointmentId} IS NULL AND ${t.documentFileObjectId} IS NULL)
				OR (${t.quicksignProjectId} IS NULL AND ${t.appointmentId} IS NOT NULL AND ${t.documentFileObjectId} IS NOT NULL)
			)`
		),
		check(
			"signing_document_fields_signer_chk",
			sql`(${t.quicksignSignerId} IS NOT NULL) <> (${t.signerUserId} IS NOT NULL)`
		),
		uniqueIndex("signing_document_fields_qs_purpose_uidx")
			.on(t.quicksignProjectId, t.purpose)
			.where(sql`${t.purpose} IS NOT NULL AND ${t.quicksignProjectId} IS NOT NULL`),
		uniqueIndex("signing_document_fields_meeting_purpose_uidx")
			.on(t.appointmentId, t.documentFileObjectId, t.purpose)
			.where(
				sql`${t.purpose} IS NOT NULL AND ${t.appointmentId} IS NOT NULL AND ${t.documentFileObjectId} IS NOT NULL`
			),
	]
)

/**
 * Append-only ceremony audit. metadata must not store secrets, keys, or passphrases.
 * Scope ids are deliberately not foreign keys, so audit rows outlive deletion of the
 * project, appointment, or file. actor_user_id stays a foreign key with ON DELETE SET NULL.
 */
export const signingAuditEvents = createTable(
	"signing_audit_events",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		quicksignProjectId: t.text("quicksign_project_id"),
		appointmentId: t.text("appointment_id"),
		documentFileObjectId: t.text("document_file_object_id"),
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		event: t.text("event").notNull().$type<
			| "field_placed"
			| "field_signed"
			| "field_cleared"
			| "fields_batch_signed"
			| "assent_accepted"
			| "declined"
			| "completed"
			| "notarized"
			| "sealed"
			| "fields_confirmed"
			/** The seal rolled back. Written after the transaction, keyed by incident id (QUA-724). */
			| "seal_failed"
			/** A mistyped signer address was corrected and the old recipient revoked (QUA-711). */
			| "signer_email_corrected"
			/** T-015: a Super Admin published a corrected copy of a sealed package. */
			| "revision_published"
			/** T-015: a draft correction was discarded (admin-only History). */
			| "revision_discarded"
			/** T-015: the package was superseded by a corrected copy. */
			| "superseded"
		>(),
		assentVersionId: t.text("assent_version_id"),
		clientTimezone: t.text("client_timezone"),
		metadata: t.jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("signing_audit_events_quicksign_project_id_idx").on(t.quicksignProjectId),
		index("signing_audit_events_appointment_doc_idx").on(t.appointmentId, t.documentFileObjectId),
		index("signing_audit_events_actor_user_id_idx").on(t.actorUserId),
		index("signing_audit_events_created_at_idx").on(t.createdAt),
		check(
			"signing_audit_events_event_chk",
			sql`${t.event} IN ('field_placed', 'field_signed', 'field_cleared', 'fields_batch_signed', 'assent_accepted', 'declined', 'completed', 'notarized', 'sealed', 'fields_confirmed', 'seal_failed', 'signer_email_corrected', 'revision_published', 'revision_discarded', 'superseded')`
		),
		check(
			"signing_audit_events_scope_chk",
			sql`(
				(${t.quicksignProjectId} IS NOT NULL AND ${t.appointmentId} IS NULL AND ${t.documentFileObjectId} IS NULL)
				OR (${t.quicksignProjectId} IS NULL AND ${t.appointmentId} IS NOT NULL AND ${t.documentFileObjectId} IS NOT NULL)
			)`
		),
	]
)

/**
 * A signer's saved mark for "Save for next time" in the qsign ceremony: at most one
 * signature and one initials per user. `value_ciphertext` is the drawn/uploaded image
 * data URL or typed text, sealed with the app envelope key (AES-256-GCM,
 * DATA_ENCRYPTION_KEY); plaintext is never stored. Separate from the ENP's ENB ledger
 * signature (`enp_profiles.ledger_signature_image_data`).
 */
export const userSavedSignatures = createTable(
	"user_saved_signatures",
	t => ({
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		kind: t.text("kind").notNull().$type<"signature" | "initials">(),
		signatureType: t.text("signature_type").notNull().$type<"drawn" | "typed" | "uploaded">(),
		valueCiphertext: t.text("value_ciphertext").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.userId, t.kind] }),
		check("user_saved_signatures_kind_chk", sql`${t.kind} IN ('signature', 'initials')`),
		check(
			"user_saved_signatures_signature_type_chk",
			sql`${t.signatureType} IN ('drawn', 'typed', 'uploaded')`
		),
	]
)

/**
 * Per-package access gate for a qsign-sealed document (one row per sealed PDF).
 *
 * `verificationCode` is the canonical 10-symbol code (no `QS-` prefix or dashes) the
 * certificate QR and its PDF link point at: `{origin}/verify/document/QS-XXXXX-XXXXX`.
 * Legacy packages keep a verification-page password as `passwordHash` (better-auth scrypt)
 * plus optional `passwordCiphertext` (AES-256-GCM under `DATA_ENCRYPTION_KEY`). New seals
 * leave both null: parties and the ENP open via signed-in session; others use the Tier 2
 * email code. The sealed PDF itself is never encrypted or re-saved; that would break its
 * signatures.
 */
export const qsignDocumentAccess = createTable(
	"qsign_document_access",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		verificationCode: t.text("verification_code").notNull(),
		notarizedFileObjectId: t
			.text("notarized_file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "cascade" }),
		/** The project the seal ran for; every project sharing the package resolves to this row. */
		primaryQuicksignProjectId: t
			.text("primary_quicksign_project_id")
			.notNull()
			.references(() => quicksignProjects.id, { onDelete: "cascade" }),
		/** Meeting ceremony scope, so history can read meeting-scoped signing events. */
		appointmentId: t.text("appointment_id"),
		documentFileObjectId: t.text("document_file_object_id"),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		/** SHA-256 hex of the sealed package, as published at seal time. */
		sha256: t.text("sha256").notNull(),
		/**
		 * Legacy verification-page password hash. Null on new seals (passwordless): unlock
		 * by password is unavailable; parties use sign-in and others the Tier 2 email code.
		 */
		passwordHash: t.text("password_hash"),
		/** Null when passwordless, or when `DATA_ENCRYPTION_KEY` was unset outside prod at seal. */
		passwordCiphertext: t.text("password_ciphertext"),
		sealedAt: t.timestamp("sealed_at").notNull(),
		/**
		 * The principal's consent for verifiers (non-parties) to open the full document:
		 * `always` (default, also for rows sealed before this setting existed), `24h` / `1w`
		 * (open until `verifierViewExpiresAt`, then treated as off) or `off`. Parties and the
		 * ENP keep access through their own sign-in whatever this says.
		 */
		verifierViewMode: t
			.text("verifier_view_mode")
			.notNull()
			.default("always")
			.$type<"always" | "24h" | "1w" | "off">(),
		verifierViewExpiresAt: t.timestamp("verifier_view_expires_at"),
		verifierViewChangedAt: t.timestamp("verifier_view_changed_at"),
		verifierViewChangedByUserId: t
			.text("verifier_view_changed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** T-015: 0 for the sealed original, N for the Nth corrected copy. */
		revisionNumber: t.integer("revision_number").notNull().default(0),
		/** T-015: the original's access row for every corrected copy (flat chain); null on the original. */
		rootAccessId: t
			.text("root_access_id")
			.references((): AnyPgColumn => qsignDocumentAccess.id, { onDelete: "restrict" }),
		/** T-015: set once a corrected copy replaced this version. Rows are never deleted. */
		supersededAt: t.timestamp("superseded_at"),
		supersededByAccessId: t
			.text("superseded_by_access_id")
			.references((): AnyPgColumn => qsignDocumentAccess.id, { onDelete: "restrict" }),
		/** T-015: the Super Admin's reason. Never returned by public verification. */
		supersedeReason: t.text("supersede_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("qsign_document_access_verification_code_uidx").on(t.verificationCode),
		uniqueIndex("qsign_document_access_notarized_file_uidx").on(t.notarizedFileObjectId),
		index("qsign_document_access_primary_project_idx").on(t.primaryQuicksignProjectId),
		index("qsign_document_access_enp_user_id_idx").on(t.enpUserId),
		index("qsign_document_access_root_access_id_idx").on(t.rootAccessId),
		index("qsign_document_access_superseded_by_idx").on(t.supersededByAccessId),
		check(
			"qsign_document_access_verifier_view_mode_chk",
			sql`${t.verifierViewMode} IN ('always', '24h', '1w', 'off')`
		),
	]
)

/** T-015: one seal-card override, top-left of the card in displayed page space (PDF pt). */
export type QsignSealCardPosition = { x: number; y: number }

/** T-015: one free-text overlay on a content page (displayed space, top-left origin, PDF pt). */
export type QsignTextOverlay = {
	id: string
	page: number
	x: number
	y: number
	width: number
	height: number
	text: string
	fontSize: number
}

/**
 * T-015: the frozen certificate data of one sealed version (one row per `qsign_document_access`
 * row). `render_input` is the serialized `NotarialRenderInput` (dates as ISO strings, the schema
 * seal placeholder omitted). `seal_cards` / `text_overlays` are that version's effective state.
 */
export const qsignRenderSnapshots = createTable(
	"qsign_render_snapshots",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		accessId: t
			.text("access_id")
			.notNull()
			.references(() => qsignDocumentAccess.id, { onDelete: "restrict" }),
		primaryQuicksignProjectId: t
			.text("primary_quicksign_project_id")
			.notNull()
			.references(() => quicksignProjects.id, { onDelete: "restrict" }),
		source: t.text("source").notNull().$type<"seal" | "backfill" | "revision">(),
		renderInput: t.jsonb("render_input").$type<Record<string, unknown>>().notNull(),
		layoutVersion: t.integer("layout_version").notNull(),
		signerCount: t.integer("signer_count").notNull(),
		notarizedAt: t.timestamp("notarized_at").notNull(),
		fieldTextRendered: t.boolean("field_text_rendered").notNull().default(false),
		sealCards: t
			.jsonb("seal_cards")
			.$type<Record<string, QsignSealCardPosition>>()
			.notNull()
			.default({}),
		textOverlays: t.jsonb("text_overlays").$type<QsignTextOverlay[]>().notNull().default([]),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("qsign_render_snapshots_access_uidx").on(t.accessId),
		index("qsign_render_snapshots_project_idx").on(t.primaryQuicksignProjectId),
		check(
			"qsign_render_snapshots_source_chk",
			sql`${t.source} IN ('seal', 'backfill', 'revision')`
		),
	]
)

/** T-015: the edits a draft carries. Signer ink is never part of it. */
export type NotarizedRevisionOverrides = {
	affiants?: Array<{
		index: number
		fullName?: string
		idType?: string
		idNumber?: string
		issuedOn?: string
		issuedPlace?: string
	}>
	sealCards?: Record<string, QsignSealCardPosition>
	textOverlays?: QsignTextOverlay[]
	includeTextFields?: boolean
}

/** T-015: what changed, computed by the server at publish (and shown in the confirm dialog). */
export type NotarizedRevisionDiff = {
	affiants: Array<{ index: number; field: string; before: string; after: string }>
	sealCards: Array<{
		page: number
		before: QsignSealCardPosition | null
		after: QsignSealCardPosition | null
	}>
	textOverlays: { added: number; removed: number; changed: number }
	system: Array<{ field: string; before: string | null; after: string | null }>
}

/**
 * T-015: a Super Admin's corrected copy of a sealed QSign package. `draft` -> `published` |
 * `discarded`; at most one open draft per project. Published rows are never deleted.
 */
export const notarizedDocumentRevisions = createTable(
	"notarized_document_revisions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		primaryQuicksignProjectId: t
			.text("primary_quicksign_project_id")
			.notNull()
			.references(() => quicksignProjects.id, { onDelete: "restrict" }),
		baseAccessId: t
			.text("base_access_id")
			.notNull()
			.references(() => qsignDocumentAccess.id, { onDelete: "restrict" }),
		revisionNumber: t.integer("revision_number").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("draft")
			.$type<"draft" | "published" | "discarded">(),
		reason: t.text("reason"),
		overrides: t.jsonb("overrides").$type<NotarizedRevisionOverrides>().notNull().default({}),
		diff: t.jsonb("diff").$type<NotarizedRevisionDiff>(),
		draftVersion: t.integer("draft_version").notNull().default(0),
		resultFileObjectId: t
			.text("result_file_object_id")
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		resultAccessId: t
			.text("result_access_id")
			.references(() => qsignDocumentAccess.id, { onDelete: "restrict" }),
		resultSha256: t.text("result_sha256"),
		platformSealed: t.boolean("platform_sealed"),
		padesLevel: t.text("pades_level"),
		pdfaStatus: t.text("pdfa_status"),
		createdByUserId: t
			.text("created_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		publishedByUserId: t
			.text("published_by_user_id")
			.references(() => users.id, { onDelete: "restrict" }),
		publishedAt: t.timestamp("published_at"),
		discardedAt: t.timestamp("discarded_at"),
		deliveredAt: t.timestamp("delivered_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("notarized_document_revisions_project_idx").on(t.primaryQuicksignProjectId),
		uniqueIndex("notarized_document_revisions_project_number_uidx")
			.on(t.primaryQuicksignProjectId, t.revisionNumber)
			.where(sql`${t.status} = 'published'`),
		uniqueIndex("notarized_document_revisions_one_draft_uidx")
			.on(t.primaryQuicksignProjectId)
			.where(sql`${t.status} = 'draft'`),
		index("notarized_document_revisions_created_by_idx").on(t.createdByUserId),
		check(
			"notarized_document_revisions_status_chk",
			sql`${t.status} IN ('draft', 'published', 'discarded')`
		),
		check(
			"notarized_document_revisions_published_chk",
			sql`${t.status} <> 'published' OR (
				${t.reason} IS NOT NULL AND length(btrim(${t.reason})) >= 10
				AND ${t.resultFileObjectId} IS NOT NULL
				AND ${t.resultAccessId} IS NOT NULL
				AND ${t.resultSha256} IS NOT NULL
				AND ${t.publishedByUserId} IS NOT NULL
				AND ${t.publishedAt} IS NOT NULL
			)`
		),
	]
)

/**
 * Every open, view, download and password attempt on a qsign-sealed document, by anyone:
 * signed-in users of any role and guests arriving by QR or link. Append-only.
 */
export const qsignDocumentAccessEvents = createTable(
	"qsign_document_access_events",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		accessId: t
			.text("access_id")
			.notNull()
			.references(() => qsignDocumentAccess.id, { onDelete: "cascade" }),
		event: t
			.text("event")
			.notNull()
			.$type<
				| "password_failed"
				| "password_verified"
				| "opened"
				| "viewed"
				| "downloaded"
				| "certificate_downloaded"
				| "view_setting_changed"
			>(),
		/** Where the access came from (verify page, ENB, QuickSign, meeting, compliance). */
		channel: t
			.text("channel")
			.notNull()
			.$type<"verify_page" | "enb" | "quicksign" | "meeting" | "compliance" | "dashboard">(),
		actorKind: t.text("actor_kind").notNull().$type<"user" | "guest">(),
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		/** Document role (enp, principal, witness) when known, else the app role, else `guest`. */
		actorRole: t.text("actor_role").notNull(),
		actorName: t.text("actor_name"),
		actorEmail: t.text("actor_email"),
		/** Random id minted at unlock; ties a guest's views to one password entry. */
		accessSessionId: t.text("access_session_id"),
		ipAddress: t.text("ip_address"),
		userAgent: t.text("user_agent"),
		/** From edge headers only (cf-ipcountry and similar); no geo-IP lookup. */
		country: t.text("country"),
		region: t.text("region"),
		city: t.text("city"),
		/** Event detail, e.g. `view_setting_changed`: `{ from, to, expiresAt, previousExpiresAt }`. */
		metadata: t.jsonb("metadata").$type<Record<string, unknown>>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("qsign_document_access_events_access_created_idx").on(t.accessId, t.createdAt),
		index("qsign_document_access_events_actor_user_id_idx").on(t.actorUserId),
		check(
			"qsign_document_access_events_event_chk",
			sql`${t.event} IN ('password_failed', 'password_verified', 'opened', 'viewed', 'downloaded', 'certificate_downloaded', 'view_setting_changed')`
		),
		check(
			"qsign_document_access_events_channel_chk",
			sql`${t.channel} IN ('verify_page', 'enb', 'quicksign', 'meeting', 'compliance', 'dashboard')`
		),
		check("qsign_document_access_events_actor_kind_chk", sql`${t.actorKind} IN ('user', 'guest')`),
	]
)

/**
 * The parts of a declared verifier identity (SC QR V3 "Verify Your Identity") kept beside
 * the type / full name / email columns: stored in `qsign_verification_code_requests
 * .verifier_identity` and as `metadata.identity` on access and verification events.
 */
export type QsignVerifierIdentityDetails = {
	organizationName: string | null
	givenName: string
	middleName: string | null
	surname: string
	/** ISO time the "information is accurate" confirmation was ticked. */
	confirmedAt: string
}

/**
 * Public (Tier 1) verification trail for qsign-sealed documents, aligned with the Supreme
 * Court "Uniform Verification - Electronically Notarized Document" proposal (QR V3).
 *
 * One row per verification step. `sessionId` (`V-YYYYMMDD-XXXXX`, PHT date) is minted at
 * the QR scan / code entry and is carried by every later step of the same verification
 * (the Tier 2 email code, the full-document view), so one session reads as one trail.
 * Scans of unknown codes are kept too (`accessId` null, `scannedCode` as entered).
 * Append-only; location comes from edge headers only (no geo-IP lookup).
 */
export const qsignVerificationEvents = createTable(
	"qsign_verification_events",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		sessionId: t.text("session_id").notNull(),
		/** Null when the scanned code matched no sealed document. */
		accessId: t
			.text("access_id")
			.references(() => qsignDocumentAccess.id, { onDelete: "set null" }),
		/** The code as scanned or typed (normalized when well-formed), max 64 chars. */
		scannedCode: t.text("scanned_code").notNull(),
		/**
		 * Tier 1 scans (`scan_*`), the Tier 2 email one-time-code steps (`code_*`,
		 * `access_denied` when the principal's view setting refused the verifier) and the
		 * document-password steps on the verify page (`password_*`).
		 */
		event: t
			.text("event")
			.notNull()
			.$type<
				| "scan_verified"
				| "scan_not_found"
				| "code_sent"
				| "code_valid"
				| "code_invalid"
				| "access_denied"
				| "password_valid"
				| "password_invalid"
			>(),
		/** How the verifier arrived: QR / printed link, typed on /verify/document, or ENB View. */
		channel: t.text("channel").notNull().$type<"qr_link" | "manual_entry" | "enb">(),
		/** Signed-in user, when the verifier happened to have a session. */
		actorUserId: t.text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
		ipAddress: t.text("ip_address"),
		userAgent: t.text("user_agent"),
		/** Parsed from the User-Agent: `desktop` / `mobile` / `tablet` / `bot` / `unknown`. */
		deviceType: t.text("device_type"),
		browser: t.text("browser"),
		os: t.text("os"),
		country: t.text("country"),
		region: t.text("region"),
		city: t.text("city"),
		/** Tier 2 and password steps: who asked (as they declared it). */
		verifierType: t
			.text("verifier_type")
			.$type<"private_individual" | "company" | "government_agency">(),
		verifierName: t.text("verifier_name"),
		/** Tier 2 only: lowercased email the one-time code went to. */
		verifierEmail: t.text("verifier_email"),
		/**
		 * Event details (e.g. code request id, attempts left, denial reason) and, on Tier 2 and
		 * password steps, `identity`: the declared organization / agency, name parts and the
		 * confirmation time ({@link QsignVerifierIdentityDetails}).
		 */
		metadata: t.jsonb("metadata").$type<Record<string, unknown>>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("qsign_verification_events_access_created_idx").on(t.accessId, t.createdAt),
		index("qsign_verification_events_session_id_idx").on(t.sessionId),
		index("qsign_verification_events_created_at_idx").on(t.createdAt),
		check(
			"qsign_verification_events_event_chk",
			sql`${t.event} IN ('scan_verified', 'scan_not_found', 'code_sent', 'code_valid', 'code_invalid', 'access_denied', 'password_valid', 'password_invalid')`
		),
		check(
			"qsign_verification_events_channel_chk",
			sql`${t.channel} IN ('qr_link', 'manual_entry', 'enb')`
		),
		check(
			"qsign_verification_events_verifier_type_chk",
			sql`${t.verifierType} IS NULL OR ${t.verifierType} IN ('private_individual', 'company', 'government_agency')`
		),
	]
)

/**
 * Tier 2 verification: one email one-time-code request per verifier and document.
 *
 * Only an HMAC of the 6-digit code is stored (keyed from BETTER_AUTH_SECRET and bound to
 * the row id). A resend replaces the hash and restarts the 72-hour validity and the
 * attempt counter. A correct code stays usable until `expires_at` so the verifier can
 * reopen the document; each success mints a short view token.
 */
export const qsignVerificationCodeRequests = createTable(
	"qsign_verification_code_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/** PR1 verification session (`V-YYYYMMDD-XXXXX`) every event of this request is logged under. */
		sessionId: t.text("session_id").notNull(),
		accessId: t
			.text("access_id")
			.notNull()
			.references(() => qsignDocumentAccess.id, { onDelete: "cascade" }),
		verifierType: t
			.text("verifier_type")
			.notNull()
			.$type<"private_individual" | "company" | "government_agency">(),
		verifierName: t.text("verifier_name").notNull(),
		/** Lowercased. */
		verifierEmail: t.text("verifier_email").notNull(),
		/**
		 * The rest of the "Verify Your Identity" form: organization / agency name and the
		 * name parts. Null on requests made before the form asked for them.
		 */
		verifierIdentity: t.jsonb("verifier_identity").$type<QsignVerifierIdentityDetails>(),
		/** When the verifier ticked the accuracy attestation. */
		attestedAt: t.timestamp("attested_at").notNull(),
		codeHash: t.text("code_hash").notNull(),
		/** Wrong guesses against the current code (reset on resend). */
		attempts: t.integer("attempts").notNull().default(0),
		sendCount: t.integer("send_count").notNull().default(1),
		lastSentAt: t.timestamp("last_sent_at").notNull(),
		expiresAt: t.timestamp("expires_at").notNull(),
		/** First correct code entry. */
		verifiedAt: t.timestamp("verified_at"),
		/** When the principal(s) were emailed that this verifier viewed the document. */
		principalNotifiedAt: t.timestamp("principal_notified_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("qsign_verification_code_requests_access_email_idx").on(t.accessId, t.verifierEmail),
		index("qsign_verification_code_requests_session_id_idx").on(t.sessionId),
		index("qsign_verification_code_requests_created_at_idx").on(t.createdAt),
		check(
			"qsign_verification_code_requests_verifier_type_chk",
			sql`${t.verifierType} IN ('private_individual', 'company', 'government_agency')`
		),
	]
)

/**
 * Platform-custodied ENP signing certificate (qsign managed custody).
 *
 * The leaf is issued by the Quanby Signing CA and its private key is stored
 * only as AES-256-GCM ciphertext (`wrapPkcs8`); the KEK lives in the backend
 * environment and never in this table. One active row per ENP — completion
 * signs with this material so the ENP never uploads a .p12.
 */
export const enpSigningCertificates = createTable(
	"enp_signing_certificates",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.unique()
			.references(() => users.id, { onDelete: "cascade" }),
		certificatePem: t.text("certificate_pem").notNull(),
		/** Issuing CA then root, concatenated PEM blocks. */
		chainPem: t.text("chain_pem").notNull(),
		/** wrapPkcs8 output: version, IV, tag, ciphertext — base64. */
		encryptedPrivateKey: t.text("encrypted_private_key").notNull(),
		serialNumber: t.text("serial_number").notNull(),
		subject: t.text("subject").notNull(),
		validUntil: t.timestamp("valid_until").notNull(),
		revokedAt: t.timestamp("revoked_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("enp_signing_certificates_valid_until_idx").on(t.validUntil)]
)

/**
 * Enterprise queued 1:1 admission: unique non-ENP participants waiting to join the LiveKit room.
 * Work remaining is derived from meeting_signature_requests (dynamic docs per signer).
 */
export const sessionSignerQueue = createTable(
	"session_signer_queue",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		signerUserId: t
			.text("signer_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		queueNumber: t.integer("queue_number").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("waiting")
			.$type<
				"waiting" | "next" | "connecting" | "in_notarization" | "completed" | "skipped" | "no_show"
			>(),
		joinedWaitingAt: t.timestamp("joined_waiting_at"),
		calledAt: t.timestamp("called_at"),
		notarizationStartedAt: t.timestamp("notarization_started_at"),
		notarizationEndedAt: t.timestamp("notarization_ended_at"),
		version: t.integer("version").notNull().default(1),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		// Concurrent `in_notarization` is allowed (schedule-gated join). The former
		// partial unique index session_signer_queue_one_active_uidx was dropped.
		uniqueIndex("session_signer_queue_appt_signer_uidx").on(t.appointmentId, t.signerUserId),
		index("session_signer_queue_appt_status_idx").on(t.appointmentId, t.status),
		index("session_signer_queue_appt_queue_number_idx").on(t.appointmentId, t.queueNumber),
	]
)

/** Mandatory screen-share acknowledgments captured per active signing turn. */
export const meetingSigningScreenShareAcknowledgments = createTable(
	"meeting_signing_screen_share_acknowledgments",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		targetKind: t.text("target_kind").notNull().$type<"document" | "enb_entry">(),
		targetId: t.text("target_id").notNull(),
		signerUserId: t
			.text("signer_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		signerRole: t.text("signer_role").notNull().$type<"notary" | "principal" | "witness" | "enp">(),
		acknowledgedAt: t.timestamp("acknowledged_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("meeting_screen_share_ack_appointment_idx").on(t.appointmentId),
		index("meeting_screen_share_ack_signer_idx").on(t.signerUserId),
		uniqueIndex("meeting_screen_share_ack_target_signer_uidx").on(
			t.appointmentId,
			t.targetKind,
			t.targetId,
			t.signerUserId,
			t.signerRole
		),
	]
)

// ============================================================================
// REGISTRY + SUPREME COURT SYNC (E7)
// ============================================================================

export type RegistryActPartyAddress = {
	homeStreet: string
	barangay: string
	cityProvince: string
}

export type RegistryActParty = {
	name: string
	role: string
	userId?: string | null
	email?: string | null
	address?: RegistryActPartyAddress | null
}

export const registryActs = createTable(
	"registry_acts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		actNumber: t.text("act_number").notNull(),
		actType: t
			.text("act_type")
			.notNull()
			.$type<
				| "deed_of_sale"
				| "affidavit"
				| "special_power_of_attorney"
				| "general_power_of_attorney"
				| "acknowledgment"
				| "jurat"
				| "oath"
				| "certification"
				| "protest"
				| "deposition"
				| "other"
			>(),
		title: t.text("title").notNull(),
		parties: t.jsonb("parties").notNull().$type<RegistryActParty[]>(),
		executedAt: t.timestamp("executed_at").notNull(),
		documentUrl: t.text("document_url"),
		bookNo: t.text("book_no"),
		pageNo: t.text("page_no"),
		feePhp: t.integer("fee_php"),
		/** ENP note shown in the notarial book. Required on the quote when the fee is ₱0. */
		feeRemarks: t.text("fee_remarks"),
		description: t.text("description"),
		scStatus: t
			.text("sc_status")
			.notNull()
			.default("draft")
			.$type<
				| "draft"
				| "pending_upload"
				| "uploaded"
				| "pending_review"
				| "approved"
				| "rejected"
				| "synced"
				| "sync_failed"
			>(),
		scSubmittedAt: t.timestamp("sc_submitted_at"),
		scSyncedAt: t.timestamp("sc_synced_at"),
		scRejectionReason: t.text("sc_rejection_reason"),
		scExternalRef: t.text("sc_external_ref"),
		/** Which SC API the act was synced to (from `SUPREME_COURT_API_URL` at sync time). */
		scEnvironment: t.text("sc_environment").$type<"production" | "staging" | "legacy" | "stub">(),
		/** SC `/upload/presign` → S3 PUT → `/upload/confirm` result for the notarized PDF. */
		scUploadStatus: t.text("sc_upload_status").$type<
			| "pending"
			| "uploaded"
			| "failed"
			| "missing_pdf"
			/** T-015: a corrected copy was published; the current PDF is re-sent on the same NRN. */
			| "reupload_pending"
			/** T-015: that re-upload was refused. Does not block the monthly book. */
			| "reupload_failed"
		>(),
		scUploadError: t.text("sc_upload_error"),
		scUploadedAt: t.timestamp("sc_uploaded_at"),
		scUploadedFileKeys: t.text("sc_uploaded_file_keys").array(),
		/** Canonical ENB entry number (SC format: doc-page-month-year). */
		entryNumber: t.text("entry_number"),
		completionStatus: t
			.text("completion_status")
			.notNull()
			.default("completed")
			.$type<"completed" | "incomplete" | "void">(),
		/** Rule 24-10-14-SC (b): reasons when act was not completed. */
		incompleteReason: t.text("incomplete_reason"),
		incompleteCircumstances: t.text("incomplete_circumstances"),
		/** Client-requested void: reason provided when asking the ENP to void this entry. */
		voidRequestReason: t.text("void_request_reason"),
		voidRequestedAt: t.timestamp("void_requested_at"),
		voidRequestedByUserId: t
			.text("void_requested_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** Optional client-supplied supporting PDF for the void request. */
		voidRequestAttachmentFileId: t
			.text("void_request_attachment_file_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		/** Reason recorded by the ENP when marking the entry void. */
		voidReason: t.text("void_reason"),
		/**
		 * Free ENB document storage ends at this time (default: executed_at + 90 days).
		 * ENP may extend by 1 year per token via storage_upgrade.
		 */
		storageExpiresAt: t.timestamp("storage_expires_at").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("registry_acts_enp_user_id_idx").on(t.enpUserId),
		index("registry_acts_appointment_id_idx").on(t.appointmentId),
		index("registry_acts_sc_status_idx").on(t.scStatus),
		index("registry_acts_entry_number_idx").on(t.entryNumber),
		index("registry_acts_completion_status_idx").on(t.completionStatus),
		index("registry_acts_enp_storage_expires_idx").on(t.enpUserId, t.storageExpiresAt),
		index("registry_acts_void_requested_at_idx").on(t.voidRequestedAt),
	]
)

/** Principal e-signatures on ENB entries during the live session (Rule §4). */
export const meetingEnbSignatureRequests = createTable(
	"meeting_enb_signature_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		registryActId: t
			.text("registry_act_id")
			.notNull()
			.references(() => registryActs.id, { onDelete: "cascade" }),
		signerUserId: t
			.text("signer_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		signerRole: t
			.text("signer_role")
			.notNull()
			.default("principal")
			.$type<"principal" | "witness">(),
		signerName: t.text("signer_name").notNull(),
		entryNumber: t.text("entry_number").notNull(),
		documentTitle: t.text("document_title").notNull(),
		status: t.text("status").notNull().default("pending").$type<"pending" | "signed">(),
		signatureAcknowledgment: t.text("signature_acknowledgment"),
		/** PNG data URL from in-app signature pad. */
		signatureImageData: t.text("signature_image_data"),
		signedAt: t.timestamp("signed_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("meeting_enb_sig_req_appointment_idx").on(t.appointmentId),
		index("meeting_enb_sig_req_registry_act_idx").on(t.registryActId),
		uniqueIndex("meeting_enb_sig_req_act_signer_uidx").on(t.registryActId, t.signerUserId),
	]
)

/** Rule 24-10-14-SC (c): inspect/copy requests to the Electronic Notarial Book. */
export const enbAccessRequests = createTable(
	"enb_access_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		registryActId: t
			.text("registry_act_id")
			.references(() => registryActs.id, { onDelete: "set null" }),
		bookNo: t.text("book_no"),
		requestType: t.text("request_type").notNull().$type<"inspect" | "copy" | "disposal">(),
		/** Request entry channel. */
		requestMode: t.text("request_mode").$type<"physical" | "virtual" | null>(),
		/** Principal-initiated certified true copy of a notarized document. */
		certifiedTrueCopy: t.boolean("certified_true_copy").notNull().default(false),
		/** Logged-in client who submitted the request (when applicable). */
		requesterUserId: t
			.text("requester_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		documentFileObjectId: t
			.text("document_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		requesterName: t.text("requester_name").notNull(),
		requesterAddress: t.text("requester_address").notNull(),
		lawfulPurpose: t.text("lawful_purpose").notNull(),
		/** PNG data URL from in-app signature pad (Rule §4 access log). */
		requesterSignatureImageData: t.text("requester_signature_image_data"),
		/** Uploaded e-signature image or capture reference. */
		requesterSignatureFileObjectId: t
			.text("requester_signature_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		identityEvidenceFileObjectId: t
			.text("identity_evidence_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		outcome: t
			.text("outcome")
			.notNull()
			.default("pending")
			.$type<"pending" | "granted" | "refused">(),
		refusalReason: t.text("refusal_reason"),
		/** ENP e-signature when granting a certified true copy (Rule 24-10-14-SC access log). */
		enpSignatureImageData: t.text("enp_signature_image_data"),
		/** ENP-completed CTC compliance form fields at grant time. */
		ctcComplianceForm: t.jsonb("ctc_compliance_form").$type<{
			requestingPartyIdentityCheck: string
			notarialActDate: string
			documentType: string
			principalNames: string
			witnessNames: string | null
			purposeOfRequest: string
			entryRequested: string
			lawEnforcementCourtOrderAttached: boolean
			lawEnforcementNotes: string | null
			paymentMethod: "cash" | "online"
		}>(),
		/** ENB access compliance form fields captured at request time (template-aligned). */
		enbComplianceForm: t.jsonb("enb_compliance_form").$type<{
			requestingPartyIdentityCheck: string
			notarialActDate: string
			documentType: string
			principalNames: string
			witnessNames: string | null
			purposeOfRequest: string
			entryRequested: string
			lawEnforcementCourtOrderAttached: boolean
			lawEnforcementNotes: string | null
			paymentMethod: "cash" | "online"
		} | null>(),
		/** Client-selected payment method when requesting a certified true copy. */
		requesterPaymentMethod: t.text("requester_payment_method").$type<"cash" | "online" | null>(),
		/** ENP-quoted CTC fee in PHP (required before online checkout). */
		quotedFeePhp: t.integer("quoted_fee_php"),
		quoteSentAt: t.timestamp("quote_sent_at"),
		/** ENP VAT status captured when the CTC quote was sent. */
		quoteVatApplied: t.boolean("quote_vat_applied").notNull().default(false),
		paymentIntentId: t
			.text("payment_intent_id")
			.references(() => paymentIntents.id, { onDelete: "set null" }),
		requestedAt: t.timestamp("requested_at").notNull().defaultNow(),
		decidedAt: t.timestamp("decided_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enb_access_requests_enp_user_id_idx").on(t.enpUserId),
		index("enb_access_requests_registry_act_id_idx").on(t.registryActId),
		index("enb_access_requests_requester_user_id_idx").on(t.requesterUserId),
		index("enb_access_requests_outcome_idx").on(t.outcome),
	]
)

/** RON-144 / RON-145: the e-signed request letter, stored as the record of truth. */
export type NotarialRecordRequestLetterStored = {
	/** Template A (inspection) or Template B (reproduction) letter fields, as submitted. */
	fields: Record<string, unknown>
	signature: { imageDataUrl: string; signatureType: "drawn" | "typed" | "uploaded" }
	signedAt: string
}

/** RON-144 / RON-145: supporting uploads (identity, authority and record lookup only). */
export type NotarialRecordRequestSupportingFiles = {
	validIdFileObjectId: string
	actingOnBehalf: boolean
	authorityFileObjectId: string | null
	otherFileObjectIds: string[]
}

/**
 * RON-142 — Inspection (Template A) and Reproduction (Template B) requests about an existing ENB
 * entry. Started only by the record's principal from Notarized, routed only to the originating
 * ENP (`registry_acts.enp_user_id`). Never offered to the ENP pool.
 */
export const notarialRecordRequests = createTable(
	"notarial_record_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		kind: t.text("kind").notNull().$type<"inspection" | "reproduction">(),
		status: t.text("status").notNull().default("received"),
		referenceNo: t.text("reference_no").notNull(),
		clientUserId: t
			.text("client_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		registryActId: t
			.text("registry_act_id")
			.notNull()
			.references(() => registryActs.id, { onDelete: "restrict" }),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		documentFileId: t.text("document_file_id").notNull(),
		documentTitle: t.text("document_title").notNull(),
		letter: t.jsonb("letter").notNull().$type<NotarialRecordRequestLetterStored>(),
		supportingFiles: t
			.jsonb("supporting_files")
			.notNull()
			.$type<NotarialRecordRequestSupportingFiles>(),
		/** RON-146: the FOR QUANBY LEGAL / ENP USE ONLY block (printed on the ENP's copy). */
		enpUseOnly: t.jsonb("enp_use_only").$type<Record<string, unknown>>(),
		/** RON-146: issued notices keyed by document kind (the builder input, as issued). */
		notices: t
			.jsonb("notices")
			.notNull()
			.default(sql`'{}'::jsonb`)
			.$type<Record<string, Record<string, unknown>>>(),
		/** RON-146: what the ENP asked for (pending requirements / unable to verify). */
		requirementsNote: t.text("requirements_note"),
		/** RON-146: the principal's answers to a requirements request, newest last. */
		principalResponses: t
			.jsonb("principal_responses")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<Array<{ at: string; note: string; fileObjectIds: string[] }>>(),
		/** RON-146: the 1 Qredit platform processing charge (reproduction, on Accept). */
		qreditChargedAt: t.timestamp("qredit_charged_at"),
		/** RON-146: optional ENP processing fee (reproduction). */
		feePhp: t.integer("fee_php"),
		feeNotes: t.text("fee_notes"),
		feePaymentInstructions: t.text("fee_payment_instructions"),
		feeQuotedAt: t.timestamp("fee_quoted_at"),
		paymentReference: t.text("payment_reference"),
		paymentProofFileObjectId: t.text("payment_proof_file_object_id"),
		paymentSubmittedAt: t.timestamp("payment_submitted_at"),
		paidAt: t.timestamp("paid_at"),
		/** RON-147: inspection fulfilment and reproduction release. */
		attendanceConfirmedAt: t.timestamp("attendance_confirmed_at"),
		/** The separate, dated ENB access entry the requester e-signed for this inspection. */
		inspectionEntryId: t
			.text("inspection_entry_id")
			.references((): AnyPgColumn => enbAccessRequests.id, { onDelete: "set null" }),
		inspectionEntrySignedAt: t.timestamp("inspection_entry_signed_at"),
		outcomeRecordedAt: t.timestamp("outcome_recorded_at"),
		releaseInstructions: t.text("release_instructions"),
		releasedAt: t.timestamp("released_at"),
		/** Status changes, newest last: `{ at, status, byUserId, note? }`. */
		history: t
			.jsonb("history")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<
				Array<{ at: string; status: string; byUserId: string | null; note?: string | null }>
			>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("notarial_record_requests_reference_no_uidx").on(t.referenceNo),
		index("notarial_record_requests_client_user_id_idx").on(t.clientUserId),
		index("notarial_record_requests_enp_user_id_idx").on(t.enpUserId),
		index("notarial_record_requests_registry_act_id_idx").on(t.registryActId),
	]
)

/** Notarial Request (CTC): server-captured snapshot of the matched ENB entry. */
export type NotarialRequestEnbSnapshot = {
	registryActId: string
	entryNumber: string
	actNumber: string
	bookNo: string | null
	pageNo: string | null
	actType: string
	title: string
	executedAt: string
	dateOfNotarization: string
	principals: string
	parties: Array<{ name: string; role: string }>
	completionStatus: string
	enpName: string
	commissionNo: string
	enpAddress: string
	enpEmail: string
	appointmentId: string | null
}

/** Notarial Request (CTC): the client's uploads (identity, authority, optional own copy). */
export type NotarialRequestFiles = {
	validIdFileObjectId: string
	actingOnBehalf: boolean
	authorityFileObjectId: string | null
	notarizedDocumentFileObjectId: string | null
}

/**
 * Notarial Request (CTC first) — started from the Notarial Request page by a signed-in client,
 * addressed to the ENP the client picks, matched to that ENP's ENB entry. The ENP agrees or
 * disagrees, the client pays NotarioPH after an agreement, and the super admin decides last.
 * Separate from `notarial_record_requests` (RON-142, started from Notarized).
 */
export const notarialRequests = createTable(
	"notarial_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		type: t.text("type").notNull().default("ctc").$type<"ctc">(),
		status: t.text("status").notNull().default("submitted"),
		referenceNo: t.text("reference_no").notNull(),
		clientUserId: t
			.text("client_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		/** The ENB entry number exactly as the client typed it. */
		enteredEntryNo: t.text("entered_entry_no").notNull(),
		registryActId: t
			.text("registry_act_id")
			.notNull()
			.references(() => registryActs.id, { onDelete: "restrict" }),
		/** The request letter fields as e-signed (record lines as the client typed them). */
		letter: t.jsonb("letter").notNull().$type<Record<string, string>>(),
		signature: t
			.jsonb("signature")
			.notNull()
			.$type<{ imageDataUrl: string; signatureType: "drawn" | "typed" | "uploaded" }>(),
		signedAt: t.timestamp("signed_at").notNull(),
		files: t.jsonb("files").notNull().$type<NotarialRequestFiles>(),
		enbSnapshot: t.jsonb("enb_snapshot").notNull().$type<NotarialRequestEnbSnapshot>(),
		enpDecision: t.text("enp_decision").$type<"agreed" | "disagreed">(),
		enpNote: t.text("enp_note"),
		enpVerification: t.jsonb("enp_verification").$type<Record<string, unknown>>(),
		enpReasons: t
			.jsonb("enp_reasons")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		enpReasonOther: t.text("enp_reason_other"),
		enpDecidedAt: t.timestamp("enp_decided_at"),
		/** The ENP's e-signature given at Agree; it signs the Notice of Approval. */
		enpSignature: t
			.jsonb("enp_signature")
			.$type<{ imageDataUrl: string; signatureType: "drawn" | "typed" | "uploaded" }>(),
		enpSignedByUserId: t
			.text("enp_signed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		enpSignedAt: t.timestamp("enp_signed_at"),
		feePhp: t.integer("fee_php").notNull().default(550),
		feeQredits: t.integer("fee_qredits").notNull().default(1),
		paymentReference: t.text("payment_reference"),
		paymentProofFileObjectId: t.text("payment_proof_file_object_id"),
		paymentSubmittedAt: t.timestamp("payment_submitted_at"),
		paymentRejectedNote: t.text("payment_rejected_note"),
		paidAt: t.timestamp("paid_at"),
		paymentConfirmedByUserId: t
			.text("payment_confirmed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		adminDecision: t.text("admin_decision").$type<"approved" | "declined">(),
		adminNote: t.text("admin_note"),
		adminDecidedByUserId: t
			.text("admin_decided_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		adminDecidedAt: t.timestamp("admin_decided_at"),
		release: t.jsonb("release").$type<{
			modeOfRelease: string
			dateOfRelease: string
			items: string[]
			other: string
		}>(),
		releasedAt: t.timestamp("released_at"),
		/** Issued notices keyed by document kind (the builder input, as issued). */
		notices: t
			.jsonb("notices")
			.notNull()
			.default(sql`'{}'::jsonb`)
			.$type<Record<string, Record<string, unknown>>>(),
		history: t
			.jsonb("history")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<
				Array<{ at: string; status: string; byUserId: string | null; note?: string | null }>
			>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("notarial_requests_reference_no_uidx").on(t.referenceNo),
		index("notarial_requests_client_user_id_idx").on(t.clientUserId),
		index("notarial_requests_enp_user_id_idx").on(t.enpUserId),
		index("notarial_requests_status_idx").on(t.status),
		index("notarial_requests_registry_act_id_idx").on(t.registryActId),
	]
)

/** Rule 24-10-14-SC (e): full protest proceedings for drafts, bills, notes. */
export const registryProtestProceedings = createTable("registry_protest_proceedings", t => ({
	registryActId: t
		.text("registry_act_id")
		.primaryKey()
		.references(() => registryActs.id, { onDelete: "cascade" }),
	demandBy: t.text("demand_by"),
	demandWhen: t.text("demand_when"),
	demandWhere: t.text("demand_where"),
	sumDemanded: t.text("sum_demanded"),
	presented: t.boolean("presented"),
	presentationNotes: t.text("presentation_notes"),
	notices: t
		.jsonb("notices")
		.notNull()
		.default(sql`'[]'::jsonb`)
		.$type<
			{
				toWhom: string
				manner: string
				whereMade: string
				whenDirected: string
				whereDirected: string
			}[]
		>(),
	otherFacts: t.text("other_facts"),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

export const appointmentDocuments = createTable(
	"appointment_documents",
	t => ({
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		fileObjectId: t
			.text("file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		/** ENP-provided label at upload time; falls back to storage key when null */
		displayName: t.text("display_name"),
		/** Instrument name from Document type dropdown (e.g. Affidavit of Loss). */
		documentType: t.text("document_type"),
		/** Notarial act for this instrument (acknowledgment, jurat, etc.). */
		notarizationType: t
			.text("notarization_type")
			.$type<
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
				| "inspection_request"
				| "reproduction_request"
			>(),
		/** Booked ENP service type this instrument belongs to (from client booking). */
		enpDocumentTypeId: t
			.text("enp_document_type_id")
			.references(() => enpDocumentTypes.id, { onDelete: "restrict" }),
		/** Notarial fee in PHP (ENP sets at upload or when initiating signing). */
		feePhp: t.integer("fee_php"),
		/** ENP note for the notarial book. Required when the quoted fee is ₱0. */
		feeRemarks: t.text("fee_remarks"),
		/** BIR eDST stamps the ENP attached for this instrument (quote + notarization). */
		edstCount: t.integer("edst_count").notNull().default(0),
		/** BIR eDST receipt details the ENP enters after the client pays; printed on the certificate. */
		edstTransactionNo: t.text("edst_transaction_no"),
		edstPaidAt: t.timestamp("edst_paid_at"),
		edstAmountCentavos: t.integer("edst_amount_centavos"),
		/** BIR ATC code the ENP entered when attaching the stamps. */
		edstAtcCode: t.text("edst_atc_code"),
		/**
		 * Per-stamp amount (centavos) + ATC. Empty for legacy rows that only have the scalar
		 * amount/ATC columns. New quotes always write this array.
		 */
		edstStamps: t
			.jsonb("edst_stamps")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<{ amountCentavos: number; atcCode: string }[]>(),
		/** Notarial book entry locked when the ENP saves eDST details for this instrument. */
		edstEntryNumber: t.text("edst_entry_number"),
		/** ENP sets per document when sending a quote. */
		expectedSessionSignerCount: t.integer("expected_session_signer_count").notNull().default(2),
		sessionSignerRoles: t
			.jsonb("session_signer_roles")
			.notNull()
			.default(sql`'["enp","principal"]'::jsonb`)
			.$type<("enp" | "principal" | "witness")[]>(),
		sessionSignerSlots: t
			.jsonb("session_signer_slots")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<{ role: "enp" | "principal" | "witness"; scheduledAt: string }[]>(),
		/**
		 * When set, overrides the default recording access window (`linkedAt` + 90 days).
		 * Set when a recording-access-extension bank transfer is confirmed.
		 */
		accessUntil: t.timestamp("access_until"),
		/**
		 * Qsign field placement review. Set when the ENP's assigned secretary places or
		 * changes this document's signer fields; the ENP must confirm before signing opens.
		 */
		qsignFieldsSecretaryEditedAt: t.timestamp("qsign_fields_secretary_edited_at"),
		/** User id of that secretary (no FK, like the audit trail: users are soft-deleted). */
		qsignFieldsSecretaryEditedBy: t.text("qsign_fields_secretary_edited_by"),
		/** Last ENP "Confirm fields". Stale when older than the last secretary edit. */
		qsignFieldsConfirmedAt: t.timestamp("qsign_fields_confirmed_at"),
		qsignFieldsConfirmedBy: t.text("qsign_fields_confirmed_by"),
		/**
		 * Session recordings only: the meeting run (`session_rooms.recording_session_seq`) this file
		 * was recorded in. Null on other documents and on recordings from before runs were tracked
		 * (read as run 1).
		 */
		recordingSessionSeq: t.integer("recording_session_seq"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.appointmentId, t.fileObjectId] }),
		index("appointment_documents_file_object_id_idx").on(t.fileObjectId),
		index("appointment_documents_enp_document_type_id_idx").on(t.enpDocumentTypeId),
	]
)

// ============================================================================
// DOCUMENT REVIEW REQUESTS
// Client uploads a document and picks a notary to review it. Notary reviews,
// then either approves (auto-creates a confirmed appointment with the docs
// attached) or rejects with a reason. Decoupled from the standard booking
// flow at /book-appointments; this is the "Upload Document" quick-action path.
// ============================================================================

/** Name, address and email lines of a CTC letter's addressee or signatory. */
export type CtcLetterParty = { name: string; address: string; email: string }

/**
 * A Certified True Copy Approval or Denial letter as issued (RON-125). Option keys are stored;
 * the official labels are printed from `@repo/contracts`.
 */
export type CtcLetterSnapshot = {
	kind: "approval" | "denial"
	issuedAt: string
	dateLabel: string
	referenceNo: string
	to: CtcLetterParty
	dateOfRequest: string
	details: {
		enpName: string
		commissionNo: string
		dateOfNotarization: string
		documentType: string
		principals: string
		enf: string
		enbEntryNo: string
	}
	approval?: {
		commissionVerification: string[]
		commissionValidFrom: string | null
		commissionValidTo: string | null
		recordVerification: string[]
		recordsApproved: string[]
		recordsApprovedOther: string | null
		attachments: string[]
	}
	denial?: {
		reasons: string[]
		otherReason: string | null
		explanation: string
		requirements: string[]
	}
	signatory: CtcLetterParty
}

/** The short CTC release notice (RON-125 / RON-129). */
export type CtcReleaseNoticeSnapshot = {
	issuedAt: string
	referenceNo: string
	to: CtcLetterParty
	documentTitle: string
	modeOfRelease: string
	dateOfRelease: string
	downloadUrl: string
	signatory: CtcLetterParty
}

export const documentReviewRequests = createTable(
	"document_review_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		clientUserId: t
			.text("client_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		/** Client mobile copied from their profile when they uploaded the document. */
		clientPhoneE164: t.text("client_phone_e164"),
		enpUserId: t.text("enp_user_id").references(() => users.id, { onDelete: "restrict" }),
		/** Personal or firm workspace this upload belongs to (client active context at create). */
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "set null" }),
		/** The ENP's firm when the ENP was chosen or assigned (T-014). */
		enpFirmSubOrgId: t
			.text("enp_firm_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "set null" }),
		/** Why this client/ENP pair was allowed (T-014). Null before T-014 or while unassigned. */
		pairingBasis: t.text("pairing_basis").$type<JobPairingBasis>(),
		dmsBatchId: t.uuid("dms_batch_id"),
		dmsSubmissionHash: t.text("dms_submission_hash"),
		title: t.text("title").notNull(),
		note: t.text("note"),
		/**
		 * Optional free-text company name the client notes on direct / firm uploads.
		 * Hint only for the ENP when sending a quote — does not select billing arrangement.
		 */
		companyRetainerName: t.text("company_retainer_name"),
		notarizationType: t
			.text("notarization_type")
			.$type<
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
				| "inspection_request"
				| "reproduction_request"
			>(),
		sessionMode: t
			.text("session_mode")
			.notNull()
			.default("remote")
			.$type<"remote" | "in_person" | "hybrid">(),
		/**
		 * Hybrid only: booking principal appearance preference (in_person | remote).
		 * Null for remote / in-person sessions.
		 */
		clientAppearanceMode: t.text("client_appearance_mode").$type<"in_person" | "remote" | null>(),
		/** Hybrid only: additional principals/witnesses the client chose at upload (ENP/client may edit until paid). */
		hybridParticipants: t
			.jsonb("hybrid_participants")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<
				{
					role: "principal" | "witness"
					email: string
					appearanceMode: "in_person" | "remote"
					modeEdited: boolean
				}[]
			>(),
		/** Client ticked "I confirm the signing setup" on the quote; cleared whenever participants change. */
		hybridSetupConfirmedAt: t.timestamp("hybrid_setup_confirmed_at"),
		/** Set at quote payment; participants can no longer be edited. */
		hybridSetupLockedAt: t.timestamp("hybrid_setup_locked_at"),
		/** Assigned ENP saved View Details (eDST receipts); gates Open IEN session. */
		detailsReviewedAt: t.timestamp("details_reviewed_at"),
		signingMode: t.text("signing_mode").notNull().default("live").$type<"live" | "pre_signed">(),
		/** Notarization vs consultation — same quote/payment flow; consultation REN is view-only. */
		appointmentPurpose: t
			.text("appointment_purpose")
			.notNull()
			.default("notarization")
			.$type<"notarization" | "consultation">(),
		/** Client opted into LiveKit room recording for the eventual REN meeting. */
		clientRecordingRequested: t.boolean("client_recording_requested").notNull().default(false),
		/** ENP opted into LiveKit room recording when sending the quote. */
		enpRecordingRequested: t.boolean("enp_recording_requested").notNull().default(false),
		status: t.text("status").notNull().default("pending").$type<
			| "open"
			| "pending"
			| "quote_sent"
			/** Certified True Copy: paid, waiting for the ENP to approve or deny (RON-125). */
			| "awaiting_enp_approval"
			| "approved"
			| "rejected"
			| "declined"
			| "cancelled"
		>(),
		/** Optional ISO timestamps the client suggests; ENP is not forced to pick one */
		proposedSlots: t
			.jsonb("proposed_slots")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		/**
		 * Consultation only — the fields of law the client says their concern falls under.
		 *
		 * Free-form strings, like `enp_profiles.legal_specializations`: the picker offers ten
		 * grouped choices and two "Other" rows, and a client must never be made to misfile
		 * their own problem to get past the screen.
		 */
		legalSpecializations: t
			.jsonb("legal_specializations")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		/**
		 * When the client accepted the Online Consultation Disclaimer, and when the lawyer
		 * accepted the Professional Acknowledgment.
		 *
		 * Both are enforced in the UI and at the API, but a blocked button proves nothing six
		 * months later. These are the record: who agreed to what, and when.
		 */
		clientDisclaimerAcceptedAt: t.timestamp("client_disclaimer_accepted_at"),
		lawyerAcknowledgmentAcceptedAt: t.timestamp("lawyer_acknowledgment_accepted_at"),
		/** Reviewer decision about the client's proposed appointment time. */
		quoteClientTimeDecision: t
			.text("quote_client_time_decision")
			.$type<"accept_client_time" | "propose_another_time" | "no_client_time">(),
		/** Reviewer-proposed alternative when the client time is rejected. */
		quoteReviewerProposedSlot: t.timestamp("quote_reviewer_proposed_slot"),
		rejectionReason: t.text("rejection_reason"),
		/**
		 * Certified True Copy decision (RON-125). A paid CTC review waits in
		 * `awaiting_enp_approval` until the ENP approves (signing starts) or denies (no refund).
		 * `ctcSelectedSlot` keeps the client's accepted slot so approval resumes the same schedule.
		 */
		ctcSelectedSlot: t.text("ctc_selected_slot"),
		ctcDecision: t.text("ctc_decision").$type<"approved" | "denied">(),
		ctcDecidedAt: t.timestamp("ctc_decided_at"),
		ctcDecidedByUserId: t.text("ctc_decided_by_user_id"),
		ctcDenialReasons: t.jsonb("ctc_denial_reasons").$type<string[]>(),
		ctcDenialOtherReason: t.text("ctc_denial_other_reason"),
		ctcDenialExplanation: t.text("ctc_denial_explanation"),
		/**
		 * Certified True Copy lifecycle (RON-124). Null for every non-CTC review. Tracked apart from
		 * the generic `status` so the CTC order (approve, then quote, then pay) cannot be confused
		 * with the booking flow.
		 */
		ctcStage: t
			.text("ctc_stage")
			.$type<
				| "received"
				| "under_review"
				| "approved_awaiting_payment"
				| "denied"
				| "paid_ready"
				| "certified_released"
				| "cancelled"
			>(),
		/** The ENB record the CTC is a copy of. The request is routed to that act's ENP only. */
		ctcRegistryActId: t
			.text("ctc_registry_act_id")
			.references(() => registryActs.id, { onDelete: "set null" }),
		/** Request Reference No. printed on the letters and the certificate page. */
		ctcReferenceNo: t.text("ctc_reference_no"),
		/**
		 * RON-150: the server-made ENB copy this CTC certifies, pinned at creation. The seal refuses a
		 * CTC whose review file is not this file object with this sha256.
		 */
		ctcSourceFileObjectId: t.text("ctc_source_file_object_id"),
		ctcSourceSha256: t.text("ctc_source_sha256"),
		/** Required supporting uploads (identity and record lookup only; never certified). */
		ctcSupportingFiles: t.jsonb("ctc_supporting_files").$type<{
			validIdFileObjectId: string
			actingOnBehalf: boolean
			authorityFileObjectId: string | null
			principalCopyFileObjectId: string | null
		}>(),
		/** ENP inputs on approval: verification results and records approved for release (RON-125). */
		ctcApprovalDetails: t.jsonb("ctc_approval_details").$type<{
			commissionVerification: string[]
			commissionValidFrom: string | null
			commissionValidTo: string | null
			recordVerification: string[]
			recordsApproved: string[]
			recordsApprovedOther: string | null
			additionalAttachments: string[]
		}>(),
		/** Numbered requirements for resubmission on a denial (RON-125). */
		ctcDenialRequirements: t.jsonb("ctc_denial_requirements").$type<string[]>(),
		/** The issued Approval or Denial letter, frozen at decision time; never rewritten (RON-125). */
		ctcLetter: t.jsonb("ctc_letter").$type<CtcLetterSnapshot>(),
		/** The short release notice (Mode and Date of Release, download) sent on release (RON-129). */
		ctcReleaseNotice: t.jsonb("ctc_release_notice").$type<CtcReleaseNoticeSnapshot>(),
		/** When the certified copy was released to the principal (RON-129). */
		ctcReleasedAt: t.timestamp("ctc_released_at"),
		/** When the client declines an ENP quote (REN). */
		declineReason: t.text("decline_reason"),
		/** When the ENP sent a per-document quote to the client (REN). */
		quoteSentAt: t.timestamp("quote_sent_at"),
		/**
		 * When the client must finish paying. Copied from the appointment when the ENP starts
		 * or changes a deadline. Null means the quote stays open.
		 */
		quoteExpiresAt: t.timestamp("quote_expires_at"),
		/** ENP VAT status captured when the quote was sent; drives VAT on the client total. */
		quoteVatApplied: t.boolean("quote_vat_applied").notNull().default(false),
		quoteNotes: t.text("quote_notes"),
		/** Secretary the client should call after uploading proof of payment. */
		quoteSecretaryName: t.text("quote_secretary_name"),
		quoteSecretaryPhone: t.text("quote_secretary_phone"),
		/** Proposed meeting time bundled with the quote (legacy single slot; set when client accepts). */
		quoteScheduledAt: t.timestamp("quote_scheduled_at"),
		/** In-person (IEN) quotes: where the ENP and client meet. */
		quoteMeetingAddress: t.text("quote_meeting_address"),
		/** Up to five ISO timestamps the ENP offers; client picks one when accepting the quote. */
		quoteProposedSlots: t
			.jsonb("quote_proposed_slots")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		quoteDurationMinutes: t.integer("quote_duration_minutes"),
		/** Consultation (and fee-only) quotes when no review files carry feePhp. */
		quoteFeePhp: t.integer("quote_fee_php"),
		/** Consultation-only note. Required when that consultation fee is ₱0. */
		quoteFeeRemarks: t.text("quote_fee_remarks"),
		/**
		 * Fee the client already paid outside QLegal when the platform quote total is ₱0.
		 * Not charged again on the platform.
		 */
		quoteExternalPaidFeePhp: t.integer("quote_external_paid_fee_php"),
		/**
		 * Company billing account drawn for a billing-arrangement (monthly retainer) quote.
		 * Points at `client_billing_accounts.id` for a company-scoped account.
		 */
		quoteBillingCompanyId: t
			.text("quote_billing_company_id")
			.references(() => clientBillingAccounts.id, { onDelete: "set null" }),
		/**
		 * How a sent quote is collected. `paymongo` uses platform PayMongo links; `cash` is paid
		 * to the notary; `billing_arrangement` draws from a company monthly retainer; `waived`
		 * collects nothing. Null = client still needs to choose a method.
		 */
		quotePaymentChannel: t
			.text("quote_payment_channel")
			.default("altpaynet")
			.$type<
				"paymongo" | "altpaynet" | "external" | "cash" | "billing_arrangement" | "waived" | null
			>(),
		/** Staging appointment (`quote_sent`) for pre-meeting fee collection. */
		quoteAppointmentId: t
			.text("quote_appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		/** When approved, the appointment row that was auto-created */
		approvedAppointmentId: t
			.text("approved_appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		/** `meeting` = REN video session; `quicksign` = IEN in-person e-sign queue */
		approvedPath: t.text("approved_path").$type<"meeting" | "quicksign">(),
		/** Active QuickSign project while processing the IEN document queue */
		activeQuicksignProjectId: t
			.text("active_quicksign_project_id")
			.references(() => quicksignProjects.id, { onDelete: "set null" }),
		/** Client-declared total signers in session (includes ENP + principal + co-signers). */
		expectedSessionSignerCount: t.integer("expected_session_signer_count").notNull().default(2),
		sessionSignerRoles: t
			.jsonb("session_signer_roles")
			.notNull()
			.default(sql`'["enp","principal"]'::jsonb`)
			.$type<("enp" | "principal" | "witness")[]>(),
		sessionSignerSlots: t
			.jsonb("session_signer_slots")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<{ role: "enp" | "principal" | "witness"; scheduledAt: string }[]>(),
		/** Aggregate client upload cap for this request (15 free; 25/50 after paid upgrade). */
		uploadLimitMb: t.integer("upload_limit_mb").notNull().default(15),
		/**
		 * Absolute UTC deadline for the current phase:
		 * - unclaimed open-pool: 24-hour Available Documents retention from upload
		 * - pending (ENP assigned): 30-minute quote-send window
		 * - quote_sent+: usually null (payment uses quoteExpiresAt)
		 */
		offersOpenUntil: t.timestamp("offers_open_until"),
		/**
		 * Secret the client's QR / share link carries. Opening that link starts
		 * the claim-and-quote flow. Any eligible certified ENP can still approve
		 * an open upload without the token.
		 */
		claimToken: t.text("claim_token"),
		/** Copied onto the approved appointment. `queued_1to1` admits signers one at a time. */
		signerAdmissionMode: t
			.text("signer_admission_mode")
			.notNull()
			.default("shared_room")
			.$type<"shared_room" | "queued_1to1">(),
		/**
		 * `enp` = the ENP uploaded the document for the client and sent the quote in one step.
		 * Declining such a quote closes the request instead of releasing it to the open pool.
		 */
		initiatedBy: t.text("initiated_by").notNull().default("client").$type<"client" | "enp">(),
		/**
		 * ENP the client targeted at creation (directory, firm, or invite).
		 * Null for open-pool uploads. Never cleared.
		 */
		directEnpUserId: t
			.text("direct_enp_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/**
		 * When the ENP approval became final.
		 * Historically the moment the client accepted that notary. Now stamped on ENP claim.
		 * Null before an ENP is assigned. Column kept so existing rows stay valid; no migration.
		 */
		clientAcceptedEnpAt: t.timestamp("client_accepted_enp_at"),
		/**
		 * Open-pool completeness follow-up email (mid retention window). Set once so the
		 * retention cron does not re-send while the upload is still unclaimed.
		 */
		openPoolCompletenessReminderSentAt: t.timestamp("open_pool_completeness_reminder_sent_at"),
		respondedAt: t.timestamp("responded_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("document_review_requests_dms_batch_uidx").on(t.clientUserId, t.dmsBatchId),
		index("document_review_requests_client_user_id_idx").on(t.clientUserId),
		index("document_review_requests_enp_user_id_idx").on(t.enpUserId),
		index("document_review_requests_direct_enp_user_id_idx").on(t.directEnpUserId),
		index("document_review_requests_workspace_sub_org_id_idx").on(t.workspaceSubOrgId),
		index("document_review_requests_enp_firm_sub_org_id_idx").on(t.enpFirmSubOrgId),
		index("document_review_requests_status_idx").on(t.status),
		index("document_review_requests_offers_open_until_idx").on(t.offersOpenUntil),
		index("document_review_requests_quote_appointment_id_idx").on(t.quoteAppointmentId),
		index("document_review_requests_approved_appointment_id_idx").on(t.approvedAppointmentId),
		index("document_review_requests_ctc_registry_act_id_idx").on(t.ctcRegistryActId),
		uniqueIndex("document_review_requests_ctc_reference_no_uidx").on(t.ctcReferenceNo),
		index("document_review_requests_open_pool_retention_idx").on(
			t.status,
			t.enpUserId,
			t.createdAt
		),
	]
)

/**
 * Competing ENP quotes on an open-pool upload (5-minute marketplace window, auto-renewed).
 * Fees live on the offer until the client accepts one; then they copy onto the request files.
 */
export const documentReviewOffers = createTable(
	"document_review_offers",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		reviewRequestId: t
			.text("review_request_id")
			.notNull()
			.references(() => documentReviewRequests.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		status: t
			.text("status")
			.notNull()
			.default("active")
			.$type<"active" | "accepted" | "withdrawn">(),
		quoteNotes: t.text("quote_notes"),
		/** Secretary the client should call after uploading proof of payment. */
		quoteSecretaryName: t.text("quote_secretary_name"),
		quoteSecretaryPhone: t.text("quote_secretary_phone"),
		quoteProposedSlots: t
			.jsonb("quote_proposed_slots")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<string[]>(),
		quoteDurationMinutes: t.integer("quote_duration_minutes"),
		quoteFeePhp: t.integer("quote_fee_php"),
		enpRecordingRequested: t.boolean("enp_recording_requested").notNull().default(false),
		totalPhp: t.integer("total_php").notNull().default(0),
		/** Validated SendDocumentReviewQuote payload (line items + signing fields). */
		payloadJson: t.jsonb("payload_json").notNull().$type<Record<string, unknown>>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("document_review_offers_review_request_id_idx").on(t.reviewRequestId),
		index("document_review_offers_enp_user_id_idx").on(t.enpUserId),
		uniqueIndex("document_review_offers_review_enp_active_uidx")
			.on(t.reviewRequestId, t.enpUserId)
			.where(sql`${t.status} = 'active'`),
	]
)

export type ClientBillingAccountStatus = "active" | "suspended" | "closed"
/** `retainer_usage` draws against the monthly credit pool; excluded from statement arrangement totals. */
export type ClientBillingChargeKind = "charge" | "adjustment" | "retainer_usage"
export type ClientBillingStatementStatus = "issued" | "void"
export type ClientBillingRetainerStatus = "active" | "ended"

/**
 * Billing company (or legacy per-client account).
 * Solo ENP grants: `enpUserId` set, `companyName` set, `clientUserId` null.
 * Firm-shared grants: `enpUserId` null, `workspaceSubOrgId` = firm id.
 * Legacy rows keep `clientUserId` until closed. Arrangement fees stay off-platform (₱0 due).
 */
export const clientBillingAccounts = createTable(
	"client_billing_accounts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/** Null for firm-shared accounts owned via `workspaceSubOrgId`. */
		enpUserId: t.text("enp_user_id").references(() => users.id, { onDelete: "cascade" }),
		workspaceSubOrgId: t
			.text("workspace_sub_org_id")
			.references(() => subOrgs.id, { onDelete: "set null" }),
		/**
		 * Legacy per-client accounts only. Company accounts leave this null;
		 * usage attribution lives on charge rows (`usedByClientUserId`).
		 */
		clientUserId: t.text("client_user_id").references(() => users.id, { onDelete: "cascade" }),
		status: t.text("status").notNull().default("active").$type<ClientBillingAccountStatus>(),
		/** Days kept for the account record. Nothing is collected on the platform. */
		termsDays: t.integer("terms_days").notNull().default(30),
		/** Company name for company-scoped retainers (required on new grants). */
		companyName: t.text("company_name"),
		notes: t.text("notes"),
		createdByUserId: t
			.text("created_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("client_billing_accounts_enp_client_uidx")
			.on(t.enpUserId, t.clientUserId)
			.where(sql`${t.clientUserId} IS NOT NULL AND ${t.enpUserId} IS NOT NULL`),
		uniqueIndex("client_billing_accounts_enp_company_uidx")
			.on(t.enpUserId, sql`lower(trim(${t.companyName}))`)
			.where(
				sql`${t.enpUserId} IS NOT NULL AND ${t.companyName} IS NOT NULL AND length(trim(${t.companyName})) > 0`
			),
		uniqueIndex("client_billing_accounts_firm_company_uidx")
			.on(t.workspaceSubOrgId, sql`lower(trim(${t.companyName}))`)
			.where(
				sql`${t.enpUserId} IS NULL AND ${t.workspaceSubOrgId} IS NOT NULL AND ${t.companyName} IS NOT NULL AND length(trim(${t.companyName})) > 0`
			),
		index("client_billing_accounts_client_idx").on(t.clientUserId),
		index("client_billing_accounts_workspace_idx").on(t.workspaceSubOrgId),
	]
)

export const clientBillingStatements = createTable(
	"client_billing_statements",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		accountId: t
			.text("account_id")
			.notNull()
			.references(() => clientBillingAccounts.id, { onDelete: "cascade" }),
		periodStart: t.timestamp("period_start").notNull(),
		periodEnd: t.timestamp("period_end").notNull(),
		/** Outside arrangement fees listed on this statement. Not charged on the platform. */
		arrangementPhp: t.integer("arrangement_php").notNull().default(0),
		/** Always ₱0. The client does not pay the statement on QLegal. */
		platformDuePhp: t.integer("platform_due_php").notNull().default(0),
		status: t.text("status").notNull().default("issued").$type<ClientBillingStatementStatus>(),
		issuedAt: t.timestamp("issued_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("client_billing_statements_account_period_uidx").on(t.accountId, t.periodStart),
		index("client_billing_statements_status_idx").on(t.status),
	]
)

/** Outside fee from an accepted billing-arrangement quote, waiting for or already on a statement. */
export const clientBillingCharges = createTable(
	"client_billing_charges",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		accountId: t
			.text("account_id")
			.notNull()
			.references(() => clientBillingAccounts.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		documentReviewRequestId: t
			.text("document_review_request_id")
			.references(() => documentReviewRequests.id, { onDelete: "set null" }),
		retainerId: t
			.text("retainer_id")
			.references(() => clientBillingRetainers.id, { onDelete: "set null" }),
		/** Set on the monthly retainer line. One line per account per statement period. */
		retainerPeriodStart: t.timestamp("retainer_period_start"),
		kind: t.text("kind").notNull().default("charge").$type<ClientBillingChargeKind>(),
		amountPhp: t.integer("amount_php").notNull(),
		description: t.text("description").notNull(),
		chargedAt: t.timestamp("charged_at").notNull().defaultNow(),
		/** Client who drew from a company retainer (usage lines). */
		usedByClientUserId: t
			.text("used_by_client_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** Snapshot of the client display name at charge time. */
		usedByClientName: t.text("used_by_client_name"),
		statementId: t
			.text("statement_id")
			.references(() => clientBillingStatements.id, { onDelete: "set null" }),
		createdByUserId: t
			.text("created_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("client_billing_charges_account_idx").on(t.accountId, t.statementId),
		index("client_billing_charges_used_by_client_idx").on(t.usedByClientUserId),
		uniqueIndex("client_billing_charges_appointment_uidx")
			.on(t.appointmentId)
			.where(sql`${t.kind} IN ('charge', 'retainer_usage') AND ${t.appointmentId} IS NOT NULL`),
		uniqueIndex("client_billing_charges_review_uidx")
			.on(t.documentReviewRequestId)
			.where(
				sql`${t.kind} IN ('charge', 'retainer_usage') AND ${t.documentReviewRequestId} IS NOT NULL`
			),
		uniqueIndex("client_billing_charges_retainer_period_uidx")
			.on(t.retainerId, t.retainerPeriodStart)
			.where(sql`${t.retainerId} IS NOT NULL AND ${t.retainerPeriodStart} IS NOT NULL`),
		uniqueIndex("client_billing_charges_account_retainer_period_uidx")
			.on(t.accountId, t.retainerPeriodStart)
			.where(sql`${t.retainerPeriodStart} IS NOT NULL`),
	]
)

/** Monthly fee the client already pays the ENP. Covered notarial acts stay ₱0 on the platform. */
export const clientBillingRetainers = createTable(
	"client_billing_retainers",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		accountId: t
			.text("account_id")
			.notNull()
			.references(() => clientBillingAccounts.id, { onDelete: "cascade" }),
		monthlyAmountPhp: t.integer("monthly_amount_php").notNull(),
		coverage: t.text("coverage").notNull(),
		startsAt: t.timestamp("starts_at").notNull(),
		endsAt: t.timestamp("ends_at"),
		status: t.text("status").notNull().default("active").$type<ClientBillingRetainerStatus>(),
		createdByUserId: t
			.text("created_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("client_billing_retainers_account_idx").on(t.accountId),
		uniqueIndex("client_billing_retainers_one_active_uidx")
			.on(t.accountId)
			.where(sql`${t.status} = 'active'`),
	]
)

/**
 * One-approval-per-ENP history for open-pool uploads.
 * After an ENP approves (claims) a request, they cannot approve it again if the
 * client/ENP cancels and the upload returns to the open pool.
 */
export const documentReviewEnpApprovals = createTable(
	"document_review_enp_approvals",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		reviewRequestId: t
			.text("review_request_id")
			.notNull()
			.references(() => documentReviewRequests.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		approvedAt: t.timestamp("approved_at").notNull().defaultNow(),
		/**
		 * Set when the client denies this ENP. Null keeps the permanent one-approval lock.
		 * A denial can be approved again after the cooldown elapses.
		 */
		clientDeniedAt: t.timestamp("client_denied_at"),
		/**
		 * Set when this ENP declines after claiming/approving an open-pool upload.
		 * The request returns to `open` for other ENPs; this row keeps Declined history
		 * (and the permanent re-approve lock) for the declining ENP.
		 */
		enpDeclinedAt: t.timestamp("enp_declined_at"),
		enpDeclineReason: t.text("enp_decline_reason"),
	}),
	t => [
		uniqueIndex("document_review_enp_approvals_review_enp_uidx").on(t.reviewRequestId, t.enpUserId),
		index("document_review_enp_approvals_enp_user_id_idx").on(t.enpUserId),
		index("document_review_enp_approvals_review_request_id_idx").on(t.reviewRequestId),
		index("document_review_enp_approvals_enp_declined_at_idx").on(t.enpDeclinedAt),
	]
)

/** Categories offered in the client Upload a Document modal. */
export const phNotarialDocumentTypeEnum = pgEnum("ph_notarial_document_type", [
	"affidavit",
	"power_of_attorney",
	"deed",
	"contract_agreement",
	"mortgage_security",
	"waiver_release_quitclaim",
	"consent_authorization",
	"certification_sworn_declaration",
	"promissory_note",
	"notarial_will",
	"other",
])

export const documentReviewRequestFiles = createTable(
	"document_review_request_files",
	t => ({
		reviewRequestId: t
			.text("review_request_id")
			.notNull()
			.references(() => documentReviewRequests.id, { onDelete: "cascade" }),
		fileObjectId: t
			.text("file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		displayName: t.text("display_name"),
		/** Original DMS destination, supplied as correlation metadata with the file. */
		dmsReference: t
			.jsonb("dms_reference")
			.$type<{ recordId: string; documentId: string; requestId: string }>(),
		/** DMS-selected hints, not the ENP's final classification. */
		dmsMetadata: t
			.jsonb("dms_metadata")
			.$type<{ category: string; subtype: string; notarialAct: string }>(),
		/** Principal-selected instrument name (e.g. Affidavit of Loss). Same values group together. */
		documentType: t.text("document_type"),
		/**
		 * Standard PH notarial category from the upload modal.
		 * Null on rows created before the category list; `document_type` keeps their original name.
		 */
		phDocumentType: phNotarialDocumentTypeEnum("ph_document_type"),
		/**
		 * Free-text name when `ph_document_type` is `other`.
		 * Trimmed, at most 120 characters. Null for listed categories and legacy rows.
		 */
		documentTypeOther: t.text("document_type_other"),
		/** Immutable copy of the client's original document type proposal. */
		clientDocumentType: t.text("client_document_type"),
		/** Why the client needs this file notarized. One reason per attached document. */
		purposeOfNotarization: t.text("purpose_of_notarization"),
		/** Per-document notarial act and fee set when the ENP sends a quote (REN). */
		notarizationType: t
			.text("notarization_type")
			.$type<
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
				| "inspection_request"
				| "reproduction_request"
			>(),
		feePhp: t.integer("fee_php"),
		/** ENP note for the notarial book. Required when the quoted fee is ₱0. */
		feeRemarks: t.text("fee_remarks"),
		/**
		 * RON-127 — Certified True Copy: the Copy Request letter the principal e-signed at
		 * submission (fields, signature image, `signedAt`). The PDF is rendered on request.
		 */
		ctcRequestLetter: t.jsonb("ctc_request_letter").$type<{
			dateOfRequest: string
			requestingPartyName: string
			enpName: string
			dateOfNotarization: string
			commissionNo: string
			documentType: string
			principals: string
			enfName: string
			enbDocEntryNo: string
			purpose: string
			attachments: string
			address: string
			email: string
			contactNumber: string
			signature: { imageDataUrl: string; signatureType: "drawn" | "typed" | "uploaded" | "default" }
			signedAt: string
		}>(),
		/** BIR eDST stamps the ENP attached when sending the quote. */
		edstCount: t.integer("edst_count").notNull().default(0),
		/** BIR eDST receipt details; kept in sync with `appointment_documents` by file. */
		edstTransactionNo: t.text("edst_transaction_no"),
		edstPaidAt: t.timestamp("edst_paid_at"),
		edstAmountCentavos: t.integer("edst_amount_centavos"),
		/** BIR ATC code the ENP entered when attaching the stamps. */
		edstAtcCode: t.text("edst_atc_code"),
		/**
		 * Per-stamp amount (centavos) + ATC. Kept in sync with `appointment_documents` by file.
		 */
		edstStamps: t
			.jsonb("edst_stamps")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<{ amountCentavos: number; atcCode: string }[]>(),
		/** Notarial book entry locked when the ENP saves eDST details for this instrument. */
		edstEntryNumber: t.text("edst_entry_number"),
		/** ENP sets per document when sending a quote (live = unsigned, pre_signed = signed). */
		signingMode: t.text("signing_mode").notNull().default("live").$type<"live" | "pre_signed">(),
		/** Immutable copy of the client's original signing status proposal. */
		clientSigningMode: t.text("client_signing_mode").$type<"live" | "pre_signed" | null>(),
		/** Client's per-document status, parties, capacity, and pre-signed date and location. */
		clientSigningDetails: t.jsonb("client_signing_details").$type<{
			mode: "live" | "pre_signed"
			partyStructure: "individual" | "multiple"
			principalCapacity: "individual" | "representative"
			parties: {
				partyIndex: number
				name: string
				/**
				 * Added parties. Missing on older rows, which are witnesses.
				 * Legacy `enp` remains readable until
				 * `20261031160000_signing_party_enp_to_witness` rewrites it to `witness`.
				 * New writes are only `client` or `witness`. This is jsonb text, not a Postgres enum.
				 */
				role?: "enp" | "client" | "witness" | null
				/** Legacy split name. New rows store the full name in `name`. */
				firstName?: string | null
				middleName?: string | null
				lastName?: string | null
				suffix?: string | null
				email?: string | null
				/**
				 * Pre-signed + multiple parties: `pre_signed` or `to_sign`.
				 * Null on older rows and on every other flow.
				 */
				signingStatus?: "pre_signed" | "to_sign" | null
				/** Hybrid documents only: this signer's mode. */
				appearanceMode?: "in_person" | "remote" | null
				/** Party 0 only: the uploader is the requester and does not sign ("I'm not a signer"). */
				requesterOnly?: boolean
				signedAt: string | null
				signedLocation: string | null
			}[]
			/** This document's own mode. Missing on older rows and single-document uploads. */
			notarizationMode?: "in_person" | "remote" | "hybrid" | null
			/**
			 * Signers the client listed at upload, kept once the ENP changes the signers on the
			 * quote. Missing until then. jsonb key only; no column change.
			 */
			clientPartyCount?: number
		} | null>(),
		documentTypeConfirmedAt: t.timestamp("document_type_confirmed_at"),
		signingStatusConfirmedAt: t.timestamp("signing_status_confirmed_at"),
		/** ENP sets per document: total signers for this instrument (includes ENP + principal + co-signers). */
		expectedSessionSignerCount: t.integer("expected_session_signer_count").notNull().default(2),
		sessionSignerRoles: t
			.jsonb("session_signer_roles")
			.notNull()
			.default(sql`'["enp","principal"]'::jsonb`)
			.$type<("enp" | "principal" | "witness")[]>(),
		sessionSignerSlots: t
			.jsonb("session_signer_slots")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<{ role: "enp" | "principal" | "witness"; scheduledAt: string }[]>(),
		enpDocumentTypeId: t
			.text("enp_document_type_id")
			.references(() => enpDocumentTypes.id, { onDelete: "set null" }),
		/** Stable order within the review request (0-based). */
		sortOrder: t.integer("sort_order").notNull().default(0),
		/** QuickSign project created when this file enters the IEN queue */
		quicksignProjectId: t
			.text("quicksign_project_id")
			.references(() => quicksignProjects.id, { onDelete: "set null" }),
		/**
		 * Stable id of this document across versions. `file_object_id` always points at the
		 * newest version (the only one signing uses); null means the document was never re-uploaded.
		 */
		documentKey: t.text("document_key"),
		/** Newest version number, shown as `<name>_v<n>`. */
		version: t.integer("version").notNull().default(1),
		/** Set when the assigned ENP removes this document from the quote. The file blob stays. */
		removedAt: t.timestamp("removed_at"),
		removedByUserId: t
			.text("removed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		removedReason: t.text("removed_reason"),
		/** Enterprise batch category tag (e.g. Affidavit, SPA, Board Resolution). */
		documentCategory: t.text("document_category"),
		/** PDF page count extracted on upload for batch summaries & last-page anchoring. */
		pageCount: t.integer("page_count"),
		/** True when ENP flags/excludes an individual file during batch review without rejecting the whole batch. */
		reviewExcluded: t.boolean("review_excluded").notNull().default(false),
		reviewExcludeReason: t.text("review_exclude_reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.reviewRequestId, t.fileObjectId] }),
		index("document_review_request_files_file_object_id_idx").on(t.fileObjectId),
		index("document_review_request_files_quicksign_project_id_idx").on(t.quicksignProjectId),
	]
)

/** Every uploaded version of a review document, oldest first by `version`. */
export const documentReviewFileVersions = createTable(
	"document_review_file_versions",
	t => ({
		reviewRequestId: t
			.text("review_request_id")
			.notNull()
			.references(() => documentReviewRequests.id, { onDelete: "cascade" }),
		documentKey: t.text("document_key").notNull(),
		version: t.integer("version").notNull(),
		fileObjectId: t
			.text("file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		displayName: t.text("display_name"),
		uploadedByUserId: t
			.text("uploaded_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		uploadedByRole: t.text("uploaded_by_role").notNull().$type<"client" | "enp">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.reviewRequestId, t.documentKey, t.version] }),
		index("document_review_file_versions_file_object_id_idx").on(t.fileObjectId),
	]
)

// ============================================================================
// ENP COMMISSION APPLICATIONS (ENA review)
// ============================================================================

export const enpCommissionApplicationStatusEnum = [
	"submitted",
	"under_review",
	"hearing_scheduled",
	"approved",
	"rejected",
] as const

export const enpCommissionStatusEnum = ["active", "revoked", "resigned", "expired"] as const

export const commissionHearingOppositionStatusEnum = [
	"filed",
	"forwarded",
	"access_granted",
	"appeared",
	"denied_no_show",
	"sustained",
	"overruled",
] as const

export const enpCommissionApplicationRequirementEnum = [
	"good_moral",
	"passport_photo",
	"filing_fee",
	"enf_video_certification",
] as const

export const enpCommissionApplications = createTable(
	"enp_commission_applications",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		applicantUserId: t
			.text("applicant_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "restrict" }),
		citizenship: t.text("citizenship").notNull(),
		ulasComplianceNumber: t.text("ulas_compliance_number"),
		qualificationsStatement: t.text("qualifications_statement").notNull(),
		undertakingRules: t.boolean("undertaking_rules").notNull(),
		undertakingDataSharing: t.boolean("undertaking_data_sharing").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("submitted")
			.$type<(typeof enpCommissionApplicationStatusEnum)[number]>(),
		decisionReason: t.text("decision_reason"),
		submittedAt: t.timestamp("submitted_at").notNull().defaultNow(),
		summaryHearingScheduledAt: t.timestamp("summary_hearing_scheduled_at"),
		summaryHearingRoomId: t
			.text("summary_hearing_room_id")
			.references((): AnyPgColumn => commissionHearingRooms.id, { onDelete: "set null" }),
		/** @deprecated Use summaryHearingRoomId for dedicated ENA commission hearings. */
		summaryHearingAppointmentId: t
			.text("summary_hearing_appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		/** @deprecated Use summaryHearingAppointmentId — legacy external videoconference URLs */
		summaryHearingMeetingUrl: t.text("summary_hearing_meeting_url"),
		summaryHearingInstructions: t.text("summary_hearing_instructions"),
		summaryHearingScheduledByUserId: t
			.text("summary_hearing_scheduled_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enp_commission_applications_applicant_user_id_idx").on(t.applicantUserId),
		index("enp_commission_applications_sub_org_id_idx").on(t.subOrgId),
		index("enp_commission_applications_status_idx").on(t.status),
		index("enp_commission_applications_submitted_at_idx").on(t.submittedAt),
		index("enp_commission_applications_summary_hearing_scheduled_at_idx").on(
			t.summaryHearingScheduledAt
		),
		index("enp_commission_applications_summary_hearing_room_id_idx").on(t.summaryHearingRoomId),
		index("enp_commission_applications_summary_hearing_appointment_id_idx").on(
			t.summaryHearingAppointmentId
		),
	]
)

export const enpCommissionApplicationDocuments = createTable(
	"enp_commission_application_documents",
	t => ({
		applicationId: t
			.text("application_id")
			.notNull()
			.references((): AnyPgColumn => enpCommissionApplications.id, { onDelete: "cascade" }),
		requirementKey: t
			.text("requirement_key")
			.notNull()
			.$type<(typeof enpCommissionApplicationRequirementEnum)[number]>(),
		fileObjectId: t
			.text("file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.applicationId, t.requirementKey] }),
		index("enp_commission_application_documents_file_object_id_idx").on(t.fileObjectId),
	]
)

export const commissionHearingRooms = createTable(
	"commission_hearing_rooms",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		applicationId: t
			.text("application_id")
			.notNull()
			.references(() => enpCommissionApplications.id, { onDelete: "cascade" }),
		enaUserId: t
			.text("ena_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		applicantUserId: t
			.text("applicant_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		livekitRoomName: t.text("livekit_room_name").notNull().unique(),
		scheduledAt: t.timestamp("scheduled_at"),
		instructions: t.text("instructions"),
		status: t
			.text("status")
			.notNull()
			.default("scheduled")
			.$type<"scheduled" | "in_session" | "ended" | "cancelled">(),
		startedAt: t.timestamp("started_at"),
		endedAt: t.timestamp("ended_at"),
		recordingEgressId: t.text("recording_egress_id"),
		recordingFileObjectId: t
			.text("recording_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		recordingStartedAt: t.timestamp("recording_started_at"),
		recordingStoppedAt: t.timestamp("recording_stopped_at"),
		applicantInviteTokenHash: t.text("applicant_invite_token_hash"),
		applicantInviteExpiresAt: t.timestamp("applicant_invite_expires_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("commission_hearing_rooms_application_id_uidx").on(t.applicationId),
		index("commission_hearing_rooms_ena_user_id_idx").on(t.enaUserId),
		index("commission_hearing_rooms_applicant_user_id_idx").on(t.applicantUserId),
		index("commission_hearing_rooms_status_idx").on(t.status),
		index("commission_hearing_rooms_scheduled_at_idx").on(t.scheduledAt),
	]
)

export const commissionHearingOppositions = createTable(
	"commission_hearing_oppositions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		applicationId: t
			.text("application_id")
			.notNull()
			.references(() => enpCommissionApplications.id, { onDelete: "cascade" }),
		hearingRoomId: t
			.text("hearing_room_id")
			.references(() => commissionHearingRooms.id, { onDelete: "set null" }),
		oppositorName: t.text("oppositor_name").notNull(),
		oppositorEmail: t.text("oppositor_email").notNull(),
		oppositorUserId: t.text("oppositor_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		grounds: t.text("grounds").notNull(),
		verifiedDocumentFileObjectId: t
			.text("verified_document_file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		representativeDocumentFileObjectId: t
			.text("representative_document_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		status: t
			.text("status")
			.notNull()
			.default("filed")
			.$type<(typeof commissionHearingOppositionStatusEnum)[number]>(),
		accessTokenHash: t.text("access_token_hash"),
		accessExpiresAt: t.timestamp("access_expires_at"),
		nonAppearanceExcused: t.boolean("non_appearance_excused").notNull().default(false),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("commission_hearing_oppositions_application_id_idx").on(t.applicationId),
		index("commission_hearing_oppositions_hearing_room_id_idx").on(t.hearingRoomId),
		index("commission_hearing_oppositions_status_idx").on(t.status),
		index("commission_hearing_oppositions_oppositor_email_idx").on(t.oppositorEmail),
	]
)

export const enpCommissions = createTable(
	"enp_commissions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		applicationId: t
			.text("application_id")
			.notNull()
			.references(() => enpCommissionApplications.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		commissionedName: t.text("commissioned_name").notNull(),
		placeOfWork: t.text("place_of_work").notNull(),
		commissionDate: t.timestamp("commission_date").notNull(),
		termEndDate: t.timestamp("term_end_date").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("active")
			.$type<(typeof enpCommissionStatusEnum)[number]>(),
		certificateFileObjectId: t
			.text("certificate_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		issuedByUserId: t
			.text("issued_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		amNumber: t.text("am_number").notNull().default("A.M. No. 24-10-14-SC"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("enp_commissions_application_id_uidx").on(t.applicationId),
		index("enp_commissions_enp_user_id_idx").on(t.enpUserId),
		index("enp_commissions_status_idx").on(t.status),
	]
)

export const commissionHearingMessages = createTable(
	"commission_hearing_messages",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		hearingRoomId: t
			.text("hearing_room_id")
			.notNull()
			.references(() => commissionHearingRooms.id, { onDelete: "cascade" }),
		senderUserId: t
			.text("sender_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		body: t.text("body").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("commission_hearing_messages_room_created_at_idx").on(t.hearingRoomId, t.createdAt),
		index("commission_hearing_messages_sender_user_id_idx").on(t.senderUserId),
	]
)

export const commissionHearingRoomParticipants = createTable(
	"commission_hearing_room_participants",
	t => ({
		hearingRoomId: t
			.text("hearing_room_id")
			.notNull()
			.references(() => commissionHearingRooms.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		joinedAt: t.timestamp("joined_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.hearingRoomId, t.userId] }),
		index("commission_hearing_room_participants_user_id_idx").on(t.userId),
	]
)

// ============================================================================
// ENP DOCUMENT TYPES (custom catalog + pricing)
// ============================================================================

export const enpDocumentTypes = createTable(
	"enp_document_types",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		name: t.text("name").notNull(),
		pricePhp: t.integer("price_php").notNull(),
		isActive: t.boolean("is_active").notNull().default(true),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("enp_document_types_enp_user_id_idx").on(t.enpUserId),
		index("enp_document_types_is_active_idx").on(t.isActive),
	]
)

/** Meeting addresses an ENP has used on in-person quotes, offered again on later quotes. */
export const enpSavedAddresses = createTable(
	"enp_saved_addresses",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		address: t.text("address").notNull(),
		lastUsedAt: t.timestamp("last_used_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [uniqueIndex("enp_saved_addresses_enp_address_uidx").on(t.enpUserId, t.address)]
)

/**
 * What a user has already seen in the notification bell.
 *
 * Bell items are built from live data (an upload stays "to claim" until claimed), so "read"
 * is the user's own mark: everything up to `readAllAt`, plus items opened one by one since.
 * One row per user, so the mark follows them across browsers and devices.
 */
export const notificationReadStates = createTable("notification_read_states", t => ({
	userId: t
		.text("user_id")
		.primaryKey()
		.references(() => users.id, { onDelete: "cascade" }),
	readAllAt: t.timestamp("read_all_at"),
	readIds: t.jsonb("read_ids").$type<string[]>().notNull().default([]),
	updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
}))

export const appointmentDocumentTypes = createTable(
	"appointment_document_types",
	t => ({
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		enpDocumentTypeId: t
			.text("enp_document_type_id")
			.notNull()
			.references(() => enpDocumentTypes.id, { onDelete: "restrict" }),
		/** Freeze the price at booking time for auditability. */
		pricePhpSnapshot: t.integer("price_php_snapshot").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.appointmentId, t.enpDocumentTypeId] }),
		index("appointment_document_types_appointment_id_idx").on(t.appointmentId),
		index("appointment_document_types_enp_document_type_id_idx").on(t.enpDocumentTypeId),
	]
)

export const documentReviewRequestDocumentTypes = createTable(
	"document_review_request_document_types",
	t => ({
		reviewRequestId: t
			.text("review_request_id")
			.notNull()
			.references(() => documentReviewRequests.id, { onDelete: "cascade" }),
		enpDocumentTypeId: t
			.text("enp_document_type_id")
			.notNull()
			.references(() => enpDocumentTypes.id, { onDelete: "restrict" }),
		/** Freeze the price at request time for auditability. */
		pricePhpSnapshot: t.integer("price_php_snapshot").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.reviewRequestId, t.enpDocumentTypeId] }),
		index("document_review_request_document_types_review_request_id_idx").on(t.reviewRequestId),
		index("document_review_request_document_types_enp_document_type_id_idx").on(
			t.enpDocumentTypeId
		),
	]
)

// ============================================================================
// NOTARIAL VIDEO SESSIONS + IN-SESSION CHAT (E5)
// ============================================================================

export const sessionRooms = createTable(
	"session_rooms",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		livekitRoomName: t.text("livekit_room_name").notNull().unique(),
		guestInviteTokenHash: t.text("guest_invite_token_hash"),
		guestInviteExpiresAt: t.timestamp("guest_invite_expires_at"),
		/** principal | witness — set when ENP mints a session guest invite link */
		guestInviteIntendedRole: t.text("guest_invite_intended_role").$type<"principal" | "witness">(),
		startedAt: t.timestamp("started_at").notNull().defaultNow(),
		/** REN sessions: shared meeting time limit for all participants. */
		meetingEndsAt: t.timestamp("meeting_ends_at"),
		/**
		 * Extra 30-minute REN blocks already paid for. Each one debited 1 Qredit and
		 * added ₱50 to the client session fee when the payment succeeded.
		 */
		timeBlocksCharged: t.integer("time_blocks_charged").notNull().default(0),
		/**
		 * Set when the ENP asks for another 30 minutes. Cleared when the ₱50 is paid
		 * (the block starts) or when the meeting ends without that payment.
		 */
		extensionRequestedAt: t.timestamp("extension_requested_at"),
		endedAt: t.timestamp("ended_at"),
		recordingEgressId: t.text("recording_egress_id"),
		recordingStartedAt: t.timestamp("recording_started_at"),
		recordingFileObjectId: t.text("recording_file_object_id").references(() => fileObjects.id, {
			onDelete: "set null",
		}),
		recordingStoppedAt: t.timestamp("recording_stopped_at"),
		/**
		 * Which run of this appointment's meeting the room is on. Starts at 1 and goes up by one each
		 * time an ended room is reopened (a reschedule), so every run records into its own segment
		 * group. Recordings are stamped with it when they are linked.
		 */
		recordingSessionSeq: t.integer("recording_session_seq").notNull().default(1),
		/**
		 * The run (`recording_session_seq`) the current recording segment started in. Stamped when the
		 * segment is claimed and carried to finalize, so a finalize that lands after a reschedule
		 * reopen still links the recording to the run it was recorded in. Null on rows from before.
		 */
		recordingEgressSessionSeq: t.integer("recording_egress_session_seq"),
		/**
		 * Egress minutes (each segment rounded up) of the recording segments that already ended and
		 * were moved out of the recording_* columns, which only describe the current segment. Usage
		 * billing adds this to the current segment so every segment of every run is counted once.
		 */
		recordingPriorEgressMinutes: t.integer("recording_prior_egress_minutes").notNull().default(0),
		/**
		 * Set when ENP leaves mid-session; cleared on ENP rejoin. Egress keeps running.
		 * While set, the "Time left" countdown freezes; on resume `meetingEndsAt` is
		 * extended by the pause duration so unused time is restored.
		 */
		meetingPausedAt: t.timestamp("meeting_paused_at"),
		meetingPausedByUserId: t.text("meeting_paused_by_user_id").references(() => users.id, {
			onDelete: "set null",
		}),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("session_rooms_appointment_id_uidx").on(t.appointmentId),
		index("session_rooms_livekit_room_name_idx").on(t.livekitRoomName),
	]
)

export type MeetingExtensionRequestKind = "client_request" | "enp_fault" | "enp_client_pays"
export type MeetingExtensionRequestStatus =
	| "pending"
	| "approved"
	| "rejected"
	| "granted"
	| "session_ended"
export type MeetingExtensionTerminalOutcome = "rejected" | "session_ended" | "granted"
export type MeetingExtensionEventType =
	| "requested"
	| "approved"
	| "rejected"
	| "granted"
	| "session_ended"

/**
 * Append-only history of extension requests, approvals, rejections, and ENP-fault grants.
 * Rows are updated from pending to a terminal status. They are not deleted.
 * `extension_requested_at` stays the client-payment wait flag and is not reused
 * for a client request that has not been approved.
 */
export const meetingExtensionRequests = createTable(
	"meeting_extension_requests",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		sessionRoomId: t
			.text("session_room_id")
			.notNull()
			.references(() => sessionRooms.id, { onDelete: "cascade" }),
		kind: t.text("kind").notNull().$type<MeetingExtensionRequestKind>(),
		status: t.text("status").notNull().$type<MeetingExtensionRequestStatus>(),
		requestedByUserId: t
			.text("requested_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		requestedAt: t.timestamp("requested_at").notNull(),
		approvedByUserId: t
			.text("approved_by_user_id")
			.references(() => users.id, { onDelete: "restrict" }),
		approvedAt: t.timestamp("approved_at"),
		closedByUserId: t
			.text("closed_by_user_id")
			.references(() => users.id, { onDelete: "restrict" }),
		closedAt: t.timestamp("closed_at"),
		/** Set once. Grant does not clear approval, and end is not stored as a rejection. */
		terminalOutcome: t.text("terminal_outcome").$type<MeetingExtensionTerminalOutcome>(),
		/** `time_blocks_charged` when this request was approved. A later grant must start there. */
		openedAtBlock: t.integer("opened_at_block"),
		reason: t.text("reason"),
		/** Client PHP for this action. 0 while pending, on ENP-fault, and on a ₱0 quote. */
		clientPhp: t.integer("client_php").notNull().default(0),
		/** ENP Qredits debited for this action. 0 until the clock actually moves. */
		qredits: t.integer("qredits").notNull().default(0),
		idempotencyKey: t.text("idempotency_key").notNull(),
		/** `session_rooms.time_blocks_charged` after a grant. Null until time is added. */
		blockNumber: t.integer("block_number"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("meeting_extension_requests_idempotency_uidx").on(
			t.appointmentId,
			t.idempotencyKey
		),
		uniqueIndex("meeting_extension_requests_one_open_uidx")
			.on(t.appointmentId)
			.where(sql`${t.kind} = 'client_request' AND ${t.status} IN ('pending', 'approved')`),
		index("meeting_extension_requests_appointment_idx").on(t.appointmentId, t.createdAt),
		check(
			"meeting_extension_requests_kind_chk",
			sql`"kind" IN ('client_request', 'enp_fault', 'enp_client_pays')`
		),
		check(
			"meeting_extension_requests_status_chk",
			sql`"status" IN ('pending', 'approved', 'rejected', 'granted', 'session_ended')`
		),
		check(
			"meeting_extension_requests_terminal_chk",
			sql`"terminal_outcome" IS NULL OR "terminal_outcome" IN ('rejected', 'session_ended', 'granted')`
		),
		check(
			"meeting_extension_requests_fault_shape_chk",
			sql`"kind" <> 'enp_fault' OR ("status" = 'granted' AND "client_php" = 0 AND "qredits" = 1 AND "reason" IS NOT NULL AND length(trim("reason")) > 0)`
		),
		check(
			"meeting_extension_requests_pending_shape_chk",
			sql`"kind" <> 'client_request' OR "status" <> 'pending' OR ("client_php" = 0 AND "qredits" = 0)`
		),
	]
)

/** Append-only. These rows are never updated or deleted by the extension flow. */
export const meetingExtensionEvents = createTable(
	"meeting_extension_events",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		requestId: t
			.text("request_id")
			.notNull()
			.references(() => meetingExtensionRequests.id, { onDelete: "restrict" }),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		eventType: t.text("event_type").notNull().$type<MeetingExtensionEventType>(),
		actorUserId: t
			.text("actor_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		clientPhp: t.integer("client_php").notNull().default(0),
		qredits: t.integer("qredits").notNull().default(0),
		blockNumber: t.integer("block_number"),
		reason: t.text("reason"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("meeting_extension_events_request_idx").on(t.requestId, t.createdAt),
		index("meeting_extension_events_appointment_idx").on(t.appointmentId, t.createdAt),
		check(
			"meeting_extension_events_type_chk",
			sql`"event_type" IN ('requested', 'approved', 'rejected', 'granted', 'session_ended')`
		),
	]
)

/** In-session chat (E5). DM channels use a separate flow in E8. */
export const sessionMessages = createTable(
	"messages",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		sessionRoomId: t
			.text("session_room_id")
			.notNull()
			.references(() => sessionRooms.id, { onDelete: "cascade" }),
		senderUserId: t
			.text("sender_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		body: t.text("body").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("messages_session_room_id_created_at_idx").on(t.sessionRoomId, t.createdAt),
		index("messages_sender_user_id_idx").on(t.senderUserId),
	]
)

// ============================================================================
// DIRECT MESSAGES (E8)
// ============================================================================

export const dmConversations = createTable(
	"dm_conversations",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		/** `min(userA,userB) + ':' + max(userA,userB)` (lexicographic on user ids) */
		convKey: t.text("conv_key").notNull().unique(),
		lowUserId: t
			.text("low_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		highUserId: t
			.text("high_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		lastMessagePreview: t.text("last_message_preview"),
		lastMessageAt: t.timestamp("last_message_at"),
		/** Soft archive visible only in the Superadmin QChat workspace. */
		superAdminArchivedAt: t.timestamp("super_admin_archived_at"),
		/** Hide this conversation only from the Superadmin QChat workspace. */
		superAdminDeletedAt: t.timestamp("super_admin_deleted_at"),
		lowUserLastReadAt: t.timestamp("low_user_last_read_at"),
		highUserLastReadAt: t.timestamp("high_user_last_read_at"),
		/**
		 * T-008 §6.1: `team` = the shared "QLegal Tech Team" thread for one customer, visible to
		 * every current super_admin and Operations Admin. Everything else stays `direct`.
		 */
		kind: t.text("kind").notNull().default("direct").$type<"direct" | "team">(),
		/** The non-staff participant of a team thread (null for direct threads). */
		customerUserId: t.text("customer_user_id").references(() => users.id, { onDelete: "cascade" }),
		/** Team-level archive (hides for all staff; cleared by a new customer message). */
		teamArchivedAt: t.timestamp("team_archived_at"),
		teamArchivedByUserId: t
			.text("team_archived_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		/** Legacy thread merged into a team thread by M3 (kept for provenance and rollback). */
		mergedIntoConversationId: t
			.text("merged_into_conversation_id")
			.references((): AnyPgColumn => dmConversations.id, { onDelete: "set null" }),
		/** Set by the M3 dry-run categories Ken keeps; drives the "Shared with QLegal staff" banner. */
		sensitiveFlag: t.boolean("sensitive_flag").notNull().default(false),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("dm_conversations_low_user_id_idx").on(t.lowUserId),
		index("dm_conversations_high_user_id_idx").on(t.highUserId),
		uniqueIndex("dm_conversations_team_customer_uidx")
			.on(t.customerUserId)
			.where(sql`${t.kind} = 'team'`),
		index("dm_conversations_merged_into_idx")
			.on(t.mergedIntoConversationId)
			.where(sql`${t.mergedIntoConversationId} is not null`),
	]
)

/** T-008 §6.1 (Q10): per-staff read cursor on team threads. */
export const dmConversationStaffReads = createTable(
	"dm_conversation_staff_reads",
	t => ({
		conversationId: t
			.text("conversation_id")
			.notNull()
			.references(() => dmConversations.id, { onDelete: "cascade" }),
		staffUserId: t
			.text("staff_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		lastReadAt: t.timestamp("last_read_at").notNull(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.conversationId, t.staffUserId] }),
		index("dm_conversation_staff_reads_staff_idx").on(t.staffUserId),
	]
)

export const dmMessages = createTable(
	"dm_messages",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		conversationId: t
			.text("conversation_id")
			.notNull()
			.references(() => dmConversations.id, { onDelete: "cascade" }),
		senderUserId: t
			.text("sender_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		type: t
			.text("type")
			.notNull()
			.default("text")
			.$type<"text" | "file" | "system" | "notification">(),
		content: t.text("content").notNull(),
		fileUrl: t.text("file_url"),
		deletedForEveryoneAt: t.timestamp("deleted_for_everyone_at"),
		ticketId: t.integer("ticket_id").references(() => tickets.id, { onDelete: "set null" }),
		/** Messenger-style reply target in the same conversation; null when not a reply. */
		replyToMessageId: t
			.text("reply_to_message_id")
			.references((): AnyPgColumn => dmMessages.id, { onDelete: "set null" }),
		/**
		 * What a system message *is*, for the one-shot check — `welcome`, and whatever
		 * follows it. Null for everything a person typed.
		 *
		 * **The identity of the message, which its words are not.** One-shot system DMs used
		 * to be deduped by exact `content`, so editing the text re-delivered the message to
		 * every user who already had it: a typo fix, a punctuation change, or naming the
		 * brand the user actually signed up under would each have greeted everyone a second
		 * time.
		 */
		dedupeKey: t.text("dedupe_key"),
		/** T-008 §6.1: `automation` messages are credited to the team, never to a person. */
		senderKind: t.text("sender_kind").notNull().default("human").$type<"human" | "automation">(),
		/** Staff sender snapshots, shown to staff viewers only (never projected to customers). */
		senderEmailSnapshot: t.text("sender_email_snapshot"),
		senderNameSnapshot: t.text("sender_name_snapshot"),
		senderRoleSnapshot: t.text("sender_role_snapshot"),
		/** Merge provenance (M3): the legacy thread this message came from. */
		originConversationId: t
			.text("origin_conversation_id")
			.references((): AnyPgColumn => dmConversations.id, { onDelete: "set null" }),
		/** Rev 1 R5: stored client-facing name for team-side attachments (`QLegal-document-…`). */
		customerFileName: t.text("customer_file_name"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("dm_messages_conversation_id_created_at_idx").on(t.conversationId, t.createdAt),
		index("dm_messages_ticket_id_created_at_idx").on(t.ticketId, t.createdAt),
		index("dm_messages_reply_to_message_id_idx").on(t.replyToMessageId),
		uniqueIndex("dm_messages_sender_dedupe_key_uidx")
			.on(t.conversationId, t.senderUserId, t.dedupeKey)
			.where(sql`${t.dedupeKey} is not null`),
	]
)

/** Per-user message deletion; the message remains visible to other participants. */
export const dmMessageUserDeletions = createTable(
	"dm_message_user_deletions",
	t => ({
		messageId: t
			.text("message_id")
			.notNull()
			.references(() => dmMessages.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		deletedAt: t.timestamp("deleted_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.messageId, t.userId] }),
		index("dm_message_user_deletions_user_id_idx").on(t.userId),
	]
)

export const messageFilterTerms = createTable(
	"message_filter_terms",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		term: t.text("term").notNull(),
		normalized: t.text("normalized").notNull(),
		language: t
			.text("language")
			.notNull()
			.default("other")
			.$type<"en" | "tl" | "ceb" | "ilo" | "hil" | "other">(),
		category: t
			.text("category")
			.notNull()
			.default("profanity")
			.$type<"profanity" | "slur" | "competitor">(),
		action: t.text("action").notNull().default("mask").$type<"mask" | "block">(),
		isActive: t.boolean("is_active").notNull().default(true),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("message_filter_terms_normalized_uq").on(t.normalized),
		index("message_filter_terms_active_idx").on(t.isActive),
	]
)

export const sessionRoomGuests = createTable(
	"session_room_guests",
	t => ({
		sessionRoomId: t
			.text("session_room_id")
			.notNull()
			.references(() => sessionRooms.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.sessionRoomId, t.userId] }),
		index("session_room_guests_user_id_idx").on(t.userId),
	]
)

/** ENP-invited session guests (by email). Lets signer assignment list them before they join LiveKit. */
export const sessionRoomGuestInvites = createTable(
	"session_room_guest_invites",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		sessionRoomId: t
			.text("session_room_id")
			.notNull()
			.references(() => sessionRooms.id, { onDelete: "cascade" }),
		inviteeEmail: t.text("invitee_email").notNull(),
		inviteeUserId: t.text("invitee_user_id").references(() => users.id, { onDelete: "set null" }),
		invitedByUserId: t
			.text("invited_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Document signing role chosen when the ENP invited this guest (principal | witness). */
		intendedRole: t.text("intended_role").$type<"principal" | "witness">(),
		/** Hybrid sessions: in-person vs remote appearance chosen at invite time. */
		appearanceMode: t.text("appearance_mode").$type<"in_person" | "remote" | null>(),
		/**
		 * SHA-256 of this invite's own meeting link secret (`?guest=`). Only the hash is stored;
		 * the raw token is emailed once. Binds the link to this row's email.
		 */
		inviteTokenHash: t.text("invite_token_hash"),
		inviteTokenExpiresAt: t.timestamp("invite_token_expires_at"),
		/** First successful guest join through this invite. */
		acceptedAt: t.timestamp("accepted_at"),
		/** Account that accepted (joined with) this invite; the seat is bound to it. */
		acceptedByUserId: t
			.text("accepted_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("session_room_guest_invites_room_email_uidx").on(t.sessionRoomId, t.inviteeEmail),
		index("session_room_guest_invites_user_id_idx").on(t.inviteeUserId),
		uniqueIndex("session_room_guest_invites_invite_token_hash_uidx")
			.on(t.inviteTokenHash)
			.where(sql`${t.inviteTokenHash} IS NOT NULL`),
	]
)

/**
 * Invite-link QChat DMs waiting for a co-signer to create an account.
 * Flushed on signup / first authenticated access by email.
 */
export const pendingGuestInviteQchatMessages = createTable(
	"pending_guest_invite_qchat_messages",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		recipientEmail: t.text("recipient_email").notNull(),
		senderUserId: t
			.text("sender_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		joinUrl: t.text("join_url").notNull(),
		content: t.text("content").notNull(),
		dedupeKey: t.text("dedupe_key").notNull(),
		intendedRole: t.text("intended_role").$type<"principal" | "witness" | null>(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		deliveredAt: t.timestamp("delivered_at"),
	}),
	t => [
		uniqueIndex("pending_guest_invite_qchat_messages_dedupe_uidx").on(t.dedupeKey),
		index("pending_guest_invite_qchat_messages_email_pending_idx").on(t.recipientEmail),
	]
)

/** Processed LiveKit webhook event ids for idempotent ingestion. */
export const livekitWebhookEvents = createTable(
	"livekit_webhook_events",
	t => ({
		eventId: t.text("event_id").primaryKey(),
		eventType: t.text("event_type").notNull(),
		receivedAt: t.timestamp("received_at").notNull().defaultNow(),
	}),
	t => [index("livekit_webhook_events_received_at_idx").on(t.receivedAt)]
)

/**
 * DocOnChain outbound webhook deliveries (`project.completed` / `signed` / `validated`).
 * Primary key is DocOnChain `id` / `X-Doconchain-Event-Id` for idempotent ingestion.
 */
export const doconchainWebhookEvents = createTable(
	"doconchain_webhook_events",
	t => ({
		eventId: t.text("event_id").primaryKey(),
		eventType: t.text("event_type").notNull(),
		deliveryId: t.text("delivery_id"),
		projectUuid: t.text("project_uuid"),
		projectStatus: t.text("project_status"),
		apiVersion: t.text("api_version"),
		payloadJson: t.jsonb("payload_json").$type<Record<string, unknown>>(),
		quicksignProjectId: t
			.text("quicksign_project_id")
			.references(() => quicksignProjects.id, { onDelete: "set null" }),
		receivedAt: t.timestamp("received_at").notNull().defaultNow(),
	}),
	t => [
		index("doconchain_webhook_events_received_at_idx").on(t.receivedAt),
		index("doconchain_webhook_events_project_uuid_idx").on(t.projectUuid),
		index("doconchain_webhook_events_quicksign_project_id_idx").on(t.quicksignProjectId),
	]
)

/** Per-participant join→leave billing span for a session room. */
export const livekitParticipantSessions = createTable(
	"livekit_participant_sessions",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		joinEventId: t.text("join_event_id"),
		sessionRoomId: t
			.text("session_room_id")
			.notNull()
			.references(() => sessionRooms.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		participantUserId: t
			.text("participant_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		participantRole: t
			.text("participant_role")
			.notNull()
			.default("unknown")
			.$type<"enp" | "client" | "guest_signer" | "admin_host" | "unknown">(),
		livekitParticipantSid: t.text("livekit_participant_sid").notNull(),
		joinedAt: t.timestamp("joined_at").notNull(),
		leftAt: t.timestamp("left_at"),
		durationSeconds: t.integer("duration_seconds"),
		billableMinutes: t.integer("billable_minutes"),
		open: t.boolean("open").notNull().default(true),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("livekit_participant_sessions_enp_joined_idx").on(t.enpUserId, t.joinedAt),
		index("livekit_participant_sessions_appointment_idx").on(t.appointmentId),
		index("livekit_participant_sessions_room_open_idx").on(t.sessionRoomId, t.open),
		uniqueIndex("livekit_participant_sessions_room_sid_open_uidx")
			.on(t.sessionRoomId, t.livekitParticipantSid)
			.where(sql`${t.open} = true`),
	]
)

/** Finalized per-room LiveKit usage and cost snapshot attributed to the ENP subscriber. */
export const livekitRoomUsage = createTable(
	"livekit_room_usage",
	t => ({
		sessionRoomId: t
			.text("session_room_id")
			.primaryKey()
			.references(() => sessionRooms.id, { onDelete: "cascade" }),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		webrtcBillableMinutes: t.integer("webrtc_billable_minutes").notNull().default(0),
		egressBillableMinutes: t.integer("egress_billable_minutes").notNull().default(0),
		estimatedBandwidthGb: t.doublePrecision("estimated_bandwidth_gb"),
		estimatedCostUsd: t.doublePrecision("estimated_cost_usd").notNull().default(0),
		estimatedCostPhp: t.doublePrecision("estimated_cost_php").notNull().default(0),
		costRatesSnapshot: t.text("cost_rates_snapshot"),
		finalizedAt: t.timestamp("finalized_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("livekit_room_usage_enp_finalized_idx").on(t.enpUserId, t.finalizedAt),
		index("livekit_room_usage_appointment_idx").on(t.appointmentId),
	]
)

export const examAttemptAnswers = createTable(
	"exam_attempt_answers",
	t => ({
		attemptId: t
			.text("attempt_id")
			.notNull()
			.references(() => examAttempts.id, { onDelete: "cascade" }),
		questionId: t
			.text("question_id")
			.notNull()
			.references(() => examQuestions.id, { onDelete: "restrict" }),
		choiceKey: t.text("choice_key").notNull(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		primaryKey({ columns: [t.attemptId, t.questionId] }),
		index("exam_attempt_answers_attempt_idx").on(t.attemptId),
	]
)

// ============================================================================
// LEGAL TEMPLATE DRAFTS
// ============================================================================

export const legalTemplateFieldTypeEnum = pgEnum("legal_template_field_type", [
	"text",
	"textarea",
	"date",
	"number",
	"checkbox",
	"select",
])

export const legalTemplateFormatEnum = pgEnum("legal_template_format", ["docx", "pdf", "unknown"])
export const legalTemplateValidationStatusEnum = pgEnum("legal_template_validation_status", [
	"pending",
	"valid",
	"invalid",
])
export const legalTemplateExportFormatEnum = pgEnum("legal_template_export_format", ["docx", "pdf"])

/**
 * Persists a lawyer/ENP's in-progress form data for a legal document template.
 * One row per user per template (upsert on save). The `data` column holds the
 * full JSON form state so the lawyer can resume editing from any device.
 */
export const legalTemplateDrafts = createTable(
	"legal_template_drafts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** Matches TemplateId in the frontend: affidavit-of-loss | affidavit-of-discrepancy | sworn-affidavit-name-discrepancy */
		templateId: t.text("template_id").notNull(),
		/** Full form-field JSON blob */
		data: t.jsonb("data").notNull(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("legal_template_drafts_user_template_uidx").on(t.userId, t.templateId),
		index("legal_template_drafts_user_id_idx").on(t.userId),
	]
)

export const legalTemplateForms = createTable(
	"legal_template_forms",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		enpUserId: t.text("enp_user_id").references(() => users.id, { onDelete: "cascade" }),
		builtInTemplateId: t.text("built_in_template_id"),
		name: t.text("name").notNull(),
		description: t.text("description"),
		status: t.text("status").notNull().default("active").$type<"active" | "archived">(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		index("legal_template_forms_enp_user_id_idx").on(t.enpUserId),
		index("legal_template_forms_built_in_template_id_idx").on(t.builtInTemplateId),
		uniqueIndex("legal_template_forms_builtin_uidx")
			.on(t.builtInTemplateId)
			.where(sql`enp_user_id is null and deleted_at is null`),
		uniqueIndex("legal_template_forms_enp_builtin_uidx")
			.on(t.enpUserId, t.builtInTemplateId)
			.where(sql`built_in_template_id is not null and deleted_at is null`),
		uniqueIndex("legal_template_forms_enp_name_uidx")
			.on(t.enpUserId, t.name)
			.where(sql`built_in_template_id is null and deleted_at is null`),
	]
)

export const legalTemplateUploads = createTable(
	"legal_template_uploads",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		formId: t
			.text("form_id")
			.notNull()
			.references(() => legalTemplateForms.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		fileObjectId: t
			.text("file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		originalFileName: t.text("original_file_name").notNull(),
		version: t.integer("version").notNull().default(1),
		isActive: t.boolean("is_active").notNull().default(true),
		templateFormat: legalTemplateFormatEnum("template_format").default("unknown").notNull(),
		detectedPlaceholderKeys: t
			.jsonb("detected_placeholder_keys")
			.$type<string[]>()
			.default([])
			.notNull(),
		validationStatus: legalTemplateValidationStatusEnum("validation_status")
			.default("pending")
			.notNull(),
		lastValidatedAt: t.timestamp("last_validated_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		index("legal_template_uploads_form_id_idx").on(t.formId),
		index("legal_template_uploads_enp_user_id_idx").on(t.enpUserId),
		uniqueIndex("legal_template_uploads_active_form_uidx")
			.on(t.formId)
			.where(sql`is_active = true and deleted_at is null`),
	]
)

export const legalTemplateFields = createTable(
	"legal_template_fields",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		formId: t
			.text("form_id")
			.notNull()
			.references(() => legalTemplateForms.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		key: t.text("key").notNull(),
		label: t.text("label").notNull(),
		type: legalTemplateFieldTypeEnum("type").default("text").notNull(),
		required: t.boolean("required").default(false).notNull(),
		options: t.jsonb("options").$type<string[]>().default([]).notNull(),
		defaultValue: t.text("default_value"),
		helpText: t.text("help_text"),
		inputMode: t.text("input_mode").$type<"default" | "middle_name" | "phone_number" | null>(),
		sortOrder: t.integer("sort_order").default(0).notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		uniqueIndex("legal_template_fields_form_key_unique").on(t.formId, t.key),
		index("legal_template_fields_form_order_idx").on(t.formId, t.sortOrder),
		index("legal_template_fields_enp_user_idx").on(t.enpUserId),
	]
)

/**
 * Filled-in built-in templates an ENP saved under their own title, to reopen and reuse.
 * Unlike `legal_template_drafts` (one working draft per template), a user keeps any number
 * of these per template — one per client or transaction.
 */
export const legalTemplateSavedDocuments = createTable(
	"legal_template_saved_documents",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		/** A built-in TemplateId, e.g. deed-of-absolute-sale. */
		templateId: t.text("template_id").notNull(),
		title: t.text("title").notNull(),
		/** The editor's full form state. */
		data: t.jsonb("data").$type<Record<string, unknown>>().notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("legal_template_saved_documents_user_updated_idx").on(t.userId, t.updatedAt)]
)

/**
 * An ENP's own document, uploaded as DOCX and edited in the app like a word processor.
 *
 * The DOCX is converted to HTML once, on upload; from then on `content_html` is the document.
 * The source file is kept only so the original can be traced, never re-read.
 */
export const personalTemplates = createTable(
	"personal_templates",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		title: t.text("title").notNull(),
		description: t.text("description"),
		/** Sanitized HTML: the editor's document. */
		contentHtml: t.text("content_html").notNull(),
		sourceFileObjectId: t
			.text("source_file_object_id")
			.references(() => fileObjects.id, { onDelete: "set null" }),
		sourceFileName: t.text("source_file_name"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("personal_templates_user_updated_idx").on(t.userId, t.updatedAt)]
)

export const legalTemplateFormDrafts = createTable(
	"legal_template_form_drafts",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		formId: t
			.text("form_id")
			.notNull()
			.references(() => legalTemplateForms.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		draftData: t.jsonb("draft_data").$type<Record<string, unknown>>().default({}).notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("legal_template_form_drafts_user_form_unique").on(t.userId, t.formId),
		index("legal_template_form_drafts_user_idx").on(t.userId),
	]
)

export const legalTemplateRenderJobs = createTable(
	"legal_template_render_jobs",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		formId: t
			.text("form_id")
			.notNull()
			.references(() => legalTemplateForms.id, { onDelete: "cascade" }),
		uploadId: t
			.text("upload_id")
			.notNull()
			.references(() => legalTemplateUploads.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		exportFormat: legalTemplateExportFormatEnum("export_format").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("legal_template_render_jobs_user_created_idx").on(t.userId, t.createdAt),
		index("legal_template_render_jobs_form_idx").on(t.formId),
	]
)

// ============================================================================
// RELATIONS
// ============================================================================
/** Saved per-enterprise signature/seal placement presets by document category for batch notarization. */
export const enterpriseCategoryLayoutPresets = createTable(
	"enterprise_category_layout_presets",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		subOrgId: t
			.text("sub_org_id")
			.notNull()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		category: t.text("category").notNull(),
		presetName: t.text("preset_name").notNull(),
		pageAnchor: t
			.text("page_anchor")
			.notNull()
			.default("last_page")
			.$type<"last_page" | "from_end" | "fixed_page">(),
		pageOffset: t.integer("page_offset").notNull().default(0),
		referenceWidthPt: t.doublePrecision("reference_width_pt").notNull().default(612),
		referenceHeightPt: t.doublePrecision("reference_height_pt").notNull().default(792),
		fieldsJson: t
			.jsonb("fields_json")
			.notNull()
			.default(sql`'[]'::jsonb`)
			.$type<
				{
					role: "principal" | "witness" | "notary"
					type: "signature" | "initials" | "date" | "text"
					x: number
					y: number
					width: number
					height: number
					rotation?: 0 | 90 | 180 | 270
					label?: string | null
				}[]
			>(),
		createdByUserId: t
			.text("created_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("enterprise_category_layout_presets_sub_org_cat_name_uidx").on(
			t.subOrgId,
			t.category,
			t.presetName
		),
		index("enterprise_category_layout_presets_sub_org_cat_idx").on(t.subOrgId, t.category),
	]
)

/** Durable SKIP LOCKED background queue for sealing 100-doc enterprise notarization batches. */
export const batchSealingJobs = createTable(
	"batch_sealing_jobs",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		batchRunId: t.text("batch_run_id").notNull(),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		documentFileObjectId: t
			.text("document_file_object_id")
			.notNull()
			.references(() => fileObjects.id, { onDelete: "restrict" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		enpSessionId: t.text("enp_session_id"),
		assentVersionId: t.text("assent_version_id").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("queued")
			.$type<"queued" | "processing" | "retry" | "completed" | "failed">(),
		attempts: t.integer("attempts").notNull().default(0),
		maxAttempts: t.integer("max_attempts").notNull().default(3),
		availableAt: t.timestamp("available_at").notNull().defaultNow(),
		lockedAt: t.timestamp("locked_at"),
		completedAt: t.timestamp("completed_at"),
		lastError: t.text("last_error"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("batch_sealing_jobs_claim_idx").on(t.status, t.availableAt),
		index("batch_sealing_jobs_batch_run_id_idx").on(t.batchRunId),
		uniqueIndex("batch_sealing_jobs_run_doc_uidx").on(t.batchRunId, t.documentFileObjectId),
	]
)

const _relations = defineRelations(
	{
		users,
		userIdentityNames,
		sessions,
		secretaryEnpAssignments,
		secretarySubOrgMemberships,
		secretaryInvites,
		accounts,
		verifications,
		emailVerificationOtps,
		todos,
		tickets,
		salesLeads,
		salesEvents,
		salesEventQrCodes,
		salesEventSignIns,
		enterpriseApplications,
		enterpriseApplicationDocuments,
		salesPreparedEnterpriseForms,
		salesPreparedEnterpriseLinks,
		partnerOrders,
		onboardingPartners,
		enpPartnerApplications,
		chatbotKnowledgeItems,
		chatbotConversations,
		chatbotMessages,
		chatbotOcrUploads,
		chatbotDocumentUploads,
		subOrgs,
		userWorkspacePresence,
		doconchainSubOrgCredentials,
		doconchainApiTokens,
		doconchainSubOrgInvites,
		doconchainSubOrgInviteClaims,
		subOrgAdminInvites,
		firmClientInvites,
		enterpriseIntakeWorkflows,
		enterpriseIntakeTokens,
		enterpriseIntakeSubmissions,
		fileObjects,
		fileScanJobs,
		googleCalendarConnections,
		googleCalendarOAuthStates,
		googleCalendarEventLinks,
		googleCalendarJobs,
		hypervergeTransactions,
		clientProfiles,
		enpClientDirectory,
		enpFailedUploadAttempts,
		enpProfiles,
		integrationApiKeys,
		integrationUserLinks,
		integrationAuthorizationCodes,
		integrationLinkRequests,
		integrationLinkEvents,
		integrationWebhookDeliveries,
		partnerDocumentHandoffs,
		partnerDocumentStatusEvents,
		partnerDocumentReturns,
		partnerDocumentReturnAttempts,
		partnerDocumentCertificateReturns,
		dmsUserProvisioning,
		notarioBillingWebhookEvents,
		notarioBillingInvoices,
		auditEvents,
		contractCopilotRuns,
		complianceAccessLog,
		complianceExports,
		maintenanceWindows,
		maintenanceMode,
		scpEnbSubmitSchedule,
		enpMonthlyNotarialBookSubmissions,
		pushDeviceTokens,
		consentRecords,
		dataSubjectRequests,
		uploadSessions,
		platformModuleFlags,
		paymentIntents,
		paymentRefundRequests,
		paymentRefundAttempts,
		clientWallets,
		clientWalletLedger,
		enpWallets,
		enpWalletLedger,
		clientCancellationFeeDebts,
		clientTokenWallets,
		clientTokenLedger,
		subOrgTokenWallets,
		subOrgTokenAllocationRequests,
		enpTokenGrantRequests,
		subOrgTokenLedger,
		warehouseTokenWallets,
		platformTokenWallets,
		platformTokenSupplyRequests,
		warehouseTokenLedger,
		platformTokenLedger,
		examVersions,
		examQuestions,
		examQuestionRevisions,
		examAttempts,
		examAttemptAnswers,
		appointments,
		appointmentReassignmentProposals,
		livenessValidations,
		dailyLivenessValidations,
		sessionPresenceCaptures,
		sessionPresenceAnchors,
		appointmentDocuments,
		documentReviewRequests,
		clientBillingAccounts,
		clientBillingStatements,
		clientBillingCharges,
		clientBillingRetainers,
		documentReviewOffers,
		documentReviewEnpApprovals,
		documentReviewRequestFiles,
		enpCommissionApplications,
		enpCommissionApplicationDocuments,
		enpCommissions,
		commissionHearingRooms,
		commissionHearingOppositions,
		commissionHearingMessages,
		commissionHearingRoomParticipants,
		enpDocumentTypes,
		enpSavedAddresses,
		notificationReadStates,
		appointmentDocumentTypes,
		documentReviewRequestDocumentTypes,
		quicksignProjects,
		quicksignSigners,
		quicksignProjectDocumentTypes,
		ienNotarialAttestations,
		enpNotarialAttestationTemplates,
		meetingSignatureRequests,
		signingDocumentFields,
		signingAuditEvents,
		enpSigningCertificates,
		sessionSignerQueue,
		meetingSigningScreenShareAcknowledgments,
		meetingEnbSignatureRequests,
		sessionRooms,
		meetingExtensionRequests,
		meetingExtensionEvents,
		sessionMessages,
		sessionRoomGuests,
		sessionRoomGuestInvites,
		livekitWebhookEvents,
		doconchainWebhookEvents,
		livekitParticipantSessions,
		livekitRoomUsage,
		registryActs,
		dmConversations,
		dmMessages,
		dmMessageUserDeletions,
		messageFilterTerms,
		legalTemplateForms,
		legalTemplateUploads,
		legalTemplateFields,
		legalTemplateFormDrafts,
		legalTemplateRenderJobs,
		enterpriseCategoryLayoutPresets,
		batchSealingJobs,
	},
	r => ({
		users: {
			sessions: r.many.sessions(),
			accounts: r.many.accounts(),
			identityName: r.one.userIdentityNames({
				from: r.users.id,
				to: r.userIdentityNames.userId,
			}),
			googleCalendarConnection: r.one.googleCalendarConnections({
				from: r.users.id,
				to: r.googleCalendarConnections.userId,
			}),
			googleCalendarOAuthStates: r.many.googleCalendarOAuthStates({
				from: r.users.id,
				to: r.googleCalendarOAuthStates.userId,
			}),
			ownedSubOrgs: r.many.subOrgs(),
			registryActsAsEnp: r.many.registryActs({
				from: r.users.id,
				to: r.registryActs.enpUserId,
			}),
			clientProfile: r.one.clientProfiles({
				from: r.users.id,
				to: r.clientProfiles.userId,
			}),
			enpProfile: r.one.enpProfiles({
				from: r.users.id,
				to: r.enpProfiles.userId,
			}),
			secretaryEnpAssignmentsAsSecretary: r.many.secretaryEnpAssignments({
				from: r.users.id,
				to: r.secretaryEnpAssignments.secretaryUserId,
			}),
			secretaryEnpAssignmentsAsEnp: r.many.secretaryEnpAssignments({
				from: r.users.id,
				to: r.secretaryEnpAssignments.enpUserId,
			}),
			createdSecretaryEnpAssignments: r.many.secretaryEnpAssignments({
				from: r.users.id,
				to: r.secretaryEnpAssignments.createdByUserId,
			}),
			deactivatedSecretaryEnpAssignments: r.many.secretaryEnpAssignments({
				from: r.users.id,
				to: r.secretaryEnpAssignments.deactivatedByUserId,
			}),
			secretarySubOrgMemberships: r.many.secretarySubOrgMemberships({
				from: r.users.id,
				to: r.secretarySubOrgMemberships.secretaryUserId,
			}),
			createdSecretarySubOrgMemberships: r.many.secretarySubOrgMemberships({
				from: r.users.id,
				to: r.secretarySubOrgMemberships.createdByUserId,
			}),
			wallet: r.one.clientWallets({
				from: r.users.id,
				to: r.clientWallets.userId,
			}),
			enpWallet: r.one.enpWallets({
				from: r.users.id,
				to: r.enpWallets.userId,
			}),
			tokenWallets: r.many.clientTokenWallets({
				from: r.users.id,
				to: r.clientTokenWallets.userId,
			}),
			workspacePresence: r.many.userWorkspacePresence({
				from: r.users.id,
				to: r.userWorkspacePresence.userId,
			}),
			appointmentsAsClient: r.many.appointments({
				from: r.users.id,
				to: r.appointments.clientUserId,
			}),
			appointmentsAsEnp: r.many.appointments({
				from: r.users.id,
				to: r.appointments.enpUserId,
			}),
			appointmentReassignmentProposalsRequested: r.many.appointmentReassignmentProposals({
				from: r.users.id,
				to: r.appointmentReassignmentProposals.requestedByUserId,
			}),
			appointmentReassignmentProposalsDecided: r.many.appointmentReassignmentProposals({
				from: r.users.id,
				to: r.appointmentReassignmentProposals.decidedByUserId,
			}),
			quicksignProjectsAsEnp: r.many.quicksignProjects({
				from: r.users.id,
				to: r.quicksignProjects.enpUserId,
			}),
			commissionHearingsAsEna: r.many.commissionHearingRooms({
				from: r.users.id,
				to: r.commissionHearingRooms.enaUserId,
			}),
			commissionHearingsAsApplicant: r.many.commissionHearingRooms({
				from: r.users.id,
				to: r.commissionHearingRooms.applicantUserId,
			}),
			enpCommissions: r.many.enpCommissions({
				from: r.users.id,
				to: r.enpCommissions.enpUserId,
			}),
			contractCopilotRuns: r.many.contractCopilotRuns(),
			issuedEnpCommissions: r.many.enpCommissions({
				from: r.users.id,
				to: r.enpCommissions.issuedByUserId,
			}),
			legalTemplateForms: r.many.legalTemplateForms({
				from: r.users.id,
				to: r.legalTemplateForms.enpUserId,
			}),
			legalTemplateUploads: r.many.legalTemplateUploads({
				from: r.users.id,
				to: r.legalTemplateUploads.enpUserId,
			}),
			legalTemplateFields: r.many.legalTemplateFields({
				from: r.users.id,
				to: r.legalTemplateFields.enpUserId,
			}),
			legalTemplateFormDrafts: r.many.legalTemplateFormDrafts({
				from: r.users.id,
				to: r.legalTemplateFormDrafts.userId,
			}),
			legalTemplateRenderJobs: r.many.legalTemplateRenderJobs({
				from: r.users.id,
				to: r.legalTemplateRenderJobs.userId,
			}),
		},
		userIdentityNames: {
			user: r.one.users({
				from: r.userIdentityNames.userId,
				to: r.users.id,
			}),
		},
		salesLeads: {
			preparedEnterpriseForms: r.many.salesPreparedEnterpriseForms(),
		},
		salesEvents: {
			qrCodes: r.many.salesEventQrCodes(),
			signIns: r.many.salesEventSignIns(),
			createdByUser: r.one.users({
				from: r.salesEvents.createdByUserId,
				to: r.users.id,
			}),
			updatedByUser: r.one.users({
				from: r.salesEvents.updatedByUserId,
				to: r.users.id,
			}),
		},
		salesEventQrCodes: {
			event: r.one.salesEvents({
				from: r.salesEventQrCodes.eventId,
				to: r.salesEvents.id,
			}),
			signIns: r.many.salesEventSignIns(),
			createdByUser: r.one.users({
				from: r.salesEventQrCodes.createdByUserId,
				to: r.users.id,
			}),
		},
		salesEventSignIns: {
			event: r.one.salesEvents({
				from: r.salesEventSignIns.eventId,
				to: r.salesEvents.id,
			}),
			qrCode: r.one.salesEventQrCodes({
				from: r.salesEventSignIns.qrCodeId,
				to: r.salesEventQrCodes.id,
			}),
			user: r.one.users({
				from: r.salesEventSignIns.userId,
				to: r.users.id,
			}),
		},
		salesPreparedEnterpriseForms: {
			salesLead: r.one.salesLeads({
				from: r.salesPreparedEnterpriseForms.salesLeadId,
				to: r.salesLeads.id,
			}),
			conversation: r.one.dmConversations({
				from: r.salesPreparedEnterpriseForms.conversationId,
				to: r.dmConversations.id,
			}),
			customerUser: r.one.users({
				from: r.salesPreparedEnterpriseForms.customerUserId,
				to: r.users.id,
			}),
			submittedApplication: r.one.enterpriseApplications({
				from: r.salesPreparedEnterpriseForms.submittedApplicationId,
				to: r.enterpriseApplications.id,
			}),
			links: r.many.salesPreparedEnterpriseLinks(),
			createdByUser: r.one.users({
				from: r.salesPreparedEnterpriseForms.createdByUserId,
				to: r.users.id,
			}),
			updatedByUser: r.one.users({
				from: r.salesPreparedEnterpriseForms.updatedByUserId,
				to: r.users.id,
			}),
		},
		salesPreparedEnterpriseLinks: {
			preparedForm: r.one.salesPreparedEnterpriseForms({
				from: r.salesPreparedEnterpriseLinks.preparedFormId,
				to: r.salesPreparedEnterpriseForms.id,
			}),
			createdByUser: r.one.users({
				from: r.salesPreparedEnterpriseLinks.createdByUserId,
				to: r.users.id,
			}),
		},
		sessions: {
			user: r.one.users({
				from: r.sessions.userId,
				to: r.users.id,
			}),
		},
		userWorkspacePresence: {
			user: r.one.users({
				from: r.userWorkspacePresence.userId,
				to: r.users.id,
			}),
			workspace: r.one.subOrgs({
				from: r.userWorkspacePresence.workspaceSubOrgId,
				to: r.subOrgs.id,
			}),
		},
		secretaryEnpAssignments: {
			secretary: r.one.users({
				from: r.secretaryEnpAssignments.secretaryUserId,
				to: r.users.id,
			}),
			enp: r.one.users({
				from: r.secretaryEnpAssignments.enpUserId,
				to: r.users.id,
			}),
			createdBy: r.one.users({
				from: r.secretaryEnpAssignments.createdByUserId,
				to: r.users.id,
			}),
			deactivatedBy: r.one.users({
				from: r.secretaryEnpAssignments.deactivatedByUserId,
				to: r.users.id,
			}),
		},
		secretarySubOrgMemberships: {
			secretary: r.one.users({
				from: r.secretarySubOrgMemberships.secretaryUserId,
				to: r.users.id,
			}),
			subOrg: r.one.subOrgs({
				from: r.secretarySubOrgMemberships.subOrgId,
				to: r.subOrgs.id,
			}),
			createdBy: r.one.users({
				from: r.secretarySubOrgMemberships.createdByUserId,
				to: r.users.id,
			}),
		},
		accounts: {
			user: r.one.users({
				from: r.accounts.userId,
				to: r.users.id,
			}),
		},
		emailVerificationOtps: {
			user: r.one.users({
				from: r.emailVerificationOtps.userId,
				to: r.users.id,
			}),
		},
		todos: {
			author: r.one.users({
				from: r.todos.authorId,
				to: r.users.id,
			}),
		},
		tickets: {
			author: r.one.users({
				from: r.tickets.authorId,
				to: r.users.id,
			}),
			messages: r.many.dmMessages(),
		},
		subOrgs: {
			owner: r.one.users({
				from: r.subOrgs.ownerId,
				to: r.users.id,
			}),
			logoFile: r.one.fileObjects({
				from: r.subOrgs.logoFileObjectId,
				to: r.fileObjects.id,
			}),
			contractCopilotRuns: r.many.contractCopilotRuns(),
			tokenWallet: r.one.subOrgTokenWallets({
				from: r.subOrgs.id,
				to: r.subOrgTokenWallets.subOrgId,
			}),
		},
		firmClientInvites: {
			subOrg: r.one.subOrgs({
				from: r.firmClientInvites.subOrgId,
				to: r.subOrgs.id,
			}),
			user: r.one.users({
				from: r.firmClientInvites.userId,
				to: r.users.id,
			}),
			invitedByEnp: r.one.users({
				from: r.firmClientInvites.invitedByEnpUserId,
				to: r.users.id,
			}),
		},
		enterpriseIntakeWorkflows: {
			subOrg: r.one.subOrgs({
				from: r.enterpriseIntakeWorkflows.subOrgId,
				to: r.subOrgs.id,
			}),
			defaultEnp: r.one.users({
				from: r.enterpriseIntakeWorkflows.defaultEnpUserId,
				to: r.users.id,
			}),
		},
		enterpriseIntakeTokens: {
			subOrg: r.one.subOrgs({
				from: r.enterpriseIntakeTokens.subOrgId,
				to: r.subOrgs.id,
			}),
			workflow: r.one.enterpriseIntakeWorkflows({
				from: r.enterpriseIntakeTokens.workflowId,
				to: r.enterpriseIntakeWorkflows.id,
			}),
			createdBy: r.one.users({
				from: r.enterpriseIntakeTokens.createdByUserId,
				to: r.users.id,
			}),
			overrideEnp: r.one.users({
				from: r.enterpriseIntakeTokens.overrideEnpUserId,
				to: r.users.id,
			}),
		},
		enterpriseIntakeSubmissions: {
			token: r.one.enterpriseIntakeTokens({
				from: r.enterpriseIntakeSubmissions.tokenId,
				to: r.enterpriseIntakeTokens.id,
			}),
			subOrg: r.one.subOrgs({
				from: r.enterpriseIntakeSubmissions.subOrgId,
				to: r.subOrgs.id,
			}),
			workflow: r.one.enterpriseIntakeWorkflows({
				from: r.enterpriseIntakeSubmissions.workflowId,
				to: r.enterpriseIntakeWorkflows.id,
			}),
			client: r.one.users({
				from: r.enterpriseIntakeSubmissions.clientUserId,
				to: r.users.id,
			}),
			assignedEnp: r.one.users({
				from: r.enterpriseIntakeSubmissions.assignedEnpUserId,
				to: r.users.id,
			}),
		},
		fileObjects: {
			subOrg: r.one.subOrgs({
				from: r.fileObjects.subOrgId,
				to: r.subOrgs.id,
			}),
			owner: r.one.users({
				from: r.fileObjects.ownerUserId,
				to: r.users.id,
			}),
			appointmentDocumentLinks: r.many.appointmentDocuments({
				from: r.fileObjects.id,
				to: r.appointmentDocuments.fileObjectId,
			}),
			quicksignOriginalDocuments: r.many.quicksignProjects({
				from: r.fileObjects.id,
				to: r.quicksignProjects.documentFileObjectId,
			}),
			legalTemplateUploads: r.many.legalTemplateUploads({
				from: r.fileObjects.id,
				to: r.legalTemplateUploads.fileObjectId,
			}),
			scanJob: r.one.fileScanJobs({
				from: r.fileObjects.id,
				to: r.fileScanJobs.fileObjectId,
			}),
		},
		fileScanJobs: {
			fileObject: r.one.fileObjects({
				from: r.fileScanJobs.fileObjectId,
				to: r.fileObjects.id,
			}),
		},
		googleCalendarConnections: {
			user: r.one.users({
				from: r.googleCalendarConnections.userId,
				to: r.users.id,
			}),
			eventLinks: r.many.googleCalendarEventLinks(),
		},
		googleCalendarOAuthStates: {
			user: r.one.users({
				from: r.googleCalendarOAuthStates.userId,
				to: r.users.id,
			}),
		},
		googleCalendarEventLinks: {
			appointment: r.one.appointments({
				from: r.googleCalendarEventLinks.appointmentId,
				to: r.appointments.id,
			}),
			connection: r.one.googleCalendarConnections({
				from: r.googleCalendarEventLinks.connectionId,
				to: r.googleCalendarConnections.id,
			}),
		},
		googleCalendarJobs: {
			appointment: r.one.appointments({
				from: r.googleCalendarJobs.appointmentId,
				to: r.appointments.id,
			}),
		},
		hypervergeTransactions: {
			user: r.one.users({
				from: r.hypervergeTransactions.userId,
				to: r.users.id,
			}),
			selfieFile: r.one.fileObjects({
				from: r.hypervergeTransactions.selfieFileId,
				to: r.fileObjects.id,
			}),
			idImageFile: r.one.fileObjects({
				from: r.hypervergeTransactions.idImageFileId,
				to: r.fileObjects.id,
			}),
			idImageBackFile: r.one.fileObjects({
				from: r.hypervergeTransactions.idImageBackFileId,
				to: r.fileObjects.id,
			}),
		},
		clientProfiles: {
			user: r.one.users({
				from: r.clientProfiles.userId,
				to: r.users.id,
			}),
			subOrg: r.one.subOrgs({
				from: r.clientProfiles.subOrgId,
				to: r.subOrgs.id,
			}),
			firmSubOrg: r.one.subOrgs({
				from: r.clientProfiles.firmSubOrgId,
				to: r.subOrgs.id,
			}),
			invitedByEnp: r.one.users({
				from: r.clientProfiles.invitedByEnpUserId,
				to: r.users.id,
			}),
			latestHypervergeTxn: r.one.hypervergeTransactions({
				from: r.clientProfiles.latestHypervergeTxnId,
				to: r.hypervergeTransactions.id,
			}),
		},
		enpProfiles: {
			user: r.one.users({
				from: r.enpProfiles.userId,
				to: r.users.id,
			}),
			subOrg: r.one.subOrgs({
				from: r.enpProfiles.subOrgId,
				to: r.subOrgs.id,
			}),
			latestHypervergeTxn: r.one.hypervergeTransactions({
				from: r.enpProfiles.latestHypervergeTxnId,
				to: r.hypervergeTransactions.id,
			}),
			onboardingPartner: r.one.onboardingPartners({
				from: r.enpProfiles.onboardingPartnerId,
				to: r.onboardingPartners.id,
			}),
		},
		onboardingPartners: {
			enpProfiles: r.many.enpProfiles({
				from: r.onboardingPartners.id,
				to: r.enpProfiles.onboardingPartnerId,
			}),
			enpPartnerApplications: r.many.enpPartnerApplications({
				from: r.onboardingPartners.id,
				to: r.enpPartnerApplications.onboardingPartnerId,
			}),
		},
		enpPartnerApplications: {
			onboardingPartner: r.one.onboardingPartners({
				from: r.enpPartnerApplications.onboardingPartnerId,
				to: r.onboardingPartners.id,
			}),
		},
		auditEvents: {
			actor: r.one.users({
				from: r.auditEvents.actorUserId,
				to: r.users.id,
			}),
			subOrg: r.one.subOrgs({
				from: r.auditEvents.subOrgId,
				to: r.subOrgs.id,
			}),
		},
		contractCopilotRuns: {
			user: r.one.users({
				from: r.contractCopilotRuns.userId,
				to: r.users.id,
			}),
			subOrg: r.one.subOrgs({
				from: r.contractCopilotRuns.subOrgId,
				to: r.subOrgs.id,
			}),
		},
		complianceAccessLog: {
			actor: r.one.users({
				from: r.complianceAccessLog.actorUserId,
				to: r.users.id,
			}),
		},
		complianceExports: {
			actor: r.one.users({
				from: r.complianceExports.actorUserId,
				to: r.users.id,
			}),
			fileObject: r.one.fileObjects({
				from: r.complianceExports.fileObjectId,
				to: r.fileObjects.id,
			}),
		},
		paymentIntents: {
			user: r.one.users({
				from: r.paymentIntents.userId,
				to: r.users.id,
			}),
			adminActor: r.one.users({
				from: r.paymentIntents.adminActorId,
				to: r.users.id,
			}),
			appointment: r.one.appointments({
				from: r.paymentIntents.appointmentId,
				to: r.appointments.id,
			}),
		},
		paymentRefundRequests: {
			paymentIntent: r.one.paymentIntents({
				from: r.paymentRefundRequests.paymentIntentId,
				to: r.paymentIntents.id,
			}),
			appointment: r.one.appointments({
				from: r.paymentRefundRequests.appointmentId,
				to: r.appointments.id,
			}),
			requestedBy: r.one.users({
				from: r.paymentRefundRequests.requestedByUserId,
				to: r.users.id,
			}),
		},
		clientWallets: {
			user: r.one.users({
				from: r.clientWallets.userId,
				to: r.users.id,
			}),
		},
		clientWalletLedger: {
			user: r.one.users({
				from: r.clientWalletLedger.userId,
				to: r.users.id,
			}),
			appointment: r.one.appointments({
				from: r.clientWalletLedger.appointmentId,
				to: r.appointments.id,
			}),
			paymentIntent: r.one.paymentIntents({
				from: r.clientWalletLedger.paymentIntentId,
				to: r.paymentIntents.id,
			}),
		},
		enpWallets: {
			user: r.one.users({
				from: r.enpWallets.userId,
				to: r.users.id,
			}),
		},
		enpWalletLedger: {
			user: r.one.users({
				from: r.enpWalletLedger.userId,
				to: r.users.id,
			}),
			appointment: r.one.appointments({
				from: r.enpWalletLedger.appointmentId,
				to: r.appointments.id,
			}),
			paymentIntent: r.one.paymentIntents({
				from: r.enpWalletLedger.paymentIntentId,
				to: r.paymentIntents.id,
			}),
		},
		clientCancellationFeeDebts: {
			client: r.one.users({
				from: r.clientCancellationFeeDebts.clientUserId,
				to: r.users.id,
			}),
			enp: r.one.users({
				from: r.clientCancellationFeeDebts.enpUserId,
				to: r.users.id,
			}),
			sourceAppointment: r.one.appointments({
				from: r.clientCancellationFeeDebts.sourceAppointmentId,
				to: r.appointments.id,
			}),
			collectedOnAppointment: r.one.appointments({
				from: r.clientCancellationFeeDebts.collectedOnAppointmentId,
				to: r.appointments.id,
			}),
		},
		clientTokenWallets: {
			user: r.one.users({
				from: r.clientTokenWallets.userId,
				to: r.users.id,
			}),
			workspace: r.one.subOrgs({
				from: r.clientTokenWallets.workspaceSubOrgId,
				to: r.subOrgs.id,
			}),
		},
		clientTokenLedger: {
			user: r.one.users({
				from: r.clientTokenLedger.userId,
				to: r.users.id,
			}),
			workspace: r.one.subOrgs({
				from: r.clientTokenLedger.workspaceSubOrgId,
				to: r.subOrgs.id,
			}),
			paymentIntent: r.one.paymentIntents({
				from: r.clientTokenLedger.paymentIntentId,
				to: r.paymentIntents.id,
			}),
			appointment: r.one.appointments({
				from: r.clientTokenLedger.appointmentId,
				to: r.appointments.id,
			}),
			hypervergeTransaction: r.one.hypervergeTransactions({
				from: r.clientTokenLedger.hypervergeTransactionId,
				to: r.hypervergeTransactions.id,
			}),
		},
		subOrgTokenWallets: {
			subOrg: r.one.subOrgs({
				from: r.subOrgTokenWallets.subOrgId,
				to: r.subOrgs.id,
			}),
		},
		subOrgTokenAllocationRequests: {
			subOrg: r.one.subOrgs({
				from: r.subOrgTokenAllocationRequests.subOrgId,
				to: r.subOrgs.id,
			}),
			requestedBy: r.one.users({
				from: r.subOrgTokenAllocationRequests.requestedByUserId,
				to: r.users.id,
			}),
		},
		enpTokenGrantRequests: {
			subOrg: r.one.subOrgs({
				from: r.enpTokenGrantRequests.subOrgId,
				to: r.subOrgs.id,
			}),
			enp: r.one.users({
				from: r.enpTokenGrantRequests.enpUserId,
				to: r.users.id,
			}),
		},
		subOrgTokenLedger: {
			subOrg: r.one.subOrgs({
				from: r.subOrgTokenLedger.subOrgId,
				to: r.subOrgs.id,
			}),
		},
		platformTokenSupplyRequests: {
			requestedBy: r.one.users({
				from: r.platformTokenSupplyRequests.requestedByUserId,
				to: r.users.id,
			}),
			decidedBy: r.one.users({
				from: r.platformTokenSupplyRequests.decidedByUserId,
				to: r.users.id,
			}),
		},
		warehouseTokenLedger: {
			actor: r.one.users({
				from: r.warehouseTokenLedger.actorUserId,
				to: r.users.id,
			}),
			supplyRequest: r.one.platformTokenSupplyRequests({
				from: r.warehouseTokenLedger.supplyRequestId,
				to: r.platformTokenSupplyRequests.id,
			}),
		},
		platformTokenLedger: {
			actor: r.one.users({
				from: r.platformTokenLedger.actorUserId,
				to: r.users.id,
			}),
			supplyRequest: r.one.platformTokenSupplyRequests({
				from: r.platformTokenLedger.supplyRequestId,
				to: r.platformTokenSupplyRequests.id,
			}),
			allocationRequest: r.one.subOrgTokenAllocationRequests({
				from: r.platformTokenLedger.allocationRequestId,
				to: r.subOrgTokenAllocationRequests.id,
			}),
		},
		examVersions: {
			questions: r.many.examQuestions(),
			attempts: r.many.examAttempts(),
		},
		examQuestions: {
			version: r.one.examVersions({
				from: r.examQuestions.examVersionId,
				to: r.examVersions.id,
			}),
			revisions: r.many.examQuestionRevisions(),
		},
		examQuestionRevisions: {
			question: r.one.examQuestions({
				from: r.examQuestionRevisions.questionId,
				to: r.examQuestions.id,
			}),
		},
		examAttempts: {
			user: r.one.users({
				from: r.examAttempts.userId,
				to: r.users.id,
			}),
			version: r.one.examVersions({
				from: r.examAttempts.examVersionId,
				to: r.examVersions.id,
			}),
			paymentIntent: r.one.paymentIntents({
				from: r.examAttempts.paymentIntentId,
				to: r.paymentIntents.id,
			}),
			answers: r.many.examAttemptAnswers(),
		},
		examAttemptAnswers: {
			attempt: r.one.examAttempts({
				from: r.examAttemptAnswers.attemptId,
				to: r.examAttempts.id,
			}),
			question: r.one.examQuestions({
				from: r.examAttemptAnswers.questionId,
				to: r.examQuestions.id,
			}),
		},
		appointments: {
			client: r.one.users({
				from: r.appointments.clientUserId,
				to: r.users.id,
			}),
			enp: r.one.users({
				from: r.appointments.enpUserId,
				to: r.users.id,
			}),
			documents: r.many.appointmentDocuments(),
			sessionRoom: r.one.sessionRooms({
				from: r.appointments.id,
				to: r.sessionRooms.appointmentId,
			}),
			quicksignProjects: r.many.quicksignProjects({
				from: r.appointments.id,
				to: r.quicksignProjects.appointmentId,
			}),
			registryActs: r.many.registryActs({
				from: r.appointments.id,
				to: r.registryActs.appointmentId,
			}),
			paymentIntents: r.many.paymentIntents({
				from: r.appointments.id,
				to: r.paymentIntents.appointmentId,
			}),
			reassignmentProposals: r.many.appointmentReassignmentProposals({
				from: r.appointments.id,
				to: r.appointmentReassignmentProposals.appointmentId,
			}),
			acceptedReassignmentProposals: r.many.appointmentReassignmentProposals({
				from: r.appointments.id,
				to: r.appointmentReassignmentProposals.acceptedReplacementAppointmentId,
			}),
			googleCalendarEventLink: r.one.googleCalendarEventLinks({
				from: r.appointments.id,
				to: r.googleCalendarEventLinks.appointmentId,
			}),
			googleCalendarJobs: r.many.googleCalendarJobs(),
			signerQueue: r.many.sessionSignerQueue(),
		},
		appointmentReassignmentProposals: {
			appointment: r.one.appointments({
				from: r.appointmentReassignmentProposals.appointmentId,
				to: r.appointments.id,
			}),
			acceptedReplacementAppointment: r.one.appointments({
				from: r.appointmentReassignmentProposals.acceptedReplacementAppointmentId,
				to: r.appointments.id,
			}),
			originalEnp: r.one.users({
				from: r.appointmentReassignmentProposals.originalEnpUserId,
				to: r.users.id,
			}),
			proposedEnp: r.one.users({
				from: r.appointmentReassignmentProposals.proposedEnpUserId,
				to: r.users.id,
			}),
			requestedBy: r.one.users({
				from: r.appointmentReassignmentProposals.requestedByUserId,
				to: r.users.id,
			}),
			decidedBy: r.one.users({
				from: r.appointmentReassignmentProposals.decidedByUserId,
				to: r.users.id,
			}),
		},
		quicksignProjects: {
			enp: r.one.users({
				from: r.quicksignProjects.enpUserId,
				to: r.users.id,
			}),
			documentFile: r.one.fileObjects({
				from: r.quicksignProjects.documentFileObjectId,
				to: r.fileObjects.id,
			}),
			appointment: r.one.appointments({
				from: r.quicksignProjects.appointmentId,
				to: r.appointments.id,
			}),
			signers: r.many.quicksignSigners(),
			documentTypes: r.many.quicksignProjectDocumentTypes(),
			signingFields: r.many.signingDocumentFields({
				from: r.quicksignProjects.id,
				to: r.signingDocumentFields.quicksignProjectId,
			}),
			signingAuditEvents: r.many.signingAuditEvents({
				from: r.quicksignProjects.id,
				to: r.signingAuditEvents.quicksignProjectId,
			}),
		},
		quicksignSigners: {
			project: r.one.quicksignProjects({
				from: r.quicksignSigners.projectId,
				to: r.quicksignProjects.id,
			}),
			signingFields: r.many.signingDocumentFields({
				from: r.quicksignSigners.id,
				to: r.signingDocumentFields.quicksignSignerId,
			}),
		},
		quicksignProjectDocumentTypes: {
			project: r.one.quicksignProjects({
				from: r.quicksignProjectDocumentTypes.projectId,
				to: r.quicksignProjects.id,
			}),
			documentType: r.one.enpDocumentTypes({
				from: r.quicksignProjectDocumentTypes.enpDocumentTypeId,
				to: r.enpDocumentTypes.id,
			}),
		},
		meetingSignatureRequests: {
			appointment: r.one.appointments({
				from: r.meetingSignatureRequests.appointmentId,
				to: r.appointments.id,
			}),
			documentFile: r.one.fileObjects({
				from: r.meetingSignatureRequests.documentFileObjectId,
				to: r.fileObjects.id,
			}),
			signer: r.one.users({
				from: r.meetingSignatureRequests.signerUserId,
				to: r.users.id,
			}),
		},
		signingDocumentFields: {
			quicksignProject: r.one.quicksignProjects({
				from: r.signingDocumentFields.quicksignProjectId,
				to: r.quicksignProjects.id,
			}),
			appointment: r.one.appointments({
				from: r.signingDocumentFields.appointmentId,
				to: r.appointments.id,
			}),
			documentFile: r.one.fileObjects({
				from: r.signingDocumentFields.documentFileObjectId,
				to: r.fileObjects.id,
			}),
			quicksignSigner: r.one.quicksignSigners({
				from: r.signingDocumentFields.quicksignSignerId,
				to: r.quicksignSigners.id,
			}),
			signer: r.one.users({
				from: r.signingDocumentFields.signerUserId,
				to: r.users.id,
			}),
		},
		signingAuditEvents: {
			quicksignProject: r.one.quicksignProjects({
				from: r.signingAuditEvents.quicksignProjectId,
				to: r.quicksignProjects.id,
			}),
			appointment: r.one.appointments({
				from: r.signingAuditEvents.appointmentId,
				to: r.appointments.id,
			}),
			documentFile: r.one.fileObjects({
				from: r.signingAuditEvents.documentFileObjectId,
				to: r.fileObjects.id,
			}),
			actor: r.one.users({
				from: r.signingAuditEvents.actorUserId,
				to: r.users.id,
			}),
		},
		sessionSignerQueue: {
			appointment: r.one.appointments({
				from: r.sessionSignerQueue.appointmentId,
				to: r.appointments.id,
			}),
			signer: r.one.users({
				from: r.sessionSignerQueue.signerUserId,
				to: r.users.id,
			}),
		},
		meetingSigningScreenShareAcknowledgments: {
			appointment: r.one.appointments({
				from: r.meetingSigningScreenShareAcknowledgments.appointmentId,
				to: r.appointments.id,
			}),
			signer: r.one.users({
				from: r.meetingSigningScreenShareAcknowledgments.signerUserId,
				to: r.users.id,
			}),
		},
		meetingEnbSignatureRequests: {
			appointment: r.one.appointments({
				from: r.meetingEnbSignatureRequests.appointmentId,
				to: r.appointments.id,
			}),
			registryAct: r.one.registryActs({
				from: r.meetingEnbSignatureRequests.registryActId,
				to: r.registryActs.id,
			}),
			signer: r.one.users({
				from: r.meetingEnbSignatureRequests.signerUserId,
				to: r.users.id,
			}),
		},
		appointmentDocuments: {
			appointment: r.one.appointments({
				from: r.appointmentDocuments.appointmentId,
				to: r.appointments.id,
			}),
			fileObject: r.one.fileObjects({
				from: r.appointmentDocuments.fileObjectId,
				to: r.fileObjects.id,
			}),
		},
		documentReviewRequests: {
			client: r.one.users({
				from: r.documentReviewRequests.clientUserId,
				to: r.users.id,
			}),
			enp: r.one.users({
				from: r.documentReviewRequests.enpUserId,
				to: r.users.id,
			}),
			approvedAppointment: r.one.appointments({
				from: r.documentReviewRequests.approvedAppointmentId,
				to: r.appointments.id,
			}),
			files: r.many.documentReviewRequestFiles(),
			offers: r.many.documentReviewOffers(),
			enpApprovals: r.many.documentReviewEnpApprovals(),
		},
		documentReviewOffers: {
			reviewRequest: r.one.documentReviewRequests({
				from: r.documentReviewOffers.reviewRequestId,
				to: r.documentReviewRequests.id,
			}),
			enp: r.one.users({
				from: r.documentReviewOffers.enpUserId,
				to: r.users.id,
			}),
		},
		documentReviewEnpApprovals: {
			reviewRequest: r.one.documentReviewRequests({
				from: r.documentReviewEnpApprovals.reviewRequestId,
				to: r.documentReviewRequests.id,
			}),
			enp: r.one.users({
				from: r.documentReviewEnpApprovals.enpUserId,
				to: r.users.id,
			}),
		},
		documentReviewRequestFiles: {
			reviewRequest: r.one.documentReviewRequests({
				from: r.documentReviewRequestFiles.reviewRequestId,
				to: r.documentReviewRequests.id,
			}),
			fileObject: r.one.fileObjects({
				from: r.documentReviewRequestFiles.fileObjectId,
				to: r.fileObjects.id,
			}),
		},
		enpCommissionApplications: {
			applicant: r.one.users({
				from: r.enpCommissionApplications.applicantUserId,
				to: r.users.id,
			}),
			subOrg: r.one.subOrgs({
				from: r.enpCommissionApplications.subOrgId,
				to: r.subOrgs.id,
			}),
			summaryHearingScheduledBy: r.one.users({
				from: r.enpCommissionApplications.summaryHearingScheduledByUserId,
				to: r.users.id,
			}),
			summaryHearingAppointment: r.one.appointments({
				from: r.enpCommissionApplications.summaryHearingAppointmentId,
				to: r.appointments.id,
			}),
			commissionHearingRoom: r.one.commissionHearingRooms({
				from: r.enpCommissionApplications.summaryHearingRoomId,
				to: r.commissionHearingRooms.id,
			}),
			commission: r.one.enpCommissions({
				from: r.enpCommissionApplications.id,
				to: r.enpCommissions.applicationId,
			}),
			documents: r.many.enpCommissionApplicationDocuments(),
			oppositions: r.many.commissionHearingOppositions(),
		},
		enpCommissions: {
			application: r.one.enpCommissionApplications({
				from: r.enpCommissions.applicationId,
				to: r.enpCommissionApplications.id,
			}),
			enp: r.one.users({
				from: r.enpCommissions.enpUserId,
				to: r.users.id,
			}),
			issuedBy: r.one.users({
				from: r.enpCommissions.issuedByUserId,
				to: r.users.id,
			}),
			certificateFile: r.one.fileObjects({
				from: r.enpCommissions.certificateFileObjectId,
				to: r.fileObjects.id,
			}),
		},
		enpCommissionApplicationDocuments: {
			application: r.one.enpCommissionApplications({
				from: r.enpCommissionApplicationDocuments.applicationId,
				to: r.enpCommissionApplications.id,
			}),
			fileObject: r.one.fileObjects({
				from: r.enpCommissionApplicationDocuments.fileObjectId,
				to: r.fileObjects.id,
			}),
		},
		commissionHearingRooms: {
			application: r.one.enpCommissionApplications({
				from: r.commissionHearingRooms.applicationId,
				to: r.enpCommissionApplications.id,
			}),
			ena: r.one.users({
				from: r.commissionHearingRooms.enaUserId,
				to: r.users.id,
			}),
			applicant: r.one.users({
				from: r.commissionHearingRooms.applicantUserId,
				to: r.users.id,
			}),
			recordingFile: r.one.fileObjects({
				from: r.commissionHearingRooms.recordingFileObjectId,
				to: r.fileObjects.id,
			}),
			oppositions: r.many.commissionHearingOppositions(),
			messages: r.many.commissionHearingMessages(),
			participants: r.many.commissionHearingRoomParticipants(),
		},
		commissionHearingOppositions: {
			application: r.one.enpCommissionApplications({
				from: r.commissionHearingOppositions.applicationId,
				to: r.enpCommissionApplications.id,
			}),
			hearingRoom: r.one.commissionHearingRooms({
				from: r.commissionHearingOppositions.hearingRoomId,
				to: r.commissionHearingRooms.id,
			}),
			oppositor: r.one.users({
				from: r.commissionHearingOppositions.oppositorUserId,
				to: r.users.id,
			}),
			verifiedDocumentFile: r.one.fileObjects({
				from: r.commissionHearingOppositions.verifiedDocumentFileObjectId,
				to: r.fileObjects.id,
			}),
			representativeDocumentFile: r.one.fileObjects({
				from: r.commissionHearingOppositions.representativeDocumentFileObjectId,
				to: r.fileObjects.id,
			}),
		},
		commissionHearingMessages: {
			hearingRoom: r.one.commissionHearingRooms({
				from: r.commissionHearingMessages.hearingRoomId,
				to: r.commissionHearingRooms.id,
			}),
			sender: r.one.users({
				from: r.commissionHearingMessages.senderUserId,
				to: r.users.id,
			}),
		},
		commissionHearingRoomParticipants: {
			hearingRoom: r.one.commissionHearingRooms({
				from: r.commissionHearingRoomParticipants.hearingRoomId,
				to: r.commissionHearingRooms.id,
			}),
			user: r.one.users({
				from: r.commissionHearingRoomParticipants.userId,
				to: r.users.id,
			}),
		},
		sessionRooms: {
			appointment: r.one.appointments({
				from: r.sessionRooms.appointmentId,
				to: r.appointments.id,
			}),
			chatMessages: r.many.sessionMessages(),
			guests: r.many.sessionRoomGuests(),
			guestInvites: r.many.sessionRoomGuestInvites(),
		},
		sessionMessages: {
			sessionRoom: r.one.sessionRooms({
				from: r.sessionMessages.sessionRoomId,
				to: r.sessionRooms.id,
			}),
			sender: r.one.users({
				from: r.sessionMessages.senderUserId,
				to: r.users.id,
			}),
		},
		sessionRoomGuests: {
			sessionRoom: r.one.sessionRooms({
				from: r.sessionRoomGuests.sessionRoomId,
				to: r.sessionRooms.id,
			}),
			user: r.one.users({
				from: r.sessionRoomGuests.userId,
				to: r.users.id,
			}),
		},
		sessionRoomGuestInvites: {
			sessionRoom: r.one.sessionRooms({
				from: r.sessionRoomGuestInvites.sessionRoomId,
				to: r.sessionRooms.id,
			}),
			inviteeUser: r.one.users({
				from: r.sessionRoomGuestInvites.inviteeUserId,
				to: r.users.id,
			}),
			invitedBy: r.one.users({
				from: r.sessionRoomGuestInvites.invitedByUserId,
				to: r.users.id,
			}),
		},
		livekitParticipantSessions: {
			sessionRoom: r.one.sessionRooms({
				from: r.livekitParticipantSessions.sessionRoomId,
				to: r.sessionRooms.id,
			}),
			appointment: r.one.appointments({
				from: r.livekitParticipantSessions.appointmentId,
				to: r.appointments.id,
			}),
			enp: r.one.users({
				from: r.livekitParticipantSessions.enpUserId,
				to: r.users.id,
			}),
			participant: r.one.users({
				from: r.livekitParticipantSessions.participantUserId,
				to: r.users.id,
			}),
		},
		livekitRoomUsage: {
			sessionRoom: r.one.sessionRooms({
				from: r.livekitRoomUsage.sessionRoomId,
				to: r.sessionRooms.id,
			}),
			appointment: r.one.appointments({
				from: r.livekitRoomUsage.appointmentId,
				to: r.appointments.id,
			}),
			enp: r.one.users({
				from: r.livekitRoomUsage.enpUserId,
				to: r.users.id,
			}),
		},
		registryActs: {
			enp: r.one.users({
				from: r.registryActs.enpUserId,
				to: r.users.id,
			}),
			appointment: r.one.appointments({
				from: r.registryActs.appointmentId,
				to: r.appointments.id,
			}),
		},
		dmConversations: {
			lowUser: r.one.users({
				from: r.dmConversations.lowUserId,
				to: r.users.id,
			}),
			highUser: r.one.users({
				from: r.dmConversations.highUserId,
				to: r.users.id,
			}),
			messages: r.many.dmMessages(),
		},
		dmMessages: {
			conversation: r.one.dmConversations({
				from: r.dmMessages.conversationId,
				to: r.dmConversations.id,
			}),
			sender: r.one.users({
				from: r.dmMessages.senderUserId,
				to: r.users.id,
			}),
			ticket: r.one.tickets({
				from: r.dmMessages.ticketId,
				to: r.tickets.id,
			}),
			replyTo: r.one.dmMessages({
				from: r.dmMessages.replyToMessageId,
				to: r.dmMessages.id,
			}),
			userDeletions: r.many.dmMessageUserDeletions(),
		},
		dmMessageUserDeletions: {
			message: r.one.dmMessages({
				from: r.dmMessageUserDeletions.messageId,
				to: r.dmMessages.id,
			}),
			user: r.one.users({
				from: r.dmMessageUserDeletions.userId,
				to: r.users.id,
			}),
		},
		legalTemplateForms: {
			enp: r.one.users({
				from: r.legalTemplateForms.enpUserId,
				to: r.users.id,
			}),
			uploads: r.many.legalTemplateUploads(),
			fields: r.many.legalTemplateFields(),
			drafts: r.many.legalTemplateFormDrafts(),
			renderJobs: r.many.legalTemplateRenderJobs(),
		},
		legalTemplateUploads: {
			form: r.one.legalTemplateForms({
				from: r.legalTemplateUploads.formId,
				to: r.legalTemplateForms.id,
			}),
			fileObject: r.one.fileObjects({
				from: r.legalTemplateUploads.fileObjectId,
				to: r.fileObjects.id,
			}),
			enp: r.one.users({
				from: r.legalTemplateUploads.enpUserId,
				to: r.users.id,
			}),
			renderJobs: r.many.legalTemplateRenderJobs(),
		},
		legalTemplateFields: {
			form: r.one.legalTemplateForms({
				from: r.legalTemplateFields.formId,
				to: r.legalTemplateForms.id,
			}),
			enp: r.one.users({
				from: r.legalTemplateFields.enpUserId,
				to: r.users.id,
			}),
		},
		legalTemplateFormDrafts: {
			form: r.one.legalTemplateForms({
				from: r.legalTemplateFormDrafts.formId,
				to: r.legalTemplateForms.id,
			}),
			user: r.one.users({
				from: r.legalTemplateFormDrafts.userId,
				to: r.users.id,
			}),
		},
		legalTemplateRenderJobs: {
			form: r.one.legalTemplateForms({
				from: r.legalTemplateRenderJobs.formId,
				to: r.legalTemplateForms.id,
			}),
			upload: r.one.legalTemplateUploads({
				from: r.legalTemplateRenderJobs.uploadId,
				to: r.legalTemplateUploads.id,
			}),
			user: r.one.users({
				from: r.legalTemplateRenderJobs.userId,
				to: r.users.id,
			}),
		},
	})
)

// ============================================================================
// SCHEMA
// ============================================================================
export const relations: Record<string, unknown> = _relations as Record<string, unknown>

export const schema: Record<string, unknown> = Object.assign(
	{
		users,
		userIdentityNames,
		sessions,
		secretaryEnpAssignments,
		secretarySubOrgMemberships,
		secretaryInvites,
		accounts,
		verifications,
		emailVerificationOtps,
		todos,
		tickets,
		salesLeads,
		salesEvents,
		salesEventQrCodes,
		salesEventSignIns,
		enterpriseApplications,
		enterpriseApplicationDocuments,
		salesPreparedEnterpriseForms,
		salesPreparedEnterpriseLinks,
		partnerOrders,
		onboardingPartners,
		enpPartnerApplications,
		chatbotKnowledgeItems,
		chatbotConversations,
		chatbotMessages,
		chatbotOcrUploads,
		chatbotDocumentUploads,
		subOrgs,
		userWorkspacePresence,
		doconchainSubOrgCredentials,
		doconchainApiTokens,
		doconchainSubOrgInvites,
		doconchainSubOrgInviteClaims,
		subOrgAdminInvites,
		firmClientInvites,
		enterpriseIntakeWorkflows,
		enterpriseIntakeTokens,
		enterpriseIntakeSubmissions,
		fileObjects,
		fileScanJobs,
		hypervergeTransactions,
		clientProfiles,
		enpClientDirectory,
		enpFailedUploadAttempts,
		enpProfiles,
		integrationApiKeys,
		integrationUserLinks,
		integrationAuthorizationCodes,
		integrationLinkRequests,
		integrationLinkEvents,
		integrationWebhookDeliveries,
		partnerDocumentHandoffs,
		partnerDocumentStatusEvents,
		partnerDocumentReturns,
		partnerDocumentReturnAttempts,
		partnerDocumentCertificateReturns,
		dmsUserProvisioning,
		notarioBillingWebhookEvents,
		notarioBillingInvoices,
		auditEvents,
		contractCopilotRuns,
		complianceAccessLog,
		complianceExports,
		maintenanceWindows,
		maintenanceMode,
		scpEnbSubmitSchedule,
		enpMonthlyNotarialBookSubmissions,
		pushDeviceTokens,
		consentRecords,
		dataSubjectRequests,
		uploadSessions,
		platformModuleFlags,
		paymentIntents,
		paymentRefundRequests,
		paymentRefundAttempts,
		clientWallets,
		clientWalletLedger,
		enpWallets,
		enpWalletLedger,
		clientCancellationFeeDebts,
		clientTokenWallets,
		clientTokenLedger,
		subOrgTokenWallets,
		subOrgTokenAllocationRequests,
		enpTokenGrantRequests,
		subOrgTokenLedger,
		warehouseTokenWallets,
		platformTokenWallets,
		platformTokenSupplyRequests,
		warehouseTokenLedger,
		platformTokenLedger,
		examVersions,
		examQuestions,
		examQuestionRevisions,
		examAttempts,
		examAttemptAnswers,
		appointments,
		appointmentReassignmentProposals,
		livenessValidations,
		dailyLivenessValidations,
		sessionPresenceCaptures,
		sessionPresenceAnchors,
		appointmentDocuments,
		documentReviewRequests,
		clientBillingAccounts,
		clientBillingStatements,
		clientBillingCharges,
		clientBillingRetainers,
		documentReviewOffers,
		documentReviewEnpApprovals,
		documentReviewRequestFiles,
		enpCommissionApplications,
		enpCommissionApplicationDocuments,
		enpCommissions,
		commissionHearingRooms,
		commissionHearingOppositions,
		commissionHearingMessages,
		commissionHearingRoomParticipants,
		enpDocumentTypes,
		enpSavedAddresses,
		notificationReadStates,
		appointmentDocumentTypes,
		documentReviewRequestDocumentTypes,
		quicksignProjects,
		quicksignSigners,
		quicksignProjectDocumentTypes,
		ienNotarialAttestations,
		enpNotarialAttestationTemplates,
		meetingSignatureRequests,
		signingDocumentFields,
		signingAuditEvents,
		enpSigningCertificates,
		sessionSignerQueue,
		meetingSigningScreenShareAcknowledgments,
		meetingEnbSignatureRequests,
		sessionRooms,
		meetingExtensionRequests,
		meetingExtensionEvents,
		sessionMessages,
		sessionRoomGuests,
		sessionRoomGuestInvites,
		livekitWebhookEvents,
		doconchainWebhookEvents,
		livekitParticipantSessions,
		livekitRoomUsage,
		registryActs,
		dmConversations,
		dmMessages,
		messageFilterTerms,
		legalTemplateDrafts,
		legalTemplateForms,
		legalTemplateUploads,
		legalTemplateFields,
		legalTemplateFormDrafts,
		legalTemplateRenderJobs,
	},
	relations
)
