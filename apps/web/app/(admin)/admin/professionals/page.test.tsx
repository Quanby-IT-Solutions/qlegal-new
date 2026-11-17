import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { capabilitiesFor } from "@repo/contracts"

import AdminProfessionalDetailPage from "./[userId]/page"
import AdminProfessionalsPage from "./page"

const state = vi.hoisted(() => ({ role: "maxwell", detailProps: null as unknown }))

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(async () => ({
		role: state.role,
		capabilities: capabilitiesFor(state.role),
	})),
}))
vi.mock("@/features/admin/professionals/components/admin-professionals-list-content", () => ({
	AdminProfessionalsListContent: () => <div>professionals list</div>,
}))
vi.mock("@/features/admin/professionals/components/admin-professional-detail-content", () => ({
	AdminProfessionalDetailContent: (props: unknown) => {
		state.detailProps = props
		return <div>professional detail</div>
	},
}))

describe("/admin/professionals (T-008 §3.5)", () => {
	it("is open to the Operations Admin and Super Admin", async () => {
		for (const role of ["maxwell", "super_admin"]) {
			state.role = role
			const { unmount } = render(await AdminProfessionalsPage())
			expect(screen.getByRole("heading", { name: "Professionals" })).toBeInTheDocument()
			expect(screen.getByText("professionals list")).toBeInTheDocument()
			unmount()
		}
	})

	it("denies roles without professionals.view", async () => {
		state.role = "admin"
		render(await AdminProfessionalsPage())
		expect(screen.queryByText("professionals list")).not.toBeInTheDocument()
	})

	it("passes the sanitised list query to the detail", async () => {
		state.role = "maxwell"
		render(
			await AdminProfessionalDetailPage({
				params: Promise.resolve({ userId: "u%201" }),
				searchParams: Promise.resolve({ role: "lawyer", junk: "x", page: "2" }),
			})
		)
		expect(state.detailProps).toEqual({ userId: "u 1", listQuery: "role=lawyer&page=2" })
	})
})
