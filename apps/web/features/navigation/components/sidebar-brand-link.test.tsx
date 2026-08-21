import type { ComponentProps } from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/core/components/ui/sidebar"
import { LANDING_BRAND } from "@/features/home/lib/landing-brand"
import { SidebarBrandLink } from "@/features/navigation/components/sidebar-brand-link"

vi.mock("next/image", async () => {
	const React = await import("react")
	return {
		default: ({
			alt,
			priority: _priority,
			unoptimized: _unoptimized,
			src,
			...props
		}: {
			alt: string
			priority?: boolean
			unoptimized?: boolean
			src: string
		}) => React.createElement("img", { alt, src, ...props }),
	}
})

vi.mock("@/core/components/authenticated-file-image", () => ({
	AuthenticatedFileImage: ({ alt, src }: { alt: string; src: string }) => (
		<img alt={alt} src={src} />
	),
}))

function renderBrand(props: ComponentProps<typeof SidebarBrandLink>) {
	return render(
		<SidebarProvider>
			<SidebarBrandLink {...props} />
		</SidebarProvider>
	)
}

describe("SidebarBrandLink", () => {
	it("shows the firm name even when the firm has no uploaded logo", () => {
		renderBrand({
			href: "/dashboard",
			portalLabel: "Client Portal",
			brandName: "Armando Law",
		})
		expect(screen.getByRole("link", { name: "Armando Law Client Portal" })).toBeInTheDocument()
		expect(screen.getByText("Armando Law")).toBeInTheDocument()
	})

	it("keeps the platform lockup when the user is not in a firm", () => {
		renderBrand({
			href: "/dashboard",
			portalLabel: "Client Portal",
		})
		expect(
			screen.getByRole("link", { name: new RegExp(LANDING_BRAND.name, "i") })
		).toBeInTheDocument()
		expect(screen.getByText(LANDING_BRAND.name)).toBeInTheDocument()
		expect(screen.getByRole("img", { name: `${LANDING_BRAND.logoAlt} logo` })).toHaveAttribute(
			"src",
			LANDING_BRAND.logoSrc
		)
		expect(screen.queryByText("Armando Law")).not.toBeInTheDocument()
	})

	it("shows Quanby Legal identity for the warehouse platform brand", () => {
		renderBrand({
			href: "/warehouse",
			portalLabel: "Token Warehouse",
			platformBrand: "quanby",
		})
		expect(screen.getByRole("link", { name: "Quanby Legal" })).toBeInTheDocument()
		expect(screen.getByText("Quanby Legal")).toBeInTheDocument()
		expect(screen.getByText("Token Warehouse")).toBeInTheDocument()
	})
})
