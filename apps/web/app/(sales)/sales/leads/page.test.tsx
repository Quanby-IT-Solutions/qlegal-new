import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import SalesLeadsPage from "./page"

vi.mock("@/core/components/page-header", () => ({
	PageHeader: ({ title, description }: { title: string; description: string }) => (
		<header>
			<h1>{title}</h1>
			<p>{description}</p>
		</header>
	),
}))

vi.mock("@/features/admin/components/admin-sales-leads-content", () => ({
	AdminSalesLeadsContent: ({ leadsBasePath }: { leadsBasePath?: string }) => (
		<div data-testid="sales-leads-content" data-base-path={leadsBasePath}>
			Sales leads content
		</div>
	),
}))

describe("SalesLeadsPage", () => {
	it("keeps sales inquiries in the sales console namespace", () => {
		render(<SalesLeadsPage />)

		expect(screen.getByRole("heading", { name: "Sales inquiries" })).toBeInTheDocument()
		expect(screen.getByTestId("sales-leads-content")).toHaveAttribute(
			"data-base-path",
			"/sales/leads"
		)
	})
})
