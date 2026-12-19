import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"

import { Footer } from "./footer"

describe("Footer", () => {
	it("renders the simplified footer nav, address, and legal links", () => {
		render(<Footer />)

		const exploreLinks = within(screen.getByRole("navigation", { name: "Explore" })).getAllByRole(
			"link"
		)
		expect(exploreLinks.map(link => [link.textContent, link.getAttribute("href")])).toEqual([
			["Book a Notary", "https://notario.ph/consultation?purpose=notarization"],
			["Book Consultation", "https://notario.ph/consultation"],
			["Notarization Options", "/#notarize-options"],
			["Check My Document", "/#services"],
			["How It Works", "/#how-it-works-faq"],
			["Events", "/#upcoming-events"],
			["Support", "https://support.notario.ph/"],
		])

		expect(screen.getByText("Services")).toBeInTheDocument()
		expect(screen.getByText("Resources")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Check My Document" })).toHaveAttribute(
			"href",
			"/#services"
		)
		expect(
			screen.queryByRole("link", { name: "Frequently Asked Questions" })
		).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Contact" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Privacy Policy" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Terms of Use" })).toBeInTheDocument()
		expect(screen.getByText(/15\/F Strata 2000/i)).toBeInTheDocument()
		expect(screen.getByText(/Ortigas Center/i)).toBeInTheDocument()
		expect(screen.getByText(/1605 Pasig City, Philippines/i)).toBeInTheDocument()
		expect(screen.getByText(/people · documents · opportunities/i)).toBeInTheDocument()
		expect(screen.getByText(/Registered with the National Privacy Commission/i)).toBeInTheDocument()
		expect(
			screen.getByText(/DPO\/DPS registration under the Data Privacy Act of 2012/i)
		).toBeInTheDocument()
		expect(
			screen.getByText(new RegExp(`© 2026 ${brand.name}\. All rights reserved\.`, "i"))
		).toBeInTheDocument()
		expect(
			screen.getAllByRole("button", { name: /View National Privacy Commission/i })
		).toHaveLength(1)
	})
	it("shows the JuanNotaryo QR at the bottom right of the wave", () => {
		render(<Footer />)
		const qrLink = screen.getByRole("link", { name: "Open the JuanNotaryo page" })
		expect(qrLink).toHaveAttribute("href", "/juannotaryo")
		expect(qrLink.querySelector("img")?.getAttribute("src")).toContain("juannotaryo-qr.png")
	})
	it("shows the PRC QR beside the JuanNotaryo one, both labelled", () => {
		render(<Footer />)
		const prcLink = screen.getByRole("link", { name: "Open the PRC page" })
		expect(prcLink).toHaveAttribute("href", "/prc")
		expect(prcLink.querySelector("img")?.getAttribute("src")).toContain("prc-qr.png")
		expect(prcLink).toHaveTextContent("PRC")
		expect(screen.getByRole("link", { name: "Open the JuanNotaryo page" })).toHaveTextContent(
			"JuanNotaryo"
		)
	})
	it("shows the DFA QR as the third labelled partner QR", () => {
		render(<Footer />)
		const dfaLink = screen.getByRole("link", { name: "Open the DFA page" })
		expect(dfaLink).toHaveAttribute("href", "/dfa")
		expect(dfaLink.querySelector("img")?.getAttribute("src")).toContain("dfa-qr.png")
		expect(dfaLink).toHaveTextContent("DFA")
		const qrLinks = screen
			.getAllByRole("link", { name: /^Open the .* page$/ })
			.map(link => link.getAttribute("href"))
		expect(qrLinks).toEqual(["/juannotaryo", "/prc", "/dfa"])
	})
})
