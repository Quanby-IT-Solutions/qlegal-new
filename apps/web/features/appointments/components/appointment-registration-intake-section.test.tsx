import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { formatStaffOfwRegistrationNotes } from "@repo/contracts"

import { AppointmentRegistrationIntakeSection } from "./appointment-registration-intake-section"

describe("AppointmentRegistrationIntakeSection", () => {
	it("renders legal concern and parsed OFW registration fields", () => {
		const notes = formatStaffOfwRegistrationNotes({
			countryOfResidence: "United Arab Emirates",
			areasOfPractice: ["Labor & Employment Law"],
			legalConcern: "Unpaid final salary",
			phone1CountryCode: "+971",
			phone1: "501234567",
			phone1Messaging: "whatsapp",
			jobTitle: "Nurse",
			company: "Clinic LLC",
		})

		render(
			<AppointmentRegistrationIntakeSection
				description="Unpaid final salary and end-of-service benefits."
				notes={notes}
			/>
		)

		expect(screen.getByRole("heading", { name: "Registration details" })).toBeInTheDocument()
		expect(screen.getByText("Tell Us About Your Legal Concern")).toBeInTheDocument()
		expect(
			screen.getByText("Unpaid final salary and end-of-service benefits.")
		).toBeInTheDocument()
		expect(screen.getByText("Country of residence")).toBeInTheDocument()
		expect(screen.getByText("United Arab Emirates")).toBeInTheDocument()
		expect(screen.getByText("Area of practice")).toBeInTheDocument()
		expect(screen.getByText("Labor & Employment Law")).toBeInTheDocument()
		expect(screen.getByText("Phone 1")).toBeInTheDocument()
		expect(screen.getByText("+971 501234567 (WhatsApp)")).toBeInTheDocument()
		expect(screen.getByText("Job title")).toBeInTheDocument()
		expect(screen.getByText("Nurse")).toBeInTheDocument()
		expect(screen.getByText("Company")).toBeInTheDocument()
		expect(screen.getByText("Clinic LLC")).toBeInTheDocument()
	})

	it("renders nothing when description and notes are empty", () => {
		const { container } = render(
			<AppointmentRegistrationIntakeSection description={null} notes={null} />
		)
		expect(container).toBeEmptyDOMElement()
	})

	it("falls back to plain notes when the OFW header is missing", () => {
		render(
			<AppointmentRegistrationIntakeSection
				description={null}
				notes="Coordinator called the client."
			/>
		)
		expect(screen.getByText("Notes")).toBeInTheDocument()
		expect(screen.getByText("Coordinator called the client.")).toBeInTheDocument()
	})
})
