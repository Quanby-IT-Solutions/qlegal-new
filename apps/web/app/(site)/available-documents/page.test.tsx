import { redirect } from "next/navigation"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import AvailableDocumentsPage from "./page"

vi.mock("next/navigation", () => ({
	redirect: vi.fn(() => {
		throw new Error("NEXT_REDIRECT")
	}),
}))

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock("@/features/available-documents/components/available-documents-content", () => ({
	AvailableDocumentsContent: () => <div>Available documents list</div>,
}))

describe("AvailableDocumentsPage", () => {
	const loadSessionBootstrapMock = vi.mocked(loadSessionBootstrap)

	beforeEach(() => {
		loadSessionBootstrapMock.mockReset()
		vi.mocked(redirect).mockClear()
	})

	it("renders the ENP list", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ role: "enp" } as never)

		render(await AvailableDocumentsPage())

		expect(screen.getByRole("heading", { name: "Available Documents" })).toBeInTheDocument()
		expect(screen.getByText("Available documents list")).toBeInTheDocument()
		expect(redirect).not.toHaveBeenCalled()
	})

	it.each(["client", "admin", "super_admin"] as const)(
		"redirects a %s away from the page",
		async role => {
			loadSessionBootstrapMock.mockResolvedValue({ role } as never)

			await expect(AvailableDocumentsPage()).rejects.toThrow("NEXT_REDIRECT")
			expect(redirect).toHaveBeenCalledWith("/dashboard")
		}
	)
})
