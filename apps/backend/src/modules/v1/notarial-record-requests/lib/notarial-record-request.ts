import { randomInt } from "node:crypto"

import {
	DEFAULT_NOTARIAL_REQUEST_THROUGH_EMAIL,
	NOTARIAL_RECORD_ENF_NAME,
	type InspectionLetterInput,
	type InspectionRequestLetterFields,
	type NotarialRecordDocumentKind,
	type NotarialRecordPrefill,
	type NotarialRecordRequestKind,
	type NotarialRecordRequestViewerRole,
	type NotarialSupportingFilesInput,
	type NotarizationMode,
	type ReproductionLetterInput,
	type ReproductionRequestLetterFields,
} from "@repo/contracts"
import type {
	NotarialRecordRequestSupportingFiles,
	RegistryActParty,
	registryActs,
} from "@repo/db/schema"

import { ctcPrincipalNames, formatCtcLetterDate } from "@/modules/v1/signed/lib/ctc-request"

/**
 * RON-144 / RON-145 — Inspection and Reproduction requests from an existing ENB record. Pure
 * helpers for NotarialRecordRequestsService; the database work stays in the service.
 */

const REFERENCE_PREFIX: Record<NotarialRecordRequestKind, string> = {
	inspection: "INS",
	reproduction: "REP",
}

/** e.g. `INS-20261129-7KQ2MZ` / `REP-20261129-7KQ2MZ`. */
export function newNotarialRecordReferenceNo(
	kind: NotarialRecordRequestKind,
	now: Date,
	pick: (max: number) => number = max => randomInt(max)
): string {
	const ymd = now.toISOString().slice(0, 10).replace(/-/g, "")
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	let suffix = ""
	for (let i = 0; i < 6; i++) suffix += alphabet[pick(alphabet.length)]
	return `${REFERENCE_PREFIX[kind]}-${ymd}-${suffix}`
}

/** Witnesses on the record, by party role. */
export function notarialRecordWitnessNames(
	parties: readonly RegistryActParty[] | null | undefined
): string {
	const names = (parties ?? [])
		.filter(party => party.role?.trim().toLowerCase() === "witness")
		.map(party => party.name?.trim())
		.filter((name): name is string => Boolean(name))
	return [...new Set(names)].join(", ")
}

/** `remote` → REN, `in_person` → IEN; anything else is not known from the record. */
export function notarizationModeFromSession(
	sessionMode: string | null | undefined
): NotarizationMode {
	if (sessionMode === "remote") return "ren"
	if (sessionMode === "in_person") return "ien"
	return "unknown"
}

export type NotarialRecordPrefillArgs = {
	act: Pick<typeof registryActs.$inferSelect, "enpUserId" | "executedAt" | "title" | "parties">
	entryNumber: string
	documentTitle: string
	sessionMode: string | null
	enp: { name: string; commissionNo: string | null; address: string | null }
	throughEmail?: string | null
	client: {
		firstName: string | null
		middleName: string | null
		lastName: string | null
		phoneE164: string | null
		homeStreet: string | null
		barangay: string | null
		cityProvince: string | null
		email: string | null
	} | null
}

export function buildNotarialRecordPrefill(args: NotarialRecordPrefillArgs): NotarialRecordPrefill {
	const client = args.client
	const join = (parts: Array<string | null | undefined>, sep: string) =>
		parts
			.map(part => part?.trim())
			.filter(Boolean)
			.join(sep)
	return {
		enpUserId: args.act.enpUserId,
		enpName: args.enp.name,
		enpAddress: args.enp.address?.trim() ?? "",
		commissionNo: args.enp.commissionNo?.trim() ?? "",
		enfName: NOTARIAL_RECORD_ENF_NAME,
		dateOfNotarization: formatCtcLetterDate(args.act.executedAt),
		documentType: args.act.title.trim(),
		documentTitle: args.documentTitle.trim() || args.act.title.trim(),
		principals: ctcPrincipalNames(args.act.parties),
		witnesses: notarialRecordWitnessNames(args.act.parties),
		enbEntryNo: args.entryNumber,
		mode: notarizationModeFromSession(args.sessionMode),
		throughEmail: args.throughEmail?.trim() || DEFAULT_NOTARIAL_REQUEST_THROUGH_EMAIL,
		requester: {
			fullName: join([client?.firstName, client?.middleName, client?.lastName], " "),
			address: join([client?.homeStreet, client?.barangay, client?.cityProvince], ", "),
			email: client?.email?.trim() ?? "",
			contactNo: client?.phoneE164?.trim() ?? "",
		},
	}
}

/**
 * Template A fields as stored. Section II (the record) and the addressee always come from the
 * record, whatever the client sent.
 */
