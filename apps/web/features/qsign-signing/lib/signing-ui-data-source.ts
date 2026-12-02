import type {
	FrameSkip,
	NotarialBackdrop,
	SigningField,
	SigningFieldInput,
	SigningScope,
} from "@repo/contracts"
import type { SigningUiDataSource, SigningUiField } from "@repo/signing-ui"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { orpcClient } from "@/services/orpc/client"
import { env } from "@/env"

import {
	describeBackdropFailure,
	QsignBackdropTimeoutError,
	resolveQsignBackdropTimeoutMs,
	type QsignBackdropFailure,
} from "./backdrop-failure"
import { signingUiTypeFromApiField } from "./signing-field-ui-type"

/** Shown when replaceSigningFields returns 409 after the first signature. */
export const PLACEMENT_FROZEN_MESSAGE = "Fields can't be changed after the first signature."

export type PlacementSigner = {
	id: string
	name: string
	email: string
	role: SigningFieldInput["role"]
	/**
	 * Pre-signed QSign documents: this party already signed the uploaded PDF, so the
	 * placement editor does not offer them (the backend refuses their fields too).
	 */
	signedOnUpload?: boolean
}

export type ReplaceSigningFieldsResult = {
	fields: SigningField[]
	plotCompletedAt: string | null
}

export type QsignSigningClient = {
	getSigningDocument: (scope: SigningScope) => Promise<{ url: string }>
	listSigningFields: (scope: SigningScope) => Promise<SigningField[]>
	replaceSigningFields: (input: {
		scope: SigningScope
		fields: SigningFieldInput[]
	}) => Promise<ReplaceSigningFieldsResult>
}

type CreateDataSourceOptions = {
	scope: SigningScope
	signers: readonly PlacementSigner[]
	getSigners?: () => readonly PlacementSigner[]
	client?: QsignSigningClient
	onReplaced?: (result: ReplaceSigningFieldsResult) => void
	onFrozen?: () => void
}

const UI_FIELD_TYPES = {
	SIGNATURE: "signature",
	INITIAL: "initials",
	DATE: "date",
	TEXT: "text",
	NAME: "text",
	EMAIL: "text",
} as const

export function isQsignSigningProvider(value: string | null | undefined): boolean {
	return value === "qsign"
}

/**
 * On a pre-signed document a non-notary party already marked signed before any QSign
 * field exists signed the upload itself. Live QSign parties are only marked signed after
 * signing their fields, and placement is frozen by then.
 */
function signedOnUpload(
	signer: { role: PlacementSigner["role"]; signedAt?: string | null },
	opts?: { preSigned?: boolean }
): boolean {
	return Boolean(opts?.preSigned && signer.role !== "notary" && signer.signedAt)
}

export function placementSignersFromQuicksign(
	signatories:
		| readonly {
				id: string
				name: string
				email: string
				role: PlacementSigner["role"]
				signedAt?: string | null
		  }[]
		| undefined,
	opts?: { preSigned?: boolean }
): PlacementSigner[] {
	return (signatories ?? []).map(signer => ({
		id: signer.id,
		name: signer.name,
		email: signer.email,
		role: signer.role,
		signedOnUpload: signedOnUpload(signer, opts),
	}))
}

export function placementSignersFromMeeting(
	signers:
		| readonly {
				userId: string
				displayName: string
				email: string
				role: PlacementSigner["role"]
				signedAt?: string | null
		  }[]
		| undefined,
	opts?: { preSigned?: boolean }
): PlacementSigner[] {
	return (signers ?? []).map(signer => ({
		id: signer.userId,
		name: signer.displayName,
		email: signer.email,
		role: signer.role,
		signedOnUpload: signedOnUpload(signer, opts),
	}))
}

export function isPlacementFrozenError(error: unknown): boolean {
	const message = getOrpcMutationErrorMessage(error, "")
	if (/not using in-house signing/i.test(message)) return false
	if (/already signed/i.test(message)) return true
	return readErrorRecords(error).some(record => record.code === "CONFLICT" || record.status === 409)
}

