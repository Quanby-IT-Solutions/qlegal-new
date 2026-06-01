import { z } from "zod"

import { AppointmentSessionModeEnum } from "../appointments/appointments.schema.js"
import { ActTypeEnum, ScStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const RegistryActSchema = z.object({
	id: z.string(),
	enpId: z.string(),
	actNumber: z.string(),
	actType: ActTypeEnum,
	title: z.string(),
	parties: z.array(z.object({ name: z.string(), role: z.string() })),
	executedAt: z.string(),
	documentUrl: z.string().nullable(),
	/** Set for acts synced when a meeting ends (`description` includes `qlegal-file:{id}`). */
	documentFileObjectId: z.string().nullable(),
	/** DocOnChain project UUID (`description` includes `qlegal-dc:{uuid}`). */
	doconchainProjectUuid: z.string().nullable(),
	/** DOC Verify code from DocOnChain vault (`description` may include `qlegal-dc-code:{code}`). */
	doconchainDocumentCode: z.string().nullable(),
	scStatus: ScStatusEnum,
	scSubmittedAt: z.string().nullable(),
	scSyncedAt: z.string().nullable(),
	scRejectionReason: z.string().nullable(),
	scExternalRef: z.string().nullable(),
	appointmentId: z.string().nullable(),
	/** Client booking purpose / notes from the linked appointment, when any. */
	appointmentPurpose: z.string().nullable(),
	/** Linked appointment session mode (IEN vs REN on export). */
	sessionMode: AppointmentSessionModeEnum.nullable(),
	bookNo: z.string().nullable(),
	pageNo: z.string().nullable(),
	feePhp: z.number().int().nullable(),
	...TimestampFields,
})

export const SessionDraftInputSchema = z.object({
	documentTitle: z.string().min(1),
	notarizationType: z.string().min(1),
	parties: z.string().min(1),
	pageNo: z.string().min(1),
	bookNo: z.string().min(1),
	fee: z.string().min(1),
	description: z.string().optional(),
})

export const FinalizeSessionDraftInputSchema = z.object({
	/** When set, links the act to an appointment owned by the same ENP (ignored if the id is unknown). */
	appointmentId: z.string().min(1).optional(),
	draft: SessionDraftInputSchema,
})

export const CreateRegistryActSchema = z.object({
	actType: ActTypeEnum,
	title: z.string().min(1),
	parties: z.array(z.object({ name: z.string(), role: z.string() })),
	executedAt: z.string(),
	documentUrl: z.string().url().optional(),
})

export const RegistryActIdSchema = z.object({
	id: z.coerce.string(),
})

export const BulkScSyncInputSchema = z.object({
	actIds: z.array(z.string()).min(1),
})

export const BulkScSyncResultSchema = z.object({
	submitted: z.number(),
	failed: z.number(),
	results: z.array(
		z.object({
			actId: z.string(),
			success: z.boolean(),
			error: z.string().nullable(),
		})
	),
})

export type RegistryAct = z.infer<typeof RegistryActSchema>
export type CreateRegistryAct = z.infer<typeof CreateRegistryActSchema>
export type BulkScSyncResult = z.infer<typeof BulkScSyncResultSchema>
export type FinalizeSessionDraftInput = z.infer<typeof FinalizeSessionDraftInputSchema>

export const RefreshRegistryNotarizedDocumentResultSchema = z.object({
	available: z.boolean(),
	documentUrl: z.string().nullable(),
	documentCode: z.string().nullable(),
})

export type RefreshRegistryNotarizedDocumentResult = z.infer<
	typeof RefreshRegistryNotarizedDocumentResultSchema
>
