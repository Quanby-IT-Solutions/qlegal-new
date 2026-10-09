import docusign from "docusign-esign"

import { env, publicAppUrl } from "@/config/env.config"

/**
 * The `eventNotification` DocuSign attaches to each envelope we create (DS-HOOK-1).
 *
 * Returns null when Connect is not configured — no secret, or no reachable URL —
 * so envelopes are still created and polling still works. An unconfigured webhook
 * costs responsiveness, never correctness.
 *
 * Subscribes only to the events the signing flows consume. Every extra event is a
 * delivery to verify and discard.
 */
export function buildDocusignEventNotification(): unknown | null {
	const secret = env.DOCUSIGN_CONNECT_SECRET?.trim()
	if (!secret) return null

	const base = (env.DOCUSIGN_CONNECT_WEBHOOK_URL?.trim() || "").replace(/\/$/, "")
	// A localhost URL is accepted in development so a tunnel can be pointed at it,
	// but it is never guessed: DocuSign must be able to reach whatever we send.
	const url = base || `${publicAppUrl().replace(/\/$/, "")}/api/v1/docusign/connect/webhook`
	if (!/^https?:\/\//i.test(url)) return null

	return docusign.EventNotification.constructFromObject({
		url,
		loggingEnabled: "true",
		requireAcknowledgment: "true",
		includeDocuments: "false",
		includeCertificateOfCompletion: "false",
		eventData: docusign.ConnectEventData.constructFromObject({ version: "restv2.1" }),
		envelopeEvents: [
			docusign.EnvelopeEvent.constructFromObject({ envelopeEventStatusCode: "completed" }),
			docusign.EnvelopeEvent.constructFromObject({ envelopeEventStatusCode: "declined" }),
			docusign.EnvelopeEvent.constructFromObject({ envelopeEventStatusCode: "voided" }),
		],
		recipientEvents: [
			docusign.RecipientEvent.constructFromObject({ recipientEventStatusCode: "Completed" }),
			docusign.RecipientEvent.constructFromObject({ recipientEventStatusCode: "Declined" }),
		],
	})
}
