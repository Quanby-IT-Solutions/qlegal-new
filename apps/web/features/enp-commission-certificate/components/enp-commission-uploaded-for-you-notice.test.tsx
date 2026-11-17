import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

import { EnpCommissionUploadedForYouNotice } from "./enp-commission-uploaded-for-you-notice"

function profile(
	overrides: Record<string, unknown> = {},
	certificate: Record<string, unknown> = {}
) {
	return {
		rollNumber: null,
		commissionNumber: null,
		commissionExpiry: null,
		...overrides,
		enpCommissionCertificate: {
			status: "approved",
			fileObjectId: "file_1",
			uploadedForYouAt: "2026-11-17T04:10:00.000Z",
			...certificate,
		},
	} as unknown as UserProfile
}

describe("EnpCommissionUploadedForYouNotice (T-007 upload on behalf)", () => {
	it("tells the user it was uploaded for them and what still pauses notarization", () => {
		render(<EnpCommissionUploadedForYouNotice profile={profile({ rollNumber: "65432" })} />)
		const region = screen.getByRole("region", {
			name: "Your commission certificate was uploaded for you",
		})
		expect(region).toHaveTextContent("Approved 17 Nov 2026, 12:10 PM (PHT)")
		expect(region).toHaveTextContent(
			`The ${brand.shortName} team uploaded and approved your commission status certificate, so you don't need to upload it yourself.`
		)
		expect(region).toHaveTextContent(
			"Notarization stays paused until you add: NPN number, Validity date. Consultations are available as usual."
		)
		expect(screen.getByRole("button", { name: "Complete your credentials" })).toHaveAttribute(
			"href",
			"/profile?focus=commission-certificate"
		)
	})

	it("stays away once Roll, NPN and validity are in", () => {
		const { container } = render(
			<EnpCommissionUploadedForYouNotice
				profile={profile({
					rollNumber: "65432",
					commissionNumber: "NPN-2025-012345",
					commissionExpiry: "2030-01-01",
				})}
			/>
		)
		expect(container).toBeEmptyDOMElement()
	})

	it("does not show for a certificate the user uploaded, or one no longer approved", () => {
		const { container, rerender } = render(
			<EnpCommissionUploadedForYouNotice profile={profile({}, { uploadedForYouAt: null })} />
		)
		expect(container).toBeEmptyDOMElement()
		rerender(<EnpCommissionUploadedForYouNotice profile={profile({}, { status: "revoked" })} />)
		expect(container).toBeEmptyDOMElement()
	})
})
