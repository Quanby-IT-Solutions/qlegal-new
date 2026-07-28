import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LegalTemplatesHub } from "@/features/legal-templates/components/legal-templates-hub"

const useAuthProfileMeQueryMock = vi.fn()

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => useAuthProfileMeQueryMock(),
}))

describe("LegalTemplatesHub ENP template manager", () => {
	beforeEach(() => {
		useAuthProfileMeQueryMock.mockReset()
	})

	function renderHub() {
		const queryClient = new QueryClient({
			defaultOptions: {
				queries: { retry: false },
			},
		})

		return render(
			<QueryClientProvider client={queryClient}>
				<LegalTemplatesHub />
			</QueryClientProvider>
		)
	}

	it("does not show the template manager to non-ENP users", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "client" },
			isPending: false,
		})

		renderHub()

		expect(screen.queryByRole("heading", { name: /template manager/i })).not.toBeInTheDocument()
	})

	it("shows the template manager to ENP users", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()

		expect(screen.getByRole("heading", { name: /template manager/i })).toBeInTheDocument()
	})
})
