import { z } from "zod"

import type { FieldRotation } from "@repo/qsign-contracts/field-geometry"

/** Same rotation union `@repo/qsign-contracts/field-geometry` places on a layout field. */
const FIELD_ROTATIONS = [0, 90, 180, 270] as const satisfies readonly FieldRotation[]

export const SigningFieldRoleSchema = z.enum(["principal", "witness", "notary"])
export const SigningFieldTypeSchema = z.enum(["signature", "initials", "date", "text"])

export const QuicksignSigningScopeSchema = z.object({
	kind: z.literal("quicksign"),
	quicksignProjectId: z.string().trim().min(1),
})

export const MeetingSigningScopeSchema = z.object({
	kind: z.literal("meeting"),
	appointmentId: z.string().trim().min(1),
	documentFileObjectId: z.string().trim().min(1),
})

/** A placement target is one QuickSign project or one meeting document. */
export const SigningScopeSchema = z.discriminatedUnion("kind", [
	QuicksignSigningScopeSchema,
	MeetingSigningScopeSchema,
])

/**
 * Coordinates are PDF points. Page size is known only after the PDF is read, so
 * this schema checks shape. The placement service rejects off-page geometry
 * against that page.
 */
export const SigningFieldInputSchema = z.object({
	role: SigningFieldRoleSchema,
	type: SigningFieldTypeSchema,
	quicksignSignerId: z.string().trim().min(1).nullable().optional(),
	signerUserId: z.string().trim().min(1).nullable().optional(),
	label: z.string().trim().max(200).nullable().optional(),
	page: z.number().int().positive(),
	x: z.number().finite(),
	y: z.number().finite(),
	width: z.number().finite().positive(),
	height: z.number().finite().positive(),
	rotation: z.union([
		z.literal(FIELD_ROTATIONS[0]),
		z.literal(FIELD_ROTATIONS[1]),
		z.literal(FIELD_ROTATIONS[2]),
		z.literal(FIELD_ROTATIONS[3]),
	]),
})

export const ReplaceSigningFieldsSchema = z.object({
	scope: SigningScopeSchema,
	fields: z.array(SigningFieldInputSchema),
})

export const SigningFieldSchema = z.object({
	id: z.string(),
	role: SigningFieldRoleSchema,
	type: SigningFieldTypeSchema,
	quicksignSignerId: z.string().nullable(),
	signerUserId: z.string().nullable(),
	label: z.string().nullable(),
	page: z.number().int().positive(),
	x: z.number(),
	y: z.number(),
	width: z.number().positive(),
	height: z.number().positive(),
	rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
	signed: z.boolean(),
})

export const SigningDocumentSchema = z.object({
	scope: SigningScopeSchema,
	fileObjectId: z.string(),
	url: z.string().url(),
	expiresInSeconds: z.number().int().positive(),
})

export const ReplaceSigningFieldsResultSchema = z.object({
	fields: z.array(SigningFieldSchema),
	plotCompletedAt: z.string().datetime().nullable(),
})

export type SigningScope = z.infer<typeof SigningScopeSchema>
export type SigningFieldInput = z.infer<typeof SigningFieldInputSchema>
export type SigningField = z.infer<typeof SigningFieldSchema>
