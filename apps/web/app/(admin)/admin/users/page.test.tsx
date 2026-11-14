import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import AdminUsersPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock("@/features/admin/components/admin-users-content", () => ({
	AdminUsersContent: () => <div>Users and roles list</div>,
}))

describe("AdminUsersPage", () => {
	const loadSessionBootstrapMock = vi.mocked(loadSessionBootstrap)

	beforeEach(() => {
		loadSessionBootstrapMock.mockReset()
	})

	it.each(["admin", "super_admin"] as const)("renders Users & Roles for a %s", async role => {
		loadSessionBootstrapMock.mockResolvedValue({ role } as never)

		render(await AdminUsersPage())

		expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument()
		expect(screen.getByText("Users and roles list")).toBeInTheDocument()
		expect(screen.queryByText("Access Denied")).not.toBeInTheDocument()
	})

	it("blocks a firm sub-org admin from the page", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ role: "sub_org_admin" } as never)

		render(await AdminUsersPage())

		expect(screen.getByRole("heading", { name: "Access Denied" })).toBeInTheDocument()
		expect(screen.queryByText("Users and roles list")).not.toBeInTheDocument()
	})
})
