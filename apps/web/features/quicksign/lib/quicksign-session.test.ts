import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { QuicksignProject } from "@repo/contracts"

import { createInitialQuickSignState, type QuickSignState } from "./fixtures"
import {
	buildQuickSignStateFromProject,
	clearPersistedQuicksignSession,
	coerceIenReviewUiStep,
	deriveWizardStepFromProject,
	isIenQuicksignSessionPending,
	isQuicksignSessionComplete,
	isResumableQuicksignProject,
	loadPersistedQuicksignSession,
	mergeQuickSignStateFromProject,
	pickResumableProject,
	primeQuicksignProjectResume,
	resolveIenReviewWizardStep,
	savePersistedQuicksignSession,
	type PersistedQuicksignSession,
} from "./quicksign-session"

const STORAGE_KEY = "qlegal-quicksign-wizard-session:v2"

function stubProject(overrides: Partial<QuicksignProject> = {}): QuicksignProject {
	return {
		id: "246b67bc-67cc-41cb-825c-49f457e26e16",
		title: "Affidavit of Loss",
		description: "QuickSign · jurat",
		status: "draft",
		signingMode: "live",
		sessionMode: "in_person",
		documentFileId: "file-1",
		doconchainProjectUuid: "dc-uuid",
		appointmentId: null,
		plotCompletedAt: null,
		signatories: [
			{ email: "principal@example.com", name: "Jane Doe", role: "principal", signedAt: null },
			{ email: "witness@example.com", name: "John Smith", role: "witness", signedAt: null },
		],
		documentTypes: [{ id: "type-1", name: "Affidavit" }],
		signingComplete: false,
		registrySynced: false,
		...overrides,
	} as QuicksignProject
}

describe("resolveIenReviewWizardStep", () => {
	it("routes pre-signed review without plot to plot_fields", () => {
		expect(
			resolveIenReviewWizardStep(stubProject({ doconchainProjectUuid: null }), "pre_signed")
		).toBe("plot_fields")
	})

	it("routes pre-signed review with DC uuid but no plot to plot_fields", () => {
		expect(resolveIenReviewWizardStep(stubProject(), "pre_signed")).toBe("plot_fields")
	})

	it("routes pre-signed review with plot complete to plot_fields until appointment", () => {
		expect(
			resolveIenReviewWizardStep(
				stubProject({ plotCompletedAt: "2026-01-01T00:00:00.000Z" }),
				"pre_signed"
			)
		).toBe("plot_fields")
	})

	it("routes pre-signed review with plot and appointment to plot_fields", () => {
		expect(
			resolveIenReviewWizardStep(
				stubProject({
					plotCompletedAt: "2026-01-01T00:00:00.000Z",
					appointmentId: "apt-1",
				}),
				"pre_signed"
			)
		).toBe("plot_fields")
	})

	it("routes live IEN from document review to plot_fields", () => {
		expect(
			resolveIenReviewWizardStep(
				stubProject({ plotCompletedAt: null, doconchainProjectUuid: null }),
				"live",
				{ liveIenFromReview: true }
			)
		).toBe("plot_fields")
	})

	it("routes live IEN with plot and appointment to plot_fields", () => {
		expect(
			resolveIenReviewWizardStep(
				stubProject({
					plotCompletedAt: "2026-01-01T00:00:00.000Z",
					appointmentId: "apt-1",
				}),
				"live",
				{ liveIenFromReview: true }
			)
		).toBe("plot_fields")
	})

	it("routes non-review live without plot to assign_signer", () => {
		expect(resolveIenReviewWizardStep(stubProject({ plotCompletedAt: null }), "live")).toBe(
			"assign_signer"
		)
	})

	it("routes live review with plot to create_meeting", () => {
		expect(
			resolveIenReviewWizardStep(
				stubProject({ plotCompletedAt: "2026-01-01T00:00:00.000Z" }),
				"live"
			)
		).toBe("create_meeting")
	})

	it("routes any flow with appointment to create_meeting", () => {
		expect(resolveIenReviewWizardStep(stubProject({ appointmentId: "apt-1" }), "live")).toBe(
			"create_meeting"
		)
	})
})

