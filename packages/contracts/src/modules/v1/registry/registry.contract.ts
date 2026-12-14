import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AdminEnpNotarialBookSchema,
	AdminEnpNotarialBookSummarySchema,
	AdminMonthlyBookSubmissionSchema,
	BulkScSyncInputSchema,
	BulkScSyncResultSchema,
	CreateEnbAccessRequestSchema,
	CreateRegistryActSchema,
	DecideEnbAccessRequestSchema,
	EmailMonthlyNotarialBookResultSchema,
	EmailMonthlyNotarialBookSchema,
	EnbAccessRequestSchema,
	EnpLedgerSignatureSchema,
	EnpRegistryStatsSchema,
	FinalizeSessionDraftInputSchema,
	ListAdminMonthlyBookSubmissionsSchema,
	ProtestProceedingsSchema,
	RecordIncompleteActSchema,
	RefreshRegistryNotarizedDocumentResultSchema,
	RegistryActingScopeSchema,
	RegistryActIdSchema,
	RegistryActSchema,
	RegistryExportContextSchema,
	SaveEnpLedgerSignatureSchema,
	ScpEnbSubmitScheduleSchema,
	SendCtcQuoteSchema,
	SetScpEnbSubmitScheduleSchema,
	SubmitMonthlyNotarialBookResultSchema,
	SubmitMonthlyNotarialBookSchema,
	UpsertProtestProceedingsSchema,
	VoidRegistryActSchema,
} from "./registry.schema.js"

