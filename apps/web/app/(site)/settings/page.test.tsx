import { describe, expect, it, vi } from "vitest"

import SettingsPage from "./page"

const state = vi.hoisted(() => ({ role: "maxwell" as string | null }))

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(async () => (state.role ? { role: state.role } : null)),
}))
vi.mock("next/navigation", () => ({
	redirect: vi.fn((to: string) => {
		throw new Error(`REDIRECT ${to}`)
	}),
}))
vi.mock("@/features/settings/components/settings-page-content", () => ({
	SettingsPageContent: () => null,
}))

describe("site Settings (T-008 §4A.2)", () => {
	it("sends the Operations Admin to the admin Security page", async () => {
		state.role = "maxwell"
		await expect(SettingsPage()).rejects.toThrow("REDIRECT /admin/security")
	})

	it("keeps Settings for everyone else", async () => {
		state.role = "enp"
		await expect(SettingsPage()).resolves.toBeTruthy()
	})
})