describe("coerceIenReviewUiStep", () => {
	it("maps leftover assign_signer / select_types / upload to plot_fields for live IEN", () => {
		expect(coerceIenReviewUiStep("assign_signer", "live")).toBe("plot_fields")
		expect(coerceIenReviewUiStep("select_types", "live")).toBe("plot_fields")
		expect(coerceIenReviewUiStep("upload", "live")).toBe("plot_fields")
	})

	it("keeps plot_fields for pre-signed IEN", () => {
		expect(coerceIenReviewUiStep("create_meeting", "pre_signed")).toBe("plot_fields")
		expect(coerceIenReviewUiStep("assign_signer", "pre_signed")).toBe("plot_fields")
	})
})

describe("session persistence", () => {
	beforeEach(() => {
		sessionStorage.clear()
	})

	afterEach(() => {
		sessionStorage.clear()
	})

	it("returns null when nothing is stored", () => {
		expect(loadPersistedQuicksignSession()).toBeNull()
	})

	it("round-trips wizard state through sessionStorage", () => {
		const state = {
			...createInitialQuickSignState(),
			projectId: stubProject().id,
			step: "plot_fields" as const,
			documentTypeIds: ["type-1", ""],
		}
		savePersistedQuicksignSession(state)

		const raw = sessionStorage.getItem(STORAGE_KEY)
		expect(raw).toBeTruthy()

		const loaded = loadPersistedQuicksignSession()
		expect(loaded?.projectId).toBe(stubProject().id)
		expect(loaded?.step).toBe("plot_fields")
		expect(loaded?.documentTypeIds).toEqual(["type-1"])
	})

	it("defaults invalid persisted step to assign_signer", () => {
		sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ step: "not-a-step", projectId: "x" }))
		expect(loadPersistedQuicksignSession()?.step).toBe("assign_signer")
	})

	it("returns null for invalid JSON", () => {
		sessionStorage.setItem(STORAGE_KEY, "{bad json")
		expect(loadPersistedQuicksignSession()).toBeNull()
	})

	it("clears persisted session", () => {
		savePersistedQuicksignSession(createInitialQuickSignState())
		clearPersistedQuicksignSession()
		expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
	})
})

describe("primeQuicksignProjectResume", () => {
	beforeEach(() => {
		sessionStorage.clear()
	})

	afterEach(() => {
		sessionStorage.clear()
	})

	it("pins project id for resume", () => {
		primeQuicksignProjectResume(stubProject().id)
		expect(loadPersistedQuicksignSession()?.projectId).toBe(stubProject().id)
		expect(loadPersistedQuicksignSession()?.ienFromReview).toBeUndefined()
	})

	it("marks IEN session when resuming from appointments hub", () => {
		primeQuicksignProjectResume(stubProject().id, { ienFromReview: true })
		const persisted = loadPersistedQuicksignSession()
		expect(persisted?.projectId).toBe(stubProject().id)
		expect(persisted?.ienFromReview).toBe(true)
		expect(persisted?.sessionMode).toBe("in_person")
		expect(isIenQuicksignSessionPending()).toBe(true)
	})

	it("drops stale cancelled project state and review bootstrap before a new Resume (QA stale resume)", () => {
		sessionStorage.setItem(
			"qlegal-review-quicksign-bootstrap",
			JSON.stringify({
				quicksignProjectId: "ien-cancel-project-active",
				queue: { reviewRequestId: "review-active" },
				fromReview: true,
			})
		)
		primeQuicksignProjectResume("ien-cancel-project-active", { ienFromReview: true })
		sessionStorage.setItem(
			"qlegal-quicksign-wizard-session:v2",
			JSON.stringify({
				...JSON.parse(sessionStorage.getItem("qlegal-quicksign-wizard-session:v2") ?? "{}"),
				appointmentId: "ien-cancel-apt-active",
				step: "sign",
			})
		)

		primeQuicksignProjectResume("ien-cancel-list-project-paid", { ienFromReview: true })

		const persisted = loadPersistedQuicksignSession()
		expect(persisted?.projectId).toBe("ien-cancel-list-project-paid")
		expect(persisted?.appointmentId).toBeUndefined()
		expect(sessionStorage.getItem("qlegal-review-quicksign-bootstrap")).toBeNull()
	})

	it("keeps the review bootstrap when resuming that same project", () => {
		const bootstrap = {
			quicksignProjectId: "p1",
			queue: { reviewRequestId: "r1" },
			fromReview: true,
		}
		sessionStorage.setItem("qlegal-review-quicksign-bootstrap", JSON.stringify(bootstrap))
		primeQuicksignProjectResume("p1", { ienFromReview: true })
		expect(sessionStorage.getItem("qlegal-review-quicksign-bootstrap")).not.toBeNull()
	})
})

