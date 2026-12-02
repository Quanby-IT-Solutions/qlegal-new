import {
	buildIenSessionEnpSignPath,
	enpSignsInIenSession,
	resolveEnpSignDocumentUrl,
} from "./ien-enp-sign-link"

describe("ien-enp-sign-link", () => {
	const legacy = "https://app.example/appointments/apt-1/ien-sign?documentFileId=file-1&role=enp"

	it("QSign in-person: the /ien-session deep link to the appointment, document and ENP signing", () => {
		expect(
			resolveEnpSignDocumentUrl({
				appBaseUrl: "https://app.example/",
				appointmentId: "apt-1",
				documentFileId: "file-1",
				signingProvider: "qsign",
				sessionMode: "in_person",
				legacyUrl: () => legacy,
			})
		).toBe(
			"https://app.example/ien-session?appointmentId=apt-1&documentFileId=file-1&action=enp-sign"
		)
	})

	it.each([
		["doconchain", "in_person"],
		[null, "in_person"],
		["qsign", "hybrid"],
		["qsign", "remote"],
		["qsign", null],
	])("keeps the old page for provider %s / session %s", (signingProvider, sessionMode) => {
		expect(enpSignsInIenSession({ signingProvider, sessionMode })).toBe(false)
		expect(
			resolveEnpSignDocumentUrl({
				appBaseUrl: "https://app.example",
				appointmentId: "apt-1",
				documentFileId: "file-1",
				signingProvider,
				sessionMode,
				legacyUrl: () => legacy,
			})
		).toBe(legacy)
	})

	it("encodes ids", () => {
		expect(buildIenSessionEnpSignPath("a b", "f&1")).toBe(
			"/ien-session?appointmentId=a+b&documentFileId=f%261&action=enp-sign"
		)
	})
})
