import type {
	ApproveDocumentReviewQuicksignBootstrap,
	DocumentReviewRequest,
	QuicksignProject,
} from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"
import { clearPersistedQuicksignSession } from "@/features/quicksign/lib/quicksign-session"

import {
	saveReviewQuicksignBootstrap,
	type ReviewQuicksignBootstrap,
} from "./review-quicksign-bootstrap"

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

export function buildReviewQuicksignBootstrap(
	request: DocumentReviewRequest,
	project: QuicksignProject
): ReviewQuicksignBootstrap | null {
	const projectId = request.activeQuicksignProjectId
	if (!projectId || !request.quicksignQueue) return null

	const queue = request.quicksignQueue
	const activeFile =
		request.files.find(file => file.quicksignProjectId === projectId) ??
		request.files[queue.currentIndex - 1]

	const signer = project.signatories[0]
	const clientEmail = signer?.email?.trim() || request.clientEmail?.trim()
	if (!clientEmail) return null

	const fromSignatory = signer?.name?.trim() ? splitDisplayName(signer.name) : null
	const fromClient = splitDisplayName(request.clientName)

	const bootstrap: ApproveDocumentReviewQuicksignBootstrap = {
		quicksignProjectId: projectId,
		documentFileId: project.documentFileId,
		documentTitle: activeFile?.displayName?.trim() || project.title,
		queue,
		clientEmail,
		clientFirstName: fromSignatory?.firstName ?? fromClient.firstName,
		clientLastName: fromSignatory?.lastName ?? fromClient.lastName,
		notarizationType: activeFile?.notarizationType ?? request.notarizationType ?? "acknowledgment",
		signingMode: project.signingMode,
	}

	return { ...bootstrap, fromReview: true }
}

/** Prepare session storage and return true when QuickSign can open for this IEN review. */
export async function prepareReviewQuicksignSession(
	request: DocumentReviewRequest
): Promise<ReviewQuicksignBootstrap> {
	const projectId = request.activeQuicksignProjectId
	if (!projectId) {
		throw new Error(
			"QuickSign is not ready for this review yet. Ask the client to accept the quote first."
		)
	}

	let review = request
	if (!review.clientEmail?.trim()) {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
		review = (await (orpcClient as any).documentReviewRequest.get({
			id: request.id,
		})) as DocumentReviewRequest
	}

	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
	const project = (await (orpcClient as any).quicksign.get({ id: projectId })) as QuicksignProject
	const bootstrap = buildReviewQuicksignBootstrap(review, project)
	if (!bootstrap) {
		throw new Error("Could not load QuickSign for this review.")
	}

	clearPersistedQuicksignSession()
	saveReviewQuicksignBootstrap(bootstrap)
	return bootstrap
}