export function createQsignSigningUiDataSource({
	scope,
	signers,
	getSigners,
	client = defaultClient(),
	onReplaced,
	onFrozen,
}: CreateDataSourceOptions): SigningUiDataSource {
	const currentSigners = () => getSigners?.() ?? signers
	const unsupported = (message: string) => {
		throw clientError(message, 400)
	}

	return {
		async loadDocument() {
			const document = await client.getSigningDocument(scope)
			return { url: document.url }
		},
		async listFields() {
			const fields = await client.listSigningFields(scope)
			return fields.map(field => toSigningUiField(field, currentSigners()))
		},
		async saveField() {
			unsupported("Place fields with saveFields. Single-field writes are not used here.")
		},
		async saveFields(_documentId, fields) {
			try {
				const result = await client.replaceSigningFields({
					scope,
					fields: fields
						.filter(field => !field.purpose)
						.map(field => toSigningFieldInput(scope, field, currentSigners())),
				})
				onReplaced?.(result)
			} catch (error) {
				if (!isPlacementFrozenError(error)) throw error
				onFrozen?.()
				throw clientError(PLACEMENT_FROZEN_MESSAGE, 409)
			}
		},
		async signField() {
			unsupported("Signing is a later step. This screen only places fields.")
		},
		async submit() {
			unsupported("Signing is a later step. This screen only places fields.")
		},
	}
}

export type QsignNotarialBackdrop = {
	/** Blob URL of the composed preview. Caller releases it. */
	url: string
	/** Only pages up to here may carry fields; the rest is the certificate. */
	contentPageCount: number
	/** Contract Affecting Land: the certificate pages take fields too. */
	certificateFieldable?: boolean
	/** Text fields the ENP must plot for themselves on the certificate (land blanks). */
	certificateTextFieldsRequired?: number
	/** Contract Affecting Land: this open placed certificate fields; re-read the field list. */
	certificateFieldsPlaced?: boolean
	/** Frame parts (header, seal card, page label) this preview leaves off a page, and why. */
	frameSkips: FrameSkip[]
	release: () => void
}

export type QsignBackdropOutcome = {
	backdrop: QsignNotarialBackdrop | null
	/** Why there is no backdrop. Null when there is one. */
	failure: QsignBackdropFailure | null
}

/**
 * Placement backdrop: the original pages plus the composed notarial
 * certificate page. When it cannot be built the caller still gets `backdrop: null` (the editor
 * falls back to the plain document URL with no page limit, never blocking placement) but now also
 * the reason, so the plot view can say the frame and certificate page are missing.
 */
export async function loadQsignNotarialBackdropOutcome(
	scope: SigningScope,
	options: { timeoutMs?: number } = {}
): Promise<QsignBackdropOutcome> {
	const timeoutMs =
		options.timeoutMs ?? resolveQsignBackdropTimeoutMs(env.NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS)
	const controller = new AbortController()
	let timer: ReturnType<typeof setTimeout> | undefined
	try {
		const client = orpcClient as {
			qsignSigning: {
				getNotarialBackdrop: (
					scope: SigningScope,
					options?: { signal?: AbortSignal }
				) => Promise<NotarialBackdrop>
			}
		}
		// A request that never answers must not leave the page on "Loading…" for good: after the
		// cap the request is aborted and the page shows BACKDROP_TIMEOUT and the original pages.
		// The race settles even when a client ignores the abort signal.
		const timedOut = new Promise<never>((_, reject) => {
			timer = setTimeout(() => {
				controller.abort()
				reject(new QsignBackdropTimeoutError(timeoutMs))
			}, timeoutMs)
		})
		const request = client.qsignSigning.getNotarialBackdrop(scope, { signal: controller.signal })
		request.catch(() => undefined)
		const backdrop = await Promise.race([request, timedOut])
		const binary = atob(backdrop.pdfBase64)
		const bytes = new Uint8Array(binary.length)
		for (let index = 0; index < binary.length; index += 1) {
			bytes[index] = binary.charCodeAt(index)
		}
		const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
		return {
			backdrop: {
				url,
				contentPageCount: backdrop.contentPageCount,
				...(backdrop.certificateFieldable ? { certificateFieldable: true } : {}),
				...(backdrop.certificateTextFieldsRequired
					? { certificateTextFieldsRequired: backdrop.certificateTextFieldsRequired }
					: {}),
				...(backdrop.certificateFieldsPlaced ? { certificateFieldsPlaced: true } : {}),
				frameSkips: backdrop.frameSkips ?? [],
				release: () => URL.revokeObjectURL(url),
			},
			failure: null,
		}
	} catch (error) {
		const failure = describeBackdropFailure(error)
		// The code only: the reason is in the server log, and nothing here is document text.
		// eslint-disable-next-line no-console
		console.warn(`[qsign] notarial backdrop unavailable (${failure.code})`)
		return { backdrop: null, failure }
	} finally {
		clearTimeout(timer)
	}
}

