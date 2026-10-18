import { describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"

import { metadata } from "./page"

vi.mock("@/services/better-auth/auth-server", () => ({ getSession: vi.fn() }))
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

describe("homepage metadata", () => {
	it("uses a descriptive title for browser tabs and social sharing", () => {
		const title = `Online Electronic Notarization in the Philippines | ${brand.name}`

		expect(metadata.title).toEqual({ absolute: title })
		expect(metadata.openGraph).toMatchObject({ title })
		expect(metadata.alternates).toMatchObject({ canonical: "/" })
		expect(metadata.robots).toMatchObject({ index: true, follow: true })
	})
})
