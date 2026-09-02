jest.mock("@repo/contracts", () =>
	jest.requireActual(
		"../../../../../../../packages/contracts/src/modules/v1/appointments/edst.schema"
	)
)

import {
	mergeRegistryActFeePhp,
	parseFeesFromDescription,
	parseMeetingPaymentNotarialFeePhp,
	resolveRegistryActFeeFromMaps,
	resolveRegistryFeePhp,
	shouldSkipRegistryActFeeBackfill,
	type RegistryActFeeSourceMaps,
} from "./registry-act-fee-resolve"

describe("parseFeesFromDescription", () => {
	it("reads Fees: PHP from meeting QuickSign descriptions", () => {
		expect(parseFeesFromDescription("Meeting · Affidavit | Fees: PHP 50030")).toBe(50030)
	})

	it("returns null for registry act dedupe markers", () => {
		expect(parseFeesFromDescription("qlegal-dc:abc|qlegal-file:file-1")).toBeNull()
	})
})

describe("resolveRegistryFeePhp", () => {
	it("prefers appointment document fee over project description default", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: 50030,
				projectDescription: "Meeting · Doc | Fees: PHP 500",
				defaultFeePhp: 500,
			})
		).toBe(50030)
	})

	it("falls back to project description when appointment fee is unset", () => {
		expect(
			resolveRegistryFeePhp({
				appointmentDocumentFeePhp: null,
				projectDescription: "Meeting · Doc | Fees: PHP 50030",
				defaultFeePhp: 500,
			})
		).toBe(50030)
	})
})

describe("parseMeetingPaymentNotarialFeePhp", () => {
	it("reads notarial subtotal from meeting payment metadata", () => {
		expect(
			parseMeetingPaymentNotarialFeePhp({
				feeBreakdown: { notarialFeePhp: 600, totalPhp: 727 },
			})
		).toBe(600)
	})
})

