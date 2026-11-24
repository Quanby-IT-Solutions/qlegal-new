import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { VpnDetectedDialog } from "./vpn-detected-dialog"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

const mutate = vi.fn()
let isPending = false

vi.mock("@/features/sessions/api/location-verification.hooks", () => ({
	useDisputeVpnBlock: () => ({ mutate, isPending }),
}))

const APPOINTMENT_ID = "11111111-1111-1111-1111-111111111111"

describe("VpnDetectedDialog report action", () => {
	beforeEach(() => {
		mutate.mockReset()
		isPending = false
	})

	// Before this, the dialog's only copy was "please contact support" with nothing
	// to click — a user wrongly blocked on mobile data had no way out.
	it("offers the report action when an appointment is known", () => {
		render(<VpnDetectedDialog open appointmentId={APPOINTMENT_ID} />)

		expect(screen.getByRole("button", { name: /report this/i })).toBeInTheDocument()
	})

	it("falls back to static copy when no appointment is known", () => {
		render(<VpnDetectedDialog open />)

		expect(screen.queryByRole("button", { name: /report this/i })).not.toBeInTheDocument()
		expect(screen.getByText(/please contact support/i)).toBeInTheDocument()
	})

	it("submits the dispute for the appointment", async () => {
		render(<VpnDetectedDialog open appointmentId={APPOINTMENT_ID} />)

		await userEvent.click(screen.getByRole("button", { name: /report this/i }))

		expect(mutate).toHaveBeenCalledWith(
			{ appointmentId: APPOINTMENT_ID },
			expect.objectContaining({ onSuccess: expect.any(Function) })
		)
	})

	it("replaces the action with the server's acknowledgement", async () => {
		mutate.mockImplementation((_input, opts) => {
			opts.onSuccess({
				recorded: true,
				ticketId: 42,
				requestId: "req-1",
				message: "Thanks — logged.",
			})
		})
		render(<VpnDetectedDialog open appointmentId={APPOINTMENT_ID} />)

		await userEvent.click(screen.getByRole("button", { name: /report this/i }))

		expect(screen.getByText("Thanks — logged.")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /report this/i })).not.toBeInTheDocument()
	})

	it("tells the user to contact support when the dispute call fails", async () => {
		mutate.mockImplementation((_input, opts) => opts.onError(new Error("network")))
		render(<VpnDetectedDialog open appointmentId={APPOINTMENT_ID} />)

		await userEvent.click(screen.getByRole("button", { name: /report this/i }))

		expect(screen.getByText(/could not log this automatically/i)).toBeInTheDocument()
	})

	it("talks about the device location when GPS is outside the Philippines", () => {
		render(
			<VpnDetectedDialog
				open
				appointmentId={APPOINTMENT_ID}
				verificationResult={{
					allowed: false,
					reason: "vpn_detected",
					gateMode: "gps_first",
					details: { countryCode: "SG" },
					debugInfo: { errorCode: "VPN_CONFIRMED_OUTSIDE_COUNTRY" },
				}}
			/>
		)

		expect(screen.getByRole("heading", { name: /outside the Philippines/i })).toBeInTheDocument()
		expect(screen.queryByText(/don't agree/i)).not.toBeInTheDocument()
	})

	it("keeps the retry action available alongside the report action", () => {
		const onRetry = vi.fn()
		render(<VpnDetectedDialog open appointmentId={APPOINTMENT_ID} onRetry={onRetry} />)

		expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /report this/i })).toBeInTheDocument()
	})
})
