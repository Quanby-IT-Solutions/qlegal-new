import { describe, expect, it } from "vitest"

import { splitLinkifiedText } from "./linkify-text"

describe("splitLinkifiedText", () => {
	it("returns plain text when there are no URLs", () => {
		expect(splitLinkifiedText("Hello there")).toEqual([{ type: "text", value: "Hello there" }])
	})

	it("linkifies a standalone URL", () => {
		const url = "http://localhost:3201/appointments/abc/enb-sign"
		expect(splitLinkifiedText(url)).toEqual([{ type: "link", href: url, value: url }])
	})

	it("linkifies URLs embedded in a sentence", () => {
		const url = "https://example.com/path"
		expect(splitLinkifiedText(`Please sign here: ${url} today.`)).toEqual([
			{ type: "text", value: "Please sign here: " },
			{ type: "link", href: url, value: url },
			{ type: "text", value: " today." },
		])
	})

	it("strips trailing punctuation from URLs", () => {
		expect(splitLinkifiedText("See https://example.com/doc.")).toEqual([
			{ type: "text", value: "See " },
			{ type: "link", href: "https://example.com/doc", value: "https://example.com/doc" },
			{ type: "text", value: "." },
		])
	})

	it("preserves line breaks in surrounding text", () => {
		expect(splitLinkifiedText("Line one\nhttp://example.com\nLine three")).toEqual([
			{ type: "text", value: "Line one\n" },
			{ type: "link", href: "http://example.com", value: "http://example.com" },
			{ type: "text", value: "\nLine three" },
		])
	})
})
