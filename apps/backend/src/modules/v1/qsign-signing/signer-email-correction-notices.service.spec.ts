import type { EmailAdapter } from "@/services/email/email-adapter"

import { SignerEmailCorrectionNoticesService } from "./signer-email-correction-notices.service"

const ARGS = {
	oldEmail: "principal1@example.com",
	newEmail: "principal@example.com",
	recipientName: "Ada Lovelace",
	enpName: "Atty. Nora Reyes",
	documentTitle: "Special Power of Attorney",
	inviteUrl: "https://app.example/quicksign?recipientId=slot-1&inviteToken=s3cret-tok",
}

function serviceWith(send: jest.Mock) {
	return new SignerEmailCorrectionNoticesService({
		sendSignerEmailCorrectionNotice: send,
	} as unknown as EmailAdapter)
}

describe("SignerEmailCorrectionNoticesService (QUA-715)", () => {
	it("mails both addresses, with the link only to the corrected one", async () => {
		const send = jest.fn().mockResolvedValue(undefined)
		await expect(serviceWith(send).sendSignerEmailCorrectionNotices(ARGS)).resolves.toBe(true)

		expect(send).toHaveBeenCalledTimes(2)
		const byAddress = new Map(
			send.mock.calls.map(([to, payload]) => [to as string, payload as { text: string }])
		)
		expect(byAddress.get(ARGS.newEmail)?.text).toContain("inviteToken=s3cret-tok")
		expect(byAddress.get(ARGS.oldEmail)?.text).not.toContain("inviteToken")
		// The withdrawal notice must not name where the request went.
		expect(byAddress.get(ARGS.oldEmail)?.text).not.toContain(ARGS.newEmail)
	})

	it("reports failure instead of throwing, so a mail outage cannot undo the revocation", async () => {
		const send = jest.fn().mockRejectedValue(new Error("smtp down"))
		await expect(serviceWith(send).sendSignerEmailCorrectionNotices(ARGS)).resolves.toBe(false)
	})

	it("still mails the other address when one of the two fails", async () => {
		const send = jest
			.fn()
			.mockRejectedValueOnce(new Error("mailbox full"))
			.mockResolvedValueOnce(undefined)
		await expect(serviceWith(send).sendSignerEmailCorrectionNotices(ARGS)).resolves.toBe(false)
		// Settled, not raced: the second notice was attempted despite the first failing.
		expect(send).toHaveBeenCalledTimes(2)
	})

	it("keeps the invite secret out of the log line", async () => {
		const send = jest.fn().mockResolvedValue(undefined)
		const service = serviceWith(send)
		const logged: string[] = []
		jest
			.spyOn(
				(service as unknown as { log: { log: (message: string) => void } }).log,
				"log"
			)
			.mockImplementation(message => logged.push(String(message)))

		await service.sendSignerEmailCorrectionNotices(ARGS)
		expect(logged.join(" ")).not.toContain("s3cret-tok")
		expect(logged.join(" ")).toContain("inviteToken=REDACTED")
	})
})
