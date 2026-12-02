import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AcceptSigningAssentResultSchema,
	AcceptSigningAssentSchema,
	AutoFillSigningFieldsResultSchema,
	AutoFillSigningFieldsSchema,
	ClearSigningFieldSchema,
	CompleteSigningResultSchema,
	CompleteSigningSchema,
	DeclineSigningResultSchema,
	DeclineSigningSchema,
	DeleteSavedSignatureResultSchema,
	DeleteSavedSignatureSchema,
	FieldPlacementStatusSchema,
	NotarialBackdropSchema,
	ReassignSignerEmailResultSchema,
	ReassignSignerEmailSchema,
	ReplaceSigningFieldsResultSchema,
	ReplaceSigningFieldsSchema,
	RotateSigningFieldSchema,
	SavedSignatureSchema,
	SavedSignaturesSchema,
	SaveSavedSignatureSchema,
	SignAllSigningFieldsResultSchema,
	SignAllSigningFieldsSchema,
	SigningDocumentSchema,
	SigningFieldSchema,
	SigningScopeSchema,
	SignSigningFieldSchema,
} from "./qsign-signing.schema.js"

export const qsignSigningContract = {
	getSigningDocument: oc
		.route({
			method: "POST",
			path: "/qsign-signing/document",
			summary: "Short-lived URL for the original PDF of a qsign signing document",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(SigningDocumentSchema),

	getNotarialBackdrop: oc
		.route({
			method: "POST",
			path: "/qsign-signing/notarial-backdrop",
			summary: "Placement backdrop: original pages plus the composed notarial certificate page",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(NotarialBackdropSchema),

	listSigningFields: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/list",
			summary: "List placed fields for a qsign QuickSign project or meeting document",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(z.array(SigningFieldSchema)),

	getFieldPlacementStatus: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/placement-status",
			summary:
				"Who may place fields on a qsign document now, and whether the ENP must confirm them",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(FieldPlacementStatusSchema),

	completeFieldPlacement: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/complete",
			summary: "Finish plotting and open signing",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(FieldPlacementStatusSchema),

	confirmSigningFields: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/confirm",
			summary: "ENP confirms the signer fields their secretary placed, so signing can open",
			tags: ["Qsign signing"],
		})
		.input(SigningScopeSchema)
		.output(FieldPlacementStatusSchema),

	replaceSigningFields: oc
		.route({
			method: "PUT",
			path: "/qsign-signing/fields",
			summary: "Replace the whole field set for a qsign signing document",
			tags: ["Qsign signing"],
		})
		.input(ReplaceSigningFieldsSchema)
		.output(ReplaceSigningFieldsResultSchema),

	acceptSigningAssent: oc
		.route({
			method: "POST",
			path: "/qsign-signing/assent",
			summary: "Record electronic signing consent before any signature is applied",
			tags: ["Qsign signing"],
		})
		.input(AcceptSigningAssentSchema)
		.output(AcceptSigningAssentResultSchema),

	signSigningField: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/sign",
			summary: "Sign one assigned field on a qsign document",
			tags: ["Qsign signing"],
		})
		.input(SignSigningFieldSchema)
		.output(SigningFieldSchema),

	rotateSigningField: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/rotate",
			summary: "Turn the caller's own placed field 90° at a time during the ceremony",
			tags: ["Qsign signing"],
		})
		.input(RotateSigningFieldSchema)
		.output(SigningFieldSchema),

	signAllSigningFields: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/sign-all",
			summary: "Sign every unsigned field the caller owns with one mark, atomically",
			tags: ["Qsign signing"],
		})
		.input(SignAllSigningFieldsSchema)
		.output(SignAllSigningFieldsResultSchema),

	autoFillSigningFields: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/sign-auto-fill",
			summary:
				"Sign one field; a signer's first signature or initials also fills their other unsigned fields of that type",
			tags: ["Qsign signing"],
		})
		.input(AutoFillSigningFieldsSchema)
		.output(AutoFillSigningFieldsResultSchema),

	clearSigningField: oc
		.route({
			method: "POST",
			path: "/qsign-signing/fields/clear",
			summary: "Clear the caller's mark from one of their fields so it can be signed again",
			tags: ["Qsign signing"],
		})
		.input(ClearSigningFieldSchema)
		.output(SigningFieldSchema),

	completeSigning: oc
		.route({
			method: "POST",
			path: "/qsign-signing/complete",
			summary: "Complete a signer after every assigned field is signed and assent is accepted",
			tags: ["Qsign signing"],
		})
		.input(CompleteSigningSchema)
		.output(CompleteSigningResultSchema),

	declineSigning: oc
		.route({
			method: "POST",
			path: "/qsign-signing/decline",
			summary: "Decline a qsign document and record the reason",
			tags: ["Qsign signing"],
		})
		.input(DeclineSigningSchema)
		.output(DeclineSigningResultSchema),

	reassignSignerEmail: oc
		.route({
			method: "POST",
			path: "/qsign-signing/signers/reassign-email",
			summary:
				"Correct one unsigned signer's email and revoke the previous recipient (owning ENP or their assigned secretary)",
			tags: ["Qsign signing"],
		})
		.input(ReassignSignerEmailSchema)
		.output(ReassignSignerEmailResultSchema),

	getSavedSignatures: oc
		.route({
			method: "GET",
			path: "/qsign-signing/saved-signature",
			summary: "The caller's saved signature and initials for Save for next time",
			tags: ["Qsign signing"],
		})
		.output(SavedSignaturesSchema),

	saveSavedSignature: oc
		.route({
			method: "POST",
			path: "/qsign-signing/saved-signature/save",
			summary: "Save or replace the caller's saved signature or initials (encrypted at rest)",
			tags: ["Qsign signing"],
		})
		.input(SaveSavedSignatureSchema)
		.output(SavedSignatureSchema),

	deleteSavedSignature: oc
		.route({
			method: "POST",
			path: "/qsign-signing/saved-signature/delete",
			summary: "Clear the caller's saved signature, saved initials, or both",
			tags: ["Qsign signing"],
		})
		.input(DeleteSavedSignatureSchema)
		.output(DeleteSavedSignatureResultSchema),
}
