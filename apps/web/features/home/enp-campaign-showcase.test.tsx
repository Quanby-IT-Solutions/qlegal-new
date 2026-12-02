import type { ReactNode } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { CarouselApi } from "@/core/components/ui/carousel"
import { enpCampaigns } from "@/features/home/lib/enp-campaigns"

import { HelpPaths } from "./help-paths"

const notarizationCampaigns = enpCampaigns.filter(campaign =>
	campaign.services.includes("notarization")
)
const consultationCampaigns = enpCampaigns.filter(campaign =>
	campaign.services.includes("consultation")
)

const brandMode = vi.hoisted(() => ({ isNotarioPh: true }))
const carousel = vi.hoisted(() => {
	const listeners = new Map<string, Set<() => void>>()
	const state = { selected: 0, count: 0 }
	const options = vi.fn()
	const emit = (event: string) => listeners.get(event)?.forEach(listener => listener())
	const api = {
		selectedScrollSnap: () => state.selected,
		scrollNext: vi.fn(() => {
			state.selected = (state.selected + 1) % state.count
			emit("select")
		}),
		scrollTo: vi.fn((index: number) => {
			state.selected = index
			emit("select")
		}),
		on: vi.fn((event: string, listener: () => void) => {
			if (!listeners.has(event)) listeners.set(event, new Set())
			listeners.get(event)?.add(listener)
		}),
		off: vi.fn((event: string, listener: () => void) => listeners.get(event)?.delete(listener)),
	}
	return { api, state, listeners, emit, options }
})

vi.mock("@/core/brand/brand", () => ({
	brand: { name: "NotarioPH by QLegal", shortName: "NotarioPH" },
	get isNotarioPh() {
		return brandMode.isNotarioPh
	},
}))
vi.mock("@/env", () => ({ env: {} }))
vi.mock("@/features/home/ui/motion-effect", () => ({
	MotionEffect: ({ children }: { children: ReactNode }) => children,
}))
vi.mock("@/features/home/quanby-legal-attribution", () => ({ QuanbyLegalAttribution: () => null }))
vi.mock("next/image", async () => {
	const { createElement } = await import("react")
	return { default: (props: { src: string; alt: string }) => createElement("img", props) }
})
vi.mock("@/core/components/ui/carousel", async () => {
	const { Children, createElement, isValidElement, useEffect } = await import("react")
	return {
		Carousel: ({
			setApi,
			children,
			opts,
			...props
		}: {
			setApi: (api: CarouselApi) => void
			children: ReactNode
			opts: unknown
		}) => {
			carousel.options(opts)
			carousel.state.count = isValidElement<{ children: ReactNode }>(children)
				? Children.count(children.props.children)
				: 0
			useEffect(() => {
				carousel.state.selected = 0
				setApi(carousel.api as unknown as CarouselApi)
			}, [setApi])
			return createElement("div", { ...props, role: "region" }, children)
		},
		CarouselContent: ({ children }: { children: ReactNode }) => createElement("div", {}, children),
		CarouselItem: ({ children }: { children: ReactNode }) => createElement("div", {}, children),
	}
})

