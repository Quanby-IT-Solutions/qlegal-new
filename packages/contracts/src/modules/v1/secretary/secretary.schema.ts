import { z } from "zod"

import {
	AppointmentNotarizationTypeEnum,
	AppointmentPurposeEnum,
	AppointmentReassignmentProposalSchema,
	AppointmentSessionModeEnum,
	BookingPaymentMethodEnum,
	GetMyEnpAvailabilityInputSchema,
	UpdateMyEnpAvailabilitySchema,
} from "../appointments/appointments.schema.js"
import { NewBookingSignerAdmissionModeSchema } from "../appointments/signer-admission-mode.js"
import { CreateDocumentReviewUploadFileBaseSchema } from "../document-review-requests/document-review-requests.schema.js"
import { SigningModeEnum } from "../ien-attestation/ien-attestation.schema.js"
import {
	ActTypeEnum,
	AppointmentStatusEnum,
	QuicksignStatusEnum,
	ScStatusEnum,
} from "../shared/enums.js"
import { refinePhDocumentTypeSelection } from "../shared/ph-notarial-document-type.js"
import {
	CalendarYmdStringSchema,
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	ExpectedSessionSignerCountSchema,
} from "../shared/schemas.js"

const SecretaryListStatusSchema = z.string().trim().min(1).max(64)
const BooleanQueryParamSchema = z.preprocess(value => {
	if (value === "true") return true
	if (value === "false") return false
	return value
}, z.boolean())

export const SecretaryScopedListInputSchema = z.object({
	enpUserId: z.string().trim().min(1).max(255).optional(),
	status: SecretaryListStatusSchema.optional(),
	includeInPersonQuicksign: BooleanQueryParamSchema.optional(),
	from: CalendarYmdStringSchema.optional(),
	to: CalendarYmdStringSchema.optional(),
	limit: z.coerce.number().int().min(1).max(100).default(20),
	offset: z.coerce.number().int().min(0).default(0),
})

export const SecretaryScopedFilterInputSchema = SecretaryScopedListInputSchema.pick({
	enpUserId: true,
	from: true,
	to: true,
	includeInPersonQuicksign: true,
})

export const SecretaryEnpAvailabilityInputSchema = GetMyEnpAvailabilityInputSchema.extend({
	enpUserId: z.string().trim().min(1).max(255),
})

export const SecretaryUpdateEnpAvailabilitySchema = UpdateMyEnpAvailabilitySchema.and(
	z.object({
		enpUserId: z.string().trim().min(1).max(255),
	})
)

export const SecretaryAssignedEnpSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string().email(),
	assignmentId: z.string(),
	assignedAt: z.string(),
})

export const SecretaryOverviewMetricsSchema = z.object({
	appointments: z.number().int().nonnegative(),
	documentReviews: z.number().int().nonnegative(),
	quicksignProjects: z.number().int().nonnegative(),
	enbAccessRequests: z.number().int().nonnegative(),
	registryActs: z.number().int().nonnegative(),
	pendingScSyncs: z.number().int().nonnegative(),
})

export const SecretaryRequestFileSchema = z.object({
	fileObjectId: z.string(),
	displayName: z.string(),
})

export const SecretaryAppointmentSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	clientUserId: z.string(),
	title: z.string(),
	status: AppointmentStatusEnum,
	scheduledAt: z.string(),
	durationMinutes: z.number().int().positive(),
	sessionMode: z.enum(["remote", "in_person", "hybrid"]),
	notarizationType: z.string(),
	files: z.array(SecretaryRequestFileSchema).default([]),
	createdAt: z.string(),
})

export const SecretaryOverviewActionQueueSchema = z.object({
	needsQuote: z.number().int().nonnegative(),
	quoteSent: z.number().int().nonnegative(),
	needsReassignment: z.number().int().nonnegative(),
	awaitingClientReassignment: z.number().int().nonnegative(),
	pendingEnbAccess: z.number().int().nonnegative(),
	pendingScSyncs: z.number().int().nonnegative(),
})

export const SecretaryOverviewEnpWorkloadSchema = z.object({
	enpUserId: z.string(),
	enpName: z.string(),
	appointments: z.number().int().nonnegative(),
	inSession: z.number().int().nonnegative(),
	documentReviews: z.number().int().nonnegative(),
	needsReassignment: z.number().int().nonnegative(),
})

export const SecretaryOverviewSchema = z.object({
	selectedDate: CalendarYmdStringSchema,
	dateLabels: z.object({
		appointments: z.string(),
		documentReviews: z.string(),
		enbAccessRequests: z.string(),
		registryActs: z.string(),
	}),
	assignedEnps: z.array(SecretaryAssignedEnpSchema),
	metrics: SecretaryOverviewMetricsSchema,
	currentAppointments: z.array(SecretaryAppointmentSchema),
	upcomingAppointments: z.array(SecretaryAppointmentSchema),
	actionQueue: SecretaryOverviewActionQueueSchema,
	enpWorkload: z.array(SecretaryOverviewEnpWorkloadSchema),
})

