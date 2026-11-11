import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"

import { EnsCommissionAnnouncement } from "./ens-commission-announcement"

const brandMode = vi.hoisted(() => ({ isNotarioPh: true }))

vi.mock("@/core/brand/brand", async importOriginal => {
	const actual = await importOriginal<{ brand: typeof brand; isNotarioPh: boolean }>()
	return {
		...actual,
		get isNotarioPh() {
			return brandMode.isNotarioPh
		},
	}
})

vi.mock("@/env", () => ({
	env: {
		NEXT_PUBLIC_BRAND: "notarioph",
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
	it("keeps the existing video default for the QLegal build", () => {
		brandMode.isNotarioPh = false
		try {
			render(<EnsCommissionAnnouncement />)
			expect(screen.queryByRole("tab", { name: "Notarization Guide" })).not.toBeInTheDocument()
			expect(screen.getByRole("tab", { name: "Video" })).toHaveAttribute("aria-selected", "true")
			expect(
				screen.queryByLabelText(`${brand.shortName}: Notarization & Verification`)
			).not.toBeInTheDocument()
		} finally {
			brandMode.isNotarioPh = true
		}
	})
	it("opens the supplied notarization guide first without downloading or autoplaying the video", () => {
		render(<EnsCommissionAnnouncement />)
		expect(screen.queryByRole("tab", { name: "Livestream" })).not.toBeInTheDocument()
		expect(screen.getByRole("tab", { name: "Notarization Guide" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		expect(screen.getByRole("heading", { name: "Notarization & Verification" })).toBeInTheDocument()
		const video = screen.getByLabelText(`${brand.shortName}: Notarization & Verification`)
		expect(video.tagName).toBe("VIDEO")
		expect(video).toHaveAttribute("src", "/videos/notarioph-notarization-verification.mp4")
		expect(video).toHaveAttribute("poster", "/videos/notarioph-notarization-verification.jpg")
		expect(video).toHaveAttribute("controls")
		expect(video).toHaveAttribute("playsinline")
		expect(video).toHaveAttribute("preload", "none")
		expect(video).not.toHaveAttribute("autoplay")
		expect(
			screen.queryByLabelText(`${brand.shortName}: The Future Needs You`)
		).not.toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Watch our livestream" })).not.toBeInTheDocument()
	})

	it("unmounts the notarization guide when switching to the existing video and restores it on return", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement />)
		const guide = screen.getByLabelText(`${brand.shortName}: Notarization & Verification`)
		await user.click(screen.getByRole("tab", { name: "Video" }))
		expect(guide).not.toBeInTheDocument()
		expect(screen.getByLabelText(`${brand.shortName}: The Future Needs You`)).toBeInTheDocument()
		await user.click(screen.getByRole("tab", { name: "Notarization Guide" }))
		expect(
			screen.getByLabelText(`${brand.shortName}: Notarization & Verification`)
		).toBeInTheDocument()
		expect(
			screen.queryByLabelText(`${brand.shortName}: The Future Needs You`)
		).not.toBeInTheDocument()
	})

	it("shows an empty state in the Events tab when there are no upcoming events", async () => {
		const user = userEvent.setup()
		render(<EnsCommissionAnnouncement />)
		expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual([
			"Notarization Guide",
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
		expect(screen.getByText("No upcoming events are scheduled right now.")).toBeInTheDocument()
		expect(
			screen.queryByRole("img", { name: /announces online notarization/ })
		).not.toBeInTheDocument()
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
		expect(screen.getByText("No upcoming events are scheduled right now.")).toBeInTheDocument()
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
