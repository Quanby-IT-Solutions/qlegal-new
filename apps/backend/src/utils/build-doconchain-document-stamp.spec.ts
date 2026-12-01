import {
	buildDoconchainCommissionStatusUrl,
	buildDoconchainDocumentStampJson,
	buildDoconchainStampJsonFromEnpRow,
	describeDoconchainStampQuanbyUrl,
	formatDcCommissionValidUntil,
	formatDcDigitallySignedAt,
	formatDcEdstPaidAt,
	formatDcJuratDateSigned,
	formatDcMcleComplianceNote,
	formatDcPtrOrMcleDate,
	formatDcRollDate,
	formatEnpSealName,
	isMcleExemptNote,
	parseAdmissionDateFromExemptNote,
	parseValidUntilFromMcleNote,
	resolveDoconchainMcleStampFields,
	toDoconchainCreateProjectStamp,
	truncateSealField,
} from "./build-doconchain-document-stamp"

describe("DocOnChain seal date formatting", () => {
	it("formats roll date for profile storage (not sent on seal footer)", () => {
		expect(formatDcRollDate(new Date("2018-06-05T12:00:00.000Z"))).toBe("5 June 2018")
	})

	it("formats commission validity for seal footer (YYYY-MM-DD)", () => {
		expect(formatDcCommissionValidUntil(new Date("2025-03-13T12:00:00.000Z"))).toBe("2025-03-13")
	})

	it("builds commission status URL with lookup params when roll and commission are present", () => {
		expect(
			buildDoconchainCommissionStatusUrl({
				publicAppUrl: "https://qlegal.example.com",
				commissionNo: "0771-25",
				rollNo: "123456",
			})
		).toBe("https://qlegal.example.com/verify/enp-commission?commission=0771-25&roll=123456")
	})

	it("still points ENP commission QR to verify page when roll or commission is missing", () => {
		expect(
			buildDoconchainCommissionStatusUrl({
				publicAppUrl: "https://qlegal.example.com",
				commissionNo: "",
				rollNo: "123456",
			})
		).toBe("https://qlegal.example.com/verify/enp-commission")
	})

	it("describes quanby_url from document_stamp JSON for logging", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: "Atty.",
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "0771-25",
				commissionValidUntil: null,
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{ publicAppUrl: "https://qlegal.example.com", layout: "live" }
		)
		expect(describeDoconchainStampQuanbyUrl(json)).toBe(
			"https://qlegal.example.com/verify/enp-commission?commission=0771-25&roll=123456"
		)
	})

	it("formats PTR / MCLE dates for seal footer (MM/DD/YYYY)", () => {
		expect(formatDcPtrOrMcleDate(new Date("2025-09-30T12:00:00.000Z"))).toBe("09/30/2025")
		expect(formatDcPtrOrMcleDate(new Date("2024-06-12T12:00:00.000Z"))).toBe("06/12/2024")
	})

	it("formats MCLE compliance note for MCLE_no_period", () => {
		expect(formatDcMcleComplianceNote("Valid until 12/30/2026")).toBe("Valid until 12/30/2026")
		expect(formatDcMcleComplianceNote("2026-12-30")).toBe("Valid until 12/30/2026")
	})

	it("detects MCLE exempt notes", () => {
		expect(isMcleExemptNote("MCLE Exempt — Admitted to the Bar on 24 January 2025")).toBe(true)
		expect(isMcleExemptNote("Valid until 12/30/2026")).toBe(false)
	})

	it("uses MCLE note only when exempt", () => {
		expect(
			resolveDoconchainMcleStampFields({
				mcleNo: "1234567",
				mclePeriod: "MCLE Exempt — Admitted to the Bar on 24 January 2025",
				mcleDate: new Date("2026-09-03T12:00:00.000Z"),
			})
		).toEqual({
			MCLE_no: "Exempt",
			MCLE_no_date: "09/03/2026",
			MCLE_no_date_valid: "09/03/2026",
			MCLE_no_date_until: "01/24/2025",
			MCLE_no_period: "Valid until 01/24/2025",
		})
	})

	it("parses valid-until date from MCLE compliance note", () => {
		expect(parseValidUntilFromMcleNote("Valid until 12/30/2026")).toBe("12/30/2026")
	})

	it("parses admission date from exempt note", () => {
		expect(
			parseAdmissionDateFromExemptNote("MCLE Exempt — Admitted to the Bar on 24 January 2025")
		).toEqual(new Date("2025-01-24T12:00:00.000Z"))
	})

	it("prints newly admitted, practicing MCLE lines, IBP chapter, and ULAS on the live certificate", () => {
		const baseRow = {
			prefix: "Atty.",
			firstName: "Jocelyn",
			lastName: "Racho",
			suffix: null,
			email: "attyjocelyn@gmail.com",
			rollNo: "123456",
			rollDate: null,
			npnCommissionNo: "0771-25",
			commissionValidUntil: null,
			ptrNo: null,
			ptrLocation: null,
			ptrDate: null,
			ibpNo: "583375",
			ibpDate: "Dec 18, 2024 (for 2025)",
			ibpChapter: "Albay Chapter",
			mcleNo: null,
			mclePeriod: null,
			notaryAddress: null,
		}
		const parse = (json: string) =>
			(JSON.parse(json) as { notary_info: Record<string, string> }).notary_info

		const newlyAdmitted = parse(
			buildDoconchainDocumentStampJson(
				{
					...baseRow,
					mcleStatus: "newly_admitted",
					mcleDate: new Date("2026-02-06T12:00:00.000Z"),
				},
				{ layout: "live" }
			)
		)
		expect(newlyAdmitted.MCLE_no).toBe("Newly Admitted | 06 February 2026")
		expect(newlyAdmitted.ULAS_compliance).toBe("N/A")
		expect(newlyAdmitted.IBP_no).toBe("583375 | Dec 18, 2024 (for 2025) | Albay Chapter")
		expect(newlyAdmitted.IBP_chapter).toBe("Albay Chapter")

		const practicing = parse(
			buildDoconchainDocumentStampJson(
				{
					...baseRow,
					mcleStatus: "practicing",
					mcleNo: "VIII-0012345",
					mcleDate: new Date("2025-04-14T12:00:00.000Z"),
					ulasCompliance: "ULAS-2026-0042",
				},
				{ layout: "live" }
			)
		)
		expect(practicing.MCLE_no).toBe("VIII-0012345 | 14 April 2025")
		expect(practicing.ULAS_compliance).toBe("ULAS-2026-0042")
	})

	it("truncates long seal fields", () => {
		expect(truncateSealField("abcdefghijklmnopqrstuvwxyz", 20)).toBe("abcdefghijklmnopqrs…")
	})

	it("keeps the full ENP business address without ellipsis", () => {
		const longAddress =
			"Prince Tower, Tordesillas Street, Salcedo Village, Makati City, Metro Manila 1227"
		const stamp = JSON.parse(
			buildDoconchainStampJsonFromEnpRow(
				{
					prefix: "Atty.",
					firstName: "Alyssa",
					lastName: "Banatin",
					suffix: null,
					sealDisplayName: null,
					email: "alyssabanatin@gmail.com",
					rollNo: "80675",
					rollDate: null,
					npnCommissionNo: "NPN-2026-00036",
					commissionValidUntil: null,
					ptrNo: null,
					ptrLocation: null,
					ptrDate: null,
					ibpNo: null,
					ibpDate: null,
					ibpChapter: null,
					mcleNo: null,
					mclePeriod: null,
					mcleDate: null,
					mcleStatus: null,
					ulasCompliance: null,
					notaryAddress: longAddress,
				},
				{ layout: "presigned", sessionMode: "remote" }
			)
		) as { notary_info: { business_address: string; address: string } }

		expect(stamp.notary_info.business_address).toBe(longAddress)
		expect(stamp.notary_info.address).toBe(longAddress)
		expect(stamp.notary_info.business_address).not.toMatch(/…|\.\.\./)
	})

	it("builds live seal payload for REN/IEN plotting and signing", () => {
		const json = buildDoconchainStampJsonFromEnpRow(
			{
				prefix: "Atty.",
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				sealDisplayName: "Marrielle Bia M. Alindogan",
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: new Date("2018-06-05T12:00:00.000Z"),
				npnCommissionNo: "0771-25",
				commissionValidUntil: new Date("2025-03-13T12:00:00.000Z"),
				ptrNo: "6034312",
				ptrLocation: "Mandaluyong City",
				ptrDate: new Date("2025-09-30T12:00:00.000Z"),
				ibpNo: "583375",
				ibpDate: "Dec 18, 2024 (for 2025)",
				mcleNo: "123456",
				mclePeriod: "VIII",
				mcleDate: new Date("2025-09-30T12:00:00.000Z"),
				notaryAddress: "Uranus St Dreamland, Mandaluyong City",
			},
			{
				sessionMode: "in_person",
				layout: "live",
				publicAppUrl: "https://qlegal.example.com",
				notarialBook: {
					docNo: "56",
					pageNo: "56",
					bookNo: "6",
					seriesOf: "2026",
				},
			}
		)
		const stamp = JSON.parse(json) as {
			seal: { enp_name: string; enp_role_number: string; quanby_url: string }
			quanby_url: string
			notary_info: Record<string, string>
		}
		expect(stamp.seal.enp_name).toBe("Marrielle Bia M. Alindogan")
		expect(stamp.seal.enp_role_number).toBe("123456")
		expect(stamp.notary_info.atty_name).toBe("Marrielle Bia M. Alindogan")
		expect(stamp.notary_info.roll_no).toBe("123456")
		expect(stamp.notary_info.roll_no_date).toBe("5 June 2018")
		expect(stamp.notary_info.commission_no_valid_until).toBe("Valid until 13 March 2025")
		expect(stamp.notary_info.IBP_no).toBe("583375 | Dec 18, 2024 (for 2025)")
		expect(stamp.notary_info.IBP_no_date).toBe("Dec 18, 2024 (for 2025)")
		expect(stamp.notary_info.email_address).toBe("attyjocelyn@gmail.com")
		expect(stamp.notary_info.business_address).toBe("Uranus St Dreamland, Mandaluyong City")
		expect(stamp.notary_info.email).toBeUndefined()
		expect(stamp.notary_info.address).toBeUndefined()
		expect(stamp.notary_info.PTR_no).toBe("6034312 | 30 September 2025 | Mandaluyong City")
		expect(stamp.notary_info.PTR_no_date).toBe("09/30/2025")
		expect(stamp.notary_info.MCLE_no).toBe("123456 | 30 September 2025")
		expect(stamp.notary_info.MCLE_no_date_valid).toBe("09/30/2025")
		expect(stamp.notary_info.MCLE_no_date_until).toBe("")
		expect(stamp.notary_info.MCLE_no_period).toBe("VIII")
		expect(stamp.notary_info.ULAS_compliance).toBe("N/A")
		expect(stamp.notary_info.mode_of_notarization).toBe("IEN (In-Person Electronic Notarization)")
		expect(stamp.notary_info.edst_header).toBe("")
		expect((stamp as Record<string, unknown>).signers).toEqual([])
		expect((stamp as Record<string, unknown>).electronic_notary).toBeDefined()
		expect(stamp.notary_info.doc_no).toBe("56")
		expect(stamp.notary_info.page_no).toBe("56")
		expect(stamp.notary_info.book_no).toBe("6")
		expect(stamp.notary_info.series_of).toBe("2026")
		expect(stamp.notary_info.quanby_url).toBe(
			buildDoconchainCommissionStatusUrl({
				publicAppUrl: "https://qlegal.example.com",
				commissionNo: "0771-25",
				rollNo: "123456",
			})
		)
		expect(stamp.quanby_url).toBe(stamp.notary_info.quanby_url)
		expect(stamp.seal.quanby_url).toBe(stamp.notary_info.quanby_url)
		expect(stamp.notary_info.entry_number).toBeUndefined()
	})

	it("formats jurat certificate timestamps in Philippine time", () => {
		const at = new Date("2026-08-18T02:24:15.000Z")
		expect(formatDcDigitallySignedAt(at)).toBe("18 August 2026 / 10:24:15 (UTC+8:00)")
		expect(formatDcJuratDateSigned(at)).toBe("18th day of August, 2026")
		expect(formatDcJuratDateSigned(new Date("2026-08-01T04:00:00.000Z"))).toBe(
			"1st day of August, 2026"
		)
		expect(formatDcJuratDateSigned(new Date("2026-08-12T04:00:00.000Z"))).toBe(
			"12th day of August, 2026"
		)
		expect(formatDcEdstPaidAt(new Date("2026-08-18T02:31:00.000Z"))).toBe("18.Aug.2026 10.31")
	})

	it("adds electronic_notary, signers and eDST for the Affidavit with Jurat template", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: null,
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "34864565256",
				commissionValidUntil: new Date("2027-12-31T12:00:00.000Z"),
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{
				sessionMode: "remote",
				layout: "live",
				electronicNotary: {
					signedAt: new Date("2026-08-18T02:24:15.000Z"),
					ipLocation: "Mandaue City, Cebu, Philippines",
				},
				signers: [
					{
						name: "Cristina M. Delgado",
						email: "cristina@gmail.com",
						validIdType: "Philippine Passport",
						validIdNumber: "P8812034C",
						idDateOfIssuance: new Date("2024-04-22T12:00:00.000Z"),
						idPlaceOfIssuance: "DFA Cebu",
					},
				],
				edst: {
					header: "eDST PAID",
					amountPhp: 63000,
					atcCode: "DS200",
					documentType: "Affidavit of Loss",
					transactionNo: "25-0000184-0000417",
					paidAt: new Date("2026-08-18T02:31:00.000Z"),
				},
			}
		)
		const stamp = JSON.parse(json) as {
			electronic_notary: Record<string, string>
			notary_info: Record<string, string>
			signers: Record<string, string>[]
		}
		expect(stamp.electronic_notary).toEqual({
			signed_at: "18 August 2026 / 10:24:15 (UTC+8:00)",
			ip_location: "Mandaue City, Cebu, Philippines",
			date_signed: "18th day of August, 2026",
		})
		expect(stamp.signers).toEqual([
			{
				type: "signer",
				signer_name: "Cristina M. Delgado",
				valid_id_type: "Philippine Passport",
				valid_id_number: "P8812034C",
				id_date_of_issuance: "04/22/2024",
				id_place_of_issuance: "DFA Cebu",
				email: "cristina@gmail.com",
			},
		])
		expect(stamp.notary_info.commission_no_valid_until).toBe("Valid until 31 December 2027")

		expect(stamp.notary_info.mode_of_notarization).toBe("REN (Remote Electronic Notarization)")
		expect(stamp.notary_info.edst_header).toBe("eDST PAID")
		expect(stamp.notary_info.edst_amount_paid).toBe("PHP 63,000.00")
		expect(stamp.notary_info.edst_transaction_no).toBe("25-0000184-0000417")
		expect(stamp.notary_info.edst_payment_datetime).toBe("18.Aug.2026 10.31")
		expect(stamp.notary_info.edst_atc_code).toBe("DS200")
		expect(stamp.notary_info.edst_document_type).toBe("Affidavit of Loss")
		expect(stamp.notary_info.edst_amount_paid_2).toBe("")
		expect(stamp.notary_info.edst_atc_code_2).toBe("")
		expect(stamp).not.toHaveProperty("description")
	})

	it("collapses identical shared stamps to one certificate amount equal to the total", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: null,
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "34864565256",
				commissionValidUntil: null,
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{
				sessionMode: "remote",
				layout: "live",
				edst: {
					header: "eDST PAID",
					documentType: "Deed of Absolute Sale",
					transactionNo: "25-0000184-0000417",
					paidAt: new Date("2026-08-18T02:31:00.000Z"),
					stamps: [
						{ amountPhp: 30, atcCode: "DS114" },
						{ amountPhp: 30, atcCode: "DS114" },
					],
				},
			}
		)
		const stamp = JSON.parse(json) as { notary_info: Record<string, string> }
		expect(stamp.notary_info.edst_amount_paid).toBe("PHP 60.00")
		expect(stamp.notary_info.edst_atc_code).toBe("DS114")
		expect(stamp.notary_info.edst_amount_paid_2).toBe("")
		expect(stamp.notary_info.edst_atc_code_2).toBe("")
		expect(stamp.notary_info.edst_transaction_no).toBe("25-0000184-0000417")
	})

	it("sets a distinct amount and ATC for each eDST stamp when count is 2+", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: null,
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "34864565256",
				commissionValidUntil: null,
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{
				sessionMode: "remote",
				layout: "live",
				edst: {
					header: "eDST PAID",
					documentType: "Deed of Absolute Sale",
					transactionNo: "25-0000184-0000417",
					paidAt: new Date("2026-08-18T02:31:00.000Z"),
					stamps: [
						{ amountPhp: 30, atcCode: "DS2114" },
						{ amountPhp: 45, atcCode: "DS0100" },
					],
				},
			}
		)
		const stamp = JSON.parse(json) as { notary_info: Record<string, string> }
		expect(stamp.notary_info.edst_header).toBe("eDST PAID")
		expect(stamp.notary_info.edst_amount_paid).toBe("PHP 30.00")
		expect(stamp.notary_info.edst_atc_code).toBe("DS2114")
		expect(stamp.notary_info.edst_amount_paid_2).toBe("PHP 45.00")
		expect(stamp.notary_info.edst_atc_code_2).toBe("DS0100")
		expect(stamp.notary_info.edst_amount_paid_3).toBe("")
		expect(stamp.notary_info.edst_atc_code_3).toBe("")
		expect(stamp.notary_info.edst_transaction_no).toBe("25-0000184-0000417")
		expect(stamp.notary_info.edst_payment_datetime).toBe("18.Aug.2026 10.31")
		expect(stamp.notary_info.edst_document_type).toBe("Deed of Absolute Sale")
	})

	it("defaults blank signer ID type and number to N/A", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: null,
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "34864565256",
				commissionValidUntil: new Date("2027-12-31T12:00:00.000Z"),
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{
				sessionMode: "remote",
				layout: "live",
				signers: [
					{
						name: "Guest Affiant",
						email: "guest@example.com",
						validIdType: null,
						validIdNumber: "   ",
						idDateOfIssuance: null,
						idPlaceOfIssuance: null,
					},
				],
			}
		)
		const stamp = JSON.parse(json) as { signers: Record<string, string>[] }
		expect(stamp.signers).toEqual([
			{
				type: "signer",
				signer_name: "Guest Affiant",
				valid_id_type: "N/A",
				valid_id_number: "N/A",
				id_date_of_issuance: "",
				id_place_of_issuance: "",
				email: "guest@example.com",
			},
		])
	})

	it("includes certificate description and additional texts when a template is selected", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: null,
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "34864565256",
				commissionValidUntil: null,
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{
				layout: "live",
				title: "AFFIRMATION OR OATH",
				certificate: {
					mainText: "BEFORE ME",
					additionalTexts: ["Known to me.", ""],
				},
			}
		)
		const stamp = JSON.parse(json) as {
			title: string
			description: { main_text: string }
			additional_texts: string[]
		}
		expect(stamp.title).toBe("AFFIRMATION OR OATH")
		expect(stamp.description).toEqual({ main_text: "BEFORE ME" })
		expect(stamp.additional_texts).toEqual(["Known to me."])
	})

	it("always sends electronic_notary, signers and eDST keys on the live layout", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: null,
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "34864565256",
				commissionValidUntil: null,
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{ sessionMode: "remote", layout: "live" }
		)
		const stamp = JSON.parse(json) as {
			electronic_notary: Record<string, string>
			notary_info: Record<string, string>
			signers: unknown[]
		}
		expect(stamp.electronic_notary.signed_at).toMatch(/\(UTC\+8:00\)$/)
		expect(stamp.electronic_notary.ip_location).toBe("")
		expect(stamp.signers).toEqual([])
		expect(stamp.notary_info).toMatchObject({
			edst_header: "",
			edst_amount_paid: "",
			edst_transaction_no: "",
			edst_payment_datetime: "",
			edst_atc_code: "",
			edst_document_type: "",
			edst_amount_paid_2: "",
			edst_atc_code_2: "",
		})
	})

	it("builds presigned seal footer from ENP profile fields", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: "Atty.",
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "94942",
				rollDate: new Date("2018-06-05T12:00:00.000Z"),
				npnCommissionNo: "0771-25",
				commissionValidUntil: new Date("2025-03-13T12:00:00.000Z"),
				ptrNo: "6034312",
				ptrLocation: "Mandaluyong City",
				ptrDate: new Date("2025-09-30T12:00:00.000Z"),
				ibpNo: "583375",
				ibpDate: "Dec 18, 2024 (for 2025)",
				mcleNo: "123456",
				mclePeriod: "Valid until 12/30/2026",
				mcleDate: new Date("2025-09-30T12:00:00.000Z"),
				notaryAddress: "Uranus St Dreamland, Mandaluyong City",
			},
			{
				sessionMode: "in_person",
				layout: "presigned",
				publicAppUrl: "https://qlegal.example.com",
				entryNumber: "561-001-04-2026",
				notarialBook: {
					docNo: "1",
					pageNo: "1",
					bookNo: "561",
					seriesOf: "2026",
				},
			}
		)
		const stamp = JSON.parse(json) as {
			seal: { enp_name: string; enp_role_number: string; quanby_url: string }
			quanby_url: string
			notary_info: Record<string, string>
		}
		expect(
			formatEnpSealName({
				prefix: "Atty.",
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
			})
		).toBe("Jocelyn Isanan Racho")
		expect(
			formatEnpSealName({
				prefix: "Atty.",
				firstName: "Marrielle",
				lastName: "Alindogan",
				suffix: null,
				sealDisplayName: "Marrielle Bia M. Alindogan",
			})
		).toBe("Marrielle Bia M. Alindogan")
		expect(stamp.seal.enp_name).toBe("Jocelyn Isanan Racho")
		expect(stamp.seal.enp_role_number).toBe("94942")
		expect(stamp.notary_info.atty_name).toBe("Jocelyn Isanan Racho")
		expect(stamp.notary_info.roll_no).toBe("94942")
		expect(stamp.notary_info.roll_no_date).toBe("5 June 2018")
		expect(stamp.notary_info.commission_no_valid_until).toBe("Valid until 13 March 2025")
		expect(stamp.notary_info.IBP_no).toBe("583375 | Dec 18, 2024 (for 2025)")
		expect(stamp.notary_info.IBP_no_date).toBe("Dec 18, 2024 (for 2025)")
		expect(stamp.notary_info.email_address).toBe("attyjocelyn@gmail.com")
		expect(stamp.notary_info.business_address).toBe("Uranus St Dreamland, Mandaluyong City")
		expect(stamp.notary_info.email).toBe("attyjocelyn@gmail.com")
		expect(stamp.notary_info.address).toBe("Uranus St Dreamland, Mandaluyong City")
		expect(stamp.notary_info.PTR_no).toBe("6034312 | 30 September 2025 | Mandaluyong City")
		expect(stamp.notary_info.PTR_no_date).toBe("09/30/2025")
		expect(stamp.notary_info.MCLE_no).toBe("123456 | 30 September 2025")
		expect(stamp.notary_info.MCLE_no_date_valid).toBe("09/30/2025")
		expect(stamp.notary_info.MCLE_no_date_until).toBe("12/30/2026")
		expect(stamp.notary_info.MCLE_no_period).toBe("Valid until 12/…")
		expect(stamp.notary_info.mode_of_notarization).toBe("IEN (In-Person Electronic Notarization)")
		expect(stamp.notary_info.doc_no).toBe("1")
		expect(stamp.notary_info.page_no).toBe("1")
		expect(stamp.notary_info.book_no).toBe("561")
		expect(stamp.notary_info.series_of).toBe("2026")
		expect(stamp.notary_info.entry_number).toBe("561-001-04-2026")
		expect(stamp.notary_info.notarial_entry_number).toBe("561-001-04-2026")
		expect(stamp.notary_info.quanby_url).toBe(
			buildDoconchainCommissionStatusUrl({
				publicAppUrl: "https://qlegal.example.com",
				commissionNo: "0771-25",
				rollNo: "94942",
			})
		)
		expect(stamp.quanby_url).toBe(stamp.notary_info.quanby_url)
		expect(stamp.seal.quanby_url).toBe(stamp.notary_info.quanby_url)
	})

	it("matches live certificate detail lines for exempt ENP (presigned)", () => {
		const json = buildDoconchainDocumentStampJson(
			{
				prefix: "Atty.",
				firstName: "Mavis",
				lastName: "Montesor",
				suffix: null,
				email: "mavismontesor@gmail.com",
				rollNo: "12341",
				rollDate: new Date("2026-10-10T12:00:00.000Z"),
				npnCommissionNo: "0771-25",
				commissionValidUntil: new Date("2027-03-13T12:00:00.000Z"),
				ptrNo: "6034312",
				ptrLocation: "Mandaluyong City",
				ptrDate: new Date("2026-09-30T12:00:00.000Z"),
				ibpNo: "583375",
				ibpDate: "Dec 18, 2024 (for 2025)",
				mcleNo: "1234567",
				mclePeriod: "MCLE Exempt — Admitted to the Bar on 24 January 2025",
				mcleDate: new Date("2026-09-03T12:00:00.000Z"),
				notaryAddress: "DOSC Legazpi",
			},
			{ sessionMode: "remote", layout: "presigned" }
		)
		const stamp = JSON.parse(json) as { notary_info: Record<string, string> }
		expect(stamp.notary_info.email_address).toBe("mavismontesor@gmail.com")
		expect(stamp.notary_info.business_address).toBe("DOSC Legazpi")
		expect(stamp.notary_info.roll_no_date).toBe("10 October 2026")
		expect(stamp.notary_info.commission_no_valid_until).toBe("Valid until 13 March 2027")
		expect(stamp.notary_info.PTR_no).toBe("6034312 | 30 September 2026 | Mandaluyong City")
		expect(stamp.notary_info.IBP_no).toBe("583375 | Dec 18, 2024 (for 2025)")
		expect(stamp.notary_info.IBP_no_date).toBe("Dec 18, 2024 (for 2025)")
		expect(stamp.notary_info.MCLE_no).toBe("Exempt | 3 September 2026")
		expect(stamp.notary_info.MCLE_no_date_valid).toBe("09/03/2026")
		expect(stamp.notary_info.MCLE_no_date_until).toBe("01/24/2025")
		expect(stamp.notary_info.MCLE_no_period).toBe("MCLE Exempt — A…")
		expect(stamp.notary_info.mode_of_notarization).toBe("REN (Remote Electronic Notarization)")
	})
})

