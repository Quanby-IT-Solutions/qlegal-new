import {
	CERTIFICATE_DETAIL_LABELS,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	certificateLayout,
	type CertificateLayout,
} from "./certificate-layout.js"
import { enpCommissionVerifyUrl } from "./document-page-frame.js"
import {
	formatCalendarDate,
	formatEdstPaidAt,
	formatManilaSignedStamp,
	formatManilaSwornDate,
} from "./format-dates.js"
import { type JuratSnapshot } from "./render-jurat.js"
import {
	EDST_STATUS_LABELS,
	NOTARIZATION_MODE_LABELS,
	type NotarizationMode,
	type RenderedNotary,
} from "./render-model.js"
import { type ResolvedCertificateValues } from "./resolve-certificate.js"

/**
 * The NOTARY DETAILS values, in {@link CERTIFICATE_DETAIL_LABELS} order.
 *
 * The labels are static chrome composed into the page at registration; only
 * these values are pending. Order is the contract between the two, which is
 * why both read the same array — a mismatch would print the PTR number
 * against the IBP label on a sealed certificate.
 *
 * Same strings the legacy appended renderer prints, so a composed and an
 * appended certificate for the same act read identically.
 */
export function certificateDetailValues(snapshot: JuratSnapshot): string[] {
	return notaryDetailValues(snapshot.notary, snapshot.mode)
}

/**
 * The same nine values, from a notary and a mode rather than a whole snapshot.
 *
 * Split out for v3's PREFILL, which runs at registration from the initiator's
 * `notary_profiles` row — there is no notarization, no ENB entry and no signer
 * list yet, so there is no snapshot to pass. Sharing the function rather than
 * re-spelling the formats is the point: the composed page and the sealed page
 * are the same nine strings, and the act's white-out redraws them from the
 * frozen snapshot through this same code. A second copy would mean "6034312 |
 * 22 October 2026 | Legazpi City" at registration and some other spelling of
 * the same facts at the act, on the same document.
 */
export function notaryDetailValues(notary: RenderedNotary, mode: NotarizationMode): string[] {
	return [
		notary.commissionNumber,
		`Valid until ${formatCalendarDate(notary.commissionValidUntil)}`,
		`${notary.ptrNumber} | ${formatCalendarDate(notary.ptrDate)} | ${notary.ptrPlace}`,
		`${notary.ibpNumber} | ${formatCalendarDate(notary.ibpDate, "short")} | ${notary.ibpChapter}`,
		notary.enpEmail,
		notary.businessAddress,
		`${notary.mcleComplianceNumber} | ${formatCalendarDate(notary.mcleComplianceDate)}`,
		notary.ulasCompliance?.trim() ? notary.ulasCompliance : "N/A",
		NOTARIZATION_MODE_LABELS[mode],
	]
}

/** What a signer-table cell prints when the act has no signer for it (RON-235). */
export const CERTIFICATE_NOT_APPLICABLE = "N/A"

/**
 * The one signer-table row of a certificate no principal signs (RON-235: a Certified True Copy,
 * certified by the ENP alone). NAME OF SIGNERS, VALID ID AND NUMBER and DATE AND PLACE OF
 * ISSUANCE each print "N/A"; one row keeps the singular wording and the table's geometry.
 */
export const CERTIFICATE_NOT_APPLICABLE_AFFIANT = Object.freeze({
	fullName: CERTIFICATE_NOT_APPLICABLE,
	competentEvidence: Object.freeze({
		idType: CERTIFICATE_NOT_APPLICABLE,
		idNumber: "",
		issuedOn: "",
		issuedPlace: CERTIFICATE_NOT_APPLICABLE,
	}),
})

/**
 * The "valid ID and number" cell for one signer.
 *
 * v11 prints the owner reference's label, `ID Number:` with the colon
 * (QUA-564). The ID type stays in front of it, since the clause swears the
 * affiant showed that ID. Every earlier layout keeps its own spelling,
 * `<type> No. <number>`, because those pages are frozen.
 */
