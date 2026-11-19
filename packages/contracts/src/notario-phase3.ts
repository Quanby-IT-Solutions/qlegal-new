import { z } from "zod"

export const NOTARIO_RETURN_MAX_BYTES = 30 * 1024 * 1024
export const NOTARIO_RETURN_METADATA_MAX_BYTES = 16 * 1024
const identity = z.string().min(1).max(200)
const checksum = z.string().regex(/^[a-f0-9]{64}$/)

/** Multipart field `metadata`; the exact UTF-8 JSON string is signed, not the multipart body. */
export const NotarioReturnMetadataSchema = z
	.object({
		schemaVersion: z.literal(1),
		pdfPassword: z.string().min(1).max(512).optional(),
		deliveryId: z.string().uuid(),
		dmsDocumentId: identity,
		dmsSubmissionId: z.string().uuid(),
		dmsVersionId: identity,
		externalOrganizationId: identity,
		externalUserId: identity,
		connectionId: identity,
		nphUserId: identity,
		nphDocumentId: z.string().uuid(),
		nphArtifactId: identity,
		nphArtifactVersion: z.string().min(1).max(100),
		checksumSha256: checksum,
		byteSize: z.number().int().positive().max(NOTARIO_RETURN_MAX_BYTES),
		notarizedAt: z.string().datetime(),
		fileName: z
			.string()
			.min(5)
			.max(200)
			.regex(/^[^/\\\x00-\x1f\x7f]+\.pdf$/i),
		referenceNumber: z.string().min(1).max(200).optional(),
		notaryName: z.string().min(1).max(200).optional(),
		completionType: z.enum(["notarized", "stamped"]).optional(),
	})
	.strict()

/** Only a synchronous, committed import receipt is delivery success. */
export const NotarioReturnReceiptSchema = z
	.object({
		status: z.literal("imported"),
		deliveryId: z.string().uuid(),
		dmsDocumentId: identity,
		dmsSubmissionId: z.string().uuid(),
		dmsVersionId: identity,
		documentUid: identity,
		versionNumber: z.number().int().positive(),
		checksumSha256: checksum,
		receivedAt: z.string().datetime(),
	})
	.strict()

export const NotarioReturnDeliveryStatusSchema = z.enum([
	"preparing",
	"pending",
	"delivering",
	"imported",
	"held",
	"failed",
])
export const NotarioReturnDeliverySchema = z.object({
	metadata: NotarioReturnMetadataSchema,
	status: NotarioReturnDeliveryStatusSchema,
	attempts: z.number().int().nonnegative(),
	nextAttemptAt: z.string().datetime().nullable(),
	lastError: z.string().nullable(),
	receipt: NotarioReturnReceiptSchema.nullable(),
})
export type NotarioReturnMetadata = z.infer<typeof NotarioReturnMetadataSchema>
export type NotarioReturnReceipt = z.infer<typeof NotarioReturnReceiptSchema>

/** Separate certificate attachment; deliveryId identifies the committed signed-PDF return. */
export const NotarioCertificateMetadataSchema = z
	.object({
		schemaVersion: z.literal(1),
		artifactType: z.literal("certificate_of_completion"),
		deliveryId: z.string().uuid(),
		dmsDocumentId: z.string().min(1).max(200),
		checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
		byteSize: z
			.number()
			.int()
			.positive()
			.max(30 * 1024 * 1024),
		fileName: z.literal("certificate-of-completion.pdf"),
	})
	.strict()
export const NotarioCertificateReceiptSchema = z
	.object({
		status: z.literal("imported"),
		deliveryId: z.string().uuid(),
		dmsDocumentId: z.string().min(1).max(200),
		documentUid: z.string().uuid(),
		checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
	})
	.strict()
