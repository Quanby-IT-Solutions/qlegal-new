"use client"

import { ConsultationDirectoryContent } from "@/features/consultation/components/consultation-directory-content"

/** Consultation directory with each lawyer's open schedule. */
export function FindLawyerDirectory() {
	return <ConsultationDirectoryContent embedded isLoggedIn purpose="consultation" />
}

/**
 * Notarization booking: pick an ENP and a time. The ENP list is the same schedule directory
 * as Find a Notary on the public site.
 *
 * The shared-pool card that used to sit above this list is gone. Its button passed no locked
 * ENP, which is exactly what the "Upload Document" button in the page header already does —
 * the same dialog, the same shared pool, a different label. Offering one flow twice on one
 * screen reads as two choices and makes the reader stop to work out the difference.
 *
 * `id="find-enp"` is the anchor for the `#find-enp` deep link from the deed editor.
 */
export function FindNotaryDirectory() {
	return (
		<div id="find-enp">
			<FindEnpDirectory />
		</div>
	)
}

/** ENP schedule directory used after Schedule Now and on the Find a Notary tab. */
export function FindEnpDirectory() {
	return <ConsultationDirectoryContent embedded isLoggedIn purpose="notarization" />
}
