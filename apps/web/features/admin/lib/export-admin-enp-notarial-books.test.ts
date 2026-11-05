import { PDFDocument, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { escapeCsvField, toWinAnsi } from "./export-admin-enp-notarial-books"

describe("toWinAnsi", () => {
	it("replaces CJK and emoji so Helvetica drawText never throws", async () => {
		const raw = "Juan 山田 😀 Ñ"
		const safe = toWinAnsi(raw)
		expect(safe).toBe("Juan ?? ?? Ñ")
		expect(safe).not.toMatch(/[^\x20-\x7E\xA0-\xFF]/)

		const doc = await PDFDocument.create()
		const font = await doc.embedFont(StandardFonts.Helvetica)
		const page = doc.addPage()
		expect(() => {
			page.drawText(safe, { x: 10, y: 100, size: 12, font })
			font.widthOfTextAtSize(safe, 12)
		}).not.toThrow()
	})

	it("maps smart punctuation to WinAnsi-safe ASCII", () => {
		expect(toWinAnsi("it’s “fine” — really…")).toBe('it\'s "fine" - really...')
	})
})

describe("escapeCsvField", () => {
	it("prefixes a single quote for formula-injection starters", () => {
		expect(escapeCsvField("=cmd|'/c calc'!A0")).toBe("'=cmd|'/c calc'!A0")
		expect(escapeCsvField("+1234")).toBe("'+1234")
		expect(escapeCsvField("-total")).toBe("'-total")
		expect(escapeCsvField("@SUM(A1)")).toBe("'@SUM(A1)")
		expect(escapeCsvField("\tsecret")).toBe("'\tsecret")
		expect(escapeCsvField("\rbreak")).toBe('"\'\rbreak"')
	})

	it("still quotes fields that contain commas or quotes", () => {
		expect(escapeCsvField("Acme, Inc")).toBe('"Acme, Inc"')
		expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""')
		expect(escapeCsvField("=1,2")).toBe('"\'=1,2"')
	})

	it("leaves ordinary names alone", () => {
		expect(escapeCsvField("Juan Dela Cruz")).toBe("Juan Dela Cruz")
		expect(escapeCsvField("Ñ")).toBe("Ñ")
	})
})