export const registryContract = {
	list: oc
		.route({
			method: "GET",
			path: "/registry",
			summary: "List registry acts",
			tags: ["Registry"],
		})
		.input(RegistryActingScopeSchema)
		.output(z.array(RegistryActSchema)),

	// Static GET paths must be registered before `/registry/{id}` so they are not captured as an act id.
	stats: oc
		.route({
			method: "GET",
			path: "/registry/stats",
			summary: "ENP notarial book statistics for dashboard",
			tags: ["Registry"],
		})
		.input(RegistryActingScopeSchema)
		.output(EnpRegistryStatsSchema),

	listEnbAccessRequests: oc
		.route({
			method: "GET",
			path: "/registry/enb-access-requests",
			summary: "List ENB inspect/copy requests (Rule 24-10-14-SC c)",
			tags: ["Registry"],
		})
		.input(RegistryActingScopeSchema)
		.output(z.array(EnbAccessRequestSchema)),

	getLedgerSignature: oc
		.route({
			method: "GET",
			path: "/registry/ledger-signature",
			summary: "ENP signature printed on the notarial register certification",
			tags: ["Registry"],
		})
		.input(RegistryActingScopeSchema)
		.output(EnpLedgerSignatureSchema),

	exportContext: oc
		.route({
			method: "GET",
			path: "/registry/export-context",
			summary: "Facility details printed on the notarial register export (ENF accreditation / NFN)",
			tags: ["Registry"],
		})
		.input(RegistryActingScopeSchema)
		.output(RegistryExportContextSchema),

	listAdminEnpBooks: oc
		.route({
			method: "GET",
			path: "/registry/admin/enp-books",
			summary: "List ENP notarial books (super_admin, accounting)",
			tags: ["Registry"],
		})
		.output(z.array(AdminEnpNotarialBookSummarySchema)),

	getAdminEnpBook: oc
		.route({
			method: "GET",
			path: "/registry/admin/enp-books/{enpUserId}",
			summary: "Open one ENP notarial book (super_admin, accounting)",
			tags: ["Registry"],
		})
		.input(z.object({ enpUserId: z.string().min(1) }))
		.output(AdminEnpNotarialBookSchema),

	getScpEnbSubmitSchedule: oc
		.route({
			method: "GET",
			path: "/registry/admin/scp-submit-date",
			summary: "Day when the current month's ENB may be uploaded to the Supreme Court",
			tags: ["Registry"],
		})
		.output(ScpEnbSubmitScheduleSchema),

	setScpEnbSubmitSchedule: oc
		.route({
			method: "PUT",
			path: "/registry/admin/scp-submit-date",
			summary: "Set or clear the day when the current month's ENB may be uploaded",
			tags: ["Registry"],
		})
		.input(SetScpEnbSubmitScheduleSchema)
		.output(ScpEnbSubmitScheduleSchema),

	listAdminMonthlyBookSubmissions: oc
		.route({
			method: "GET",
			path: "/registry/admin/monthly-book-submissions",
			summary:
				"List ENPs who already emailed ENF or uploaded a monthly notarial book (super_admin, accounting)",
			tags: ["Registry"],
		})
		.input(ListAdminMonthlyBookSubmissionsSchema)
		.output(z.array(AdminMonthlyBookSubmissionSchema)),

	saveLedgerSignature: oc
		.route({
			method: "PUT",
			path: "/registry/ledger-signature",
			summary: "Save or clear the ENP notarial register signature",
			tags: ["Registry"],
		})
		.input(SaveEnpLedgerSignatureSchema)
		.output(EnpLedgerSignatureSchema),

	create: oc
		.route({
			method: "POST",
			path: "/registry",
			summary: "Create registry act",
			tags: ["Registry"],
		})
		.input(CreateRegistryActSchema)
		.output(RegistryActSchema),

	finalizeSessionDraft: oc
		.route({
			method: "POST",
			path: "/registry/finalize-session-draft",
			summary: "Persist a finalized session notarial act into the registry",
			tags: ["Registry"],
		})
		.input(FinalizeSessionDraftInputSchema)
		.output(RegistryActSchema),

	bulkScSync: oc
		.route({
			method: "POST",
			path: "/registry/sc-sync",
			summary: "Bulk submit acts for SC sync",
			tags: ["Registry"],
		})
		.input(BulkScSyncInputSchema)
		.output(BulkScSyncResultSchema),

	recordIncompleteAct: oc
		.route({
			method: "POST",
			path: "/registry/incomplete",
			summary: "Record an incomplete notarial act in the ENB (Rule 24-10-14-SC b)",
			tags: ["Registry"],
		})
		.input(RecordIncompleteActSchema)
		.output(RegistryActSchema),

	voidAct: oc
		.route({
			method: "POST",
			path: "/registry/{id}/void",
			summary: "Mark a notarial book entry as void (with reason)",
			tags: ["Registry"],
		})
		.input(VoidRegistryActSchema)
		.output(RegistryActSchema),

	createEnbAccessRequest: oc
		.route({
			method: "POST",
			path: "/registry/enb-access-requests",
			summary: "Log a request to inspect or copy ENB entries",
			tags: ["Registry"],
		})
		.input(CreateEnbAccessRequestSchema)
		.output(EnbAccessRequestSchema),

	decideEnbAccessRequest: oc
		.route({
			method: "POST",
			path: "/registry/enb-access-requests/decide",
			summary: "Grant or refuse an ENB inspect/copy request",
			tags: ["Registry"],
		})
		.input(DecideEnbAccessRequestSchema)
		.output(EnbAccessRequestSchema),

	sendCtcQuote: oc
		.route({
			method: "POST",
			path: "/registry/enb-access-requests/ctc-quote",
			summary: "Send a fee quote for a certified true copy request",
			tags: ["Registry"],
		})
		.input(SendCtcQuoteSchema)
		.output(EnbAccessRequestSchema),

	upsertProtestProceedings: oc
		.route({
			method: "PUT",
			path: "/registry/protest-proceedings",
			summary: "Save protest proceedings (Rule 24-10-14-SC e)",
			tags: ["Registry"],
		})
		.input(UpsertProtestProceedingsSchema)
		.output(ProtestProceedingsSchema),

	emailMonthlyNotarialBook: oc
		.route({
			method: "POST",
			path: "/registry/monthly-book/email",
			summary:
				"Email a monthly notarial book PDF to ENF accreditation and upload it to the Supreme Court",
			tags: ["Registry"],
		})
		.input(EmailMonthlyNotarialBookSchema)
		.output(EmailMonthlyNotarialBookResultSchema),

	submitMonthlyNotarialBook: oc
		.route({
			method: "POST",
			path: "/registry/monthly-book/submit",
			summary:
				"Submit a calendar-month notarial book to the Supreme Court Portal (SCP) or ENA archive",
			tags: ["Registry"],
		})
		.input(SubmitMonthlyNotarialBookSchema)
		.output(SubmitMonthlyNotarialBookResultSchema),

	get: oc
		.route({
			method: "GET",
			path: "/registry/{id}",
			summary: "Get registry act by ID",
			tags: ["Registry"],
		})
		.input(RegistryActIdSchema)
		.output(RegistryActSchema),

	refreshNotarizedDocument: oc
		.route({
			method: "POST",
			path: "/registry/{id}/refresh-notarized-document",
			summary: "Resolve notarized PDF from DocOnChain for a registry act",
			tags: ["Registry"],
		})
		.input(RegistryActIdSchema)
		.output(RefreshRegistryNotarizedDocumentResultSchema),

	upgradeStorage: oc
		.route({
			method: "POST",
			path: "/registry/{id}/upgrade-storage",
			summary: "Extend notarial-book document storage by 1 year for 1 token",
			tags: ["Registry"],
		})
		.input(RegistryActIdSchema)
		.output(RegistryActSchema),

	getProtestProceedings: oc
		.route({
			method: "GET",
			path: "/registry/{id}/protest-proceedings",
			summary: "Get protest proceedings for a registry act",
			tags: ["Registry"],
		})
		.input(RegistryActIdSchema)
		.output(ProtestProceedingsSchema.nullable()),
}
