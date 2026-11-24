import {
	CTC_ENF_NAME,
	type CtcCompleteLetterInput,
	type CtcRecordPrefill,
	type CtcStage,
	type CtcSupportingFilesInput,
} from "@repo/contracts"
import type { documentReviewRequests, RegistryActParty, registryActs } from "@repo/db/schema"

/**
 * RON-127 — Certified True Copy request from an existing ENB record. Pure helpers for
 * SignedService; the database work stays in the service.
 */

export type CtcSourceRecord = {
	act: typeof registryActs.$inferSelect
	entryNumber: string
	documentFileId: string
	documentDisplayName: string | null
	quicksignProjectId: string | null
}

export type CtcSupportingFilesStored = NonNullable<
	(typeof documentReviewRequests.$inferSelect)["ctcSupportingFiles"]
>

/** A principal may hold one open request per record. Denied and released requests are closed. */
export const CTC_OPEN_STAGES = [
	"received",
	"under_review",
	"approved_awaiting_payment",
	"paid_ready",
] as const satisfies readonly CtcStage[]

const LETTER_DATE = new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Manila",
	month: "long",
	day: "numeric",
	year: "numeric",
})

/** Letter date, e.g. "November 23, 2026", in Manila time. */
export function formatCtcLetterDate(date: Date): string {
	return LETTER_DATE.format(date)
}

/** Principal/s on the record. Witnesses and the ENP are not principals. */
export function ctcPrincipalNames(parties: readonly RegistryActParty[] | null | undefined): string {
	const names = (parties ?? [])
		.filter(party => {
			const role = party.role?.trim().toLowerCase() ?? ""
			return role !== "witness" && role !== "enp" && role !== "notary"
		})
		.map(party => party.name?.trim())
		.filter((name): name is string => Boolean(name))
	return [...new Set(names)].join(", ")
}

export function buildCtcRecordPrefill(args: {
	act: Pick<typeof registryActs.$inferSelect, "enpUserId" | "executedAt" | "title" | "parties">
	entryNumber: string
	enpName: string
	commissionNo: string | null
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
}): CtcRecordPrefill {
	const client = args.client
	const requestingPartyName = [client?.firstName, client?.middleName, client?.lastName]
		.map(part => part?.trim())
		.filter(Boolean)
		.join(" ")
	const address = [client?.homeStreet, client?.barangay, client?.cityProvince]
		.map(part => part?.trim())
		.filter(Boolean)
		.join(", ")
	return {
		enpUserId: args.act.enpUserId,
		enpName: args.enpName,
		dateOfNotarization: formatCtcLetterDate(args.act.executedAt),
		commissionNo: args.commissionNo?.trim() ?? "",
		documentType: args.act.title.trim(),
		principals: ctcPrincipalNames(args.act.parties),
		enfName: CTC_ENF_NAME,
		enbDocEntryNo: args.entryNumber,
		requestingPartyName,
		address,
		email: client?.email?.trim() ?? "",
		contactNumber: client?.phoneE164?.trim() ?? "",
	}
}

/** The record-derived letter fields always come from the record, whatever the client sent. */
export function applyCtcRecordPrefill(
	letter: CtcCompleteLetterInput,
	prefill: CtcRecordPrefill
): CtcCompleteLetterInput {
	return {
		...letter,
		enpName: prefill.enpName,
		dateOfNotarization: prefill.dateOfNotarization,
		commissionNo: prefill.commissionNo,
		documentType: prefill.documentType,
		principals: prefill.principals,
		enfName: prefill.enfName,
		enbDocEntryNo: prefill.enbDocEntryNo,
	}
}

export function normalizeCtcSupportingFiles(
	input: CtcSupportingFilesInput
): CtcSupportingFilesStored {
	return {
		validIdFileObjectId: input.validIdFileObjectId.trim(),
		actingOnBehalf: input.actingOnBehalf,
		// Proof of authority only means something when acting for someone else.
		authorityFileObjectId: input.actingOnBehalf
			? (input.authorityFileObjectId?.trim() ?? null)
			: null,
		principalCopyFileObjectId: input.principalCopyFileObjectId?.trim() || null,
	}
}

export function ctcSupportingFileIds(files: CtcSupportingFilesStored): string[] {
	return [
		...new Set(
			[
				files.validIdFileObjectId,
				files.authorityFileObjectId,
				files.principalCopyFileObjectId,
			].filter((id): id is string => Boolean(id))
		),
	]
}
