import { z } from "zod"

import { COUNT_WORDS_MAX_LENGTH, NOTARIAL_INSTRUMENTS } from "./jurat-layout.js"

/**
 * What a host hands `@repo/notarial-pdf` to render one notarial act.
 *
 * Host-agnostic on purpose. It does not mention Qsign tables, snapshots, or
 * layout-version numbers. Qsign fills it through one adapter; Notario.PH by
 * Qlegal fills it from its own ENP, ENB, eDST, and clause text.
 */

export const NOTARIAL_RENDER_ACTS = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"OATH",
	"SIGNATURE_WITNESSING",
	/** Certified True Copy of an ENB entry (RON-129); the ENP certifies alone. */
	"COPY_CERTIFICATION",
] as const

export const NotarialRenderActSchema = z.enum(NOTARIAL_RENDER_ACTS)

export type NotarialRenderAct = z.infer<typeof NotarialRenderActSchema>

export const NotarialRenderModeSchema = z.enum(["REN", "IEN"])

export type NotarialRenderMode = z.infer<typeof NotarialRenderModeSchema>

export const NotarialRenderEdstStatusSchema = z.enum(["PAID", "NOT_PAID", "EXEMPT"])

export type NotarialRenderEdstStatus = z.infer<typeof NotarialRenderEdstStatusSchema>

const requiredText = (message: string) =>
	z.string().refine(value => value.trim().length > 0, { message })

/** The electronic notary public, as printed. */
export const EnpBlockSchema = z.object({
	fullName: requiredText("ENP full name is required"),
	rollNumber: requiredText("ENP roll number is required"),
	commissionNumber: z.string(),
	commissionValidUntil: z.string(),
	ptrNumber: z.string(),
	ptrDate: z.string(),
	ptrPlace: z.string(),
	ibpNumber: z.string(),
	ibpDate: z.string(),
	ibpChapter: z.string(),
	email: z.string(),
	businessAddress: z.string(),
	mcleComplianceNumber: z.string(),
	mcleComplianceDate: z.string(),
	ulasCompliance: z.string().nullable().optional(),
	/** Ink image as a data URL. Absent when the host draws the signature itself. */
	signatureImage: z.string().nullable().optional(),
})

export type EnpBlock = z.infer<typeof EnpBlockSchema>

/**
 * Register coordinates. `display`, when set, is printed as-is. Otherwise the
 * renderer prints `doc - page - book - series`, which is Qsign's current
 * entry spelling when book is the month and series is the year.
 */
export const EnbBlockSchema = z.object({
	docNo: z.number().int().positive(),
	pageNo: z.number().int().positive(),
	book: requiredText("ENB book is required"),
	series: requiredText("ENB series is required"),
	display: z.string().min(1).optional(),
})

export type EnbBlock = z.infer<typeof EnbBlockSchema>

/** One BIR eDST stamp's printed amount and ATC (dsCode). */
export const EdstStampBlockSchema = z.object({
	amount: z.string().nullable().optional(),
	dsCode: z.string().nullable().optional(),
})

export type EdstStampBlock = z.infer<typeof EdstStampBlockSchema>

/**
 * BIR eDST block on the certificate.
 *
 * Prefer `stamps` when the instrument has more than one documentary stamp —
 * each entry keeps its own amount and ATC. Scalar `amount` / `dsCode` remain
 * for single-stamp and legacy hosts (first stamp / compat mirrors).
 * `reference`, `paidAt`, and `docType` stay shared for the instrument.
 */
export const EdstBlockSchema = z.object({
	status: NotarialRenderEdstStatusSchema,
	reference: z.string().nullable().optional(),
	amount: z.string().nullable().optional(),
	paidAt: z.date().nullable().optional(),
	dsCode: z.string().nullable().optional(),
	docType: z.string().nullable().optional(),
	/** One amount + ATC per stamp, certificate order. Empty/omitted = use scalars. */
	stamps: z.array(EdstStampBlockSchema).max(10).optional(),
})

export type EdstBlock = z.infer<typeof EdstBlockSchema>

/** One affiant and the competent evidence of identity printed beside the name. */
export const AffiantSchema = z.object({
	fullName: requiredText("affiant name is required"),
	competentEvidence: z.object({
		idType: z.string(),
		idNumber: z.string(),
		issuedOn: z.string(),
		issuedPlace: z.string(),
	}),
})

export type Affiant = z.infer<typeof AffiantSchema>

/**
 * Host wording for the act. A missing key keeps Qsign's current template for
 * that act. A present string replaces the template title and body.
 */
export const NotarialClauseTextSchema = z.object({
	jurat: z.string().min(1).optional(),
	acknowledgment: z.string().min(1).optional(),
	oath: z.string().min(1).optional(),
	signatureWitnessing: z.string().min(1).optional(),
	/** Certified True Copy wording (RON-129). Absent: the template's COPY_CERTIFICATION text. */
	copyCertification: z.string().min(1).optional(),
})

export type NotarialClauseText = z.infer<typeof NotarialClauseTextSchema>

function isHttpUrl(value: string): boolean {
	try {
		const url = new URL(value)
		return url.protocol === "http:" || url.protocol === "https:"
	} catch {
		return false
	}
}

export const NotarialRenderInputSchema = z.object({
	enp: EnpBlockSchema,
	enb: EnbBlockSchema,
	edst: EdstBlockSchema,
	affiants: z.array(AffiantSchema).min(1),
	actType: NotarialRenderActSchema,
	clauseText: NotarialClauseTextSchema.optional(),
	verifyUrl: z.string().refine(isHttpUrl, { message: "verify URL must be an http(s) URL" }),
	qrPayload: z.string().refine(isHttpUrl, { message: "malformed QR payload" }),
	sealImage: z.custom<Uint8Array>(value => value instanceof Uint8Array, {
		message: "seal image must be bytes",
	}),
	notarizedAt: z.date(),
	ipLocation: z.string().nullable().optional(),
	mode: NotarialRenderModeSchema,
	parcelCount: z.number().int().positive().optional(),
	/**
	 * QLegal host patch: the instrument, when its certificate differs from the
	 * act's (see `NOTARIAL_INSTRUMENTS`). Absent: the act's own certificate.
	 */
	instrument: z.enum(NOTARIAL_INSTRUMENTS).optional(),
	/** Land acknowledgment: text for the pages blank. Absent: the page count in words. */
	pagesInWords: z.string().trim().max(COUNT_WORDS_MAX_LENGTH).optional(),
	/** Land acknowledgment: text for the parcels blank. Absent: the parcel count in words. */
	parcelsInWords: z.string().trim().max(COUNT_WORDS_MAX_LENGTH).optional(),
	/**
	 * Live Notarial Registry ID (`NRID-…`) from the Supreme Court sync.
	 * Absent until a real id exists. A stub id is not a value.
	 */
	notarialRegistryId: z.string().optional(),
})

export type NotarialRenderInput = z.infer<typeof NotarialRenderInputSchema>