export function toInspectionLetterFields(
	letter: InspectionLetterInput,
	prefill: NotarialRecordPrefill,
	signedAt: string
): InspectionRequestLetterFields {
	return {
		dateOfRequest: letter.dateOfRequest.trim(),
		enpName: prefill.enpName,
		enpAddress: prefill.enpAddress,
		requester: {
			fullName: letter.requester.fullName.trim(),
			position: letter.requester.position?.trim() ?? "",
			company: letter.requester.company?.trim() ?? "",
			address: letter.requester.address.trim(),
			email: letter.requester.email.trim(),
			contactNo: letter.requester.contactNo.trim(),
			governmentIdType: letter.requester.governmentIdType.trim(),
			governmentIdNo: letter.requester.governmentIdNo.trim(),
			relationshipToPrincipal: letter.requester.relationshipToPrincipal?.trim() ?? "",
		},
		record: {
			enpName: prefill.enpName,
			commissionNo: prefill.commissionNo,
			enfName: prefill.enfName,
			dateOfNotarization: prefill.dateOfNotarization,
			documentType: prefill.documentType,
			documentTitle: prefill.documentTitle,
			principals: prefill.principals,
			witnesses: prefill.witnesses,
			enbEntryNo: prefill.enbEntryNo,
			mode: prefill.mode,
		},
		nature: [...new Set(letter.nature)],
		appointment: {
			arrangement: letter.appointment.arrangement,
			preferredDateTime: letter.appointment.preferredDateTime.trim(),
			alternativeDateTime: letter.appointment.alternativeDateTime?.trim() ?? "",
			preferredLocation: letter.appointment.preferredLocation?.trim() ?? "",
			communication: [...new Set(letter.appointment.communication ?? [])],
			communicationOther: letter.appointment.communicationOther?.trim() ?? "",
		},
		purposes: [...new Set(letter.purposes)],
		purposeOther: letter.purposeOther?.trim() ?? "",
		purposeExplanation: letter.purposeExplanation.trim(),
		supportingDocs: [...new Set(letter.supportingDocs ?? [])],
		supportingDocsOther: letter.supportingDocsOther?.trim() ?? "",
		signedAt,
	}
}

/**
 * Template B fields as stored. Section I (the record) and the THROUGH line always come from the
 * record and config, whatever the client sent.
 */
export function toReproductionLetterFields(
	letter: ReproductionLetterInput,
	prefill: NotarialRecordPrefill,
	signedAt: string
): ReproductionRequestLetterFields {
	return {
		dateOfRequest: letter.dateOfRequest.trim(),
		throughEmail: prefill.throughEmail,
		requestingPartyName: letter.requestingPartyName.trim(),
		record: {
			enpName: prefill.enpName,
			commissionNo: prefill.commissionNo,
			dateOfNotarization: prefill.dateOfNotarization,
			documentTitle: prefill.documentTitle,
			enbEntryNo: prefill.enbEntryNo,
			principals: prefill.principals,
		},
		requestTypes: [...new Set(letter.requestTypes)],
		requestTypeOther: letter.requestTypeOther?.trim() ?? "",
		purposes: [...new Set(letter.purposes)],
		purposeOther: letter.purposeOther?.trim() ?? "",
		purposeExplanation: letter.purposeExplanation?.trim() ?? "",
		supportingDocs: [...new Set(letter.supportingDocs ?? [])],
		supportingDocsOther: letter.supportingDocsOther?.trim() ?? "",
		signatory: {
			address: letter.signatory.address.trim(),
			email: letter.signatory.email.trim(),
			contactNumber: letter.signatory.contactNumber.trim(),
			relationshipToPrincipal: letter.signatory.relationshipToPrincipal?.trim() ?? "",
		},
		signedAt,
	}
}

export function normalizeNotarialSupportingFiles(
	input: NotarialSupportingFilesInput
): NotarialRecordRequestSupportingFiles {
	return {
		validIdFileObjectId: input.validIdFileObjectId.trim(),
		actingOnBehalf: input.actingOnBehalf,
		// Proof of authority only means something when acting for someone else.
		authorityFileObjectId: input.actingOnBehalf
			? (input.authorityFileObjectId?.trim() ?? null)
			: null,
		otherFileObjectIds: [
			...new Set((input.otherFileObjectIds ?? []).map(id => id.trim()).filter(Boolean)),
		],
	}
}

export function notarialSupportingFileIds(files: NotarialRecordRequestSupportingFiles): string[] {
	return [
		...new Set(
			[files.validIdFileObjectId, files.authorityFileObjectId, ...files.otherFileObjectIds].filter(
				(id): id is string => Boolean(id)
			)
		),
	]
}

/** Principal first, then the originating ENP, then that ENP's secretary (view only). */
export function notarialRecordViewerRole(args: {
	viewerUserId: string
	clientUserId: string
	enpUserId: string
	secretaryCanView: boolean
}): NotarialRecordRequestViewerRole | null {
	if (args.viewerUserId === args.clientUserId) return "principal"
	if (args.viewerUserId === args.enpUserId) return "enp"
	return args.secretaryCanView ? "secretary" : null
}

/** The signed request letter is always available; notices are added by later steps. */
export function notarialRecordAvailableDocuments(row: {
	kind: NotarialRecordRequestKind
}): NotarialRecordDocumentKind[] {
	return [row.kind === "inspection" ? "inspection_request" : "reproduction_request"]
}
