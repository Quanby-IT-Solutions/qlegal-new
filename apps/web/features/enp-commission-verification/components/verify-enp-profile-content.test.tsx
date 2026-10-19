import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { VerifyEnpProfileContent } from "./verify-enp-profile-content"

const lookupEnpPublicProfile = vi.fn()

vi.mock("../lib/lookup-enp-public-profile", () => ({
	lookupEnpPublicProfile: (...args: unknown[]) => lookupEnpPublicProfile(...args),
}))

describe("VerifyEnpProfileContent", () => {
	it("shows the ENP photo and commission number from the verification link", async () => {
		lookupEnpPublicProfile.mockResolvedValue({
			found: true,
			enpName: "Christian Montesor",
			avatarUrl: "/api/v1/profile-photos/photo-1",
			rollNo: "1",
			rollDate: "5 June 2018",
			commissionNo: "0771-25",
			commissionValidUntil: "31 December 2027",
			scCommissionStatus: "active",
			commissionRecordStatus: "active",
			ptrNo: null,
			ptrDate: null,
			ptrLocation: null,
			ibpNo: null,
			ibpDate: null,
			ibpChapter: null,
			mcleNo: null,
			mclePeriod: null,
			mcleDate: null,
			ulasCompliance: null,
			officeAddress: null,
			headline: "Commission active",
			message: "This ENP's electronic notarial commission is active through 31 December 2027.",
		})

		render(<VerifyEnpProfileContent userId="usr_enp_001" />)

		await waitFor(() => {
			expect(screen.getByText("Christian Montesor")).toBeInTheDocument()
		})
		expect(lookupEnpPublicProfile).toHaveBeenCalledWith("usr_enp_001")
		expect(screen.getByText("0771-25")).toBeInTheDocument()
		expect(
			screen.getByRole("img", { name: "Christian Montesor profile photo" }).getAttribute("src")
		).toContain("/api/v1/profile-photos/photo-1")
		expect(
			screen.getByRole("link", { name: "Quanby Legal by Quanby Solutions, Inc." })
		).toHaveAttribute("href", "https://quanbylegal.com")
	})
})
