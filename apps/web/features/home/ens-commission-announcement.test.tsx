import { StrictMode } from "react"
import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"

import { EnsCommissionAnnouncement } from "./ens-commission-announcement"

const youtube = vi.hoisted(() => ({
	events: undefined as
		| undefined
		| {
				onReady: (event: { target: { mute: () => void; playVideo: () => void } }) => void
				onStateChange: (event: { data: number }) => void
				onError: () => void
		  },
	mute: vi.fn(),
	playVideo: vi.fn(),
	destroy: vi.fn(),
}))
beforeEach(() => {
	youtube.events = undefined
	vi.clearAllMocks()
	vi.stubGlobal("YT", {
		Player: vi.fn(function (
			_iframe: HTMLIFrameElement,
			options: { events: NonNullable<typeof youtube.events> }
		) {
			youtube.events = options.events
			youtube.destroy.mockImplementation(() => _iframe.remove())
			return youtube
		}),
	})
})
afterEach(() => {
	Reflect.deleteProperty(window, "YT")
})

vi.mock("@/env", () => ({
	env: {
		NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID: "test-notarioph-playback-id",
		NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID: "test-qlegal-playback-id",
	},
}))

vi.mock("@mux/mux-player-react", () => ({
	default: ({ playbackId, ...props }: { playbackId: string }) => (
		<div data-playback-id={playbackId} {...props} />
	),
}))

vi.mock("next/image", async () => {
	const React = await import("react")
	return {
		default: ({
			alt,
			src,
			fill: _fill,
			unoptimized: _unoptimized,
			...props
		}: {
			alt: string
			src: string
			fill?: boolean
			unoptimized?: boolean
		}) => React.createElement("img", { alt, src, ...props }),
	}
})