describe("Create Project document_stamp", () => {
	it("keeps only the keys from the DocOnChain notarial template sample", () => {
		const sent = JSON.parse(
			toDoconchainCreateProjectStamp(
				JSON.stringify({
					seal: {
						type: "seal",
						enp_name: "Maria Crisma Editha de Luna Maxwell",
						enp_role_number: "00012165",
						quanby_url: "https://quanbyit.com/verify/enp-commission?commission=1&roll=2",
					},
					notary_info: {
						type: "notary",
						atty_name: "Jocelyn Isanan Racho",
						roll_no: "123456",
						commission_no: "34864565256",
						email: "attyjocelyn@gmail.com",
						address: "Uranus St",
						IBP_chapter: "Cebu",
						entry_number: "12",
						mode_of_notarization: "REN",
					},
					quanby_url: "https://quanbyit.com",
					title: "AFFIRMATION OR OATH",
					description: { main_text: "**BEFORE ME,**" },
					additional_texts: ["They are known to me."],
				})
			)
		) as {
			seal: Record<string, string>
			notary_info: Record<string, string>
			quanby_url?: string
			title?: string
			description: { main_text: string }
			additional_texts: string[]
		}

		expect(sent.seal).toEqual({
			type: "seal",
			enp_name: "Maria Crisma Editha de Luna Maxwell",
			enp_role_number: "00012165",
		})
		expect(sent.quanby_url).toBeUndefined()
		expect(sent.notary_info.quanby_url).toBe(
			"https://quanbyit.com/verify/enp-commission?commission=1&roll=2"
		)
		expect(sent.notary_info.email_address).toBe("attyjocelyn@gmail.com")
		expect(sent.notary_info.business_address).toBe("Uranus St")
		expect(sent.notary_info.mode_of_notarization).toBe("REN (Remote Electronic Notarization)")
		expect(sent.notary_info.IBP_chapter).toBeUndefined()
		expect(sent.notary_info.entry_number).toBeUndefined()
		expect(sent.title).toBe("AFFIRMATION OR OATH")
		expect(sent.description.main_text).toBe("**BEFORE ME,**")
		expect(sent.additional_texts).toEqual(["They are known to me."])
	})

	it("forwards per-stamp eDST amount and ATC slots through Create Project", () => {
		const raw = buildDoconchainDocumentStampJson(
			{
				prefix: null,
				firstName: "Jocelyn",
				lastName: "Isanan Racho",
				suffix: null,
				email: "attyjocelyn@gmail.com",
				rollNo: "123456",
				rollDate: null,
				npnCommissionNo: "34864565256",
				commissionValidUntil: null,
				ptrNo: null,
				ptrLocation: null,
				ptrDate: null,
				ibpNo: null,
				ibpDate: null,
				mcleNo: null,
				mclePeriod: null,
				mcleDate: null,
				notaryAddress: null,
			},
			{
				layout: "live",
				edst: {
					header: "eDST PAID",
					documentType: "SPA",
					transactionNo: "TXN-1",
					paidAt: new Date("2026-08-18T02:31:00.000Z"),
					stamps: [
						{ amountPhp: 30, atcCode: "DS2114" },
						{ amountPhp: 60, atcCode: "DS200" },
					],
				},
			}
		)
		const sent = JSON.parse(toDoconchainCreateProjectStamp(raw)) as {
			notary_info: Record<string, string>
		}
		expect(sent.notary_info.edst_amount_paid).toBe("PHP 30.00")
		expect(sent.notary_info.edst_atc_code).toBe("DS2114")
		expect(sent.notary_info.edst_amount_paid_2).toBe("PHP 60.00")
		expect(sent.notary_info.edst_atc_code_2).toBe("DS200")
	})
})