describe("resolveRegistryActFeeFromMaps", () => {
	it("upgrades default stored fee from batched appointment document source", () => {
		const maps: RegistryActFeeSourceMaps = {
			defaultFeePhp: 500,
			appointmentDocByKey: new Map([
				[
					"apt-1:file-abc",
					{
						fileObjectId: "file-abc",
						feePhp: 50030,
						edstCount: 0,
						enpDocumentTypeId: null,
					},
				],
			]),
			appointmentDocsByAppointmentId: new Map(),
			bookedTypePriceByKey: new Map(),
			documentReviewFeePhpByAppointmentId: new Map(),
			meetingPaymentNotarialFeePhpByAppointmentId: new Map(),
			projectDescriptionByAptFile: new Map(),
			projectDescriptionByFile: new Map(),
			projectDescriptionByDcUuid: new Map(),
		}
		expect(
			resolveRegistryActFeeFromMaps(
				{
					feePhp: 500,
					appointmentId: "apt-1",
					description: "qlegal-dc:proj|qlegal-file:file-abc",
				},
				maps
			)
		).toBe(50030)
	})

	it("uses booked type price snapshot when quote fee is not on the attachment row", () => {
		const maps: RegistryActFeeSourceMaps = {
			defaultFeePhp: 500,
			appointmentDocByKey: new Map([
				[
					"apt-1:file-abc",
					{
						fileObjectId: "file-abc",
						feePhp: null,
						edstCount: 0,
						enpDocumentTypeId: "type-1",
					},
				],
			]),
			appointmentDocsByAppointmentId: new Map([
				[
					"apt-1",
					[
						{
							fileObjectId: "file-abc",
							feePhp: null,
							edstCount: 0,
							enpDocumentTypeId: "type-1",
						},
					],
				],
			]),
			bookedTypePriceByKey: new Map([["apt-1:type-1", 1250]]),
			documentReviewFeePhpByAppointmentId: new Map(),
			meetingPaymentNotarialFeePhpByAppointmentId: new Map(),
			projectDescriptionByAptFile: new Map(),
			projectDescriptionByFile: new Map(),
			projectDescriptionByDcUuid: new Map(),
		}
		expect(
			resolveRegistryActFeeFromMaps(
				{
					feePhp: 500,
					appointmentId: "apt-1",
					description: "qlegal-file:file-abc",
				},
				maps
			)
		).toBe(1250)
	})

	it("falls back to document-review quote total for single-instrument IEN appointments", () => {
		const maps: RegistryActFeeSourceMaps = {
			defaultFeePhp: 500,
			appointmentDocByKey: new Map(),
			appointmentDocsByAppointmentId: new Map([["apt-ien", []]]),
			bookedTypePriceByKey: new Map(),
			documentReviewFeePhpByAppointmentId: new Map([["apt-ien", 3500]]),
			meetingPaymentNotarialFeePhpByAppointmentId: new Map(),
			projectDescriptionByAptFile: new Map(),
			projectDescriptionByFile: new Map(),
			projectDescriptionByDcUuid: new Map(),
		}
		expect(
			resolveRegistryActFeeFromMaps(
				{
					feePhp: 500,
					appointmentId: "apt-ien",
					description: "qlegal-dc:proj-only",
				},
				maps
			)
		).toBe(3500)
	})

	it("uses paid meeting-session notarial subtotal when attachment fees were never saved", () => {
		const maps: RegistryActFeeSourceMaps = {
			defaultFeePhp: 500,
			appointmentDocByKey: new Map([
				[
					"apt-1:file-a",
					{ fileObjectId: "file-a", feePhp: null, edstCount: 0, enpDocumentTypeId: null },
				],
				[
					"apt-1:file-b",
					{ fileObjectId: "file-b", feePhp: null, edstCount: 0, enpDocumentTypeId: null },
				],
			]),
			appointmentDocsByAppointmentId: new Map([
				[
					"apt-1",
					[
						{ fileObjectId: "file-a", feePhp: null, edstCount: 0, enpDocumentTypeId: null },
						{ fileObjectId: "file-b", feePhp: null, edstCount: 0, enpDocumentTypeId: null },
					],
				],
			]),
			bookedTypePriceByKey: new Map(),
			documentReviewFeePhpByAppointmentId: new Map(),
			meetingPaymentNotarialFeePhpByAppointmentId: new Map([["apt-1", 600]]),
			projectDescriptionByAptFile: new Map(),
			projectDescriptionByFile: new Map(),
			projectDescriptionByDcUuid: new Map(),
		}
		expect(
			resolveRegistryActFeeFromMaps(
				{
					feePhp: 500,
					appointmentId: "apt-1",
					description: "qlegal-dc:proj|qlegal-file:file-a",
				},
				maps
			)
		).toBe(300)
	})
})

describe("mergeRegistryActFeePhp", () => {
	it("keeps higher stored fee when sync would apply directory default", () => {
		expect(
			mergeRegistryActFeePhp({
				existingFeePhp: 50030,
				appointmentDocumentFeePhp: null,
				projectDescription: null,
				defaultFeePhp: 500,
			})
		).toBe(50030)
	})

	it("upgrades default stored fee from appointment document", () => {
		expect(
			mergeRegistryActFeePhp({
				existingFeePhp: 500,
				appointmentDocumentFeePhp: 50030,
				defaultFeePhp: 500,
			})
		).toBe(50030)
	})
})

describe("shouldSkipRegistryActFeeBackfill", () => {
	it("skips non-default fees with no appointment or project source", () => {
		expect(
			shouldSkipRegistryActFeeBackfill({
				rowFeePhp: 50030,
				appointmentDocumentFeePhp: null,
				appointmentDocumentEdstCount: 0,
				projectDescription: null,
				defaultFeePhp: 500,
			})
		).toBe(true)
	})

	it("does not skip default fee rows that can be upgraded from project description", () => {
		expect(
			shouldSkipRegistryActFeeBackfill({
				rowFeePhp: 500,
				appointmentDocumentFeePhp: null,
				appointmentDocumentEdstCount: 0,
				projectDescription: "Meeting · Doc | Fees: PHP 50030",
				defaultFeePhp: 500,
			})
		).toBe(false)
	})
})
