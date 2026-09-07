import { describe, expect, it, vi } from "vitest"

import { metadata } from "./page"

vi.mock("@/services/better-auth/auth-server", () => ({ getSession: vi.fn() }))
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

describe("homepage metadata", () => {
	it("uses an online-notarization title for browser tabs and social sharing", () => {
		const title = "Online Notarization Philippines | Electronic Notarial Facility"
		const description =
			"Notarize documents online in the Philippines with QLegal. Supreme Court-accredited ENF workflows, verified identity, electronic signing, and sealed records."

		expect(metadata.title).toBe(title)
		expect(metadata.description).toBe(description)
		expect(metadata.openGraph).toMatchObject({ title, description })
	})
})