export const SecretaryCancelledAppointmentSchema = SecretaryAppointmentSchema.extend({
	cancelledBy: z.enum(["client", "enp"]).nullable(),
	cancelReasonCode: z.string().nullable(),
	declineReason: z.string().nullable(),
	quoteTotalPhp: z.number().int().nonnegative().nullable(),
	bookingPaymentMethod: BookingPaymentMethodEnum.nullable(),
	releasedPaymentCreditPhp: z.number().int().nonnegative().nullable(),
	activeReassignmentProposal: AppointmentReassignmentProposalSchema.nullable(),
	replacementAppointmentStatus: AppointmentStatusEnum.nullable(),
	reassignmentClosedAt: z.string().nullable().default(null),
})

export const FinalizeSecretaryCancellationInputSchema = z.object({
	appointmentId: z.string().min(1),
	reason: z.string().trim().max(1000).optional(),
})

export const SecretaryReassignmentCandidateSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string().email(),
	subOrgId: z.string(),
	activeAppointmentCount: z.number().int().nonnegative(),
})

export const CreateSecretaryReassignmentProposalInputSchema = z.object({
	appointmentId: z.string().min(1),
	proposedEnpUserId: z.string().min(1),
	secretaryNote: z.string().trim().max(1000).optional(),
})

export const SecretaryFirmClientSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string().email(),
})

export const SecretaryFirmClientsInputSchema = z.object({
	q: z.string().trim().max(120).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(50),
})

/** Secretary creates a pending review for a firm client under an assigned ENP. */
export const CreateSecretaryDocumentReviewInputSchema = z
	.object({
		clientUserId: z.string().min(1),
		enpId: z.string().min(1),
		title: z.string().min(1).max(255),
		note: z.string().max(2000).optional(),
		notarizationType: AppointmentNotarizationTypeEnum.optional(),
		sessionMode: AppointmentSessionModeEnum.default("remote"),
		signingMode: SigningModeEnum.default("live").optional(),
		appointmentPurpose: AppointmentPurposeEnum.default("notarization"),
		clientRecordingRequested: z.boolean().default(false).optional(),
		documentTypeIds: z.array(z.string().min(1)).max(10).optional().default([]),
		documents: z.array(CreateDocumentReviewUploadFileBaseSchema).max(100).default([]),
		proposedSlots: z.array(z.string()).max(3).optional().default([]),
		expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
			EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
		).optional(),
		/** New bookings are a shared room. Queued one-at-a-time is rejected. */
		signerAdmissionMode: NewBookingSignerAdmissionModeSchema.default("shared_room"),
	})
	.superRefine((value, ctx) => {
		value.documents.forEach((doc, index) => {
			refinePhDocumentTypeSelection(doc, ctx, ["documents", index])
		})
		const purpose = value.appointmentPurpose ?? "notarization"
		if (purpose === "notarization" && value.documents.length < 1) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["documents"],
				message: "Attach at least one document for notarization.",
			})
		}
		if (purpose !== "notarization") return
		value.documents.forEach((doc, index) => {
			if (!doc.purposeOfNotarization?.trim()) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["documents", index, "purposeOfNotarization"],
					message: "Enter the purpose of notarization for each document.",
				})
			}
			if (!doc.notarizationType) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["documents", index, "notarizationType"],
					message: "Choose a notarial act or request for each document.",
				})
			}
			if (!doc.signingDetails) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["documents", index, "signingDetails"],
					message: "Fill in who signs each document before creating the request.",
				})
			}
		})
	})

export const SecretaryDocumentReviewSchema = z.object({
	id: z.string(),
	enpUserId: z.string().nullable(),
	enpName: z.string(),
	clientUserId: z.string(),
	title: z.string(),
	status: z.enum([
		"open",
		"pending",
		"quote_sent",
		"awaiting_enp_approval",
		"approved",
		"rejected",
		"declined",
		"cancelled",
	]),
	notarizationType: z.string().nullable(),
	sessionMode: z.enum(["remote", "in_person", "hybrid"]),
	signingMode: z.enum(["live", "pre_signed"]),
	quoteAppointmentId: z.string().nullable().default(null),
	files: z.array(SecretaryRequestFileSchema).default([]),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const SecretaryQuicksignProjectSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	clientUserId: z.string().nullable(),
	title: z.string(),
	status: QuicksignStatusEnum,
	signingMode: z.enum(["live", "pre_signed"]),
	appointmentId: z.string().nullable(),
	documentFileObjectId: z.string(),
	expiresAt: z.string().nullable(),
	completedAt: z.string().nullable(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const SecretaryEnbAccessRequestSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	registryActId: z.string().nullable(),
	requestType: z.enum(["inspect", "copy", "disposal"]),
	requestMode: z.enum(["physical", "virtual"]).nullable(),
	certifiedTrueCopy: z.boolean(),
	requesterName: z.string(),
	outcome: z.enum(["pending", "granted", "refused"]),
	requestedAt: z.string(),
	decidedAt: z.string().nullable(),
})

export const SecretaryRegistryActSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	appointmentId: z.string().nullable(),
	actNumber: z.string(),
	actType: ActTypeEnum,
	title: z.string(),
	executedAt: z.string(),
	bookNo: z.string().nullable(),
	pageNo: z.string().nullable(),
	feePhp: z.number().int().nullable(),
	scStatus: ScStatusEnum,
	entryNumber: z.string().nullable(),
	completionStatus: z.enum(["completed", "incomplete", "void"]),
	createdAt: z.string(),
})

