import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { DocumentVerificationVerified, VerifierCodeVerifyResult } from "@repo/contracts"

import { QsignVerifierDocumentView } from "./qsign-verifier-document-view"
import { VerificationPrintSheet } from "./verification-print-sheet"

vi.mock("./qsign-document-tab", () => ({
	QsignDocumentTab: () => <div>Sealed preview</div>,
}))

const VERIFIED = {
	status: "verified",
	verificationSessionId: "V-20261218-3FD24",
	checkedAt: "2026-12-18T15:13:12.000Z",
	verificationCode: "QS-HW8KA-238DS",
	document: {
		title: "Affidavit of Loss (Presigned).pdf",
		documentType: "Acknowledgment",
		notarizedAt: "2026-12-18T02:00:00.000Z",
		sealedAt: "2026-12-18T03:50:25.000Z",
	},
	parties: [{ name: "Luke Client", role: "principal" }],
	notary: { name: "luke ENP", rollNumber: "332421" },
	enbEntryNumber: "93-038-12-2026",
	notarialRegistryId: null,
	scSyncStatus: "pending",
	entryVoided: false,
	fullDocumentView: { mode: "off", expiresAt: null, allowed: false, viewerIsParty: false },
	hasDocumentPassword: false,
} satisfies DocumentVerificationVerified

describe("VerificationPrintSheet", () => {
	it("keeps ordinary labels whole and wraps the verify URL only after punctuation", () => {
		const { container } = render(<VerificationPrintSheet result={VERIFIED} />)
		const pending = screen.getByText(
			"Pending SC sync — not yet confirmed in the SC Central Notarial Database."
		)
		const cell = pending.closest("td")
		expect(cell?.className).not.toMatch(/break-all/)
		expect(pending.className).not.toMatch(/break-all|overflow-wrap:anywhere/)

		const url = screen.getByText(/Verify at:/)
		expect(url.className).not.toMatch(/break-all/)
		const pieces = [...url.querySelectorAll("span")].map(
			node => node.childNodes[0]?.textContent ?? ""
		)
		expect(pieces.length).toBeGreaterThan(1)
		expect(url.querySelectorAll("wbr")).toHaveLength(pieces.length - 1)
		for (const piece of pieces.slice(0, -1)) {
			expect(piece.slice(-1)).toMatch(/[./?&=_-]/)
		}
		expect(pending.textContent).toContain("SC Central")
		expect(container.querySelector(".sc-print-sheet")).not.toBeNull()
	})
})

describe("QsignVerifierDocumentView print chrome", () => {
	it("hides the close control when printing", () => {
		const verified = {
			token: "token",
			expiresAt: "2026-12-18T16:42:07.000Z",
			verificationCode: "QS-HW8KA-238DS",
			verificationSessionId: "V-20261218-9SK3Z",
			verifierEmail: "qa413test@yopmail.com",
			verifierName: "QA Tester",
		} satisfies VerifierCodeVerifyResult

		render(
			<QsignVerifierDocumentView
				verified={verified}
				title="Affidavit of Loss (Presigned).pdf"
				channel="verify_page"
				onClose={() => undefined}
			/>
		)

		const close = screen.getByRole("button", { name: "Close viewer" })
		expect(close.parentElement?.className).toMatch(/print:hidden/)
		expect(close.parentElement?.className).toMatch(/sc-print-chrome/)
		expect(close.closest(".sc-verifier-document")?.className).toMatch(/print:hidden/)
	})
})
