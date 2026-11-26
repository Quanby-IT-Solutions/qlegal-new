import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import {
	SidebarNavBubble,
	sidebarNavIconClassName,
	sidebarNavLinkClassName,
} from "@/features/navigation/components/sidebar-nav-highlight"

const reduceMotion = vi.hoisted(() => ({ value: false }))

vi.mock("motion/react", async () => {
	const React = await import("react")
	function MotionSpan({
		children,
		className,
		animate,
		initial: _initial,
		transition: _transition,
		style: _style,
		...props
	}: {
		children?: React.ReactNode
		className?: string
		animate?: unknown
		initial?: unknown
		transition?: unknown
		style?: unknown
	}) {
		return React.createElement(
			"span",
			{ className, "data-animate": JSON.stringify(animate), ...props },
			children
		)
	}
	return {
		useReducedMotion: () => reduceMotion.value,
		motion: { span: MotionSpan, div: MotionSpan },
	}
})

describe("sidebar nav highlight", () => {
	it("uses a solid brand selected fill, white type, and a faint hover that is not the selected color", () => {
		expect(sidebarNavLinkClassName).toContain("hover:bg-[#F3F6FB]")
		expect(sidebarNavLinkClassName).toContain("dark:hover:bg-[#152445]")
		expect(sidebarNavLinkClassName).toContain("data-active:font-semibold")
		expect(sidebarNavLinkClassName).toContain("data-active:text-white")
		expect(sidebarNavLinkClassName).toContain("data-active:hover:bg-transparent")
		expect(sidebarNavLinkClassName).not.toContain("bg-sidebar-accent")
		expect(sidebarNavLinkClassName).not.toContain("ring-1")
		expect(sidebarNavIconClassName(true)).toContain("text-white")
		expect(sidebarNavIconClassName(false)).not.toContain("text-white")
	})

	it("renders a bubble with light and dark selected fills and no left accent bar", () => {
		reduceMotion.value = false
		const { container } = render(<SidebarNavBubble isActive />)
		const bubble = container.querySelector("[data-sidebar-nav-bubble]")
		expect(bubble).toBeTruthy()
		expect(bubble?.className).toContain("bg-[#1F4FB8]")
		expect(bubble?.className).toContain("dark:bg-[#3B6FD8]")
		expect(bubble?.className).not.toContain("before:bg-[#8FB4F5]")
		expect(bubble?.className).not.toContain("dark:before:bg-[#B7D0FF]")
		expect(bubble?.className).not.toContain("before:w-[3px]")
		expect(bubble?.className).not.toContain("before:absolute")
		expect(bubble?.getAttribute("data-animate")).toBe(
			JSON.stringify({ opacity: 1, scale: 1 })
		)
	})

	it("scales the inactive bubble down so the next enter starts at 0.85", () => {
		reduceMotion.value = false
		const { container } = render(<SidebarNavBubble isActive={false} />)
		expect(container.querySelector("[data-sidebar-nav-bubble]")?.getAttribute("data-animate")).toBe(
			JSON.stringify({ opacity: 0, scale: 0.85 })
		)
	})

	it("skips scale and snaps opacity when the user prefers reduced motion", () => {
		reduceMotion.value = true
		const { container, rerender } = render(<SidebarNavBubble isActive={false} />)
		expect(container.querySelector("[data-sidebar-nav-bubble]")?.getAttribute("data-animate")).toBe(
			JSON.stringify({ opacity: 0, scale: 1 })
		)
		rerender(<SidebarNavBubble isActive />)
		expect(container.querySelector("[data-sidebar-nav-bubble]")?.getAttribute("data-animate")).toBe(
			JSON.stringify({ opacity: 1, scale: 1 })
		)
	})
})
