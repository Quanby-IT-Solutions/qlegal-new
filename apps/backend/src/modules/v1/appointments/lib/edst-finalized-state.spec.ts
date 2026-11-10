import {
	appointmentCountsAsCompleted,
	edstDocumentFinalized,
	edstSetFinalized,
	notarialCertificateRequired,
	quicksignCertificateFinalized,
	type EdstAppointmentCompletion,
	type EdstCertificateProject,
	type EdstFinalizedFile,
} from "./edst-finalized-state"

function appointment(
	overrides: Partial<EdstAppointmentCompletion> = {}
): EdstAppointmentCompletion {
	return {
		id: "apt-1",
		status: "in_session",
		kind: "quicksign",
		sessionMode: "in_person",
		enbSigningStatus: "not_started",
		...overrides,
	}
}

function project(overrides: Partial<EdstCertificateProject> = {}): EdstCertificateProject {
	return {
		id: "qs-1",
		documentFileObjectId: "file-1",
		appointmentId: "apt-1",
		status: "draft",
		completedAt: null,
		notarizedFileObjectId: null,
		...overrides,
	}
}

function file(overrides: Partial<EdstFinalizedFile> = {}): EdstFinalizedFile {
	return {
		fileObjectId: "file-1",
		documentType: "Affidavit of Loss",
		notarizationType: "acknowledgment",
		quicksignProjectId: "qs-1",
		...overrides,
	}
}

describe("edst finalized state", () => {
	it("treats an ended session and a finished IEN notarial book as completed", () => {
		expect(appointmentCountsAsCompleted(appointment({ status: "ended" }))).toBe(true)
		expect(
			appointmentCountsAsCompleted(
				appointment({ status: "in_session", enbSigningStatus: "completed" })
			)
		).toBe(true)
		expect(appointmentCountsAsCompleted(appointment({ status: "confirmed" }))).toBe(false)
		expect(
			appointmentCountsAsCompleted(
				appointment({
					status: "in_session",
					kind: "standard",
					sessionMode: "remote",
					enbSigningStatus: "completed",
				})
			)
		).toBe(false)
	})

	it("requires a dedicated certificate for acknowledgment, jurat, oath, and signature witnessing", () => {
		expect(notarialCertificateRequired({ notarizationType: "acknowledgment" })).toBe(true)
		expect(notarialCertificateRequired({ notarizationType: "jurat" })).toBe(true)
		expect(notarialCertificateRequired({ notarizationType: "oath_affirmation" })).toBe(true)
		expect(notarialCertificateRequired({ notarizationType: "signature_witnessing" })).toBe(true)
		expect(notarialCertificateRequired({ notarizationType: "copy_certification" })).toBe(false)
		expect(quicksignCertificateFinalized(project({ status: "completed" }))).toBe(true)
		expect(quicksignCertificateFinalized(project({ completedAt: new Date() }))).toBe(true)
		expect(quicksignCertificateFinalized(project({ notarizedFileObjectId: "pdf-1" }))).toBe(true)
		expect(quicksignCertificateFinalized(project())).toBe(false)
	})

	it("keeps an acknowledgment editable before the appointment and certificate are both done", () => {
		expect(
			edstDocumentFinalized({
				appointments: [appointment({ status: "confirmed" })],
				file: file(),
				projects: [project({ status: "completed", notarizedFileObjectId: "pdf-1" })],
			})
		).toBe(false)
		expect(
			edstDocumentFinalized({
				appointments: [appointment({ status: "ended" })],
				file: file(),
				projects: [project()],
			})
		).toBe(false)
	})

	it("locks an acknowledgment once the appointment is completed and its certificate is finalized", () => {
		expect(
			edstDocumentFinalized({
				appointments: [appointment({ status: "ended" })],
				file: file(),
				projects: [project({ status: "completed", notarizedFileObjectId: "pdf-1" })],
			})
		).toBe(true)
		expect(
			edstDocumentFinalized({
				appointments: [
					appointment({ id: "shell", status: "confirmed" }),
					appointment({ id: "signing", status: "in_session", enbSigningStatus: "completed" }),
				],
				file: file({ quicksignProjectId: "qs-copy" }),
				projects: [
					project({
						id: "qs-copy",
						documentFileObjectId: "copy-file",
						appointmentId: "signing",
						completedAt: new Date("2026-11-01T02:00:00.000Z"),
					}),
				],
			})
		).toBe(true)
	})

	it("locks an act with no dedicated certificate when the appointment is completed", () => {
		expect(
			edstDocumentFinalized({
				appointments: [appointment({ status: "ended" })],
				file: file({
					notarizationType: "copy_certification",
					documentType: "Certified true copy",
				}),
				projects: [project()],
			})
		).toBe(true)
	})

	it("keeps the card editable until every stamped file is finalized", () => {
		const appointments = [appointment({ status: "ended" })]
		const open = file({ fileObjectId: "file-2", quicksignProjectId: "qs-2" })
		expect(
			edstSetFinalized({
				appointments,
				files: [file(), open],
				projects: [project({ status: "completed", notarizedFileObjectId: "pdf-1" })],
			})
		).toBe(false)
		expect(
			edstSetFinalized({
				appointments,
				files: [file()],
				projects: [project({ status: "completed", notarizedFileObjectId: "pdf-1" })],
			})
		).toBe(true)
		expect(edstSetFinalized({ appointments, files: [], projects: [] })).toBe(false)
	})
})
