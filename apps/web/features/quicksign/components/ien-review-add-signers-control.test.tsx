import { fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { describe, expect, it, vi } from "vitest"

import { IenReviewAddSignersControl } from "./ien-review-add-signers-control"

vi.mock("@/features/appointments/components/meeting/document/signer-management-modal", () => ({
	SignerManagementModal: (props: {
		isOpen: boolean
		participants: Array<{ displayName: string; email: string; signingStatus?: string }>
		onOpenChange: (open: boolean) => void
	}) =>
		props.isOpen ? (
			<div>
				<h2>Select Signers</h2>
				<p>Parties from this document</p>
				<ul>
					{props.participants.map(participant => (
						<li key={participant.email}>
							{participant.displayName}
							{participant.signingStatus === "pre_signed" ? " Presigned" : ""}
						</li>
					))}
				</ul>
			</div>
		) : null,
}))

const parties = [
	{
		partyIndex: 0,
		name: "chanosfdsa montesor",
		firstName: "chanosfdsa",
		lastName: "montesor",
		email: "chanomontesor@gmail.com",
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 1,
		name: "rfqwedasd ntjyukhjk",
		firstName: "rfqwedasd",
		lastName: "ntjyukhjk",
		email: "luketest01@yopmail.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 2,
		name: "zcxzcxzcx",
		firstName: "zcxzcxzcx",
		lastName: ".",
		email: "clienttestaccount@yopmail.com",
		role: "client" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-11-01",
		signedLocation: "Cebu",
	},
]

describe("IenReviewAddSignersControl", () => {
	it("opens the shared REN signer modal from the IEN plot card control", () => {
		render(
			<IenReviewAddSignersControl
				parties={parties}
				party0Email="chanomontesor@gmail.com"
				enp={{
					userId: "enp-1",
					email: "christianenp@yopmail.com",
					firstName: "Christian",
					lastName: "ENP",
					displayName: "Christian ENP",
				}}
				savedEmails={[]}
				onSave={vi.fn()}
			/>
		)
		expect(screen.getByRole("button", { name: /add signers/i })).toBeInTheDocument()
		expect(screen.getByText(/2 still need to sign/i)).toBeInTheDocument()
		expect(screen.getByText(/1 already signed \(Viewer\)/i)).toBeInTheDocument()
		expect(screen.queryByText("Select Signers")).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: /add signers/i }))
		expect(screen.getByText("Select Signers")).toBeInTheDocument()
		expect(screen.getByText("Christian ENP")).toBeInTheDocument()
		expect(screen.getByText("chanosfdsa montesor")).toBeInTheDocument()
		expect(screen.getByText("rfqwedasd ntjyukhjk")).toBeInTheDocument()
		expect(screen.getByText(/zcxzcxzcx \./)).toBeInTheDocument()
		expect(screen.getByText(/Presigned/)).toBeInTheDocument()
	})
})
