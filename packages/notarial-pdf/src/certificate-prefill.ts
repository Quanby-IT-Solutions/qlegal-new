import { notaryDetailValues } from "./certificate-values.js"
import { type RenderedNotaryProfile } from "./render-model.js"

/**
 * The notary, as PRINTED into a v3 certificate at registration.
 *
 * ## What this is for
 *
 * v1 and v2 compose an unfinished certificate: the notary's name, roll number
 * and nine commission values are pending boxes, because the notarial snapshot
 * is frozen at the ACT and an unclaimed jurat has no notary at all yet.
 *
 * v3 prints them. The reasoning that made them pending is still true and is
 * answered differently rather than ignored:
 *
 *  - **the snapshot is frozen at the act.** So the act does not trust what is
 *    on the page: `resolveCertificatePage` whites out and redraws the identity
 *    block, the seal and all nine commission slots from the frozen snapshot,
 *    every time, even when the result is visually identical. A profile edited
 *    between upload and the act therefore cannot leave a sealed certificate
 *    whose printed details contradict `notary_snapshot` — the printed details
 *    ARE the snapshot by the time anything is sealed;
 *  - **an unclaimed jurat has no notary.** So it composes with these areas
 *    blank. {@link CertificateNotaryPrefill} is nullable all the way down for
 *    exactly that case, and the act fills the blanks from the snapshot through
 *    the same redraw.
 *
 * What is gained is the thing the pending design could not give: the signers
 * see, from the moment they are invited, the document they will actually get
 * back — a real notary's name, roll number, commission and seal — instead of a
 * page of blue boxes promising them.
 *
 * ## Deliberately NOT a snapshot
 *
 * No `signatureDataUrl` and no `sealImagePath`: the ink belongs to the act and
 * the seal arrives here as bytes, already read from storage, because this
 * module is pure. Nothing here reads a database or a bucket.
 */
export type CertificateNotaryPrefill = {
	/** Display name, as it goes on the page. Upper-cased by the renderer. */
	name: string
	rollNumber: string
	/** The commission number as profiled, for the seal card's commission QR. */
	commissionNumber?: string
	/**
	 * The nine commission values, in `CERTIFICATE_DETAIL_LABELS` order.
	 *
	 * Already formatted, by {@link notaryDetailValues} — the same function the
	 * act's overlay and the legacy appended renderer use. Order is the contract
	 * with the printed labels; a mismatch prints the PTR number against the IBP
	 * label on a page a signer is about to swear to.
	 */
	details: string[]
}

/**
 * Build the printed notary block from a profile row.
 *
 * `mode` comes from the profile's own default, which is what the notarize
 * dialog prefills too. The act can still override it, and when it does the
 * overlay's redraw corrects the printed line — so the composed page states the
 * expected mode rather than guessing or leaving it blank, and the sealed page
 * states the actual one.
 */
export function certificateNotaryPrefill(input: {
	name: string
	profile: RenderedNotaryProfile
}): CertificateNotaryPrefill {
	const { profile } = input
	return {
		name: input.name,
		rollNumber: profile.rollNumber,
		commissionNumber: profile.commissionNumber,
		details: notaryDetailValues(
			{ ...profile, name: input.name, signatureDataUrl: null },
			profile.defaultMode
		),
	}
}
