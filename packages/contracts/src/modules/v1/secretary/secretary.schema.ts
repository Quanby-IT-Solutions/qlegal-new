import { z } from "zod"

import {
	AppointmentNotarizationTypeEnum,
	AppointmentPurposeEnum,
	AppointmentSessionModeEnum,
} from "../appointments/appointments.schema.js"
import {
	DocumentReviewRequestFileSchema,
	DocumentReviewRequestStatusEnum,
} from "../document-review-requests/document-review-requests.schema.js"
import { SigningModeEnum } from "../ien-attestation/ien-attestation.schema.js"
import { AppointmentStatusEnum, QuicksignStatusEnum, ScStatusEnum } from "../shared/enums.js"

export const SecretaryListInputSchema = z.object({
	enpUserId: z.string().min(1).optional(),
	status: z.string().min(1).max(80).optional(),
	from: z.string().min(1).optional(),
	to: z.string().min(1).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(25),
	offset: z.coerce.number().int().min(0).default(0),
})

export const SecretaryEnpSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string().email(),
})

export const SecretaryOverviewSchema = z.object({
	assignedEnps: z.array(SecretaryEnpSchema),
	metrics: z.object({
		appointments: z.number().int().nonnegative(),
		pendingAppointments: z.number().int().nonnegative(),
		documentReviews: z.number().int().nonnegative(),
		openDocumentReviews: z.number().int().nonnegative(),
		quicksignProjects: z.number().int().nonnegative(),
		completedQuicksignProjects: z.number().int().nonnegative(),
		enbAccessRequests: z.number().int().nonnegative(),
		pendingEnbAccessRequests: z.number().int().nonnegative(),
		registryActs: z.number().int().nonnegative(),
	}),
})

export const SecretaryAppointmentRowSchema = z.object({
	id: z.string(),
	title: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	clientUserId: z.string(),
	clientName: z.string(),
	status: AppointmentStatusEnum,
	fileObjectId: z.string().nullable(),
	fileName: z.string().nullable(),
	scheduledAt: z.string(),
	createdAt: z.string(),
})

export const SecretaryDocumentReviewRowSchema = z.object({
	id: z.string(),
	clientId: z.string(),
	title: z.string(),
	note: z.string().nullable(),
	enpUserId: z.string().nullable(),
	enpId: z.string().nullable(),
	enpName: z.string().nullable(),
	clientUserId: z.string(),
	clientName: z.string(),
	clientEmail: z.string().email().optional(),
	notarizationType: AppointmentNotarizationTypeEnum.nullable(),
	sessionMode: AppointmentSessionModeEnum,
	signingMode: SigningModeEnum,
	appointmentPurpose: AppointmentPurposeEnum.default("notarization"),
	status: DocumentReviewRequestStatusEnum,
	proposedSlots: z.array(z.string()),
	rejectionReason: z.string().nullable(),
	declineReason: z.string().nullable(),
	quoteSentAt: z.string().nullable(),
	quoteNotes: z.string().nullable(),
	quoteProposedSlots: z.array(z.string()).default([]),
	quoteScheduledAt: z.string().nullable(),
	quoteDurationMinutes: z.number().int().positive().nullable(),
	quoteTotalPhp: z.number().int().nonnegative().nullable(),
	quoteAppointmentId: z.string().nullable().optional(),
	approvedAppointmentId: z.string().nullable(),
	approvedPath: z.enum(["meeting", "quicksign"]).nullable(),
	activeQuicksignProjectId: z.string().nullable(),
	quicksignQueue: z.null(),
	notarizationComplete: z.boolean().default(false),
	respondedAt: z.string().nullable(),
	files: z.array(DocumentReviewRequestFileSchema),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const SecretaryQuicksignRowSchema = z.object({
	id: z.string(),
	title: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	clientUserId: z.string().nullable(),
	clientName: z.string().nullable(),
	status: QuicksignStatusEnum,
	signingMode: z.enum(["live", "pre_signed"]),
	appointmentId: z.string().nullable(),
	documentFileObjectId: z.string(),
	documentName: z.string().nullable(),
	completedAt: z.string().nullable(),
	createdAt: z.string(),
})

export const SecretaryEnbAccessRowSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	requesterUserId: z.string().nullable(),
	requesterName: z.string(),
	requestType: z.enum(["inspect", "copy", "disposal"]),
	certifiedTrueCopy: z.boolean(),
	outcome: z.enum(["pending", "granted", "refused"]),
	requestedAt: z.string(),
})

export const SecretaryRegistryActRowSchema = z.object({
	id: z.string(),
	enpUserId: z.string(),
	enpName: z.string(),
	actNumber: z.string(),
	entryNumber: z.string().nullable(),
	actType: z.string(),
	title: z.string(),
	scStatus: ScStatusEnum,
	executedAt: z.string(),
	createdAt: z.string(),
})

export const SecretaryReportSchema = z.object({
	volumeByEnp: z.array(
		z.object({
			enpUserId: z.string(),
			enpName: z.string(),
			appointments: z.number().int().nonnegative(),
			documentReviews: z.number().int().nonnegative(),
			quicksignProjects: z.number().int().nonnegative(),
			registryActs: z.number().int().nonnegative(),
			enbAccessRequests: z.number().int().nonnegative(),
		})
	),
	statusCounts: z.array(
		z.object({
			group: z.string(),
			status: z.string(),
			count: z.number().int().nonnegative(),
		})
	),
})

export type SecretaryListInput = z.infer<typeof SecretaryListInputSchema>
export type SecretaryOverview = z.infer<typeof SecretaryOverviewSchema>
export type SecretaryEnp = z.infer<typeof SecretaryEnpSchema>
export type SecretaryAppointmentRow = z.infer<typeof SecretaryAppointmentRowSchema>
export type SecretaryDocumentReviewRow = z.infer<typeof SecretaryDocumentReviewRowSchema>
export type SecretaryQuicksignRow = z.infer<typeof SecretaryQuicksignRowSchema>
export type SecretaryEnbAccessRow = z.infer<typeof SecretaryEnbAccessRowSchema>
export type SecretaryRegistryActRow = z.infer<typeof SecretaryRegistryActRowSchema>
export type SecretaryReport = z.infer<typeof SecretaryReportSchema>