export function signerIdentityText(
	idType: string,
	idNumber: string,
	layoutVersion: number
): string {
	const type = idType.trim()
	const number = idNumber.trim()
	// RON-235: a row with no signer (a Certified True Copy) prints a bare "N/A", not "N/A ID Number:".
	if (!number && type.toUpperCase() === CERTIFICATE_NOT_APPLICABLE)
		return CERTIFICATE_NOT_APPLICABLE
	if (layoutVersion === CERTIFICATE_REFERENCE_LAYOUT_VERSION) {
		return `${type ? `${type} ` : ""}ID Number:${number ? ` ${number}` : ""}`
	}
	return number ? `${type} No. ${number}` : type
}

/** `1 - 1 - 11 - 2026`. The same spelling the legacy renderer prints. */
export function formatCertificateEnb(enb: JuratSnapshot["enb"]): string {
	return `${enb.docNo} - ${enb.pageNo} - ${enb.month} - ${enb.seriesYear}`
}

/**
 * A live Notarial Registry ID, or `""` when there is none.
 *
 * The Supreme Court sync stores `NRID-…|NRN-…`. Only the id before the bar
 * is kept, and only when it is a real `NRID-…`. A stub id, a blank, and any
 * placeholder (`—`, `N/A`, `pending`, `Pending SC sync`) return `""`.
 *
 * The sealed PDF does not print this value. The public verify page and the
 * registry UI still show it.
 */
export function certificateNotarialRegistryId(value: string | null | undefined): string {
	const id = value?.split("|", 1)[0]?.trim() ?? ""
	const upper = id.toUpperCase()
	if (!upper.startsWith("NRID-") || upper.startsWith("NRID-STUB-")) return ""
	return id
}

/**
 * The eDST detail block's five lines, in printed order.
 *
 * ```
 * PHP 30.00            the amount paid (or "PHP 30.00 / PHP 45.00" for N stamps)
 * 2502342342342342     the reference number
 * 05.Nov.2026 08.33    when it was paid
 * DS114                the BIR ATC (or "DS2114 / DS0100" for N stamps)
 * Affidavit            the instrument type it was paid for
 * ```
 *
 * ## Why one function, and why order is the contract
 *
 * The same argument as {@link notaryDetailValues} beside it. Registration draws
 * this block from the declaration and the act redraws it from the record, and
 * they have to produce the SAME five strings in the SAME order — otherwise the
 * box visibly reflows when the document is notarized, or a reader of the sealed
 * page finds the amount on the form-code line. One function makes that a
 * property of the code rather than two files agreeing.
 *
 * ## Why joined amounts / ATCs when count ≥ 2
 *
 * The certificate's eDST box is a fixed five-line slot (v11 draws at most five).
 * Each stamp still contributes its own amount and ATC; they share the
 * transaction, payment time, and document type. Joining on the amount and ATC
 * lines keeps every stamp visible without growing frozen geometry.
 *
 * ## Why an empty array rather than five empty strings
 *
 * NOT_PAID and EXEMPT assert no payment. There is nothing to print, and the
 * detail area stays the blank paper under the rule that a printed form leaves —
 * not five blank lines pretending a payment is pending. An array the caller can
 * check the length of says that; a padded one does not.
 *
 * A missing line inside a PAID block IS drawn as nothing: the contract requires
 * the amount, the reference and the date for PAID, so an absence here can only
 * be a row sealed before NI9, and a certificate missing a line is better than
 * one printing a placeholder where a peso figure should be.
 */
export function edstDetailLines(input: {
	status: JuratSnapshot["edstStatus"]
	amount?: string | null
	reference?: string | null
	paidAt?: Date | null
	dsCode?: string | null
	docType?: string | null
	/** Preferred when the instrument has more than one stamp. */
	stamps?: ReadonlyArray<{ amount?: string | null; dsCode?: string | null }> | null
}): string[] {
	if (input.status !== "PAID") return []
	const clean = (value: string | null | undefined) => value?.trim() ?? ""
	const stampRows = (input.stamps ?? [])
		.map(stamp => ({ amount: clean(stamp.amount), dsCode: clean(stamp.dsCode) }))
		.filter(stamp => stamp.amount || stamp.dsCode)

	const amountLine =
		stampRows.length > 1
			? stampRows
					.map(stamp => stamp.amount)
					.filter(Boolean)
					.join(" / ")
			: stampRows[0]?.amount || clean(input.amount)
	const dsCodeLine =
		stampRows.length > 1
			? stampRows
					.map(stamp => stamp.dsCode)
					.filter(Boolean)
					.join(" / ")
			: stampRows[0]?.dsCode || clean(input.dsCode)

	return [
		amountLine,
		clean(input.reference),
		input.paidAt ? formatEdstPaidAt(input.paidAt) : "",
		dsCodeLine,
		clean(input.docType),
	]
}

