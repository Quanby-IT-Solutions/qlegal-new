import { describe, expect, it } from "vitest"

import {
	notarizedDocumentHref,
	notarizedHighlightAnnouncement,
	parseNotarizedHighlightSearch,
	resolveNotarizedHighlight,
} from "./notarized-highlight"

const ownDocuments = [
	{ appointmentId: "apt-1", documentFileId: "file-1" },
	{ appointmentId: "apt-1", documentFileId: "file-2" },
	{ appointmentId: "apt-2", documentFileId: "file-9" },
]

describe("parseNotarizedHighlightSearch", () => {
	it("reads appointmentId and an optional documentFileId from a reloadable URL", () => {
		expect(parseNotarizedHighlightSearch("/notarized?appointmentId=apt-1")).toEqual({
			appointmentId: "apt-1",
			documentFileId: null,
		})
		expect(
			parseNotarizedHighlightSearch(
				"https://qlegal.test/notarized?appointmentId=apt-1&documentFileId=file-2#top"
			)
		).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-2",
		})
		expect(parseNotarizedHighlightSearch(new URLSearchParams("appointmentId=apt-1"))).toEqual({
			appointmentId: "apt-1",
			documentFileId: null,
		})
	})

	it("accepts the composite signed-document id when appointmentId is absent", () => {
		expect(parseNotarizedHighlightSearch("?id=apt-1:file-2")).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-2",
		})
		expect(parseNotarizedHighlightSearch("?id=not-a-composite")).toEqual({
			appointmentId: null,
			documentFileId: null,
		})
	})

	it("round-trips the booking link so a reload targets the same card", () => {
		const href = notarizedDocumentHref("apt-1")
		expect(href).toBe("/notarized?appointmentId=apt-1")
		expect(parseNotarizedHighlightSearch(href)).toEqual({
			appointmentId: "apt-1",
			documentFileId: null,
		})

		const fileHref = notarizedDocumentHref("apt-1", "file-2")
		expect(parseNotarizedHighlightSearch(fileHref)).toEqual({
			appointmentId: "apt-1",
			documentFileId: "file-2",
		})
	})
})

describe("resolveNotarizedHighlight", () => {
	it("highlights the whole session card when the link only carries appointmentId", () => {
		expect(
			resolveNotarizedHighlight(parseNotarizedHighlightSearch("?appointmentId=apt-1"), ownDocuments)
		).toEqual({ kind: "session", appointmentId: "apt-1" })
		expect(notarizedHighlightAnnouncement({ kind: "session" })).toBe(
			"Highlighted notarized documents for this booking."
		)
	})

	it("highlights one file when documentFileId targets a document the caller owns", () => {
		expect(
			resolveNotarizedHighlight(
				parseNotarizedHighlightSearch("?appointmentId=apt-1&documentFileId=file-2"),
				ownDocuments
			)
		).toEqual({ kind: "document", appointmentId: "apt-1", documentFileId: "file-2" })
		expect(
			notarizedHighlightAnnouncement({ kind: "document", documentTitle: "Affidavit of Loss" })
		).toBe("Highlighted notarized document, Affidavit of Loss.")
	})

	it("does nothing for an unknown or foreign id", () => {
		expect(
			resolveNotarizedHighlight(
				parseNotarizedHighlightSearch("?appointmentId=someone-else"),
				ownDocuments
			)
		).toEqual({ kind: "none" })
		expect(
			resolveNotarizedHighlight(
				parseNotarizedHighlightSearch("?appointmentId=apt-1&documentFileId=foreign-file"),
				ownDocuments
			)
		).toEqual({ kind: "none" })
		expect(
			resolveNotarizedHighlight(
				parseNotarizedHighlightSearch("?documentFileId=file-1"),
				ownDocuments
			)
		).toEqual({ kind: "none" })
		expect(resolveNotarizedHighlight({ appointmentId: "apt-1", documentFileId: null }, [])).toEqual(
			{
				kind: "none",
			}
		)
	})
})
