import { describe, expect, it } from "vitest"

import { formatAppointmentTitleDisplay } from "./format-appointment-title"

describe("formatAppointmentTitleDisplay", () => {
	it("humanizes screaming snake filenames", () => {
		expect(
			formatAppointmentTitleDisplay(
				"NOTARY_DOCS_CONTRACT_FORM_BID_SECURING_DECLARATION_OMNIBUS_SWORN_STATEMENT"
			)
		).toBe("Notary Docs Contract Form Bid Securing Declaration Omnibus Sworn Statement")
	})

	it("strips pdf extensions from encoded names", () => {
		expect(formatAppointmentTitleDisplay("AFFIDAVIT_OF_LOSS.pdf")).toBe("Affidavit of Loss")
	})

	it("leaves normal readable titles alone", () => {
		expect(formatAppointmentTitleDisplay("Document notarization")).toBe("Document notarization")
		expect(formatAppointmentTitleDisplay("1Affidavit of Loss")).toBe("1Affidavit of Loss")
	})
})
