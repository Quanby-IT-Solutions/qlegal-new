import {
	extractExpiryDateFromLogs,
	extractExpiryDateFromOcr,
	extractIdCountryFromLogs,
	extractIdCountryFromOcr,
	extractIdNationalityFromOcr,
	extractIdTypeFromLogs,
	extractLegalNameFromLogs,
	extractLegalNameFromOcr,
	findExpiryDateInNode,
	normalizeExpiryToYmd,
	parseFullNameToLegalParts,
	pickOcrFieldsFromLogs,
} from "./hyperverge-kyc-ocr"

describe("hyperverge-kyc-ocr", () => {
	describe("normalizeExpiryToYmd", () => {
		it("accepts ISO YYYY-MM-DD", () => {
			expect(normalizeExpiryToYmd("2030-05-15")).toBe("2030-05-15")
			expect(normalizeExpiryToYmd("2030-05-15T00:00:00Z")).toBe("2030-05-15")
		})

		it("parses DD-MM-YYYY when day > 12", () => {
			expect(normalizeExpiryToYmd("13-08-2035")).toBe("2035-08-13")
		})

		it("parses DD/MM/YYYY when day > 12", () => {
			expect(normalizeExpiryToYmd("25/12/2030")).toBe("2030-12-25")
		})

		it("parses ambiguous slash dates with month-first when second part > 12", () => {
			expect(normalizeExpiryToYmd("05/25/2030")).toBe("2030-05-25")
		})

		it("parses ambiguous slash/dash dates as DD/MM/YYYY (HyperVerge OCR)", () => {
			expect(normalizeExpiryToYmd("09-08-2029")).toBe("2029-08-09")
			expect(normalizeExpiryToYmd("09/08/2029")).toBe("2029-08-09")
			expect(normalizeExpiryToYmd("04/09/2030")).toBe("2030-09-04")
			expect(normalizeExpiryToYmd("04-09-2030")).toBe("2030-09-04")
		})

		it("rejects invalid values", () => {
			expect(normalizeExpiryToYmd("")).toBeNull()
			expect(normalizeExpiryToYmd("not-a-date")).toBeNull()
			expect(normalizeExpiryToYmd("32/13/2030")).toBeNull()
		})
	})

	describe("extractExpiryDateFromOcr", () => {
		it("reads common expiry field aliases", () => {
			expect(extractExpiryDateFromOcr({ expiryDate: "2031-01-20" })).toBe("2031-01-20")
			expect(extractExpiryDateFromOcr({ date_of_expiry: "15/06/2029" })).toBe("2029-06-15")
			expect(extractExpiryDateFromOcr({ doe: "13-08-2035" })).toBe("2035-08-13")
			expect(extractExpiryDateFromOcr({ validUntil: { value: "2030-12-31" } })).toBe("2030-12-31")
		})

		it("returns null when no expiry field", () => {
			expect(extractExpiryDateFromOcr({ firstName: "Jane" })).toBeNull()
		})

		it("prefers raw DD/MM date over conflicting ISO day/month swap", () => {
			expect(
				extractExpiryDateFromOcr({
					expiryDate: {
						rawValue: "09-08-2029",
						value: "2029-09-08",
					},
				})
			).toBe("2029-08-09")
		})

		it("prefers slash/dash date when ISO and raw disagree on ambiguous month/day", () => {
			expect(
				extractExpiryDateFromOcr({
					date_of_expiry: "09-08-2029",
					doe: "2029-09-08",
				})
			).toBe("2029-08-09")
		})

		it("keeps ISO when it is the only candidate", () => {
			expect(extractExpiryDateFromOcr({ expiryDate: "2030-09-04" })).toBe("2030-09-04")
		})
	})

	describe("findExpiryDateInNode", () => {
		it("reads expiry from key-value detail arrays", () => {
			expect(
				findExpiryDateInNode([
					{ fieldName: "first_name", value: "Jane" },
					{ name: "date_of_expiry", value: "2030-08-09" },
				])
			).toBe("2030-08-09")
		})
	})

	describe("extractExpiryDateFromLogs", () => {
		it("reads HyperVerge userDetails.doe when fieldsExtracted has no expiry", () => {
			const logs = {
				status: "success",
				result: {
					applicationStatus: "auto_approved",
					userDetails: { doe: "13-08-2035", fullName: "JANE DOE" },
					results: [
						{
							module: "ID Card Validation front",
							fieldsExtracted: { fullName: "JANE DOE" },
						},
					],
				},
			}
			expect(extractExpiryDateFromLogs(logs)).toBe("2035-08-13")
		})

		it("ignores invalidDateOfExpiry flags", () => {
			expect(findExpiryDateInNode({ invalidDateOfExpiry: "no", doe: "13-08-2035" })).toBe(
				"2035-08-13"
			)
		})
	})

	describe("extractIdCountryFromOcr", () => {
		it("reads countryCode / countryId / nationality", () => {
			expect(extractIdCountryFromOcr({ countryCode: { value: "TWN" } })).toBe("TWN")
			expect(extractIdCountryFromOcr({ countryId: "twn" })).toBe("twn")
			expect(extractIdCountryFromOcr({ nationality: { value: "REPUBLIC OF CHINA" } })).toBe(
				"REPUBLIC OF CHINA"
			)
		})

		it("reads issuing state from passport MRZ", () => {
			expect(
				extractIdCountryFromOcr({
					mrzString: {
						value:
							"P<TWNLEE<<CHAO<CHIN<<<<<<<<<<<<<<<<<<<<<<<<<3601961039TWN7102062M3112098L120680522<<<<96",
					},
				})
			).toBe("TWN")
		})

		it("reads nested userDetails on persisted ocr_json", () => {
			expect(
				extractIdCountryFromOcr({
					modules: [],
					userDetails: { countryId: "twn", idType: "passport" },
				})
			).toBe("twn")
		})
	})

	describe("extractIdNationalityFromOcr", () => {
		it("returns printed nationality", () => {
			expect(
				extractIdNationalityFromOcr({ nationality: { value: "REPUBLIC OF CHINA" } })
			).toBe("REPUBLIC OF CHINA")
		})
	})

	describe("extractIdCountryFromLogs", () => {
		it("reads userDetails.countryId when module OCR has no country", () => {
			const logs = {
				status: "success",
				result: {
					userDetails: { countryId: "twn", idType: "passport" },
					results: [
						{
							module: "id_validation",
							fieldsExtracted: { documentType: "passport" },
						},
					],
				},
			}
			expect(extractIdCountryFromLogs(logs)).toBe("twn")
		})
	})

	describe("extractIdTypeFromLogs", () => {
		it("reads document type from OCR fields", () => {
			const logs = {
				status: "success",
				result: {
					results: [
						{
							module: "id_validation",
							fieldsExtracted: {
								documentType: "passport",
							},
						},
					],
				},
			}
			expect(extractIdTypeFromLogs(logs)).toBe("passport")
		})

		it("infers ID type from specific module name when OCR has no type field", () => {
			const logs = {
				status: "success",
				result: {
					results: [
						{ module: "philippines_drivers_license", fieldsExtracted: { fullName: "DOE" } },
					],
				},
			}
			expect(extractIdTypeFromLogs(logs)).toBe("philippines_drivers_license")
		})

		it("ignores generic HyperVerge validation module names", () => {
			const logs = {
				status: "success",
				result: {
					results: [
						{
							module: "ID Card Validation front",
							fieldsExtracted: { fullName: "Christian Montesor" },
						},
					],
				},
			}
			expect(extractIdTypeFromLogs(logs)).toBeNull()
		})
	})

	describe("pickOcrFieldsFromLogs", () => {
		it("extracts fieldsExtracted from id module results", () => {
			const logs = {
				status: "success",
				result: {
					results: [
						{
							module: "id_validation",
							fieldsExtracted: {
								expiryDate: "2032-03-01",
								fullName: "DOE, JANE",
							},
						},
					],
				},
			}
			const ocr = pickOcrFieldsFromLogs(logs)
			expect(ocr).toEqual({
				expiryDate: "2032-03-01",
				fullName: "DOE, JANE",
			})
			expect(extractExpiryDateFromOcr(ocr!)).toBe("2032-03-01")
		})

		it("extracts fieldsExtracted from /v1/output details.attempts", () => {
			const logs = {
				status: "success",
				result: {
					applicationStatus: "auto_approved",
					details: [
						{
							module: "ID Card Validation front",
							moduleId: "module_id",
							attempts: [
								{
									ocr: {
										details: {
											fieldsExtracted: {
												fullName: { value: "DOE, JANE" },
												dateOfExpiry: { value: "2032-03-01" },
											},
										},
									},
								},
							],
						},
					],
				},
			}
			expect(extractLegalNameFromLogs(logs)).toEqual({
				firstName: "JANE",
				middleName: "",
				lastName: "DOE",
				displayName: "DOE, JANE",
			})
			expect(extractExpiryDateFromLogs(logs)).toBe("2032-03-01")
		})

		it("prefers raw DD/MM expiry over conflicting ISO from nested OCR object", () => {
			const logs = {
				status: "success",
				result: {
					applicationStatus: "auto_approved",
					details: [
						{
							module: "ID Card Validation front",
							attempts: [
								{
									ocr: {
										details: {
											fieldsExtracted: {
												dateOfExpiry: {
													rawValue: "09-08-2029",
													value: "2029-09-08",
												},
											},
										},
									},
								},
							],
						},
					],
				},
			}
			expect(extractExpiryDateFromLogs(logs)).toBe("2029-08-09")
		})
	})

	describe("parseFullNameToLegalParts", () => {
		it("parses PH LAST, FIRST MIDDLE", () => {
			expect(parseFullNameToLegalParts("DOE, JANE A")).toEqual({
				firstName: "JANE",
				middleName: "A",
				lastName: "DOE",
				displayName: "JANE A DOE",
			})
		})

		it("keeps multi-word given names in firstName for comma form", () => {
			expect(parseFullNameToLegalParts("SOLMIRANO, F ALFONTINO ABARQUEZ")).toEqual({
				firstName: "F ALFONTINO",
				middleName: "ABARQUEZ",
				lastName: "SOLMIRANO",
				displayName: "F ALFONTINO ABARQUEZ SOLMIRANO",
			})
		})

		it("keeps multi-word given names with middle initial in comma form", () => {
			expect(parseFullNameToLegalParts("DOE, JUAN MIGUEL A")).toEqual({
				firstName: "JUAN MIGUEL",
				middleName: "A",
				lastName: "DOE",
				displayName: "JUAN MIGUEL A DOE",
			})
		})

		it("parses western FIRST MIDDLE LAST", () => {
			expect(parseFullNameToLegalParts("Jane A Doe")).toEqual({
				firstName: "Jane",
				middleName: "A",
				lastName: "Doe",
				displayName: "Jane A Doe",
			})
		})

		it("keeps multi-word given names in firstName for space form", () => {
			expect(parseFullNameToLegalParts("F Alfontino Abarquez Solmirano")).toEqual({
				firstName: "F Alfontino",
				middleName: "Abarquez",
				lastName: "Solmirano",
				displayName: "F Alfontino Abarquez Solmirano",
			})
		})

		it("keeps compound DE LA middle name with multi-word given names", () => {
			expect(parseFullNameToLegalParts("KIM IAN DE LA RAMA SABALBERINO")).toEqual({
				firstName: "KIM IAN",
				middleName: "DE LA RAMA",
				lastName: "SABALBERINO",
				displayName: "KIM IAN DE LA RAMA SABALBERINO",
			})
		})

		it("keeps compound DE LA middle name in comma form", () => {
			expect(parseFullNameToLegalParts("SABALBERINO, KIM IAN DE LA RAMA")).toEqual({
				firstName: "KIM IAN",
				middleName: "DE LA RAMA",
				lastName: "SABALBERINO",
				displayName: "KIM IAN DE LA RAMA SABALBERINO",
			})
		})

		it("keeps DEL compound middle name", () => {
			expect(parseFullNameToLegalParts("JUAN DEL ROSARIO CRUZ")).toEqual({
				firstName: "JUAN",
				middleName: "DEL ROSARIO",
				lastName: "CRUZ",
				displayName: "JUAN DEL ROSARIO CRUZ",
			})
		})

		it("parses two-token FIRST LAST", () => {
			expect(parseFullNameToLegalParts("JANE DOE")).toEqual({
				firstName: "JANE",
				middleName: "",
				lastName: "DOE",
				displayName: "JANE DOE",
			})
		})

		it("rejects placeholders", () => {
			expect(parseFullNameToLegalParts("N/A")).toBeNull()
			expect(parseFullNameToLegalParts("-")).toBeNull()
		})
	})

	describe("extractLegalNameFromOcr / extractLegalNameFromLogs", () => {
		it("prefers OCR fullName over structured first/middle/last for displayName", () => {
			expect(
				extractLegalNameFromOcr({
					first_name: "Jane",
					middle_name: "A",
					last_name: "Doe",
					fullName: "CLARENCE BALLERAS VEGA",
				})
			).toEqual({
				firstName: "CLARENCE",
				middleName: "BALLERAS",
				lastName: "VEGA",
				displayName: "CLARENCE BALLERAS VEGA",
			})
		})

		it("derives parts from PH fullName when OCR fullName is present", () => {
			expect(
				extractLegalNameFromOcr({
					firstName: "F",
					middleName: "Alfontino Abarquez",
					lastName: "Solmirano",
					fullName: "F Alfontino Abarquez Solmirano",
				})
			).toEqual({
				firstName: "F Alfontino",
				middleName: "Abarquez",
				lastName: "Solmirano",
				displayName: "F Alfontino Abarquez Solmirano",
			})
		})

		it("keeps OCR fullName as displayName with compound DE LA middle", () => {
			expect(
				extractLegalNameFromOcr({
					firstName: "KIM",
					middleName: "IAN DE LA RAMA",
					lastName: "SABALBERINO",
					fullName: "KIM IAN DE LA RAMA SABALBERINO",
				})
			).toEqual({
				firstName: "KIM IAN",
				middleName: "DE LA RAMA",
				lastName: "SABALBERINO",
				displayName: "KIM IAN DE LA RAMA SABALBERINO",
			})
		})

		it("uses OCR fullName string as displayName even when LAST, GIVEN format", () => {
			expect(extractLegalNameFromOcr({ fullName: "DOE, JANE" })).toEqual({
				firstName: "JANE",
				middleName: "",
				lastName: "DOE",
				displayName: "DOE, JANE",
			})
		})

		it("falls back to structured parts when fullName missing", () => {
			expect(
				extractLegalNameFromOcr({
					first_name: "Jane",
					middle_name: "A",
					last_name: "Doe",
				})
			).toEqual({
				firstName: "Jane",
				middleName: "A",
				lastName: "Doe",
				displayName: "Jane A Doe",
			})
		})

		it("returns null when no usable name", () => {
			expect(extractLegalNameFromOcr({ expiryDate: "2030-01-01" })).toBeNull()
			expect(extractLegalNameFromOcr({ fullName: "null" })).toBeNull()
		})

		it("reads name from logs fieldsExtracted", () => {
			const logs = {
				status: "success",
				result: {
					results: [
						{
							module: "id_validation",
							fieldsExtracted: { fullName: "Christian Montesor" },
						},
					],
				},
			}
			expect(extractLegalNameFromLogs(logs)).toEqual({
				firstName: "Christian",
				middleName: "",
				lastName: "Montesor",
				displayName: "Christian Montesor",
			})
		})
	})
})
