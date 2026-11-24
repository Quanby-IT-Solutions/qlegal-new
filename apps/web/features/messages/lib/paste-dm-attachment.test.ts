import { describe, expect, it } from "vitest"

import { pastedImageFile, screenshotFileName } from "./paste-dm-attachment"

const AT = new Date(2026, 9, 14, 15, 30, 12)

function clipboard({ files = [], text = "" }: { files?: File[]; text?: string }): DataTransfer {
	return {
		files: files as unknown as FileList,
		getData: (type: string) => (type === "text/plain" ? text : ""),
	} as unknown as DataTransfer
}

function image(type = "image/png"): File {
	return new File([new Uint8Array([1, 2, 3])], "image.png", { type })
}

describe("pasting a screenshot into QChat", () => {
	it("takes the image and gives it a name worth reading", () => {
		const file = pastedImageFile(clipboard({ files: [image()] }), AT)

		// Clipboard screenshots arrive as "image.png" or nameless; a recipient scanning a
		// thread should be able to tell one from another.
		expect(file?.name).toBe("screenshot-2026-10-14-153012.png")
		expect(file?.type).toBe("image/png")
		expect(file?.size).toBe(3)
	})

	it("leaves a text paste alone", () => {
		// Copying a spreadsheet range or a rich email puts an image on the clipboard beside
		// the text. Swallowing the text to attach a picture would be a surprise.
		expect(pastedImageFile(clipboard({ files: [image()], text: "SELECT 1" }), AT)).toBeNull()
		expect(pastedImageFile(clipboard({ text: "just words" }), AT)).toBeNull()
	})

	it("ignores a paste with no image in it", () => {
		const pdf = new File([new Uint8Array([1])], "contract.pdf", { type: "application/pdf" })

		expect(pastedImageFile(clipboard({ files: [pdf] }), AT)).toBeNull()
		expect(pastedImageFile(null, AT)).toBeNull()
	})

	it("keeps the format the clipboard actually carried", () => {
		expect(screenshotFileName(AT, "image/jpeg")).toBe("screenshot-2026-10-14-153012.jpg")
		expect(screenshotFileName(AT, "image/webp")).toBe("screenshot-2026-10-14-153012.webp")
		// An unfamiliar image type still gets a sane extension rather than none.
		expect(screenshotFileName(AT, "image/heic")).toBe("screenshot-2026-10-14-153012.png")
	})
})
