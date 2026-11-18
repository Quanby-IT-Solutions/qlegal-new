import { beforeEach, describe, expect, it, vi } from "vitest"

import AdminLayout from "./layout"

const mocks = vi.hoisted(() => ({
	role: "maxwell" as string,
	pathname: null as string | null,
	redirect: vi.fn((to: string) => {
		throw new Error(`REDIRECT:${to}`)
	}),
}))

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
vi.mock("next/headers", () => ({
	headers: async () =>
		new Headers(mocks.pathname ? { "x-qlegal-admin-pathname": mocks.pathname } : {}),
}))
vi.mock("@/services/better-auth/auth-server", () => ({
	resolveProtectedSession: async () => ({
		kind: "authenticated",
		session: { user: { name: "Ops", email: "ops@example.invalid", image: null } },
	}),
}))
vi.mock("@/features/auth/server/load-email-mfa-status", () => ({
	loadEmailMfaStatus: async () => ({ mfaVerified: true }),
}))
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: async () => ({ role: mocks.role }),
}))
vi.mock("@/features/navigation/components/admin-sidebar-shell", () => ({
	AdminSidebarShell: ({ children }: { children: React.ReactNode }) => children,
}))

describe("AdminLayout Operations Admin allow-list (T-008 review M4)", () => {
	beforeEach(() => {
		mocks.redirect.mockClear()
	})

	it("redirects the Operations Admin away from a page outside the allow-list", async () => {
		mocks.role = "maxwell"
		mocks.pathname = "/admin/payments"
		await expect(AdminLayout({ children: "page" })).rejects.toThrow("REDIRECT:/admin/messages")
	})

	it("fails closed when no pathname reached the layout", async () => {
		mocks.role = "maxwell"
		mocks.pathname = null
		await expect(AdminLayout({ children: "page" })).rejects.toThrow("REDIRECT:/admin/messages")
	})

	it("renders allow-listed pages for the Operations Admin", async () => {
		mocks.role = "maxwell"
		mocks.pathname = "/admin/professionals/u1"
		await expect(AdminLayout({ children: "page" })).resolves.toBeTruthy()
		expect(mocks.redirect).not.toHaveBeenCalled()
	})

	it("does not restrict a super admin", async () => {
		mocks.role = "super_admin"
		mocks.pathname = "/admin/payments"
		await expect(AdminLayout({ children: "page" })).resolves.toBeTruthy()
		expect(mocks.redirect).not.toHaveBeenCalled()
	})
})
