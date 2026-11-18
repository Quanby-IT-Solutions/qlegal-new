import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { AdminAccessDenied } from "./admin-access-denied"

describe("AdminAccessDenied (T-008 §4)", () => {
	it("sends QChat users to QChat", () => {
		render(<AdminAccessDenied canUseQchat />)
		expect(screen.getByText("You don't have access to this page")).toBeInTheDocument()
		expect(screen.getByText("Go to QChat").closest("a")).toHaveAttribute("href", "/admin/messages")
	})

	it("falls back to the dashboard", () => {
		render(<AdminAccessDenied canUseQchat={false} />)
		expect(screen.getByText("Go to dashboard").closest("a")).toHaveAttribute("href", "/dashboard")
	})
})
