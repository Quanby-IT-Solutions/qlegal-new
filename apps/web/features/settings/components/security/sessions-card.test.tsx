import { fireEvent, render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SessionsCard } from "./sessions-card"

const state = vi.hoisted(() => ({
	items: [] as Record<string, unknown>[],
	revoke: vi.fn(),
	revokeOthers: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn(),
}))

vi.mock("@/features/settings/api/settings.hooks", () => ({
	useAccountSessionsQuery: () => ({
		isPending: false,
		isError: false,
		data: { items: state.items },
	}),
	useRevokeAccountSessionMutation: () => ({ mutate: state.revoke, isPending: false }),
	useRevokeOtherAccountSessionsMutation: () => ({ mutate: state.revokeOthers, isPending: false }),
}))
vi.mock("sonner", () => ({ toast: { success: state.toastSuccess, error: state.toastError } }))

const now = new Date().toISOString()
const current = {
	id: "s1",
	current: true,
	device: "Chrome on Windows",
	kind: "desktop",
	ipMasked: "203.177.x.x",
	location: null,
	createdAt: now,
	lastActiveAt: now,
}
const phone = {
	...current,
	id: "s2",
	current: false,
	device: "Safari on iPhone",
	kind: "mobile",
	ipMasked: "49.145.x.x",
	lastActiveAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
}

describe("SessionsCard (T-008 §4A)", () => {
	beforeEach(() => {
		state.revoke.mockReset()
		state.revokeOthers.mockReset()
		state.toastSuccess.mockClear()
		state.toastError.mockClear()
	})

	it("shows only the current device when alone", () => {
		state.items = [current]
		render(<SessionsCard />)
		expect(screen.getByText("This device")).toBeInTheDocument()
		expect(screen.getByText("You're only signed in on this device.")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Sign out/ })).not.toBeInTheDocument()
	})

	it("confirms before signing out another device and treats NOT_FOUND as done", () => {
		state.items = [current, phone]
		state.revoke.mockImplementation((_id, opts: { onError: (e: unknown) => void }) =>
			opts.onError({ code: "NOT_FOUND" })
		)
		render(<SessionsCard />)
		const row = screen.getByText("Safari on iPhone").closest("li")!
		expect(within(row).getByText(/49\.145\.x\.x · Last active 2 hours ago/)).toBeInTheDocument()
		fireEvent.click(
			screen.getByRole("button", { name: "Sign out Safari on iPhone, last active 2 hours ago" })
		)
		expect(screen.getByText("Sign out Safari on iPhone?")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Sign out device" }))
		expect(state.revoke).toHaveBeenCalledWith("s2", expect.anything())
		expect(state.toastSuccess).toHaveBeenCalledWith("Signed out Safari on iPhone")
	})

	it("signs out all other sessions after confirming", () => {
		state.items = [current, phone]
		state.revokeOthers.mockImplementation(
			(_v, opts: { onSuccess: (r: { revoked: number }) => void }) => opts.onSuccess({ revoked: 1 })
		)
		render(<SessionsCard />)
		expect(screen.getByText("1 other session")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Sign out all other sessions" }))
		fireEvent.click(screen.getByRole("button", { name: "Sign out 1 session" }))
		expect(state.toastSuccess).toHaveBeenCalledWith("Signed out 1 other session", {
			description: "Only this device is signed in now.",
		})
	})
})
