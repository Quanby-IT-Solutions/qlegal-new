import type { Route } from "next"
import { render, screen } from "@testing-library/react"
import { Alert02FreeIcons, Calendar03Icon, File01Icon, Video01Icon } from "@hugeicons/core-free-icons"
import { describe, expect, it, vi } from "vitest"

import { FlatAccentStat } from "./dashboard-flat-accent"

vi.mock("next/link", () => ({
	default: ({
		children,
		href,
		className,
	}: {
		children: React.ReactNode
		href: string
		className?: string
	}) => <a href={href} className={className}>{children}</a>,
}))

const href = "/dashboard" as Route

function valueClass(label: string) {
	return screen.getByRole("link", { name: new RegExp(label) }).querySelector("p")?.className ?? ""
}

describe("FlatAccentStat client overview tones", () => {
	it("keeps the Action Required number in ink at 0 and red when pending", () => {
		const { rerender } = render(
			<FlatAccentStat href={href} icon={Alert02FreeIcons} tone="action" label="Action Required" value={0} valueColor="ink">
				caught up
			</FlatAccentStat>
		)

		const zeroCard = screen.getByRole("link", { name: /Action Required/ })
		expect(zeroCard.className).toContain("bg-[#FDEEEE]")
		expect(zeroCard.className).toContain("dark:bg-[#3A1E2B]")
		expect(zeroCard.className).toContain("[--flat-accent:#B42323]")
		expect(zeroCard.className).toContain("dark:[--flat-accent-ink:#F28B8B]")
		expect(valueClass("Action Required")).toContain("text-foreground")
		expect(valueClass("Action Required")).not.toContain("text-[var(--flat-accent)]")
		expect(valueClass("Action Required")).not.toContain("--brand-red")
		expect(screen.getByText("caught up")).toBeInTheDocument()

		rerender(
			<FlatAccentStat href={href} icon={Alert02FreeIcons} tone="action" label="Action Required" value={2} valueColor="red">
				pending
			</FlatAccentStat>
		)

		expect(valueClass("Action Required")).toContain("text-[var(--flat-accent)]")
		expect(valueClass("Action Required")).toContain("dark:text-[var(--flat-accent-ink,var(--flat-accent))]")
		expect(valueClass("Action Required")).not.toContain("text-foreground")
		expect(valueClass("Action Required")).not.toContain("--brand-red")
	})

	it("gives each client overview card its approved tone and accent number", () => {
		render(
			<>
				<FlatAccentStat href={href} icon={File01Icon} tone="documents" label="Document Progress" value={3}>
					docs
				</FlatAccentStat>
				<FlatAccentStat href={href} icon={Calendar03Icon} tone="appointments" label="Appointments" value={4}>
					appts
				</FlatAccentStat>
				<FlatAccentStat href={href} icon={Video01Icon} tone="recordings" label="Session Recordings" value={5}>
					recs
				</FlatAccentStat>
			</>
		)

		const documents = screen.getByRole("link", { name: /Document Progress/ }).className
		expect(documents).toContain("bg-[#EDF3FE]")
		expect(documents).toContain("dark:bg-[#182D5E]")
		expect(documents).toContain("[--flat-accent:#1F4FB8]")
		expect(documents).toContain("dark:[--flat-accent-ink:#8FB4F5]")
		expect(valueClass("Document Progress")).toContain("text-[var(--flat-accent)]")

		const appointments = screen.getByRole("link", { name: /Appointments/ }).className
		expect(appointments).toContain("bg-[#F3EFFB]")
		expect(appointments).toContain("dark:bg-[#261F55]")
		expect(appointments).toContain("[--flat-accent:#5A3A9E]")
		expect(appointments).toContain("dark:[--flat-accent-ink:#B9A5F0]")
		expect(valueClass("Appointments")).toContain("text-[var(--flat-accent)]")

		const recordings = screen.getByRole("link", { name: /Session Recordings/ }).className
		expect(recordings).toContain("bg-[#EAF6F4]")
		expect(recordings).toContain("dark:bg-[#133A47]")
		expect(recordings).toContain("[--flat-accent:#1C6E64]")
		expect(recordings).toContain("dark:[--flat-accent-ink:#7FD4C8]")
		expect(valueClass("Session Recordings")).toContain("text-[var(--flat-accent)]")
	})

	it("leaves classic navy/teal/crimson surfaces visually unchanged", () => {
		render(
			<FlatAccentStat href={href} icon={Alert02FreeIcons} tone="navy" label="Quoted earnings" value="0">
				classic
			</FlatAccentStat>
		)

		const card = screen.getByRole("link", { name: /Quoted earnings/ })
		expect(card.className).toContain("[--flat-accent:var(--brand-navy,#0b2a68)]")
		expect(card.className).toContain("bg-card")
		expect(card.className).toContain("hover:bg-card")
		expect(card.className).not.toContain("bg-[#FDEEEE]")
		expect(card.className).not.toContain("bg-[#EDF3FE]")
		expect(card.className).not.toContain("bg-[#F3EFFB]")
		expect(card.className).not.toContain("bg-[#EAF6F4]")
		expect(valueClass("Quoted earnings")).toContain("text-foreground")
		expect(valueClass("Quoted earnings")).not.toContain("text-[var(--flat-accent)]")
	})
})
