import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	DiscardRevisionDraftInputSchema,
	NotarizedDocumentDetailSchema,
	NotarizedDocumentsListQuerySchema,
	NotarizedDocumentsListResultSchema,
	NotarizedRevisionSchema,
	PublishRevisionInputSchema,
	PublishRevisionResultSchema,
	RetryScReuploadResultSchema,
	RevisionEditorStateSchema,
	SaveRevisionDraftInputSchema,
	SaveRevisionDraftResultSchema,
} from "./notarized-revisions.schema.js"

const TAGS = ["Notarized Documents"]

/**
 * T-015: Super Admin only (`super_admin`), behind QSIGN_DOCUMENT_REVISIONS_ENABLED (404 when
 * off). Every other role gets 403. Binary PDFs (backdrop, preview, stored versions) are plain
 * Express routes under the same prefix.
 */
export const notarizedRevisionsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/admin/notarized-documents",
			summary: "Sealed QSign documents a Super Admin can correct",
			tags: TAGS,
		})
		.input(NotarizedDocumentsListQuerySchema)
		.output(NotarizedDocumentsListResultSchema),
	get: oc
		.route({
			method: "GET",
			path: "/admin/notarized-documents/{projectId}",
			summary: "One sealed document with its version history and open draft",
			tags: TAGS,
		})
		.input(z.object({ projectId: z.string().min(1) }))
		.output(NotarizedDocumentDetailSchema),
	createDraft: oc
		.route({
			method: "POST",
			path: "/admin/notarized-documents/{projectId}/revisions",
			summary: "Open (or resume) the draft corrected copy",
			tags: TAGS,
		})
		.input(z.object({ projectId: z.string().min(1) }))
		.output(NotarizedRevisionSchema),
	getEditorState: oc
		.route({
			method: "GET",
			path: "/admin/notarized-documents/revisions/{revisionId}/editor",
			summary: "Editor state for a draft corrected copy",
			tags: TAGS,
		})
		.input(z.object({ revisionId: z.string().min(1) }))
		.output(RevisionEditorStateSchema),
	saveDraft: oc
		.route({
			method: "PUT",
			path: "/admin/notarized-documents/revisions/{revisionId}",
			summary: "Save draft overrides (compare-and-set on draftVersion)",
			tags: TAGS,
		})
		.input(SaveRevisionDraftInputSchema)
		.output(SaveRevisionDraftResultSchema),
	discardDraft: oc
		.route({
			method: "POST",
			path: "/admin/notarized-documents/revisions/{revisionId}/discard",
			summary: "Discard a draft corrected copy",
			tags: TAGS,
		})
		.input(DiscardRevisionDraftInputSchema)
		.output(z.object({ ok: z.literal(true) })),
	publish: oc
		.route({
			method: "POST",
			path: "/admin/notarized-documents/revisions/{revisionId}/publish",
			summary: "Publish the corrected copy (new QS code, same ENB entry)",
			tags: TAGS,
		})
		.input(PublishRevisionInputSchema)
		.output(PublishRevisionResultSchema),
	retryScReupload: oc
		.route({
			method: "POST",
			path: "/admin/notarized-documents/{projectId}/retry-sc-reupload",
			summary: "Retry a failed Supreme Court re-upload of the current corrected copy",
			tags: TAGS,
		})
		.input(z.object({ projectId: z.string().min(1) }))
		.output(RetryScReuploadResultSchema),
}
