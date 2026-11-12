import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DmsLinkConsent } from "./dms-link-consent"

const state = vi.hoisted(() => ({
	request: {
		isLoading: false,
		isError: false,
		data: {
			status: "approved",
			partnerName: "DIGIPLUS",
			externalOrganizationId: "office-1",
			externalUserName: "DMS User",
			externalUserEmail: "dms@example.test",
			nphUser: { name: "NPH Owner", email: "nph@example.test" },
		},
	},
	approval: {
		data: undefined as { code: string; expiresAt: string } | undefined,
		isPending: false,
		error: null,
		mutateAsync: vi.fn(),
		reset: vi.fn(),
	},
	rejection: { isPending: false, error: null, mutateAsync: vi.fn() },
}))
vi.mock("@/features/partner-connect/api/partner-linking.hooks", () => ({
	useDmsLinkConsent: () => state.request,
	useApproveDmsLink: () => state.approval,
	useRejectDmsLink: () => state.rejection,
}))
vi.mock("@/core/brand/brand", () => ({ brand: { shortName: "Notario PH" } }))

beforeEach(() => {
	state.request.isError = false
	state.request.data.status = "approved"
	state.approval.data = { code: "23456789AB", expiresAt: new Date(Date.now() + 1000).toISOString() }
	state.rejection.mutateAsync.mockResolvedValue({ ok: true })
})
afterEach(() => {
	cleanup()
	vi.useRealTimers()
	vi.clearAllMocks()
})

describe("DMS consent", () => {
	it("shows both identities and removes an expired code", async () => {
		vi.useFakeTimers()
		render(<DmsLinkConsent requestId="request-1" />)
		expect(screen.getByText("dms@example.test")).toBeTruthy()
		expect(screen.getByText(/nph@example.test/)).toBeTruthy()
		expect(screen.getByLabelText("Linking code").textContent).toBe("23456789AB")
		await act(async () => {
			vi.advanceTimersByTime(1100)
		})
		expect(screen.queryByLabelText("Linking code")).toBeNull()
		expect(screen.getByRole("button", { name: "Generate replacement code" })).toBeTruthy()
	})
	it("hides codes and consent controls when the account cannot access the request", () => {
		state.request.isError = true
		render(<DmsLinkConsent requestId="request-1" />)
		expect(screen.queryByLabelText("Linking code")).toBeNull()
		expect(screen.queryByRole("button", { name: "Reject" })).toBeNull()
		expect(screen.getByRole("alert").textContent).toContain("unavailable")
	})
	it("hides the code after DMS confirms", () => {
		state.request.data.status = "confirmed"
		render(<DmsLinkConsent requestId="request-1" />)
		expect(screen.queryByLabelText("Linking code")).toBeNull()
		expect(screen.getByRole("status").textContent).toContain("connected")
	})
	it("rejects the exact request and clears the displayed code", async () => {
		render(<DmsLinkConsent requestId="request-1" />)
		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "Reject" }))
		})
		expect(state.rejection.mutateAsync).toHaveBeenCalledWith({ id: "request-1" })
		expect(state.approval.reset).toHaveBeenCalled()
	})
})
