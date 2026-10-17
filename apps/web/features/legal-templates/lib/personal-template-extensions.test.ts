import TextAlign from "@tiptap/extension-text-align"
import { Editor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { afterEach, describe, expect, it } from "vitest"

import {
	ParagraphIndent,
	PersonalTemplateImage,
	personalTemplateTableExtensions,
} from "@/features/legal-templates/lib/personal-template-extensions"

let editor: Editor | null = null

function roundTrip(html: string): string {
	editor = new Editor({
		extensions: [
			StarterKit,
			TextAlign.configure({ types: ["heading", "paragraph"] }),
			ParagraphIndent,
			...personalTemplateTableExtensions,
			PersonalTemplateImage,
		],
		content: html,
	})
	return editor.getHTML()
}

afterEach(() => {
	editor?.destroy()
	editor = null
})

describe("personal template editor extensions", () => {
	it("keeps the alignment and indents a converted DOCX arrives with", () => {
		const html = roundTrip(
			'<p style="text-align: justify; text-indent: 36pt">Body</p>' +
				'<p style="text-indent: -18pt; margin-left: 36pt">Item</p>'
		)

		expect(html).toContain("text-align: justify")
		expect(html).toContain("text-indent: 36pt")
		expect(html).toContain("text-indent: -18pt")
		expect(html).toContain("margin-left: 36pt")
	})

	it("keeps a borderless table borderless", () => {
		const html = roundTrip(
			'<table class="pt-borderless"><tbody><tr><td><p>Seller</p></td><td><p>Buyer</p></td></tr></tbody></table>'
		)

		expect(html).toMatch(/<table[^>]*class="[^"]*pt-borderless/)
	})

	it("keeps images inline in their paragraph at their Word size", () => {
		const html = roundTrip(
			'<p style="text-align: center"><img src="data:image/png;base64,AAAA" width="120" height="40" /><img src="data:image/png;base64,BBBB" width="80" height="40" /></p>'
		)

		expect(html).toMatch(
			/<p style="text-align: center;?"><img[^>]*width="120"[^>]*><img[^>]*width="80"/
		)
	})

	it("keeps where an image was placed: wrapped, behind or in front of text", () => {
		const html = roundTrip(
			'<p><img src="data:image/png;base64,AAAA" style="float: right; margin: 0px 0px 6px 12px" />' +
				'<img src="data:image/png;base64,BBBB" style="position: absolute; left: 30px; top: -8px; z-index: -1" /></p>'
		)

		expect(html).toContain("float: right")
		expect(html).toMatch(/position: absolute; left: 30px; top: -8px; z-index: -1/)
	})
})