describe("EnsCommissionAnnouncement", () => {
	it("starts the livestream muted when selected and stops it when switching tabs", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement />)
		const title = `${brand.shortName} livestream on YouTube`
		expect(screen.getByTitle(title)).toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Livestream" })).toHaveAttribute("aria-selected", "true")
		const player = screen.getByTitle(title)
		expect(screen.getByTestId("livestream-thumbnail")).toBeInTheDocument()
		act(() => {
			player.dispatchEvent(new Event("load"))
			youtube.events?.onReady({ target: youtube })
		})
		await user.click(screen.getByRole("button", { name: "Play livestream" }))
		expect(youtube.mute).toHaveBeenCalledTimes(2)
		expect(youtube.playVideo).toHaveBeenCalledTimes(2)
		expect(screen.getByTestId("livestream-thumbnail")).toBeInTheDocument()
		act(() => youtube.events?.onStateChange({ data: 1 }))
		expect(screen.queryByTestId("livestream-thumbnail")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Play livestream" })).not.toBeInTheDocument()
		act(() => youtube.events?.onError())
		expect(screen.getByRole("button", { name: "Play livestream" })).toBeInTheDocument()
		expect(screen.getByTestId("livestream-thumbnail")).toBeInTheDocument()
		expect(player).toHaveAttribute(
			"src",
			`https://www.youtube.com/embed/601uVCa4Zyc?si=QJIxeDbsVf4KNOnJ&autoplay=1&mute=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(
				window.location.origin
			)}`
		)
		expect(player).toHaveAttribute(
			"allow",
			"accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
		)
		expect(player).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin")
		expect(player).toHaveAttribute("allowfullscreen")
		expect(player).toHaveClass("aspect-video", "w-full")
		const externalLink = screen.getByRole("link", { name: "Watch on YouTube" })
		expect(externalLink).toHaveAttribute("href", "https://www.youtube.com/watch?v=601uVCa4Zyc")
		expect(externalLink).toHaveAttribute("target", "_blank")
		expect(externalLink).toHaveAttribute("rel", "noopener noreferrer")
		await user.click(screen.getByRole("tab", { name: "Video" }))
		expect(player).not.toBeInTheDocument()
		expect(youtube.destroy).toHaveBeenCalledOnce()
		act(() => youtube.events?.onStateChange({ data: 1 }))
		await user.click(screen.getByRole("tab", { name: "Livestream" }))
		expect(screen.getByTitle(title)).toBeInTheDocument()
		expect(screen.getByText(/Starts muted/)).toBeInTheDocument()
	})

	it("recreates the API-owned iframe after StrictMode cleanup", async () => {
		const user = userEvent.setup()
		render(
			<StrictMode>
				<EnsCommissionAnnouncement />
			</StrictMode>
		)
		await user.click(screen.getByRole("tab", { name: "Livestream" }))
		expect(screen.getByTitle(`${brand.shortName} livestream on YouTube`)).toBeInTheDocument()
		act(() => youtube.events?.onStateChange({ data: 1 }))
		expect(screen.queryByTestId("livestream-thumbnail")).not.toBeInTheDocument()
	})

	it("provides an Events tab with an invitation and poster", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement />)
		expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual([
			"Livestream",
			"Video",
			"Announcement",
			"Events",
			"Training",
		])
		await user.click(screen.getByRole("tab", { name: "Events" }))
		expect(screen.getByRole("heading", { name: "Join our upcoming events" })).toBeInTheDocument()
		for (const title of [
			"Webinars",
			"Online Training Sessions",
			"Onsite Training Schedule",
			"Join us in this event",
		]) {
			expect(screen.queryByRole("heading", { name: title })).not.toBeInTheDocument()
		}
		expect(screen.getByRole("img", { name: /announces online notarization/ })).toHaveAttribute(
			"src",
			"/events/notarioph-october-19-launch.jpg"
		)
		expect(document.querySelector("#network")).not.toBeInTheDocument()
	})
	afterEach(() => window.history.replaceState(null, "", "/"))

	it("opens Events from the network event poster link, including repeated clicks", async () => {
		const user = userEvent.setup()
		window.history.replaceState(null, "", "/#notarioph-events")
		render(
			<>
				<a href="#notarioph-events">View event posters</a>
				<EnsCommissionAnnouncement />
			</>
		)
		expect(screen.getByRole("tab", { name: "Events" })).toHaveAttribute("aria-selected", "true")
		expect(screen.getByRole("img", { name: /at NREA on October 14/ })).toHaveAttribute(
			"src",
			"/events/notarioph-nrea-october-14.jpg"
		)
		await user.click(screen.getByRole("tab", { name: "Video" }))
		await user.click(screen.getByRole("link", { name: "View event posters" }))
		expect(screen.getByRole("tab", { name: "Events" })).toHaveAttribute("aria-selected", "true")
	})

	it("opens Announcement for an initial Upcoming Events anchor", () => {
		window.history.replaceState(null, "", "/#upcoming-events")
		render(<EnsCommissionAnnouncement />)
		expect(screen.getByRole("tab", { name: "Announcement" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
	})

	it("opens Announcement on hash navigation and repeated same-anchor clicks", async () => {
		const user = userEvent.setup()
		render(
			<>
				<a href="#upcoming-events">Upcoming Events</a>
				<EnsCommissionAnnouncement />
			</>
		)
		act(() => {
			window.history.replaceState(null, "", "/#upcoming-events")
			window.dispatchEvent(new HashChangeEvent("hashchange"))
		})
		expect(screen.getByRole("tab", { name: "Announcement" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		await user.click(screen.getByRole("tab", { name: "Video" }))
		await user.click(screen.getByRole("link", { name: "Upcoming Events" }))
		expect(screen.getByRole("tab", { name: "Announcement" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
	})
	it("shows commission application details, images, and official resources", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement isLoggedIn={false} />)
		await user.click(screen.getByRole("tab", { name: "Announcement" }))

		expect(
			screen.getByRole("heading", {
				name: /scp is now accepting electronic notary commission applications/i,
			})
		).toBeInTheDocument()
		expect(screen.getByText(/calling all philippine lawyers/i)).toBeInTheDocument()
		expect(
			screen.getByRole("img", {
				name: /supreme court explanation of an electronic notary public/i,
			})
		).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /apply as an enp/i })).toHaveAttribute(
			"href",
			"/enp-commission-application"
		)
		expect(screen.getByRole("link", { name: /original facebook post/i })).toHaveAttribute(
			"target",
			"_blank"
		)
		expect(screen.getByRole("link", { name: /ens microsite/i })).toHaveAttribute(
			"href",
			"https://sc.judiciary.gov.ph/enotarization/"
		)
		expect(screen.getByRole("link", { name: /ens helpdesk/i })).toHaveAttribute(
			"href",
			"https://tinyurl.com/ENSHelpdeskForm"
		)
		expect(screen.getByRole("link", { name: /read the rules/i })).toHaveAttribute(
			"href",
			"https://tinyurl.com/RulesOnElectronicNotarization"
		)
	})

	it("changes images with carousel controls", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement isLoggedIn />)
		await user.click(screen.getByRole("tab", { name: "Announcement" }))

		expect(screen.getByRole("button", { name: /previous announcement graphic/i })).toBeEnabled()
		const next = screen.getByRole("button", { name: /next announcement graphic/i })
		await user.click(next)
		expect(
			screen.getByRole("img", { name: /required documents for applying/i })
		).toBeInTheDocument()
		expect(
			screen.getByRole("img", { name: /five-step electronic notary public commissioning/i })
		).toBeInTheDocument()
		expect(screen.getByRole("img", { name: /august 10, 2026/i })).toBeInTheDocument()
	})

	it("plays the supplied video when selected and switches to training without keeping video playing", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement />)
		await user.click(screen.getByRole("tab", { name: "Video" }))
		expect(screen.getByRole("tab", { name: "Video" })).toHaveAttribute("aria-selected", "true")
		const video = screen.getByLabelText(`${brand.shortName}: The Future Needs You`)
		expect(video).toHaveAttribute("data-playback-id", "test-notarioph-playback-id")
		expect(video).toHaveAttribute("preload", "none")
		expect(video).not.toHaveAttribute("autoplay")
		await user.click(screen.getByRole("tab", { name: "Training" }))
		expect(video).not.toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Training & webinars" })).toBeInTheDocument()
		expect(
			screen.getByRole("img", { name: /platform walkthrough and onboarding/i })
		).toHaveAttribute("src", "/training/training-1.jpg")
		expect(screen.getByRole("img", { name: /enterprise online hands-on/i })).toHaveAttribute(
			"src",
			"/training/training-2.jpg"
		)
		expect(screen.getByRole("img", { name: /enterprise onsite/i })).toHaveAttribute(
			"src",
			"/training/training-3.jpg"
		)
		await user.click(screen.getByRole("button", { name: "Next training poster" }))
		expect(screen.getByRole("button", { name: "Previous training poster" })).toBeEnabled()
		await user.click(screen.getByRole("tab", { name: "Video" }))
		expect(screen.getByLabelText(`${brand.shortName}: The Future Needs You`)).toBeInTheDocument()
	})
})
