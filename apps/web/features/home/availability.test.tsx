import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"

import { Availability } from "./availability"

vi.mock("@hugeicons/react", () => ({
	HugeiconsIcon: () => <span aria-hidden="true" />,
}))

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("Availability", () => {
	it("renders NotarioPH availability messaging", () => {
		render(<Availability />)

		expect(
			screen.getByText(new RegExp(`${brand.name} gives you secure access`, "i"))
		).toBeInTheDocument()
		expect(screen.getByText("Available 24/7")).toBeInTheDocument()
		expect(screen.getByText("No Appointment Needed")).toBeInTheDocument()
		expect(screen.getByText("Remote or In Person")).toBeInTheDocument()
		expect(screen.getByText("Accessible Nationwide")).toBeInTheDocument()
	})
})
