import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { DM_REPLY_ACTION_CLASS, DmReplyComposerBar, DmReplyQuote, dmDeletedBubbleTextClass } from "./dm-reply-quote"

const replyTo = { id: "m1", senderName: "Ana", content: "Hello there", type: "text" } as never

describe("DmReplyQuote", () => {
	it("sent variant uses page-background tokens, not primary-foreground", () => {
		const { container } = render(<DmReplyQuote replyTo={replyTo} variant="sent" />)
		const cls = (container.firstChild as HTMLElement).className
		expect(cls).not.toMatch(/primary-foreground/)
		expect(cls).toMatch(/text-foreground/)
		expect(screen.getByText("Hello there")).toBeTruthy()
	})

	it("received variant uses muted tokens", () => {
		const { container } = render(<DmReplyQuote replyTo={replyTo} variant="received" />)
		expect((container.firstChild as HTMLElement).className).toMatch(/bg-muted/)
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
	it("has an accessible × cancel", () => {
		const onCancel = vi.fn()
		render(<DmReplyComposerBar replyTo={replyTo} onCancel={onCancel} />)
		fireEvent.click(screen.getByRole("button", { name: "Cancel reply" }))
		expect(onCancel).toHaveBeenCalled()
	})
})
