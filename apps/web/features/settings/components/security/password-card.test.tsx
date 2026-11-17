import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PasswordCard } from "./password-card"

const state = vi.hoisted(() => ({
	accounts: [{ id: "a", providerId: "credential", accountId: "u" }] as { providerId: string }[],
	mutate: vi.fn(),
	toastError: vi.fn(),
}))

vi.mock("@/features/settings/api/settings.hooks", () => ({
	ACCOUNT_SESSIONS_QUERY_KEY: ["account", "sessions"],
	useLinkedAccountsQuery: () => ({ isPending: false, data: state.accounts }),
	useChangePasswordMutation: () => ({ mutate: state.mutate, isPending: false }),
}))
vi.mock("@tanstack/react-query", () => ({
	useQueryClient: () => ({ invalidateQueries: vi.fn(async () => {}) }),
}))
vi.mock("sonner", () => ({ toast: { error: state.toastError, success: vi.fn() } }))

const STRONG = "Str0ng!Passw0rd#2026"

function fill(current: string, next: string, confirm: string) {
	fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } })
	fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } })
	fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } })
	fireEvent.click(screen.getByRole("button", { name: "Update password" }))
}

describe("PasswordCard (T-008 §4A)", () => {
	beforeEach(() => {
		state.accounts = [{ providerId: "credential" }]
		state.mutate.mockReset()
		state.toastError.mockClear()
	})

	it("says there's no password for a Google-only account", () => {
		state.accounts = [{ providerId: "google" }]
		render(<PasswordCard />)
		expect(screen.getByText("Your account signs in with Google.")).toBeInTheDocument()
		expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument()
	})

	it("flags a mismatch without calling the server", () => {
		render(<PasswordCard />)
		fill("old-pass", STRONG, `${STRONG}x`)
		expect(screen.getByText("Passwords don't match.")).toBeInTheDocument()
		expect(state.mutate).not.toHaveBeenCalled()
	})

	it("shows the wrong-current-password error under Current", () => {
		state.mutate.mockImplementation((_i, opts: { onError: (e: unknown) => void }) =>
			opts.onError(new Error("Invalid password"))
		)
		render(<PasswordCard />)
		fill("old-pass", STRONG, STRONG)
		expect(screen.getByText("That's not your current password.")).toBeInTheDocument()
		expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true")
	})

	it("confirms success inline", async () => {
		state.mutate.mockImplementation((_i, opts: { onSuccess: () => Promise<void> }) =>
			opts.onSuccess()
		)
		render(<PasswordCard />)
		fill("old-pass", STRONG, STRONG)
		expect(await screen.findByRole("status")).toHaveTextContent("Password updated.")
	})
})
