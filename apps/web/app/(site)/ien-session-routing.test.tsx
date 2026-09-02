import { render, screen } from "@testing-library/react"
import { redirect } from "next/navigation"
import { describe, expect, it, vi } from "vitest"

import IenSessionPage, { metadata as ienSessionMetadata } from "./ien-session/page"
import LegacyQuickSignPage from "./quicksign/page"

vi.mock("next/navigation", () => ({
	redirect: vi.fn((href: string) => {
		throw new Error(`redirect:${href}`)
	}),
}))

vi.mock("@/features/quicksign/components/quicksign-page-shell", () => ({
	QuicksignPageShell: () => <div data-testid="ien-session-shell" />,
}))

describe("IEN session routing", () => {
	it("renders the canonical IEN session route with IEN metadata", () => {
		expect(ienSessionMetadata.title).toBe("IEN Session")

		render(<IenSessionPage />)

		expect(screen.getByTestId("ien-session-shell")).toBeInTheDocument()
	})

	it("redirects the legacy QuickSign route to IEN session", () => {
		expect(() => LegacyQuickSignPage()).toThrow("redirect:/ien-session")
		expect(redirect).toHaveBeenCalledWith("/ien-session")
	})
})