export const SecretaryReportsSchema = z.object({
	assignedEnps: z.array(SecretaryAssignedEnpSchema),
	metrics: SecretaryOverviewMetricsSchema,
	recentAppointments: z.array(SecretaryAppointmentSchema),
	recentRegistryActs: z.array(SecretaryRegistryActSchema),
})

export const SecretaryPaginatedAppointmentsSchema = z.object({
	items: z.array(SecretaryAppointmentSchema),
	total: z.number().int().nonnegative(),
	limit: z.number().int().positive().max(100),
	offset: z.number().int().nonnegative(),
})

export const SecretaryPaginatedCancelledAppointmentsSchema =
	SecretaryPaginatedAppointmentsSchema.extend({
		items: z.array(SecretaryCancelledAppointmentSchema),
	})

export const SecretaryReassignmentSchema = z.object({
	proposal: AppointmentReassignmentProposalSchema,
	sourceAppointment: SecretaryCancelledAppointmentSchema,
	replacementAppointment: SecretaryAppointmentSchema.nullable(),
})

export const SecretaryPaginatedReassignmentsSchema = SecretaryPaginatedAppointmentsSchema.extend({
	items: z.array(SecretaryReassignmentSchema),
})

export const SecretaryPaginatedDocumentReviewsSchema = SecretaryPaginatedAppointmentsSchema.extend({
	items: z.array(SecretaryDocumentReviewSchema),
})

export const SecretaryPaginatedQuicksignProjectsSchema =
	SecretaryPaginatedAppointmentsSchema.extend({
		items: z.array(SecretaryQuicksignProjectSchema),
	})

export const SecretaryPaginatedEnbAccessRequestsSchema =
	SecretaryPaginatedAppointmentsSchema.extend({
		items: z.array(SecretaryEnbAccessRequestSchema),
	})

export const SecretaryPaginatedRegistryActsSchema = SecretaryPaginatedAppointmentsSchema.extend({
	items: z.array(SecretaryRegistryActSchema),
})

export type SecretaryScopedListInput = z.infer<typeof SecretaryScopedListInputSchema>
export type SecretaryScopedFilterInput = z.infer<typeof SecretaryScopedFilterInputSchema>
export type SecretaryAssignedEnp = z.infer<typeof SecretaryAssignedEnpSchema>
export type SecretaryOverview = z.infer<typeof SecretaryOverviewSchema>
export type SecretaryOverviewActionQueue = z.infer<typeof SecretaryOverviewActionQueueSchema>
export type SecretaryOverviewEnpWorkload = z.infer<typeof SecretaryOverviewEnpWorkloadSchema>
export type SecretaryOverviewMetrics = z.infer<typeof SecretaryOverviewMetricsSchema>
export type SecretaryRequestFile = z.infer<typeof SecretaryRequestFileSchema>
export type SecretaryAppointment = z.infer<typeof SecretaryAppointmentSchema>
export type SecretaryCancelledAppointment = z.infer<typeof SecretaryCancelledAppointmentSchema>
export type FinalizeSecretaryCancellationInput = z.infer<
	typeof FinalizeSecretaryCancellationInputSchema
>
export type SecretaryReassignment = z.infer<typeof SecretaryReassignmentSchema>
export type SecretaryReassignmentCandidate = z.infer<typeof SecretaryReassignmentCandidateSchema>
export type CreateSecretaryReassignmentProposalInput = z.infer<
	typeof CreateSecretaryReassignmentProposalInputSchema
>
export type SecretaryFirmClient = z.infer<typeof SecretaryFirmClientSchema>
export type SecretaryFirmClientsInput = z.infer<typeof SecretaryFirmClientsInputSchema>
export type CreateSecretaryDocumentReviewInput = z.infer<
	typeof CreateSecretaryDocumentReviewInputSchema
>
export type SecretaryDocumentReview = z.infer<typeof SecretaryDocumentReviewSchema>
export type SecretaryQuicksignProject = z.infer<typeof SecretaryQuicksignProjectSchema>
export type SecretaryEnbAccessRequest = z.infer<typeof SecretaryEnbAccessRequestSchema>
export type SecretaryRegistryAct = z.infer<typeof SecretaryRegistryActSchema>
export type SecretaryReports = z.infer<typeof SecretaryReportsSchema>
