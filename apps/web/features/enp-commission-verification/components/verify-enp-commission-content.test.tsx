import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { VerifyEnpCommissionContent } from "./verify-enp-commission-content"

const replace = vi.fn()
const lookupEnpCommissionStatus = vi.fn()
const router = { replace }

vi.mock("next/navigation", () => ({
	useRouter: () => router,
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock("../lib/lookup-enp-commission-status", () => ({
	lookupEnpCommissionStatus: (...args: unknown[]) => lookupEnpCommissionStatus(...args),
}))

describe("VerifyEnpCommissionContent", () => {
	it("shows a manual lookup form instead of a missing-details dead end", async () => {
		const user = userEvent.setup()
		lookupEnpCommissionStatus.mockResolvedValue({
			found: true,
			enpName: "Jane Doe",
			commissionNo: "12345",
			rollNo: "67890",
			commissionValidUntil: "2028-01-01",
			scCommissionStatus: "active",
			commissionRecordStatus: "active",
			headline: "Commission active",
			message: null,
		})

		render(<VerifyEnpCommissionContent />)

		expect(screen.getByText(/look up commission status/i)).toBeInTheDocument()
		expect(screen.queryByText(/missing details/i)).not.toBeInTheDocument()

		await user.type(screen.getByLabelText(/commission number/i), "12345")
		await user.type(screen.getByLabelText(/roll number/i), "67890")
		await user.click(screen.getByRole("button", { name: /verify commission status/i }))

		await waitFor(() => {
			expect(lookupEnpCommissionStatus).toHaveBeenCalledWith({
				commission: "12345",
				roll: "67890",
			})
		})
		await waitFor(() => {
			expect(screen.getByText("Jane Doe")).toBeInTheDocument()
		})
		expect(replace).toHaveBeenCalledWith("/verify/enp-commission?commission=12345&roll=67890")
	})
})