describe("isIenQuicksignSessionPending", () => {
	beforeEach(() => {
		sessionStorage.clear()
	})

	afterEach(() => {
		sessionStorage.clear()
	})

	it("is false with empty storage", () => {
		expect(isIenQuicksignSessionPending()).toBe(false)
	})

	it("is true when review queue is persisted", () => {
		sessionStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				projectId: stubProject().id,
				reviewQueue: {
					reviewRequestId: "rev-1",
					currentIndex: 1,
					totalDocuments: 1,
					completedCount: 0,
					hasMore: false,
				},
			})
		)
		expect(isIenQuicksignSessionPending()).toBe(true)
	})

	it("is false for standalone QuickSign even when sessionMode is in_person", () => {
		sessionStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				projectId: stubProject().id,
				sessionMode: "in_person",
				step: "assign_signer",
			})
		)
		expect(isIenQuicksignSessionPending()).toBe(false)
	})
})

describe("isResumableQuicksignProject", () => {
	it("rejects terminal statuses", () => {
		expect(isResumableQuicksignProject(stubProject({ status: "completed" }))).toBe(false)
		expect(isResumableQuicksignProject(stubProject({ status: "expired" }))).toBe(false)
		expect(isResumableQuicksignProject(stubProject({ status: "cancelled" }))).toBe(false)
	})

	it("rejects sessions marked signingComplete", () => {
		expect(isResumableQuicksignProject(stubProject({ signingComplete: true }))).toBe(false)
	})

	it("rejects sessions with completedAt", () => {
		expect(
			isResumableQuicksignProject(
				stubProject({ completedAt: "2026-01-01T00:00:00.000Z", status: "draft" })
			)
		).toBe(false)
	})

	it("accepts in-progress statuses", () => {
		expect(isResumableQuicksignProject(stubProject({ status: "draft" }))).toBe(true)
	})
})

describe("isQuicksignSessionComplete", () => {
	it("treats completed status as complete", () => {
		expect(isQuicksignSessionComplete(stubProject({ status: "completed" }))).toBe(true)
	})

	it("treats signingComplete flag as complete", () => {
		expect(isQuicksignSessionComplete(stubProject({ signingComplete: true }))).toBe(true)
	})
})