function defaultClient(): QsignSigningClient {
	const client = orpcClient as {
		qsignSigning: QsignSigningClient
	}
	return {
		getSigningDocument: scope => client.qsignSigning.getSigningDocument(scope),
		listSigningFields: scope => client.qsignSigning.listSigningFields(scope),
		replaceSigningFields: input => client.qsignSigning.replaceSigningFields(input),
	}
}

function toSigningUiField(
	field: SigningField,
	signers: readonly PlacementSigner[]
): SigningUiField {
	return {
		id: field.id,
		type: signingUiTypeFromApiField(field),
		label: field.label ?? "",
		pageNumber: field.page,
		x: field.x,
		y: field.y,
		width: field.width,
		height: field.height,
		signed: field.signed,
		rotation: field.rotation,
		recipientId: resolveFieldRecipientId(field, signers),
		required: true,
		options: [],
		purpose: field.purpose ?? null,
	}
}

function resolveFieldRecipientId(
	field: SigningField,
	signers: readonly PlacementSigner[]
): string {
	const signerId = field.quicksignSignerId ?? field.signerUserId
	if (signerId) return signerId
	const candidates = signers.filter(
		signer => signer.role === field.role && !signer.signedOnUpload
	)
	return candidates.length === 1 ? candidates[0]!.id : `role:${field.role}`
}

function toSigningFieldInput(
	scope: SigningScope,
	field: SigningUiField,
	signers: readonly PlacementSigner[]
): SigningFieldInput {
	const type = UI_FIELD_TYPES[field.type as keyof typeof UI_FIELD_TYPES]
	if (!type) {
		throw clientError(
			"This field type cannot be saved. Use signature, initials, date, or text.",
			400
		)
	}
	const recipientId = field.recipientId ?? ""
	const signer = signers.find(candidate => candidate.id === recipientId)
	const roleFallback = recipientId.startsWith("role:")
		? recipientId.slice("role:".length)
		: null
	const roleCandidates = roleFallback
		? signers.filter(candidate => candidate.role === roleFallback && !candidate.signedOnUpload)
		: []
	const resolvedSigner = signer ?? (roleCandidates.length === 1 ? roleCandidates[0] : undefined)
	if (!resolvedSigner) {
		throw clientError(
			!recipientId
				? "Each field must be assigned to a signer."
				: roleFallback && roleCandidates.length > 1
					? "Choose a specific signer for this field before saving."
					: "A saved field is assigned to a signer who is no longer on this document. Reassign or remove that field before saving.",
			400
		)
	}
	const rotation =
		field.rotation === 90 || field.rotation === 180 || field.rotation === 270 ? field.rotation : 0
	return {
		role: resolvedSigner.role,
		type,
		quicksignSignerId: scope.kind === "quicksign" ? resolvedSigner.id : null,
		signerUserId: scope.kind === "meeting" ? resolvedSigner.id : null,
		label: field.label.trim() ? field.label.trim() : null,
		page: field.pageNumber,
		x: field.x,
		y: field.y,
		width: field.width,
		height: field.height,
		rotation,
	}
}

function clientError(message: string, status: number): Error {
	return Object.assign(new Error(message), {
		status,
		code: status === 409 ? "CONFLICT" : "BAD_REQUEST",
	})
}

function readErrorRecords(error: unknown): Record<string, unknown>[] {
	const records: Record<string, unknown>[] = []
	const stack = [error]
	const seen = new Set<unknown>()
	while (stack.length > 0) {
		const current = stack.pop()
		if (!current || typeof current !== "object" || seen.has(current)) continue
		seen.add(current)
		const record = current as Record<string, unknown>
		records.push(record)
		for (const key of ["data", "error", "body", "cause", "response"] as const) {
			if (key in record) stack.push(record[key])
		}
	}
	return records
}

/** The `frameSkips` a Complete result carries (the ENP's seal only), or none. */
export function frameSkipsFromCompleteResult(result: unknown): FrameSkip[] {
	if (!result || typeof result !== "object") return []
	const skips = (result as { frameSkips?: unknown }).frameSkips
	return Array.isArray(skips) ? (skips as FrameSkip[]) : []
}
