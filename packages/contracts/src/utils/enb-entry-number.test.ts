import { describe, expect, it } from "vitest"

import {
	formatEnbEntryNumber,
	parseDocumentNoFromActNumber,
	resolveNotarialBookFooterFields,
} from "./enb-entry-number.js"

describe("formatEnbEntryNumber", () => {
	it("uses year-to-date act sequence as document no with page and date", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "ACT-2026-003",
				pageNo: "3",
				executedAt: "2026-04-06T08:00:00.000Z",
			})
		).toBe("3-003-04-2026")
	})

	it("returns canonical value when actNumber is already SC format", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "5-010-12-2025",
				pageNo: "99",
				executedAt: "2026-01-01T00:00:00.000Z",
			})
		).toBe("5-010-12-2025")
	})

	it("accepts executedAt as a Date instance", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "ACT-2026-007",
				pageNo: "7",
				executedAt: new Date("2026-07-15T12:00:00.000Z"),
			})
		).toBe("7-007-07-2026")
	})

	it("returns em dash when date is invalid and act number is empty", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "  ",
				pageNo: "1",
				executedAt: "not-a-date",
			})
		).toBe("—")
	})

	it("defaults page number when pageNo is missing", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "ACT-2026-002",
				pageNo: null,
				executedAt: "2026-03-01T00:00:00.000Z",
			})
		).toBe("2-001-03-2026")
	})

	it("keeps document no from act sequence when monthly page differs (e.g. 561st doc, page 66)", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "ACT-2026-561",
				pageNo: "66",
				executedAt: "2026-06-22T12:00:00.000Z",
			})
		).toBe("561-066-06-2026")
	})

	it("uses the Philippine-time month for acts just after midnight Manila on the 1st", () => {
		expect(
			formatEnbEntryNumber({
				actNumber: "ACT-2026-040",
				pageNo: "1",
				executedAt: "2026-09-30T17:00:00.000Z",
			})
		).toBe("40-001-10-2026")
	})
})

describe("resolveNotarialBookFooterFields", () => {
	it("maps doc no from act number, page from monthly book, book from month", () => {
		expect(
			resolveNotarialBookFooterFields({
				bookNo: "7",
				pageNo: "106",
				executedAt: "2026-07-15T12:00:00.000Z",
				actNumber: "ACT-2026-561",
			})
		).toEqual({
			docNo: "561",
			pageNo: "106",
			bookNo: "7",
			seriesYear: "2026",
		})
	})

	it("returns null when book or page is missing", () => {
		expect(
			resolveNotarialBookFooterFields({
				bookNo: null,
				pageNo: "3",
				executedAt: "2026-04-01T00:00:00.000Z",
			})
		).toBeNull()
	})

	it("derives doc no from entryNumber when actNumber is absent", () => {
		expect(
			resolveNotarialBookFooterFields({
				bookNo: "4",
				pageNo: "22",
				executedAt: "2026-04-06T08:00:00.000Z",
				entryNumber: "15-003-04-2026",
			})
		).toEqual({
			docNo: "15",
			pageNo: "22",
			bookNo: "4",
			seriesYear: "2026",
		})
	})

	it("falls back to pageNo when actNumber and entryNumber are absent", () => {
		expect(
			resolveNotarialBookFooterFields({
				bookNo: "6",
				pageNo: "88",
				executedAt: "2026-06-01T00:00:00.000Z",
			})
		).toEqual({
			docNo: "88",
			pageNo: "88",
			bookNo: "6",
			seriesYear: "2026",
		})
	})

	it("falls back to pageNo when entryNumber has no leading document segment", () => {
		expect(
			resolveNotarialBookFooterFields({
				bookNo: "3",
				pageNo: "12",
				executedAt: "2026-03-01T00:00:00.000Z",
				entryNumber: "-003-03-2026",
			})
		).toEqual({
			docNo: "12",
			pageNo: "12",
			bookNo: "3",
			seriesYear: "2026",
		})
	})

	it("returns null when executedAt is invalid", () => {
		expect(
			resolveNotarialBookFooterFields({
				bookNo: "1",
				pageNo: "5",
				executedAt: "not-a-date",
			})
		).toBeNull()
	})

	it("accepts executedAt as a Date instance", () => {
		expect(
			resolveNotarialBookFooterFields({
				bookNo: "8",
				pageNo: "40",
				executedAt: new Date("2026-08-20T12:00:00.000Z"),
				entryNumber: "9-040-08-2026",
			})
		).toEqual({
			docNo: "9",
			pageNo: "40",
			bookNo: "8",
			seriesYear: "2026",
		})
	})
})

describe("parseDocumentNoFromActNumber", () => {
	it("parses trailing sequence from ACT number", () => {
		expect(parseDocumentNoFromActNumber("ACT-2026-012")).toBe("12")
	})

	it("falls back to trimmed act number when trailing segment is not numeric", () => {
		expect(parseDocumentNoFromActNumber("ACT-2026-XYZ")).toBe("ACT-2026-XYZ")
	})

	it('returns "1" when act number is blank after trim', () => {
		expect(parseDocumentNoFromActNumber("   ")).toBe("1")
	})
})
