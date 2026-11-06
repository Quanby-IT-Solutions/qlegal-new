import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { AppointmentCancellationDetails } from "./appointment-cancellation-details"

describe("AppointmentCancellationDetails", () => {
	it("renders actor, timestamp, and Other explanation safely", () => {
		render(
			<AppointmentCancellationDetails
				appointment={{
					status: "cancelled",
					cancelledBy: "client",
					cancelReasonCode: "other",
					updatedAt: new Date("2026-11-06T12:00:00.000Z"),
					declineReason: "Client chose <this> explanation",
				}}
			/>
		)

		expect(screen.getByText("Client chose <this> explanation")).toBeVisible()
		expect(screen.getByText("Client")).toBeVisible()
		expect(screen.getByText(/Other — explanation provided above/)).toBeVisible()
		expect(screen.getByRole("time")).toHaveAttribute("datetime", "2026-11-06T12:00:00.000Z")
		expect(screen.getByText(/11\/06\/2026|06\/11\/2026|2026/)).toBeVisible()
	})

	it("shows Expensive reason for ENP cancellations", () => {
		render(
			<AppointmentCancellationDetails
				appointment={{
					status: "cancelled",
					cancelledBy: "enp",
					cancelReasonCode: "expensive",
					updatedAt: new Date("2026-11-06T12:00:00.000Z"),
					declineReason: "Expensive",
				}}
			/>
		)

		expect(screen.getByText("Expensive")).toBeVisible()
		expect(screen.getByText("ENP")).toBeVisible()
		expect(screen.queryByText(/Other —/)).not.toBeInTheDocument()
	})

	it("hides when there is no saved reason", () => {
		const { container } = render(
			<AppointmentCancellationDetails
				appointment={{
					status: "cancelled",
					declineReason: " ",
					cancelledBy: "enp",
					cancelReasonCode: null,
					updatedAt: new Date("2026-11-06T12:00:00.000Z"),
				}}
			/>
		)
		expect(container).toBeEmptyDOMElement()
	})

	it("hides for non-cancelled appointments", () => {
		const { container } = render(
			<AppointmentCancellationDetails
				appointment={{
					status: "confirmed",
					declineReason: "Expensive",
					cancelledBy: "client",
					cancelReasonCode: "expensive",
					updatedAt: new Date("2026-11-06T12:00:00.000Z"),
				}}
			/>
		)
		expect(container).toBeEmptyDOMElement()
	})
})
