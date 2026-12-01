import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

import { EnpCommissionCertificateCard } from "./enp-commission-certificate-card"

vi.mock("@/features/enp-commission-certificate/api/enp-commission-certificate.hooks", () => ({
	useUploadEnpCommissionCertificateMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
	useCancelPendingEnpCommissionCertificateMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))
vi.mock(
	"@/features/enp-commission-certificate/components/enp-commission-certificate-file-actions",
	() => ({ EnpCommissionCertificateFileActions: () => <div>file actions</div> })
)

const REVOKED_AT = "2026-11-17T01:41:00.000Z"

function profile(certificate: Record<string, unknown>, badge = "lawyer"): UserProfile {
	return {
		accountRoleBadge: badge,
		enpCommissionCertificate: { fileObjectId: "file_1", ...certificate },
	} as unknown as UserProfile
}

describe("EnpCommissionCertificateCard with a revocation (T-007)", () => {
	it("shows Revoked, the revoked copy, the notice above, and a replacement upload", () => {
		render(
			<EnpCommissionCertificateCard
				profile={profile({
					status: "revoked",
					revocation: { revokedAt: REVOKED_AT, reason: "Mismatch" },
				})}
			/>
		)
		expect(screen.getByText("Revoked")).toBeInTheDocument()
		expect(
			screen.getByText(
				`Your platform approval was revoked on 17 Nov 2026. Upload a replacement certificate for review by the ${brand.shortName} team.`
			)
		).toBeInTheDocument()
		expect(screen.getByLabelText("Replacement commission status certificate")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit for review" })).toBeInTheDocument()
		expect(
			screen.getByRole("region", { name: "Commission certificate approval revoked" })
		).toBeInTheDocument()
		// The focus target wraps both the notice and the card.
		expect(document.getElementById("profile-commission-certificate")).toContainElement(
			screen.getByRole("region", { name: "Commission certificate approval revoked" })
		)
	})

	it("explains a pending replacement and blocks another upload", () => {
		render(
			<EnpCommissionCertificateCard
				profile={profile({
					status: "pending",
					submittedAt: "2026-11-18T00:00:00.000Z",
					revocation: { revokedAt: REVOKED_AT, reason: "Mismatch" },
				})}
			/>
		)
		expect(
			screen.getByText(
				`Your earlier approval was revoked. Your replacement is waiting for review by the ${brand.shortName} team.`
			)
		).toBeInTheDocument()
		expect(screen.getByText(/on 18 Nov 2026, 8:00 AM \(PHT\)/)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Submit for review" })).toBeNull()
		expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument()
	})

	it("shows Cancel when a certificate is pending review without revocation", () => {
		render(
			<EnpCommissionCertificateCard
				profile={profile({
					status: "pending",
					submittedAt: "2026-12-01T02:59:00.000Z",
					revocation: null,
				})}
			/>
		)
		expect(screen.getByText("Pending review")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Submit for review" })).toBeNull()
	})

	it("uses the contrast-safe red for the rejection line (C-3)", () => {
		render(
			<EnpCommissionCertificateCard
				profile={profile({ status: "rejected", rejectionReason: "Blurry", revocation: null })}
			/>
		)
		const line = screen.getByText(/Not approved: Blurry/)
		expect(line).toHaveClass("text-red-700", "dark:text-red-300")
		expect(line).not.toHaveClass("text-destructive")
	})
})

describe("EnpCommissionCertificateCard after a superadmin upload (T-007)", () => {
	it("says the certificate was uploaded and approved for them, in PHT", () => {
		render(
			<EnpCommissionCertificateCard
				profile={profile(
					{ status: "approved", uploadedForYouAt: "2026-11-17T04:10:00.000Z" },
					"enp"
				)}
			/>
		)
		expect(screen.getByTestId("certificate-uploaded-for-you")).toHaveTextContent(
			`The ${brand.shortName} team uploaded and approved this certificate for you on 17 Nov 2026, 12:10 PM (PHT).`
		)
	})
})
