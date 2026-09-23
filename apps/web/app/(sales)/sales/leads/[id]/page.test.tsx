import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import SalesLeadDetailPage from "./page"

vi.mock("@/core/components/page-header", () => ({
	PageHeader: ({ title, description }: { title: string; description: string }) => (
		<header>
			<h1>{title}</h1>
			<p>{description}</p>
		</header>
	),
}))

vi.mock("@/features/admin/components/admin-sales-lead-detail-content", () => ({
	AdminSalesLeadDetailContent: ({
		leadId,
		leadsBasePath,
	}: {
		leadId: number
		leadsBasePath?: string
	}) => (
		<div
			data-testid="sales-lead-detail-content"
			data-lead-id={leadId}
			data-base-path={leadsBasePath}
		>
			Prepare form workflow
		</div>
	),
}))

describe("SalesLeadDetailPage", () => {
	it("renders the sales detail workflow from the sales namespace", async () => {
		render(await SalesLeadDetailPage({ params: Promise.resolve({ id: "42" }) }))

		expect(screen.getByRole("heading", { name: "Inquiry #42" })).toBeInTheDocument()
		expect(screen.getByTestId("sales-lead-detail-content")).toHaveAttribute("data-lead-id", "42")
		expect(screen.getByTestId("sales-lead-detail-content")).toHaveAttribute(
			"data-base-path",
			"/sales/leads"
		)
		expect(screen.getByText(/prepare form workflow/i)).toBeInTheDocument()
	})

	it("rejects invalid inquiry IDs before rendering the workflow", async () => {
		render(await SalesLeadDetailPage({ params: Promise.resolve({ id: "nope" }) }))

		expect(screen.getByText("Invalid inquiry ID.")).toBeInTheDocument()
		expect(screen.queryByTestId("sales-lead-detail-content")).not.toBeInTheDocument()
	})
})
