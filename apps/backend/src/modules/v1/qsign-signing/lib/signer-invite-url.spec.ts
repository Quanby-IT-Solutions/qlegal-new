import { redactInviteUrl, signerInviteUrl } from "./signer-invite-url"

const base = { appBaseUrl: "https://app.example", recipientId: "slot-1", inviteToken: "s3cret-tok" }

describe("signerInviteUrl", () => {
	it("points a meeting slot at the appointment ceremony with its document", () => {
		expect(
			signerInviteUrl({
				...base,
				appointmentId: "appt-1",
				quicksignProjectId: "project-1",
				documentFileObjectId: "file-1",
			})
		).toBe(
			"https://app.example/appointments/appt-1/qsign-sign?recipientId=slot-1&inviteToken=s3cret-tok&documentFileId=file-1"
		)
	})

	it("routes a standalone corrected invite through signup with the project preserved", () => {
		expect(
			signerInviteUrl({
				...base,
				appointmentId: null,
				quicksignProjectId: "project-1",
				documentFileObjectId: "file-1",
			})
		).toBe(
			"https://app.example/register?redirect=%2Fquicksign%3FrecipientId%3Dslot-1%26inviteToken%3Ds3cret-tok%26projectId%3Dproject-1"
		)
	})

	it("trims a trailing slash and escapes the appointment id", () => {
		const url = signerInviteUrl({
			...base,
			appBaseUrl: "https://app.example/",
			appointmentId: "appt/1",
			quicksignProjectId: "project-1",
		})
		expect(url.startsWith("https://app.example/appointments/appt%2F1/qsign-sign?")).toBe(true)
	})

	it("escapes a token that contains URL punctuation", () => {
		const url = signerInviteUrl({
			...base,
			inviteToken: "a+b/c=d&e",
			appointmentId: null,
			quicksignProjectId: "project-1",
		})
		const destination = new URL(new URL(url).searchParams.get("redirect")!, base.appBaseUrl)
		expect(destination.toString()).toContain("inviteToken=a%2Bb%2Fc%3Dd%26e")
		// The escaped token must not split into another query parameter.
		expect(destination.searchParams.get("inviteToken")).toBe("a+b/c=d&e")
	})
})

describe("redactInviteUrl", () => {
	it("redacts an opaque token nested in a signup return URL", () => {
		const url = signerInviteUrl({
			...base,
			appointmentId: null,
			quicksignProjectId: "project-1",
			inviteToken: "s3cret+tok/=",
		})
		const redacted = redactInviteUrl(url)
		expect(decodeURIComponent(redacted)).not.toContain("s3cret")
		expect(
			new URL(new URL(redacted).searchParams.get("redirect")!, base.appBaseUrl).searchParams.get(
				"inviteToken"
			)
		).toBe("REDACTED")
	})
	it("hides the secret but keeps the link readable for a log line", () => {
		const url = signerInviteUrl({
			...base,
			appointmentId: "appt-1",
			quicksignProjectId: "project-1",
			documentFileObjectId: "file-1",
		})
		const redacted = redactInviteUrl(url)
		expect(redacted).not.toContain("s3cret-tok")
		expect(redacted).toContain("inviteToken=REDACTED")
		expect(redacted).toContain("/appointments/appt-1/qsign-sign")
		expect(redacted).toContain("recipientId=slot-1")
	})

	it("leaves a link without a token alone", () => {
		expect(redactInviteUrl("https://app.example/quicksign?projectId=project-1")).toBe(
			"https://app.example/quicksign?projectId=project-1"
		)
	})
})
