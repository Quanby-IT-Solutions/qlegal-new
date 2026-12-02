import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { clearDmFileBlobCache } from "@/features/messages/lib/dm-file-blob"

import { DmComposerAttachment } from "./dm-composer-attachment"
import { DmMessageAttachment } from "./dm-message-attachment"

const fetchMock = vi.fn()

beforeEach(() => {
	clearDmFileBlobCache()
	fetchMock.mockReset()
	vi.stubGlobal("fetch", fetchMock)
	URL.createObjectURL = vi.fn(() => "blob:preview")
	URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
	vi.unstubAllGlobals()
})

function respondWith(blob: Blob) {
	fetchMock.mockResolvedValue({ ok: true, status: 200, blob: () => Promise.resolve(blob) })
}

describe("DmMessageAttachment (T-013 §4)", () => {
	it("shows an image as a thumbnail button that opens the viewer", async () => {
		respondWith(new Blob([new Uint8Array([1])], { type: "image/png" }))
		render(
			<DmMessageAttachment
				fileUrl="https://api.example.test/v1/files/f-1"
				fileName="photo.png"
				variant="received"
			/>
		)
		expect(screen.getByRole("status", { name: "Loading image" })).toBeTruthy()
		const thumb = await screen.findByRole("button", { name: "View photo.png" })
		expect(screen.getByRole("img", { name: "photo.png" })).toBeTruthy()
		expect(screen.getByRole("button", { name: "Download photo.png" })).toBeTruthy()
		fireEvent.click(thumb)
		expect(await screen.findByRole("dialog")).toBeTruthy()
	})

	it("shows the file chip when a .jpg turns out to be a PDF", async () => {
		respondWith(new Blob([new Uint8Array([1])], { type: "application/pdf" }))
		render(
			<DmMessageAttachment
				fileUrl="https://api.example.test/v1/files/f-2"
				fileName="photo.jpg"
				variant="sent"
			/>
		)
		expect(await screen.findByRole("button", { name: "Download photo.jpg" })).toBeTruthy()
		expect(screen.queryByRole("button", { name: /^View/ })).toBeNull()
		expect(screen.queryByRole("img")).toBeNull()
	})

	it("does not fetch a PDF or DOCX just to draw its chip", () => {
		render(
			<DmMessageAttachment
				fileUrl="https://api.example.test/v1/files/f-3"
				fileName="Brief.pdf"
				variant="received"
			/>
		)
		expect(screen.getByRole("button", { name: "Download Brief.pdf" })).toBeTruthy()
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("shows the broken state with a download button when the image can't load", async () => {
		fetchMock.mockResolvedValue({ ok: false, status: 500, blob: () => Promise.reject() })
		render(
			<DmMessageAttachment
				fileUrl="https://api.example.test/v1/files/f-4"
				fileName="photo.jpg"
				variant="received"
			/>
		)
		expect(await screen.findByText("Couldn't load image")).toBeTruthy()
		expect(screen.getByRole("button", { name: "Download" })).toBeTruthy()
	})

	it("saves the download under a name whose extension matches the bytes", async () => {
		respondWith(new Blob([new Uint8Array([1])], { type: "application/pdf" }))
		const clicks: string[] = []
		const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
			this: HTMLAnchorElement
		) {
			clicks.push(this.download)
		})
		try {
			render(
				<DmMessageAttachment
					fileUrl="https://api.example.test/v1/files/f-5"
					fileName="photo.jpg"
					variant="received"
				/>
			)
			fireEvent.click(await screen.findByRole("button", { name: "Download photo.jpg" }))
			await waitFor(() => expect(clicks).toEqual(["photo.pdf"]))
		} finally {
			click.mockRestore()
		}
	})
})

describe("DmComposerAttachment (T-013 §4.5)", () => {
	const image = new File([new Uint8Array([1, 2])], "shot.png", { type: "image/png" })

	it("shows a thumbnail with remove for an image", () => {
		const onRemove = vi.fn()
		const { container } = render(<DmComposerAttachment file={image} onRemove={onRemove} />)
		expect(container.querySelector("img.size-20")).toBeTruthy()
		fireEvent.click(screen.getByRole("button", { name: "Remove attachment" }))
		expect(onRemove).toHaveBeenCalled()
	})

	it("shows progress while sending and the error copy on failure", () => {
		const { rerender } = render(
			<DmComposerAttachment file={image} status="sending" onRemove={vi.fn()} />
		)
		expect(screen.getByRole("progressbar", { name: "Sending image" })).toBeTruthy()
		rerender(<DmComposerAttachment file={image} status="error" onRemove={vi.fn()} />)
		expect(screen.getByRole("alert").textContent).toBe("Couldn't attach this image.")
	})

	it("keeps the name and size chip for a PDF", () => {
		const pdf = new File([new Uint8Array(2048)], "brief.pdf", { type: "application/pdf" })
		const { container } = render(<DmComposerAttachment file={pdf} onRemove={vi.fn()} />)
		expect(screen.getByText("brief.pdf")).toBeTruthy()
		expect(screen.getByText("2 KB")).toBeTruthy()
		expect(container.querySelector("img")).toBeNull()
	})
})
