import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { AdminUser } from "@repo/contracts"

import { AdminUserRoleCell } from "./admin-user-role-cell"

function user(patch: Partial<AdminUser>): AdminUser {
	return {
		id: "u1",
		email: "ana@example.test",
		name: "Ana Cruz",
		phone: null,
		role: "client",
		roleLabel: "Client",
		complianceAuditAccess: false,
		...patch,
	} as AdminUser
}

describe("AdminUserRoleCell (T-008 §5.1)", () => {
	it("locks your own row", () => {
		render(
			<AdminUserRoleCell
				user={user({
					role: "admin",
					roleLabel: "Admin",
					roleEdit: { editable: false, reason: "self" },
				})}
				viewerIsSuperAdmin={false}
				onPick={vi.fn()}
			/>
		)
		expect(screen.getByText("Admin")).toBeInTheDocument()
		expect(screen.getByText("You can't change your own role.")).toBeInTheDocument()
		expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
	})

	it("locks staff targets for non-super viewers and shows the label, not the internal value", () => {
		render(
			<AdminUserRoleCell
				user={user({
					role: "maxwell",
					roleLabel: "Operations Admin",
					roleEdit: { editable: false, reason: "staff_target" },
				})}
				viewerIsSuperAdmin={false}
				onPick={vi.fn()}
			/>
		)
		expect(screen.getByText("Operations Admin")).toBeInTheDocument()
		expect(screen.getByText("Staff account")).toBeInTheDocument()
		expect(screen.queryByText(/maxwell/i)).not.toBeInTheDocument()
	})

	it("shows a labelled role picker when editable", () => {
		render(
			<AdminUserRoleCell
				user={user({
					roleEdit: {
						editable: true,
						current: { value: "client", label: "Client" },
						options: [
							{
								kind: "staff",
								value: "sub_org_admin",
								label: "Sub-org Admin",
								hint: "Manages Reyes Law",
							},
						],
					},
				})}
				viewerIsSuperAdmin={false}
				onPick={vi.fn()}
			/>
		)
		expect(screen.getByRole("combobox", { name: "Role for Ana Cruz" })).toBeInTheDocument()
	})
})
