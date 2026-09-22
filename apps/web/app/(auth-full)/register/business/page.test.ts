import { describe, expect, it, vi } from "vitest"

import BusinessRegisterPage from "./page"

const redirectMock = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({
	redirect: redirectMock,
}))

describe("BusinessRegisterPage", () => {
	it("redirects the legacy business register URL to Talk to Sales", () => {
		BusinessRegisterPage()

		expect(redirectMock).toHaveBeenCalledWith("/talk-to-sales")
	})
})
