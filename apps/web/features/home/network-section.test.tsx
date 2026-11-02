import type { ImgHTMLAttributes, ReactNode } from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { EventsGrid } from "./network-section"

vi.mock("next/image", () => ({
	default: (props: ImgHTMLAttributes<HTMLImageElement>) => <img {...props} />,
}))

vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

describe("EventsGrid", () => {
	it("hides the event panel when there are no upcoming events", () => {
		render(<EventsGrid />)

		expect(screen.getByRole("heading", { name: "Webinars" })).toBeInTheDocument()
		expect(
			screen.queryByRole("heading", { name: "Join us at these events" })
		).not.toBeInTheDocument()
		expect(screen.queryByText(/October 14, 2026|October 19, 2026/)).not.toBeInTheDocument()
	})
})
