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

/**
 * A principal may hold one open request per record. Denied, cancelled and released requests are
 * closed, and RON-237: once closed, the principal may request again, without limit.
 */
export const CTC_OPEN_STAGES = [
	"received",
	"under_review",
	"approved_awaiting_payment",
	"paid_ready",
] as const satisfies readonly CtcStage[]

/** Review statuses that close a request for good, whatever its stage says (RON-149). */
const CTC_CLOSED_STATUSES = ["cancelled", "declined", "rejected"] as const

/** True when this CTC review still blocks a new request on the same record. */
export function ctcReviewRowIsOpen(row: { stage: string | null; status: string }): boolean {
	return (
		(CTC_OPEN_STAGES as readonly string[]).includes(row.stage ?? "") &&
		!(CTC_CLOSED_STATUSES as readonly string[]).includes(row.status)
	)
}

/** RON-237: the refusal names the open request so the principal can find it. */
export function ctcOpenRequestConflictMessage(referenceNo: string | null | undefined): string {
	const ref = referenceNo?.trim()
	return `You already have an open Certified True Copy request${ref ? ` (${ref})` : ""} for this record. You can request another once it is released, denied or cancelled.`
}

export type CtcReviewPickRow = {
	id: string
	stage: CtcStage | null
	status: string
	referenceNo: string | null
	createdAt: Date
}

/**
 * RON-237: of a record's CTC reviews, the one the Notarized page shows (the open one if any, else
 * the latest) and the latest released one (for "Download certified copy"). A closed review whose
 * stage was never repaired is shown as cancelled, so it never reads as open.
 */
export function pickCtcReviewForRecord<T extends CtcReviewPickRow>(
	rows: readonly T[]
): {
	shown: (T & { stage: CtcStage; referenceNo: string }) | null
	latestRelease: { reviewRequestId: string; referenceNo: string } | null
} {
	const usable = rows
		.filter((row): row is T & { stage: CtcStage; referenceNo: string } =>
			Boolean(row.stage && row.referenceNo)
		)
		.map(row =>
			(CTC_OPEN_STAGES as readonly string[]).includes(row.stage) && !ctcReviewRowIsOpen(row)
				? { ...row, stage: "cancelled" as const }
				: row
		)
		.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
	const shown = usable.find(ctcReviewRowIsOpen) ?? usable[0] ?? null
	const released = usable.find(row => row.stage === "certified_released")
	return {
		shown,
		latestRelease: released
			? { reviewRequestId: released.id, referenceNo: released.referenceNo }
			: null,
	}
}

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
