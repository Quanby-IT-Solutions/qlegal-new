import "@testing-library/jest-dom/vitest"

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"

import { BookEnpQrSection } from "./book-enp-qr-section"

describe("BookEnpQrSection", () => {
	it("shows the booking QR with the active brand name", () => {
		render(<BookEnpQrSection />)

		expect(screen.getByRole("region", { name: "Schedule with an ENP" })).toBeInTheDocument()
		expect(
			screen.getByRole("heading", { name: "Scan To Schedule With An ENP" })
		).toBeInTheDocument()
		expect(
			screen.getByRole("img", {
				name: `QR code to open the ${brand.shortName} consultation link`,
			})
		).toBeInTheDocument()
	})
})