describe("NotarioPH ENP campaign showcase", () => {
	beforeEach(() => {
		brandMode.isNotarioPh = true
		carousel.state.selected = 0
		carousel.listeners.clear()
		vi.clearAllMocks()
	})
	afterEach(() => {
		cleanup()
		vi.useRealTimers()
	})

	it("replaces the three paths with the supplied campaign posters and their real QR destinations", () => {
		render(<HelpPaths />)
		expect(screen.getByRole("heading", { name: /How Can/ })).toBeInTheDocument()
		expect(
			screen.queryByRole("link", { name: "Explore Business Solutions" })
		).not.toBeInTheDocument()
		expect(
			screen.getAllByRole("img", { hidden: true }).map(img => img.getAttribute("src"))
		).toEqual(notarizationCampaigns.map(campaign => campaign.src))
		for (const campaign of notarizationCampaigns) {
			expect(
				screen.getByLabelText(`Connect with ${campaign.name} for notarization`)
			).toHaveAttribute("href", campaign.notarizationHref)
		}
		expect(
			screen.getByRole("link", { name: `Connect with ${notarizationCampaigns[0].name}` })
		).toHaveAttribute("href", notarizationCampaigns[0].notarizationHref)
		expect(screen.queryByRole("button", { name: /previous|next|pause/i })).not.toBeInTheDocument()
		expect(screen.queryAllByRole("button")).toHaveLength(0)
		expect(carousel.options).toHaveBeenCalledWith({ loop: true, align: "center" })
	})

	it("keeps only the active poster and its circular neighbors exposed while selection changes", () => {
		render(<HelpPaths />)
		const lastIndex = notarizationCampaigns.length - 1
		const poster = (index: number) =>
			screen.getByLabelText(`Connect with ${notarizationCampaigns[index].name} for notarization`)
		expect(poster(0)).toHaveAttribute("data-campaign-position", "active")
		expect(poster(lastIndex)).toHaveAttribute("data-campaign-position", "previous")
		expect(poster(1)).toHaveAttribute("data-campaign-position", "next")
		expect(screen.getAllByRole("link", { name: /for notarization/ })).toHaveLength(3)
		expect(poster(2)).toHaveAttribute("aria-hidden", "true")
		expect(poster(2)).toHaveAttribute("tabindex", "-1")
		act(() => carousel.api.scrollTo(lastIndex))
		expect(poster(lastIndex)).toHaveAttribute("data-campaign-position", "active")
		expect(poster(lastIndex - 1)).toHaveAttribute("data-campaign-position", "previous")
		expect(poster(0)).toHaveAttribute("data-campaign-position", "next")
		expect(poster(lastIndex - 1)).not.toHaveAttribute("aria-hidden")
		expect(poster(1)).toHaveAttribute("aria-hidden", "true")
	})

	it("keeps rotating from the last poster back to the first and updates the selected notary link", () => {
		vi.useFakeTimers()
		render(<HelpPaths />)
		act(() => carousel.api.scrollTo(notarizationCampaigns.length - 1))
		expect(
			screen.getByRole("link", {
				name: `Connect with ${notarizationCampaigns[notarizationCampaigns.length - 1].name}`,
			})
		).toHaveAttribute(
			"href",
			notarizationCampaigns[notarizationCampaigns.length - 1].notarizationHref
		)
		act(() => vi.advanceTimersByTime(5_000))
		expect(
			screen.getByRole("link", { name: `Connect with ${notarizationCampaigns[0].name}` })
		).toHaveAttribute("href", notarizationCampaigns[0].notarizationHref)
	})

	it("rotates through the expanded campaign list before returning to the first professional", () => {
		vi.useFakeTimers()
		render(<HelpPaths />)
		for (const campaign of notarizationCampaigns.slice(1)) {
			act(() => vi.advanceTimersByTime(5_000))
			expect(screen.getByRole("link", { name: `Connect with ${campaign.name}` })).toHaveAttribute(
				"href",
				campaign.notarizationHref
			)
		}
		act(() => vi.advanceTimersByTime(5_000))
		expect(
			screen.getByRole("link", { name: `Connect with ${notarizationCampaigns[0].name}` })
		).toHaveAttribute("href", notarizationCampaigns[0].notarizationHref)
	})

	it("advances every five seconds and resets the delay after manual navigation or dragging", () => {
		vi.useFakeTimers()
		render(<HelpPaths />)
		act(() => vi.advanceTimersByTime(4_999))
		expect(carousel.api.scrollNext).not.toHaveBeenCalled()
		act(() => vi.advanceTimersByTime(1))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(1)
		expect(
			screen.getByRole("link", { name: `Connect with ${notarizationCampaigns[1].name}` })
		).toHaveAttribute("href", notarizationCampaigns[1].notarizationHref)
		act(() => vi.advanceTimersByTime(4_000))
		act(() => carousel.api.scrollTo(3))
		act(() => vi.advanceTimersByTime(4_000))
		act(() => carousel.emit("pointerUp"))
		act(() => vi.advanceTimersByTime(4_999))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(1)
		act(() => vi.advanceTimersByTime(1))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(2)
	})

	it("pauses for hover and keyboard focus, then removes timers and event listeners on unmount", () => {
		vi.useFakeTimers()
		const { unmount } = render(<HelpPaths />)
		const section = screen.getByRole("region", { name: "Featured professionals for notarization" })
		fireEvent.mouseEnter(section)
		act(() => vi.advanceTimersByTime(10_000))
		expect(carousel.api.scrollNext).not.toHaveBeenCalled()
		fireEvent.mouseLeave(section)
		act(() => vi.advanceTimersByTime(5_000))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(1)
		const link = screen.getByRole("link", { name: `Connect with ${notarizationCampaigns[1].name}` })
		fireEvent.focusIn(link)
		act(() => vi.advanceTimersByTime(10_000))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(1)
		fireEvent.focusOut(link, { relatedTarget: document.body })
		act(() => vi.advanceTimersByTime(5_000))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(2)
		unmount()
		expect(vi.getTimerCount()).toBe(0)
		expect([...carousel.listeners.values()].every(listeners => listeners.size === 0)).toBe(true)
	})

	it("switches service context, shows the verified directory professionals and resets selection", () => {
		vi.useFakeTimers()
		render(<HelpPaths />)
		expect(screen.getByRole("tab", { name: "Notarization" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		act(() => carousel.api.scrollTo(3))
		act(() => vi.advanceTimersByTime(4_000))
		fireEvent.click(screen.getByRole("tab", { name: "Consultation" }))
		expect(screen.getByRole("tab", { name: "Consultation" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		expect(screen.getByRole("heading", { name: "Connect with a lawyer" })).toBeInTheDocument()
		expect(
			screen.getByRole("link", { name: `Connect with ${consultationCampaigns[0].name}` })
		).toHaveAttribute("href", consultationCampaigns[0].consultationHref)
		expect(
			screen.getAllByRole("img", { hidden: true }).map(img => img.getAttribute("src"))
		).toEqual(consultationCampaigns.map(campaign => campaign.src))
		for (const campaign of consultationCampaigns) {
			expect(
				screen.getByLabelText(`Connect with ${campaign.name} for legal consultation`)
			).toHaveAttribute("href", campaign.consultationHref)
		}
		expect(
			screen.queryByLabelText(`Connect with ${notarizationCampaigns[0].name} for notarization`)
		).not.toBeInTheDocument()
		act(() => vi.advanceTimersByTime(4_999))
		expect(carousel.api.scrollNext).not.toHaveBeenCalled()
		act(() => vi.advanceTimersByTime(1))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(1)
		fireEvent.click(screen.getByRole("tab", { name: "Notarization" }))
		expect(
			screen.getByRole("link", { name: `Connect with ${notarizationCampaigns[0].name}` })
		).toHaveAttribute("href", notarizationCampaigns[0].notarizationHref)
		act(() => vi.advanceTimersByTime(5_000))
		expect(carousel.api.scrollNext).toHaveBeenCalledTimes(2)
	})

	it("preserves the original three paths for QLegal", () => {
		brandMode.isNotarioPh = false
		render(<HelpPaths />)
		expect(screen.getByRole("link", { name: "Start eNotarization" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Explore for ENPs" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Explore Business Solutions" })).toBeInTheDocument()
		expect(
			screen.queryByRole("heading", { name: "Connect with an electronic notary" })
		).not.toBeInTheDocument()
	})

	it("excludes a consultation-only campaign from the notarization panel", () => {
		const campaign = enpCampaigns[enpCampaigns.length - 1]
		const originalServices = campaign.services
		try {
			campaign.services = ["consultation"]
			render(<HelpPaths />)
			expect(
				screen.queryByAltText(`${campaign.name} — NotarioPH professional campaign poster`)
			).not.toBeInTheDocument()
			fireEvent.click(screen.getByRole("tab", { name: "Consultation" }))
			expect(
				screen.getByAltText(`${campaign.name} — NotarioPH professional campaign poster`)
			).toBeInTheDocument()
		} finally {
			campaign.services = originalServices
		}
	})

	it("lists every supplied poster on the tab that matches its artwork, once per professional", () => {
		const chatId = (href: string) =>
			new URLSearchParams(new URL(href).searchParams.get("redirect")?.split("?")[1]).get("chat")
		expect(notarizationCampaigns.map(campaign => campaign.name)).toEqual([
			"Atty. Talip",
			"Atty. Parreñas",
			"Atty. Paulino",
			"Atty. Malik",
			"Atty. Balunday",
			"Atty. Bautista",
			"Atty. Jamer",
			"Atty. Cortan",
			"Atty. Mereria",
			"Atty. Castillo",
			"Atty. Tubog",
			"Atty. Wee",
			"Atty. Ramos",
			"Atty. Osial",
			"Atty. Labor",
			"Atty. Recososa",
		])
		expect(consultationCampaigns.slice(0, 3).map(campaign => campaign.name)).toEqual([
			"Atty. Coronado",
			"Atty. Valendez",
			"Atty. Labor",
		])
		for (const list of [notarizationCampaigns, consultationCampaigns]) {
			expect(new Set(list.map(campaign => campaign.name)).size).toBe(list.length)
		}
		expect(new Set(enpCampaigns.map(campaign => campaign.src)).size).toBe(enpCampaigns.length)
		for (const campaign of enpCampaigns) {
			const id = chatId(campaign.href)
			expect(id).toMatch(/^[A-Za-z0-9]{32}$/)
			expect(chatId(campaign.notarizationHref)).toBe(id)
			expect(chatId(campaign.consultationHref)).toBe(id)
			expect(campaign.notarizationHref).toBe(
				`${campaign.consultationHref}%26purpose%3Dnotarization`
			)
		}
		for (const campaign of enpCampaigns.filter(campaign =>
			campaign.src.includes("-consultation")
		)) {
			expect(campaign.services).toEqual(["consultation"])
		}
	})

	it("keeps consultation-only posters off the notarization tab", () => {
		render(<HelpPaths />)
		expect(
			screen.queryByAltText("Atty. Coronado — NotarioPH professional campaign poster")
		).not.toBeInTheDocument()
		expect(screen.getAllByRole("img", { hidden: true })).toHaveLength(notarizationCampaigns.length)
		fireEvent.click(screen.getByRole("tab", { name: "Consultation" }))
		expect(
			screen.getByAltText("Atty. Coronado — NotarioPH professional campaign poster")
		).toBeInTheDocument()
		expect(
			screen.getAllByAltText("Atty. Labor — NotarioPH professional campaign poster")
		).toHaveLength(1)
		expect(
			screen.getByAltText("Atty. Labor — NotarioPH professional campaign poster")
		).toHaveAttribute("src", "/enp-campaigns/enp-campaign-labor-consultation.webp")
	})
})
