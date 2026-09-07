import type { ReactNode } from "react"
import { render, screen } from "@testing-library/react"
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
	it("renders the default measurement id when none is configured", () => {
		render(<GoogleAnalytics />)

		const loader = screen.getByTestId("ga-src")
		expect(loader).toHaveAttribute(
			"src",
			"https://www.googletagmanager.com/gtag/js?id=G-FCG92SV27P"
		)
	})

	it("renders nothing for an invalid measurement id", () => {
		const { container } = render(<GoogleAnalytics measurementId="UA-123456-1" />)
		expect(container).toBeEmptyDOMElement()
	})

	it("renders both gtag scripts when a measurement id is passed", () => {
		render(<GoogleAnalytics measurementId="G-R41ZVFL9HC" />)

		const loader = screen.getByTestId("ga-src")
		expect(loader).toHaveAttribute(
			"src",
			"https://www.googletagmanager.com/gtag/js?id=G-R41ZVFL9HC"
		)

		const init = screen.getByTestId("google-tag")
		expect(init.textContent).toContain("gtag('config', 'G-R41ZVFL9HC')")
	})

	it("renders the Google tag when only an Ads conversion id is passed", () => {
		render(<GoogleAnalytics adsConversionId="AW-123456789" />)

		const loader = screen.getByTestId("ga-src")
		expect(loader).toHaveAttribute(
			"src",
			"https://www.googletagmanager.com/gtag/js?id=AW-123456789"
		)

		const init = screen.getByTestId("google-tag")
		expect(init.textContent).toContain("gtag('config', 'AW-123456789')")
	})
})