/**
 * Everything the overlay paints, from the snapshot frozen onto the act.
 *
 * ## Why this is its own function
 *
 * `resolveCertificatePage` owns WHERE each value goes — the white-outs, the
 * rects, the drawing order. This owns WHAT each value says. Keeping them
 * apart is what lets the geometry spec assert "the painted rectangles are
 * exactly the layout's rects" without constructing a plausible notary, and
 * lets this be read against the legacy renderer's output side by side.
 *
 * ## Why rows past the capacity are dropped
 *
 * The certificate reserves {@link CertificateLayout.signerCapacity} rows and
 * `createPlaceholderRecipient` refuses a signer past that cap, so a snapshot
 * longer than the table should not exist. If one somehow does, the extra
 * affiants are left OFF rather than overprinted onto the notary block beneath
 * — a certificate missing a name is wrong and visibly so, whereas one with a
 * name printed over the commission details is wrong and illegible.
 */
export function resolvedCertificateValues(
	snapshot: JuratSnapshot,
	options: {
		/** Deep link carrying the verification code, or null when there is none. */
		verifyUrl: string | null
		layout?: CertificateLayout
	}
): ResolvedCertificateValues {
	const layout = options.layout ?? certificateLayout()
	const notary = snapshot.notary

	return {
		enbEntry: formatCertificateEnb(snapshot.enb),
		...(certificateNotarialRegistryId(snapshot.notarialRegistryId)
			? { notarialRegistryId: certificateNotarialRegistryId(snapshot.notarialRegistryId) }
			: {}),
		edstLabel: EDST_STATUS_LABELS[snapshot.edstStatus],
		edstReference: snapshot.edstReference?.trim() ? snapshot.edstReference.trim() : null,
		edstDetails: edstDetailLines({
			status: snapshot.edstStatus,
			amount: snapshot.edstAmount,
			reference: snapshot.edstReference,
			paidAt: snapshot.edstPaidAt,
			dsCode: snapshot.edstDsCode,
			docType: snapshot.edstDocType,
			stamps: snapshot.edstStamps,
		}),
		notaryName: notary.name,
		notaryRollLines: [
			`Roll of Attorneys No. ${notary.rollNumber}`,
			"Electronic Notary Public",
			"Republic of the Philippines",
		],
		notaryDetails: CERTIFICATE_DETAIL_LABELS.map((label, index) => ({
			label,
			value: certificateDetailValues(snapshot)[index] ?? "",
		})),
		swornDate: formatManilaSwornDate(snapshot.notarizedAt),
		// QLegal host patch (T-015b).
		...(snapshot.clauseOverride ? { clauseOverride: snapshot.clauseOverride } : {}),
		signedStamp: `Digitally signed on ${formatManilaSignedStamp(snapshot.notarizedAt)}`,
		ipLocation: `IP Geolocation: ${
			snapshot.ipLocation?.trim() ? snapshot.ipLocation : "Not available"
		}`,
		verifyUrl: options.verifyUrl,
		commissionVerifyUrl: enpCommissionVerifyUrl(
			options.verifyUrl ?? "",
			notary.commissionNumber,
			notary.rollNumber
		),
		signerRows: Array.from({ length: layout.signerCapacity }, (_unused, index) => {
			const signer = snapshot.signers[index]
			if (!signer) return null
			const idType = signer.idType.trim()
			const idNumber = signer.idNumber.trim()
			const issuedOn = signer.idIssuedOn.trim()
			const issuedPlace = signer.idIssuedPlace.trim()
			return {
				name: signer.name,
				identity: signerIdentityText(idType, idNumber, layout.version),
				issuance: [issuedOn ? formatCalendarDate(issuedOn) : "", issuedPlace]
					.filter(Boolean)
					.join(" | "),
			}
		}),
	}
}
