import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminRoleOption, AdminUser } from "@repo/contracts"

import { AdminUserRoleChangeDialog, ROLE_CONFLICT_MESSAGE } from "./admin-user-role-change-dialog"

const state = vi.hoisted(() => ({
	mutate: vi.fn(),
	refresh: vi.fn(async () => {}),
	toastError: vi.fn(),
	toastSuccess: vi.fn(),
}))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useUpdateUserRoleMutation: () => ({ mutate: state.mutate, isPending: false }),
	useRefreshAdminUsers: () => state.refresh,
}))
vi.mock("sonner", () => ({ toast: { error: state.toastError, success: state.toastSuccess } }))

const user = {
	id: "u1",
	email: "ana@example.test",
	name: "Ana Cruz",
	phone: null,
	role: "admin",
	roleLabel: "Admin",
	complianceAuditAccess: false,
} as unknown as AdminUser

const toSuper: AdminRoleOption = { kind: "staff", value: "super_admin", label: "Super Admin" }

function failWith(error: unknown) {
	state.mutate.mockImplementation((_input, opts: { onError: (e: unknown) => void }) =>
		opts.onError(error)
	)
}

function renderDialog(onClose = vi.fn()) {
	render(<AdminUserRoleChangeDialog user={user} option={toSuper} onClose={onClose} />)
	return onClose
}

describe("AdminUserRoleChangeDialog (T-008 §5.2)", () => {
	beforeEach(() => {
		state.mutate.mockReset()
		state.refresh.mockClear()
		state.toastError.mockClear()
		state.toastSuccess.mockClear()
	})

	it("sends expectedCurrentRole and toasts on success", () => {
		state.mutate.mockImplementation((_input, opts: { onSuccess: () => void }) => opts.onSuccess())
		const onClose = renderDialog()
		expect(screen.getByText("Change Ana Cruz from Admin to Super Admin?")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Change role" }))
		expect(state.mutate).toHaveBeenCalledWith(
			{ userId: "u1", role: "super_admin", expectedCurrentRole: "admin" },
			expect.anything()
		)
		expect(state.toastSuccess).toHaveBeenCalledWith("Role changed", {
			description: "Ana Cruz is now Super Admin.",
		})
		expect(onClose).toHaveBeenCalled()
	})

	it("stays open on CONFLICT with the current role label and a Refresh action", async () => {
		failWith({ code: "CONFLICT", data: { currentRole: "maxwell" } })
		const onClose = renderDialog()
		fireEvent.click(screen.getByRole("button", { name: "Change role" }))
		expect(screen.getByText(ROLE_CONFLICT_MESSAGE)).toBeInTheDocument()
		expect(screen.getByText("Operations Admin")).toBeInTheDocument()
		expect(screen.queryByText(/maxwell/i)).not.toBeInTheDocument()
		expect(onClose).not.toHaveBeenCalled()
		fireEvent.click(screen.getByRole("button", { name: "Refresh" }))
		await vi.waitFor(() => expect(state.refresh).toHaveBeenCalled())
	})

	it("closes on FORBIDDEN with a toast", () => {
		failWith({ code: "FORBIDDEN" })
		const onClose = renderDialog()
		fireEvent.click(screen.getByRole("button", { name: "Change role" }))
		expect(state.toastError).toHaveBeenCalledWith("You can't make this change", {
			description: "Your access may have changed. Refresh the page.",
		})
		expect(onClose).toHaveBeenCalled()
	})

	it("explains the last super admin", () => {
		failWith({ code: "PRECONDITION_FAILED", data: { reason: "last_super_admin" } })
		renderDialog()
		fireEvent.click(screen.getByRole("button", { name: "Change role" }))
		expect(screen.getByText("They're the last super admin.")).toBeInTheDocument()
	})

	it("offers Try again on an unknown error", () => {
		failWith(new Error("boom"))
		renderDialog()
		fireEvent.click(screen.getByRole("button", { name: "Change role" }))
		expect(screen.getByText("Couldn't change the role.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
	})
})
