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
				file: file({ notarizationType: "copy_certification", documentType: "Certified copy" }),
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

	describe("scoped to this booking's appointments (pre-signed and reused files)", () => {
		const scopeAppointmentIds = ["apt-1"]
		const sealedElsewhere = project({
			id: "qs-old",
			appointmentId: "apt-old",
			status: "completed",
			completedAt: new Date("2026-11-20T02:00:00.000Z"),
			notarizedFileObjectId: "pdf-old",
		})
		const oldAppointment = appointment({ id: "apt-old", status: "ended" })

		it("reproduces Bug 1: unscoped, a file sealed on another booking locks this one", () => {
			expect(
				edstDocumentFinalized({
					appointments: [appointment({ status: "confirmed" }), oldAppointment],
					file: file({ quicksignProjectId: null }),
					projects: [sealedElsewhere],
				})
			).toBe(true)
		})

		it("reused file id across projects: another appointment's sealed project never locks", () => {
			expect(
				edstDocumentFinalized({
					appointments: [appointment({ status: "confirmed" }), oldAppointment],
					file: file({ quicksignProjectId: null }),
					projects: [sealedElsewhere],
					scopeAppointmentIds,
				})
			).toBe(false)
			// Even after this booking ends, its own certificate must be the one that is sealed.
			expect(
				edstDocumentFinalized({
					appointments: [appointment({ status: "ended" }), oldAppointment],
					file: file({ quicksignProjectId: null }),
					projects: [sealedElsewhere, project({ id: "qs-1" })],
					scopeAppointmentIds,
				})
			).toBe(false)
		})

		it("pre-signed: a row completed on upload stays editable until this booking completes", () => {
			const signedOnUpload = project({
				appointmentId: null,
				status: "completed",
				completedAt: new Date("2026-12-08T02:00:00.000Z"),
			})
			expect(
				edstSetFinalized({
					appointments: [appointment({ status: "confirmed" })],
					files: [file()],
					projects: [signedOnUpload],
					scopeAppointmentIds,
				})
			).toBe(false)
			const openQsign = project({ appointmentId: null, status: "pending_signatures" })
			expect(
				edstSetFinalized({
					appointments: [appointment({ status: "confirmed" }), oldAppointment],
					files: [file()],
					projects: [openQsign, sealedElsewhere],
					scopeAppointmentIds,
				})
			).toBe(false)
			expect(
				edstSetFinalized({
					appointments: [appointment({ status: "ended" })],
					files: [file()],
					projects: [{ ...openQsign, status: "completed", notarizedFileObjectId: "pdf-1" }],
					scopeAppointmentIds,
				})
			).toBe(true)
		})

		it("mixed: one pre-signed and one unsigned file lock only once both are sealed here", () => {
			const preSigned = file({ fileObjectId: "file-pre", quicksignProjectId: null })
			const unsigned = file()
			const reusedPreSigned = { ...sealedElsewhere, documentFileObjectId: "file-pre" }
			const sealedHere = project({ status: "completed", notarizedFileObjectId: "pdf-1" })
			expect(
				edstSetFinalized({
					appointments: [appointment({ status: "ended" }), oldAppointment],
					files: [preSigned, unsigned],
					projects: [reusedPreSigned, sealedHere],
					scopeAppointmentIds,
				})
			).toBe(false)
			expect(
				edstSetFinalized({
					appointments: [appointment({ status: "ended" }), oldAppointment],
					files: [preSigned, unsigned],
					projects: [
						reusedPreSigned,
						sealedHere,
						project({
							id: "qs-pre",
							documentFileObjectId: "file-pre",
							status: "completed",
							notarizedFileObjectId: "pdf-pre",
						}),
					],
					scopeAppointmentIds,
				})
			).toBe(true)
		})

		it("unsigned: unchanged inside the booking's scope", () => {
			const sealed = project({ status: "completed", notarizedFileObjectId: "pdf-1" })
			expect(
				edstDocumentFinalized({
					appointments: [appointment({ status: "confirmed" })],
					file: file(),
					projects: [sealed],
					scopeAppointmentIds,
				})
			).toBe(false)
			expect(
				edstDocumentFinalized({
					appointments: [appointment({ status: "ended" })],
					file: file(),
					projects: [sealed],
					scopeAppointmentIds,
				})
			).toBe(true)
			// IEN: the review's quote shell and signing appointment are both in scope.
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
					scopeAppointmentIds: ["shell", "signing"],
				})
			).toBe(true)
			// The review only knows the shell; the file's linked project brings its signing appointment.
			expect(
				edstDocumentFinalized({
					appointments: [
						appointment({ id: "shell", status: "confirmed" }),
						appointment({ id: "signing", status: "ended" }),
					],
					file: file(),
					projects: [project({ appointmentId: "signing", status: "completed" })],
					scopeAppointmentIds: ["shell"],
				})
			).toBe(true)
		})
	})
})
