import type * as MotionReact from "motion/react"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Hero, HERO_LOAD } from "./hero"

const reduceMotion = { value: false }

vi.mock("motion/react", async importOriginal => {
	const actual = await importOriginal<typeof MotionReact>()
	return {
		...actual,
		useReducedMotion: () => reduceMotion.value,
	}
})

describe("Hero", () => {
	beforeEach(() => {
		reduceMotion.value = false
	})

	it("keeps first-viewport headline and primary CTA server-visible", () => {
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /get your document\s*notarized online/i })
		).toBeInTheDocument()
		expect(screen.queryByRole("link", { name: /start enotarization/i })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: /book a notary/i })).toHaveAttribute(
			"href",
			"https://notario.ph/consultation?purpose=notarization"
		)
		expect(screen.getByRole("link", { name: "Book Consultation" })).toHaveAttribute(
			"href",
			"https://notario.ph/consultation"
		)
	})

	it("sends signed-in users to their dashboard from the hero CTA", () => {
		render(<Hero isLoggedIn homeHref="/dashboard" />)

		expect(screen.getByRole("link", { name: /go to dashboard/i })).toHaveAttribute(
			"href",
			"/dashboard"
		)
	})

	it("hides orbit accents on first paint and fades them in after the orbit settles", () => {
		render(<Hero />)

		const anywhere = document.querySelector("[data-hero-accent='anywhere']")
		const minutes = document.querySelector("[data-hero-accent='minutes']")
		expect(anywhere).toBeTruthy()
		expect(minutes).toBeTruthy()
		expect(anywhere).toHaveStyle({ opacity: "0" })
		expect(minutes).toHaveStyle({ opacity: "0" })
		expect(anywhere).toHaveAttribute("data-hero-accent-delay", String(HERO_LOAD.accentDelay))
		expect(minutes).toHaveAttribute("data-hero-accent-delay", String(HERO_LOAD.accentDelay))
		expect(HERO_LOAD.accentDelay).toBeGreaterThanOrEqual(1.2)
		expect(HERO_LOAD.accentDelay).toBeGreaterThan(HERO_LOAD.orbitDelay)
		expect(HERO_LOAD.accentDuration).toBeGreaterThanOrEqual(0.5)
	})

	it("draws orbit rings as complete circles using pathLength-normalized dashes", () => {
		render(<Hero />)

		const rings = document.querySelectorAll("[data-hero-orbit-ring]")
		expect(rings.length).toBeGreaterThanOrEqual(2)
		for (const ring of rings) {
			expect(ring).toHaveAttribute("pathLength", "1")
			expect(ring).toHaveAttribute("stroke-dasharray", "1")
			expect(ring).toHaveAttribute("stroke-width", "1")
			expect(ring).toHaveAttribute("vector-effect", "non-scaling-stroke")
			expect(ring.getAttribute("stroke-dashoffset")).not.toBeNull()
		}
	})

	it("settles orbit rings to fully closed circles when the user prefers reduced motion", () => {
		reduceMotion.value = true
		render(<Hero />)

		const rings = document.querySelectorAll("[data-hero-orbit-ring]")
		expect(rings.length).toBeGreaterThanOrEqual(2)
		for (const ring of rings) {
			expect(ring).toHaveAttribute("pathLength", "1")
			expect(ring).toHaveAttribute("stroke-dasharray", "1")
			expect(ring).toHaveAttribute("stroke-width", "1")
			expect(ring).toHaveAttribute("vector-effect", "non-scaling-stroke")
			expect(ring).toHaveAttribute("stroke-dashoffset", "0")
		}
	})

	it("keeps the five product chips on the orbit", () => {
		render(<Hero />)

		for (const label of ["Compliant", "E-sign", "Workflows", "Registry", "Sessions"] as const) {
			expect(document.querySelectorAll(`[data-hero-orbit-chip="${label}"]`).length).toBeGreaterThan(
				0
			)
		}
	})

	it("renders headline, orbit, and accents visibly when the user prefers reduced motion", () => {
		reduceMotion.value = true
		render(<Hero />)

		expect(
			screen.getByRole("heading", { name: /get your document\s*notarized online/i })
		).toBeVisible()
		expect(screen.getByRole("link", { name: /book a notary/i })).toBeVisible()

		const anywhere = document.querySelector("[data-hero-accent='anywhere']")
		const minutes = document.querySelector("[data-hero-accent='minutes']")
		expect(anywhere).not.toHaveStyle({ opacity: "0" })
		expect(minutes).not.toHaveStyle({ opacity: "0" })

		const chip = document.querySelector("[data-hero-orbit-chip='Compliant']")
		expect(chip).toBeTruthy()
		expect(chip).not.toHaveStyle({ opacity: "0" })
	})
})