describe("deriveWizardStepFromProject", () => {
	it("jumps to create_meeting when appointment exists", () => {
		expect(deriveWizardStepFromProject(stubProject({ appointmentId: "apt-1" }))).toBe(
			"create_meeting"
		)
	})

	it("uses upload when no qsign provider and no DocOnChain uuid", () => {
		expect(deriveWizardStepFromProject(stubProject({ doconchainProjectUuid: null }))).toBe("upload")
	})

	it("advances past upload for a qsign project without a DocOnChain uuid", () => {
		expect(
			deriveWizardStepFromProject(
				stubProject({
					doconchainProjectUuid: null,
					signingProvider: "qsign",
					status: "pending_signatures",
				})
			)
		).toBe("create_meeting")
	})

	it("respects persisted step for the same project", () => {
		const persisted: PersistedQuicksignSession = {
			projectId: stubProject().id,
			step: "plot_fields",
		}
		expect(
			deriveWizardStepFromProject(stubProject({ doconchainProjectUuid: null }), persisted)
		).toBe("plot_fields")
	})

	it("uses IEN pre-signed plot_fields when continuing review without uuid", () => {
		const persisted: PersistedQuicksignSession = {
			projectId: stubProject().id,
			ienFromReview: true,
		}
		expect(
			deriveWizardStepFromProject(
				stubProject({ doconchainProjectUuid: null, signingMode: "pre_signed" }),
				persisted
			)
		).toBe("plot_fields")
	})
})

describe("buildQuickSignStateFromProject", () => {
	it("hydrates signer, witnesses, and document types from the project row", () => {
		const state = buildQuickSignStateFromProject(stubProject(), null, "none")
		expect(state.projectRef).toBe("QS-57E26E16")
		expect(state.signer).toEqual({
			email: "principal@example.com",
			firstName: "Jane",
			lastName: "Doe",
		})
		expect(state.witnesses).toEqual([
			{ email: "witness@example.com", firstName: "John", lastName: "Smith" },
		])
		expect(state.documentTypeIds).toEqual(["type-1"])
		expect(state.upload.notarizationType).toBe("jurat")
	})

	it("merges persisted signer and meeting fields for the same project", () => {
		const persisted: PersistedQuicksignSession = {
			projectId: stubProject().id,
			signer: { email: "override@example.com", firstName: "Override", lastName: "Name" },
			meetingCreated: true,
			clientJoinLink: "https://join/client",
			signingComplete: true,
		}
		const state = buildQuickSignStateFromProject(stubProject(), persisted, "none")
		expect(state.signer.email).toBe("override@example.com")
		expect(state.meetingCreated).toBe(true)
		expect(state.clientJoinLink).toBe("https://join/client")
		expect(state.signingComplete).toBe(true)
	})

	it("uses IEN review wizard step when flagged", () => {
		const state = buildQuickSignStateFromProject(
			stubProject({ plotCompletedAt: null, signingMode: "live" }),
			null,
			"none",
			{ ienFromReview: true }
		)
		expect(state.step).toBe("plot_fields")
		expect(state.ienFromReview).toBe(true)
	})

	it("starts live IEN review on plot_fields (single or multi document)", () => {
		const reviewQueue = {
			reviewRequestId: "review-1",
			currentIndex: 1,
			totalDocuments: 2,
			hasMore: true,
			completedCount: 0,
		}
		const state = buildQuickSignStateFromProject(
			stubProject({ plotCompletedAt: null, signingMode: "live" }),
			null,
			"none",
			{ ienFromReview: true, reviewQueue }
		)
		expect(state.step).toBe("plot_fields")
	})
})

