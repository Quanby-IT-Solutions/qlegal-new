import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { DM_REPLY_ACTION_CLASS, DmReplyComposerBar, DmReplyQuote, dmDeletedBubbleTextClass } from "./dm-reply-quote"

const replyTo = { id: "m1", senderName: "Ana", content: "Hello there", type: "text" } as never

describe("DmReplyQuote (T-013 §5.2)", () => {
	it("sent variant sits inside the primary bubble, so it uses primary-foreground", () => {
		const { container } = render(<DmReplyQuote replyTo={replyTo} variant="sent" />)
		const cls = (container.firstChild as HTMLElement).className
		expect(cls).toMatch(/bg-primary-foreground\/14/)
		expect(cls).not.toMatch(/text-foreground\/90/)
		expect(screen.getByText("Hello there").className).toMatch(/text-primary-foreground/)
	})

	it("received variant uses muted tokens", () => {
		const { container } = render(<DmReplyQuote replyTo={replyTo} variant="received" />)
		expect((container.firstChild as HTMLElement).className).toMatch(/bg-muted\/80/)
		expect(screen.getByText("Hello there").className).toMatch(/text-muted-foreground/)
	})

	it("is a button that jumps to the original", () => {
		const onJump = vi.fn()
		render(<DmReplyQuote replyTo={replyTo} variant="received" onJump={onJump} />)
		fireEvent.click(
			screen.getByRole("button", { name: "Go to replied message from Ana: Hello there" })
		)
		expect(onJump).toHaveBeenCalledWith("m1")
	})

	it("shows a deleted original as plain text, not a button", () => {
		const onJump = vi.fn()
		render(
			<DmReplyQuote
				replyTo={{ ...(replyTo as object), isDeletedForEveryone: true } as never}
				variant="sent"
				onJump={onJump}
			/>
		)
		expect(screen.getByText("Original message was deleted")).toBeTruthy()
		expect(screen.queryByRole("button")).toBeNull()
		expect(screen.queryByText("Ana")).toBeNull()
	})

	it("uses the same copy for an unavailable or missing original", () => {
		const { rerender } = render(
			<DmReplyQuote replyTo={{ ...(replyTo as object), unavailable: true } as never} />
		)
		expect(screen.getByText("Original message was deleted")).toBeTruthy()
		rerender(<DmReplyQuote replyTo={null} />)
		expect(screen.getByText("Original message was deleted")).toBeTruthy()
		expect(screen.queryByText("Original message unavailable")).toBeNull()
	})
})

describe("dmDeletedBubbleTextClass", () => {
	it("uses primary-foreground on sent so light/dark purple bubbles stay readable", () => {
		const cls = dmDeletedBubbleTextClass("sent")
		expect(cls).toMatch(/text-primary-foreground/)
		expect(cls).not.toMatch(/text-muted-foreground/)
		expect(cls).toMatch(/italic/)
	})

	it("keeps muted foreground on received bubbles", () => {
		const cls = dmDeletedBubbleTextClass("received")
		expect(cls).toMatch(/text-muted-foreground/)
		expect(cls).not.toMatch(/primary-foreground/)
	})
})

describe("DM_REPLY_ACTION_CLASS", () => {
	it("is visible by default (touch) and only hover-hidden on hover-capable devices", () => {
		const tokens = DM_REPLY_ACTION_CLASS.split(/\s+/)
		expect(tokens).toContain("opacity-100")
		expect(tokens).not.toContain("opacity-0")
		expect(tokens).toContain("[@media(hover:hover)]:opacity-0")
		expect(tokens).not.toContain("bg-white")
		expect(tokens).toContain("bg-background")
	})
})

describe("DmReplyComposerBar", () => {
	it("names who is being replied to and has an icon cancel", () => {
		const onCancel = vi.fn()
		render(<DmReplyComposerBar replyTo={replyTo} onCancel={onCancel} />)
		expect(screen.getByText("Replying to Ana")).toBeTruthy()
		fireEvent.click(screen.getByRole("button", { name: "Cancel reply" }))
		expect(onCancel).toHaveBeenCalled()
	})

	it("cancels on Escape while mounted, and stops listening once unmounted", () => {
		const onCancel = vi.fn()
		const { unmount } = render(<DmReplyComposerBar replyTo={replyTo} onCancel={onCancel} />)
		fireEvent.keyDown(document, { key: "Escape" })
		expect(onCancel).toHaveBeenCalledTimes(1)
		unmount()
		fireEvent.keyDown(document, { key: "Escape" })
		expect(onCancel).toHaveBeenCalledTimes(1)
	})
})
