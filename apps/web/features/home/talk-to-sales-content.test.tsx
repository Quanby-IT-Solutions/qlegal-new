import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { TalkToSalesContent } from "./talk-to-sales-content"

vi.mock("next/navigation", () => ({
	useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}))
vi.mock("next/image", () => ({
	default: (props: { alt?: string }) => <img alt={props.alt ?? ""} />,
}))
vi.mock("@hugeicons/react", () => ({ HugeiconsIcon: () => null }))
vi.mock("@/core/components/logo", () => ({
	Logo: ({ text }: { text?: string }) => <a href="/">{text}</a>,
}))
vi.mock("@/core/components/mode-toggle", () => ({ ThemeSwitcher: () => null }))
vi.mock("@/services/orpc/client", () => ({
	orpcClient: { contact: { talkToSales: { call: vi.fn() } } },
}))

describe("TalkToSalesContent", () => {
	it("uses NotarioPH branding in the header and sales message", () => {
		render(<TalkToSalesContent />)

		expect(screen.getByRole("link", { name: "NotarioPH" })).toHaveAttribute("href", "/")
		expect(screen.getByRole("link", { name: "Get NotarioPH" })).toHaveAttribute("href", "/register")
		expect(
			screen.getByText(/Talk with NotarioPH about enterprise notarization/i)
		).toBeInTheDocument()
	})
})