describe("mergeQuickSignStateFromProject", () => {
	it("preserves in-flight UI fields for the same project", () => {
		const prev: QuickSignState = {
			...buildQuickSignStateFromProject(stubProject(), null, "none"),
			isLoading: true,
			error: "retry later",
			errorCode: "DC_PROJECT_EXPIRED",
			clientJoinLink: "https://keep-me",
			meeting: { date: "2026-07-01", time: "09:00", notes: "notes" },
		}
		const merged = mergeQuickSignStateFromProject(prev, stubProject(), null)
		expect(merged.isLoading).toBe(true)
		expect(merged.error).toBe("retry later")
		expect(merged.clientJoinLink).toBe("https://keep-me")
		expect(merged.meeting.date).toBe("2026-07-01")
	})

	it("replaces state when project id changes", () => {
		const prev = buildQuickSignStateFromProject(stubProject(), null, "none")
		const nextProject = stubProject({ id: "other-project-id" })
		const merged = mergeQuickSignStateFromProject(prev, nextProject, null)
		expect(merged.projectId).toBe("other-project-id")
	})

	it("keeps multi-doc IEN review on plot_fields after merge", () => {
		const reviewQueue = {
			reviewRequestId: "review-1",
			currentIndex: 2,
			totalDocuments: 2,
			hasMore: false,
			completedCount: 1,
		}
		const prev: QuickSignState = {
			...buildQuickSignStateFromProject(
				stubProject({
					plotCompletedAt: "2026-01-01T00:00:00.000Z",
					appointmentId: "apt-1",
				}),
				null,
				"none",
				{ ienFromReview: true, reviewQueue }
			),
			step: "assign_signer",
			reviewQueue,
			ienFromReview: true,
		}
		const merged = mergeQuickSignStateFromProject(
			prev,
			stubProject({
				plotCompletedAt: "2026-01-01T00:00:00.000Z",
				appointmentId: "apt-1",
			}),
			null
		)
		expect(merged.step).toBe("plot_fields")
	})

	it("does not keep multi-doc live IEN on create_meeting when persisted step is stale", () => {
		const reviewQueue = {
			reviewRequestId: "review-1",
			currentIndex: 1,
			totalDocuments: 2,
			hasMore: true,
			completedCount: 0,
		}
		const persisted: PersistedQuicksignSession = {
			projectId: stubProject().id,
			step: "create_meeting",
		}
		const prev: QuickSignState = {
			...buildQuickSignStateFromProject(
				stubProject({ appointmentId: "apt-1", plotCompletedAt: "2026-01-01T00:00:00.000Z" }),
				persisted,
				"none",
				{ ienFromReview: true, reviewQueue }
			),
			step: "create_meeting",
			reviewQueue,
			ienFromReview: true,
		}
		const merged = mergeQuickSignStateFromProject(
			prev,
			stubProject({ appointmentId: "apt-1", plotCompletedAt: "2026-01-01T00:00:00.000Z" }),
			persisted
		)
		expect(merged.step).toBe("plot_fields")
	})
})

describe("pickResumableProject", () => {
	it("returns null when no resumable projects exist", () => {
		expect(pickResumableProject([stubProject({ status: "completed" })], null)).toBeNull()
	})

	it("prefers the persisted project when still resumable", () => {
		const projects = [stubProject({ id: "first" }), stubProject({ id: "second", title: "Second" })]
		const persisted: PersistedQuicksignSession = { projectId: "second" }
		expect(pickResumableProject(projects, persisted)?.id).toBe("second")
	})

	it("falls back to the first resumable project", () => {
		expect(pickResumableProject([stubProject()], null)?.id).toBe(stubProject().id)
	})

	it("does not resume an unrelated draft when persisted session is IEN-from-review", () => {
		const projects = [stubProject({ id: "standalone-draft" })]
		const persisted: PersistedQuicksignSession = {
			projectId: "missing-ien-project",
			ienFromReview: true,
		}
		expect(pickResumableProject(projects, persisted)).toBeNull()
	})
})

describe("buildQuickSignStateFromProject IEN resume", () => {
	it("does not treat standalone in_person session as IEN-from-review", () => {
		const state = buildQuickSignStateFromProject(
			stubProject(),
			{
				projectId: stubProject().id,
				sessionMode: "in_person",
				step: "assign_signer",
			},
			"none"
		)
		expect(state.ienFromReview).toBe(false)
	})

	it("keeps IEN branding when persisted ienFromReview is set", () => {
		const state = buildQuickSignStateFromProject(
			stubProject(),
			{
				projectId: stubProject().id,
				sessionMode: "in_person",
				ienFromReview: true,
			},
			"none"
		)
		expect(state.ienFromReview).toBe(true)
		expect(state.sessionMode).toBe("in_person")
		expect(state.step).toBe("plot_fields")
	})
})
