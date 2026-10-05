import type { ReactNode } from "react"
import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { GoogleAnalytics } from "./google-analytics"

vi.mock("next/script", () => ({
	default: ({ src, id, children }: { src?: string; id?: string; children?: ReactNode }) => (
		<script data-testid={id ?? "ga-src"} src={src}>
			{children}
		</script>
	),
}))

vi.mock("next/navigation", () => ({
	usePathname: () => "/dashboard",
}))

describe("GoogleAnalytics", () => {
	it("renders the default measurement id when none is configured", async () => {
		render(<GoogleAnalytics />)

		await waitFor(() => {
			expect(screen.getByTestId("ga-src")).toHaveAttribute(
				"src",
				"https://www.googletagmanager.com/gtag/js?id=G-XQEGCRZNQ2"
			)
		})
	})

	it("renders nothing for an invalid measurement id", () => {
		const { container } = render(<GoogleAnalytics measurementId="UA-123456-1" />)
		expect(container).toBeEmptyDOMElement()
	})

	it("renders both gtag scripts when a measurement id is passed", async () => {
		render(<GoogleAnalytics measurementId="G-R41ZVFL9HC" />)

		await waitFor(() => {
			expect(screen.getByTestId("ga-src")).toHaveAttribute(
				"src",
				"https://www.googletagmanager.com/gtag/js?id=G-R41ZVFL9HC"
			)
		})

		const init = screen.getByTestId("google-tag")
		expect(init.textContent).toContain("gtag('config', 'G-R41ZVFL9HC')")
	})

	it("renders the Google tag when only an Ads conversion id is passed", async () => {
		render(<GoogleAnalytics adsConversionId="AW-123456789" />)

		await waitFor(() => {
			expect(screen.getByTestId("ga-src")).toHaveAttribute(
				"src",
				"https://www.googletagmanager.com/gtag/js?id=AW-123456789"
			)
		})

		const init = screen.getByTestId("google-tag")
		expect(init.textContent).toContain("gtag('config', 'AW-123456789')")
	})
})
