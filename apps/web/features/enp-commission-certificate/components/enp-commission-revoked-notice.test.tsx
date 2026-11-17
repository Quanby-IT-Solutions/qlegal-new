import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import {
	EnpCommissionRevokedNotice,
	isEnpNotarizationRowFrozen,
	NotarizationUnavailableLine,
} from "./enp-commission-revoked-notice"

const REVOKED_AT = "2026-11-17T01:41:00.000Z"

function profileWith(certificate: Record<string, unknown> | null): UserProfile {
	return { enpCommissionCertificate: certificate } as unknown as UserProfile
}

const revoked = profileWith({
	status: "revoked",
	fileObjectId: "file_1",
	submittedAt: "2026-11-01T01:00:00.000Z",
	revocation: { revokedAt: REVOKED_AT, reason: "<b>Mismatch</b>\nwith SC record" },
})

describe("EnpCommissionRevokedNotice", () => {
	it("renders nothing without an active revocation", () => {
		const { container } = render(
			<EnpCommissionRevokedNotice
				profile={profileWith({ status: "approved", revocation: null })}
				placement="dashboard"
			/>
		)
		expect(container).toBeEmptyDOMElement()
	})

	it("shows the title, PHT time, escaped reason and the replacement CTA", () => {
		render(<EnpCommissionRevokedNotice profile={revoked} placement="dashboard" />)
		const region = screen.getByRole("region", { name: "Commission certificate approval revoked" })
		expect(within(region).getByText("Effective 17 Nov 2026, 9:41 AM (PHT)")).toBeInTheDocument()
		// Rendered as text, never as markup.
		expect(within(region).getByText(/<b>Mismatch<\/b>/)).toBeInTheDocument()
		expect(region.querySelector("b")).toBeNull()
		expect(
			within(region).getByRole("button", { name: /Submit replacement certificate/ })
		).toHaveAttribute("href", "/profile?focus=commission-certificate")
		expect(
			within(region).getByRole("link", { name: /^contact support\s*\(opens in a new tab\)$/ })
		).toHaveAttribute("href", "https://support.notario.ph/")
		// A link styled as a button (Base UI `nativeButton={false}`).
		// Never names who revoked it, and there is no dismiss control.
		expect(within(region).queryByRole("button", { name: /dismiss|close/i })).toBeNull()
	})

	it("shows pending-review copy instead of the upload CTA while a replacement waits", () => {
		render(
			<EnpCommissionRevokedNotice
				profile={profileWith({
					status: "pending",
					submittedAt: "2026-11-18T00:00:00.000Z",
					revocation: { revokedAt: REVOKED_AT, reason: "Mismatch" },
				})}
				placement="dashboard"
			/>
		)
		expect(screen.getByText("Pending superadmin review")).toBeInTheDocument()
		expect(
			screen.getByText(/Replacement submitted 18 Nov 2026, 8:00 AM \(PHT\)/)
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Submit replacement certificate/ })).toBeNull()
		expect(screen.getByRole("button", { name: "View certificate status" })).toBeInTheDocument()
	})

	it("has no status link on the profile, where the card is right below", () => {
		render(
			<EnpCommissionRevokedNotice
				profile={profileWith({
					status: "pending",
					submittedAt: "2026-11-18T00:00:00.000Z",
					revocation: { revokedAt: REVOKED_AT, reason: "Mismatch" },
				})}
				placement="profile"
			/>
		)
		expect(screen.queryByRole("button", { name: "View certificate status" })).toBeNull()
	})
})

describe("isEnpNotarizationRowFrozen", () => {
	const row = { appointmentPurpose: "notarization", kind: "standard", status: "confirmed" }

	it("flags open notarization bookings of a revoked ENP", () => {
		for (const status of ["pending", "quote_sent", "confirmed"]) {
			expect(isEnpNotarizationRowFrozen(revoked, { ...row, status })).toBe(true)
		}
	})

	it("leaves consultations, hearings and closed rows alone", () => {
		expect(
			isEnpNotarizationRowFrozen(revoked, { ...row, appointmentPurpose: "consultation" })
		).toBe(false)
		expect(isEnpNotarizationRowFrozen(revoked, { ...row, kind: "commission_hearing" })).toBe(false)
		expect(isEnpNotarizationRowFrozen(revoked, { ...row, status: "ended" })).toBe(false)
	})

	it("leaves an approved ENP alone", () => {
		expect(
			isEnpNotarizationRowFrozen(profileWith({ status: "approved", revocation: null }), row)
		).toBe(false)
	})

	it("renders the plan's copy", () => {
		render(<NotarizationUnavailableLine />)
		expect(screen.getByText(/Notarization unavailable;/)).toHaveTextContent(
			"Notarization unavailable; contact support (opens in a new tab)."
		)
		expect(
			screen.getByRole("link", { name: /^contact support\s*\(opens in a new tab\)$/ })
		).toHaveAttribute("target", "_blank")
	})
})
