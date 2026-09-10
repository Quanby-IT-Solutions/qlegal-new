import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Features } from "./features"

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("Features", () => {
	it("renders the solutions grid with digital seal copy", () => {
		render(<Features />)

		expect(screen.getByRole("heading", { name: "For every notarization" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Digital Seal & Audit Trail" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Each file carries an accredited notarial seal and a tamper-evident trail of the session."
			)
		).toBeInTheDocument()
	})
})
