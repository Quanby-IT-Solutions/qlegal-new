import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { DocumentVerificationVerified } from "@repo/contracts"

import { QsignPublicVerification } from "./qsign-public-verification"

/**
 * T-015b AC-1 on the public verify page: a corrected copy (after an act switch or custom wording,
 * with the SC re-upload pending or failed) verifies as VERIFIED; the superseded copy, by code or by
 * upload, says "Superseded / replaced by QS-…" and links to the current copy. "SC record differs"
 * is admin-only and never shown here as a verification failure.
 */

const BASE: DocumentVerificationVerified = {
	status: "verified",
	verificationSessionId: "V-20261202-ABCDE",
	checkedAt: "2026-12-02T02:00:00.000Z",
	verificationCode: "QS-NEWAA-NEWAA",
	document: {
		title: "Special Power of Attorney",
		documentType: "Acknowledgment",
		notarizedAt: "2026-04-15T02:00:00.000Z",
		sealedAt: "2026-12-01T02:00:00.000Z",
	},
	parties: [{ name: "Pedro Alvarez", role: "principal" }],
	notary: { name: "Elena Cruz Santos", rollNumber: "ENP-88421" },
	enbEntryNumber: "14-2-04-2026",
	notarialRegistryId: null,
	scSyncStatus: "pending",
	entryVoided: false,
	fullDocumentView: { mode: "off", expiresAt: null, allowed: false, viewerIsParty: false },
	hasDocumentPassword: false,
}

const CORRECTED = {
	...BASE,
	revision: {
		number: 1,
		originalCode: "QS-OLDAA-OLDAA",
		supersededAt: null,
		supersededByCode: null,
		currentCode: null,
		issuedAt: "2026-12-01T02:00:00.000Z",
	},
} satisfies DocumentVerificationVerified

const SUPERSEDED = {
	...BASE,
	verificationCode: "QS-OLDAA-OLDAA",
	revision: {
		number: 0,
		originalCode: null,
		supersededAt: "2026-12-01T02:00:00.000Z",
		supersededByCode: "QS-NEWAA-NEWAA",
		currentCode: "QS-NEWAA-NEWAA",
		issuedAt: "2026-04-15T02:00:00.000Z",
	},
} satisfies DocumentVerificationVerified

const text = () => document.body.textContent ?? ""

describe("T-015b AC-1 verify page banners", () => {
	it("the corrected copy is VERIFIED with the Corrected copy banner, while the SC re-upload is pending", () => {
		render(<QsignPublicVerification result={CORRECTED} />)
		expect(screen.getByText("VERIFIED")).toBeInTheDocument()
		expect(screen.getByText("Corrected copy")).toBeInTheDocument()
		expect(screen.getByText(/This is revision 1 of QS-OLDAA-OLDAA/)).toBeInTheDocument()
		expect(screen.getByText("Supreme Court registry confirmation is pending.")).toBeInTheDocument()
		expect(text()).not.toMatch(/NOT FOUND|invalid|SC record differs|record differs/i)
		expect(text()).not.toMatch(/maxwell/i)
	})

	it("the corrected copy stays VERIFIED once synced (re-upload done or failed: no public failure state)", () => {
		render(
			<QsignPublicVerification
				result={{ ...CORRECTED, notarialRegistryId: "NRID-1", scSyncStatus: "synced" }}
				matchedByUpload
			/>
		)
		expect(screen.getByText("VERIFIED")).toBeInTheDocument()
		expect(screen.getByText("PDF upload (SHA-256 match)")).toBeInTheDocument()
		expect(
			screen.getByText("The entry has a Supreme Court Notarial Registry ID.")
		).toBeInTheDocument()
		expect(text()).not.toMatch(/reupload|re-upload|failed|record differs/i)
	})

	it("the superseded code is VERIFIED, says Superseded / replaced by the new code and links to it", () => {
		render(<QsignPublicVerification result={SUPERSEDED} />)
		expect(screen.getByText("VERIFIED")).toBeInTheDocument()
		expect(screen.getByText("Superseded / replaced by QS-NEWAA-NEWAA")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View the current copy" })).toHaveAttribute(
			"href",
			"/verify/document/QS-NEWAA-NEWAA"
		)
		expect(screen.queryByText("Corrected copy")).not.toBeInTheDocument()
	})

	it("an upload of the superseded PDF (hash match) shows the same superseded state", () => {
		render(<QsignPublicVerification result={SUPERSEDED} matchedByUpload />)
		expect(screen.getByText("VERIFIED")).toBeInTheDocument()
		expect(screen.getByText(/Your uploaded file matches this sealed document/)).toBeInTheDocument()
		expect(screen.getByText("Superseded / replaced by QS-NEWAA-NEWAA")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View the current copy" })).toBeInTheDocument()
	})
})
