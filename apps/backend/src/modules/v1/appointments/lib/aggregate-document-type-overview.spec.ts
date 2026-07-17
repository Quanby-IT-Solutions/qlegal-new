import {
	aggregateDocumentTypeOverview,
	resolveMeetingDocumentTypeLabel,
} from "./aggregate-document-type-overview"

describe("aggregateDocumentTypeOverview", () => {
	it("prefers principal instrument title over ENP catalog names and filenames", () => {
		const label = resolveMeetingDocumentTypeLabel(
			{
				appointmentId: "apt-1",
				documentType: "affidavit-of-loss-1782089195132.pdf",
				enpDocumentTypeName: "Jurat",
				appointmentTitle: "Affidavit of Undertaking with Minor",
				reviewRequestTitle: "Affidavit of Undertaking with Minor",
			},
			new Map()
		)
		expect(label).toBe("Affidavit of Undertaking with Minor")
	})

	it("prefers appointment title over stale per-file document_type values", () => {
		const label = resolveMeetingDocumentTypeLabel(
			{
				appointmentId: "apt-1",
				documentType: "sample",
				enpDocumentTypeName: "Jurat",
				appointmentTitle: "Affidavit of Loss",
				reviewRequestTitle: null,
			},
			new Map()
		)
		expect(label).toBe("Affidavit of Loss")
	})

	it("drops junk appointment titles and only counts recognized instrument labels", () => {
		const result = aggregateDocumentTypeOverview(
			[
				{
					appointmentId: "apt-junk",
					documentType: "sample",
					enpDocumentTypeName: null,
					appointmentTitle: "sample",
					reviewRequestTitle: null,
				},
				{
					appointmentId: "apt-junk-2",
					documentType: "asd",
					enpDocumentTypeName: null,
					appointmentTitle: "asd",
					reviewRequestTitle: null,
				},
				{
					appointmentId: "apt-good",
					documentType: "affidavit-of-loss.pdf",
					enpDocumentTypeName: "Jurat",
					appointmentTitle: "Affidavit of Loss",
					reviewRequestTitle: null,
				},
			],
			new Map()
		)

		expect(result).toEqual({
			total: 1,
			items: [{ key: "affidavit of loss", label: "Affidavit of Loss", value: 1 }],
		})
	})

	it("ignores notarization act labels stored as document_type", () => {
		const label = resolveMeetingDocumentTypeLabel(
			{
				appointmentId: "apt-1",
				documentType: "Acknowledgment",
				enpDocumentTypeName: null,
				appointmentTitle: "GSIS Board of Trustees Petition",
				reviewRequestTitle: null,
			},
			new Map()
		)
		expect(label).toBe("GSIS Board of Trustees Petition")
	})

	it("groups completed instruments by principal document type labels", () => {
		const result = aggregateDocumentTypeOverview(
			[
				{
					appointmentId: "apt-1",
					documentType: "affidavit-of-loss.pdf",
					enpDocumentTypeName: "Jurat",
					appointmentTitle: "Affidavit of Loss",
					reviewRequestTitle: null,
				},
				{
					appointmentId: "apt-1",
					documentType: null,
					enpDocumentTypeName: "Jurat",
					appointmentTitle: "Affidavit of Loss",
					reviewRequestTitle: null,
				},
				{
					appointmentId: "apt-2",
					documentType: "GSIS Board of Trustees Petition",
					enpDocumentTypeName: "Jurat",
					appointmentTitle: "GSIS Board of Trustees Petition",
					reviewRequestTitle: null,
				},
			],
			new Map()
		)

		expect(result.total).toBe(3)
		expect(result.items).toEqual([
			{ key: "affidavit of loss", label: "Affidavit of Loss", value: 2 },
			{
				key: "gsis board of trustees petition",
				label: "GSIS Board of Trustees Petition",
				value: 1,
			},
		])
	})

	it("ignores session recordings and rows without a resolvable label", () => {
		const result = aggregateDocumentTypeOverview(
			[
				{
					appointmentId: "apt-1",
					documentType: "SESSION_RECORDING",
					enpDocumentTypeName: null,
					appointmentTitle: null,
					reviewRequestTitle: null,
				},
				{
					appointmentId: "apt-2",
					documentType: "random-file.pdf",
					enpDocumentTypeName: null,
					appointmentTitle: null,
					reviewRequestTitle: null,
				},
			],
			new Map()
		)

		expect(result).toEqual({ items: [], total: 0 })
	})
})
