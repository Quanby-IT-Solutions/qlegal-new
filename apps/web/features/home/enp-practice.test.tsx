import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"

import { EnpPractice } from "./enp-practice"

describe("EnpPractice", () => {
	it("shows ENP recruitment copy and CTA without requiring a nav link", () => {
		render(<EnpPractice />)

		expect(
			screen.getByRole("heading", { name: /take your notarial practice online/i })
		).toBeInTheDocument()
		expect(
			screen.getByText(new RegExp(`be part of the ${brand.name} network`, "i"))
		).toBeInTheDocument()
		expect(screen.getByText("Digital Workspace")).toBeInTheDocument()
		expect(screen.getByText("Connect with Clients")).toBeInTheDocument()
		expect(screen.getByText("Secure Workflows")).toBeInTheDocument()
		expect(screen.getByText("Built for ENPs")).toBeInTheDocument()
		expect(
			screen.getByRole("link", { name: new RegExp(`explore ${brand.shortName} for ENPs`, "i") })
		).toHaveAttribute("href", "/enp-commission-application")
		expect(document.querySelector("#enp-practice")).toBeInTheDocument()
	})
})
