import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EmailMfaCard } from "./email-mfa-card"

const state = vi.hoisted(() => ({
	enabled: true,
	requestCode: vi.fn(),
	verify: vi.fn(),
	setPreference: vi.fn(),
}))

vi.mock("@/features/settings/api/settings.hooks", () => ({
	useEmailMfaPreferenceQuery: () => ({
		isPending: false,
		isError: false,
		data: { enabled: state.enabled },
	}),
	useRequestStepUpOtpMutation: () => ({ mutate: state.requestCode, isPending: false }),
	useVerifyStepUpOtpMutation: () => ({ mutate: state.verify, isPending: false }),
	useSetEmailMfaPreferenceMutation: () => ({ mutate: state.setPreference, isPending: false }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("EmailMfaCard (T-008 §4A)", () => {
	beforeEach(() => {
		state.requestCode.mockReset()
		state.verify.mockReset()
		state.setPreference.mockReset()
	})

	it("warns when off and sends a code to turn it on", () => {
		state.enabled = false
		state.requestCode.mockImplementation((_i, opts: { onSuccess: (r: unknown) => void }) =>
			opts.onSuccess({
				expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
				resendAvailableAt: new Date(Date.now() + 60_000).toISOString(),
			})
		)
		render(<EmailMfaCard email="ops@example.test" />)
		expect(screen.getByText("Two-step verification is off.")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Turn on" }))
		expect(screen.getByText("Enter the code we sent to ops@example.test")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Send a new code" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Verify and turn on" })).toBeDisabled()
	})

	it("asks before turning it off", () => {
		state.enabled = true
		render(<EmailMfaCard email="ops@example.test" />)
		expect(screen.getByText(/Codes go to ops@example.test/)).toBeInTheDocument()
		fireEvent.click(screen.getByRole("switch", { name: "Two-step verification" }))
		expect(screen.getByText("Turn off two-step verification?")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Send code to turn off" }))
		expect(state.requestCode).toHaveBeenCalled()
	})
})
