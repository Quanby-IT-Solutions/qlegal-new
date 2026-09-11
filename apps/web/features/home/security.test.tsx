import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { Security } from "./security"

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("Security", () => {
	it("renders the private blockchain security copy", () => {
		render(<Security />)

		expect(
			screen.getByRole("heading", { name: "Enterprise-Grade Private Blockchain Security" })
		).toBeInTheDocument()
		expect(
			screen.getByText(/proprietary, permissioned blockchain built on Hyperledger Fabric/i)
		).toBeInTheDocument()
		expect(
			screen.getByText(/Supreme Court-accredited electronic notarization/i)
		).toBeInTheDocument()
	})
})
