import { buildIenSigningTurnInviteEmail } from "./ien-signing-turn-invite-email"

describe("buildIenSigningTurnInviteEmail", () => {
	const base = {
		recipientName: "Software IT",
		enpName: "CLARENCE VEGA",
		documentTitle: "1AFFIDAVIT OF LOSS.pdf",
		notarizationTypeLabel: "Acknowledgment",
		joinSessionUrl: "https://app.example/appointments/apt-1/lobby",
		signDocumentUrl:
			"https://app.example/appointments/apt-1/ien-sign?documentFileId=file-1&role=witness",
	}

	it("makes the sign CTA the only primary action for witnesses (no lobby Join session)", () => {
		const { html, text } = buildIenSigningTurnInviteEmail({
			...base,
			role: "witness",
		})

		expect(html).toContain("Review and sign document")
		expect(html).toContain(base.signDocumentUrl.replace(/&/g, "&amp;"))
		expect(html).not.toContain("Join session")
		expect(html).not.toContain(base.joinSessionUrl)

		expect(text).toContain("Review and sign document:")
		expect(text).toContain(base.signDocumentUrl)
		expect(text).not.toContain("Join the session:")
		expect(text).not.toContain(base.joinSessionUrl)
	})

	it("uses the role-specific sign CTA as the primary button for principals", () => {
		const { html } = buildIenSigningTurnInviteEmail({
			...base,
			role: "principal",
			signDocumentUrl:
				"https://app.example/appointments/apt-1/ien-sign?documentFileId=file-1&role=principal",
		})

		expect(html).toContain("Verify presence &amp; sign document")
		expect(html).not.toContain("Join session")
	})

	it("tells the signer the same link is in QChat (SE-6)", () => {
		const { html, text } = buildIenSigningTurnInviteEmail({ ...base, role: "principal" })

		expect(text).toContain("Your session link is also in QChat")
		expect(html).toContain("Your session link is also in QChat")
	})
})
