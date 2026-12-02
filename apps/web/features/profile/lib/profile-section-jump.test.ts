// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	activateProfileFocusTarget,
	activateProfileJump,
	prefersReducedMotion,
} from "./profile-section-jump"
import { PROFILE_JUMP_HIGHLIGHT_CLASS } from "./profile-tabs"

function mountSections() {
	document.body.innerHTML = `
		<section data-profile-jump="signature">
			<span id="enp-profile-signature" tabindex="-1">Signature</span>
		</section>
		<section data-profile-jump="practice-readiness">
			<span id="enp-profile-readiness" tabindex="-1">Practice readiness</span>
			<div id="profile-kyc-verification">KYC</div>
		</section>
	`
	for (const element of document.querySelectorAll("section")) {
		element.scrollIntoView = vi.fn()
	}
	const kyc = document.getElementById("profile-kyc-verification")
	if (kyc) kyc.scrollIntoView = vi.fn()
}

describe("activateProfileJump", () => {
	beforeEach(() => {
		mountSections()
		window.history.replaceState(null, "", "/profile")
		vi.stubGlobal(
			"matchMedia",
			vi
				.fn()
				.mockReturnValue({
					matches: false,
					addEventListener: vi.fn(),
					removeEventListener: vi.fn(),
				})
		)
	})

	afterEach(() => {
		document.body.innerHTML = ""
		vi.unstubAllGlobals()
		vi.useRealTimers()
	})

	it("scrolls, sets the hash, highlights the section, and focuses the heading", () => {
		const heading = document.getElementById("enp-profile-signature")
		const section = document.querySelector("[data-profile-jump='signature']") as HTMLElement
		const focus = vi.spyOn(heading!, "focus")

		expect(activateProfileJump("signature")).toBe(true)
		expect(window.location.hash).toBe("#signature")
		expect(section.scrollIntoView).toHaveBeenCalledWith(
			expect.objectContaining({ behavior: "smooth", block: "start" })
		)
		expect(section).toHaveClass(PROFILE_JUMP_HIGHLIGHT_CLASS)
		expect(focus).toHaveBeenCalledWith({ preventScroll: true })
		expect(document.activeElement).toBe(heading)
	})

	it("is a no-op for an unknown hash", () => {
		expect(activateProfileJump("not-a-section")).toBe(false)
		expect(window.location.hash).toBe("")
		expect(document.querySelector(`.${PROFILE_JUMP_HIGHLIGHT_CLASS}`)).toBeNull()
	})

	it("uses instant scroll and still applies a static highlight when reduced motion is preferred", () => {
		vi.stubGlobal(
			"matchMedia",
			vi.fn().mockImplementation((query: string) => ({
				matches: query.includes("prefers-reduced-motion"),
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
			}))
		)
		expect(prefersReducedMotion()).toBe(true)

		const section = document.querySelector("[data-profile-jump='signature']") as HTMLElement
		activateProfileJump("signature")
		expect(section.scrollIntoView).toHaveBeenCalledWith(
			expect.objectContaining({ behavior: "auto" })
		)
		expect(section).toHaveClass(PROFILE_JUMP_HIGHLIGHT_CLASS)
	})

	it("clears the highlight after two seconds", () => {
		vi.useFakeTimers()
		const section = document.querySelector("[data-profile-jump='signature']") as HTMLElement
		activateProfileJump("signature")
		expect(section).toHaveClass(PROFILE_JUMP_HIGHLIGHT_CLASS)
		vi.advanceTimersByTime(2000)
		expect(section).not.toHaveClass(PROFILE_JUMP_HIGHLIGHT_CLASS)
	})
})

describe("activateProfileFocusTarget", () => {
	beforeEach(() => {
		mountSections()
		vi.stubGlobal(
			"matchMedia",
			vi
				.fn()
				.mockReturnValue({
					matches: false,
					addEventListener: vi.fn(),
					removeEventListener: vi.fn(),
				})
		)
	})

	afterEach(() => {
		document.body.innerHTML = ""
		vi.unstubAllGlobals()
	})

	it("scrolls to the focus anchor and highlights the containing section", () => {
		const kyc = document.getElementById("profile-kyc-verification") as HTMLElement
		const section = document.querySelector(
			"[data-profile-jump='practice-readiness']"
		) as HTMLElement

		expect(activateProfileFocusTarget("kyc")).toBe(true)
		expect(kyc.scrollIntoView).toHaveBeenCalled()
		expect(section).toHaveClass(PROFILE_JUMP_HIGHLIGHT_CLASS)
	})
})
