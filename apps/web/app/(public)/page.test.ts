import { describe, expect, it, vi } from "vitest"

import { metadata } from "./page"

vi.mock("@/services/better-auth/auth-server", () => ({ getSession: vi.fn() }))
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

describe("homepage metadata", () => {
	it("uses the digital-economy title for browser tabs and social sharing", () => {
		const title = "Electronic Notarial Facility Built for the Digital Economy"

		expect(metadata.title).toBe(title)
		expect(metadata.openGraph).toMatchObject({ title })
	})
})
