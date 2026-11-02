import { toast } from "sonner"

import {
	emitPrincipalReviewAttention,
	type PrincipalReviewAttentionStatus,
} from "@/features/document-review/lib/principal-review-approved-signal"
import { showDocumentUploadDesktopNotification } from "@/features/settings/lib/desktop-notifications"
import { loadNotificationPreferences } from "@/features/settings/lib/notification-preferences"
import {
	playDocumentUploadNotificationSound,
	playDocumentUploadNotificationVoice,
} from "@/features/settings/lib/play-notification-sound"

const RECENT_ALERT_TTL_MS = 60_000
const recentAlertKeys = new Set<string>()

function markAlerted(key: string) {
	if (typeof window === "undefined") return false
	if (recentAlertKeys.has(key)) return false
	recentAlertKeys.add(key)
	window.setTimeout(() => recentAlertKeys.delete(key), RECENT_ALERT_TTL_MS)
	return true
}

export function principalReviewAttentionCopy(
	status: PrincipalReviewAttentionStatus,
	docTitle?: string | null
): { title: string; description: string } {
	if (status === "quote_sent") {
		return {
			title: "Quote ready",
			description: docTitle?.trim()
				? `${docTitle.trim()} has a quote ready for your review.`
				: "A notary sent a quote for your upload — review it in Book Appointment.",
		}
	}
	if (status === "enp_decision") {
		return {
			title: "Notary approved your upload",
			description: docTitle?.trim()
				? `${docTitle.trim()} was approved. The notary will send a quote next.`
				: "A notary approved your upload. They will send a quote next.",
		}
	}
	return {
		title: "Document approved",
		description: docTitle?.trim()
			? `${docTitle.trim()} was approved by a notary.`
			: "A notary approved your upload — open Book Appointment to continue.",
	}
}

/**
 * Principal-only feedback when an ENP sends a quote or approves a review.
 * Safe to call from list transition detection and from the global WS notifier.
 */
export function notifyPrincipalReviewAttention(options: {
	reviewRequestId: string
	status: PrincipalReviewAttentionStatus
	docTitle?: string | null
	onOpen?: () => void
}) {
	const { reviewRequestId, status, docTitle, onOpen } = options
	const alertKey = `${reviewRequestId}:${status}`
	if (!markAlerted(alertKey)) return false

	emitPrincipalReviewAttention(reviewRequestId, status)

	const prefs = loadNotificationPreferences()
	if (prefs.documentUploadAlert === "sound") {
		playDocumentUploadNotificationSound()
	} else if (prefs.documentUploadAlert === "voice") {
		playDocumentUploadNotificationVoice()
	}

	const copy = principalReviewAttentionCopy(status, docTitle)
	const toastId = `document-review-${status}-${reviewRequestId}`
	const handleOpen = onOpen ?? (() => undefined)

	toast.message(copy.title, {
		id: toastId,
		description: copy.description,
		duration: 12_000,
		action: {
			label: "Open",
			onClick: handleOpen,
		},
	})

	if (prefs.documentUpdates) {
		void showDocumentUploadDesktopNotification({
			title: copy.title,
			body: copy.description,
			tag: toastId,
			href:
				status === "enp_decision" ? `/upload-document/${reviewRequestId}` : "/book-appointments",
			onClickNavigate: handleOpen,
		})
	}

	return true
}
