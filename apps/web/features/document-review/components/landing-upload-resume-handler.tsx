"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import {
	DEFAULT_CONSULTATION_DURATION_MINUTES,
	DEFAULT_REN_SESSION_DURATION_MINUTES,
	type HybridParticipant,
	type UserProfile,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { uploadOpenDocumentFile } from "@/features/appointments/lib/upload-appointment-file"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useCreateDocumentReviewRequestMutation } from "@/features/document-review/api/document-review.hooks"
import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import { formatConsultationSchedule, isFutureSlot } from "../lib/consultation-schedule"
import { resolveUploadRequestTitle } from "../lib/group-uploaded-documents-by-type"
import {
	clearLandingPendingUploadDraft,
	hasLandingPendingUploadDraft,
	loadLandingPendingUploadDraftFiles,
	readLandingPendingUploadDraftMeta,
} from "../lib/landing-pending-upload-draft"
import { resolveResumeHybridParticipants } from "../lib/resolve-resume-hybrid-participants"
import { isUploadLocationVerificationRequiredError } from "../lib/upload-location-error"
import { ClientUploadPhoneDialog, hasProfileMobile } from "./client-upload-phone-gate"

function mutationErrorMessage(error: unknown): string {
	if (!error || typeof error !== "object") return "Could not submit your upload. Try again."
	const maybeMessage = (error as { message?: unknown }).message
	if (typeof maybeMessage === "string" && maybeMessage.trim()) return maybeMessage
	const shape = error as { data?: { message?: unknown } }
	if (typeof shape.data?.message === "string" && shape.data.message.trim())
		return shape.data.message
	return "Could not submit your upload. Try again."
}

/**
 * The resume path has no location gate (out of scope for this task), so with server enforcement on
 * a notarization draft can be rejected for a missing or stale location check. The draft is only
 * cleared after a successful create, so it is still saved: say so and ask the user to verify.
 */
export const LANDING_RESUME_LOCATION_MESSAGE =
	"Your document is saved. Verify your location by starting an upload, then try again."

function resumeErrorMessage(error: unknown): string {
	return isUploadLocationVerificationRequiredError(error)
		? LANDING_RESUME_LOCATION_MESSAGE
		: mutationErrorMessage(error)
}

export function LandingUploadResumeHandler() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const createMutation = useCreateDocumentReviewRequestMutation()
	const [kycDialogOpen, setKycDialogOpen] = React.useState(false)
	const [phoneDialogOpen, setPhoneDialogOpen] = React.useState(false)
	const resumeAttemptedRef = React.useRef(false)
	const phoneReadyRef = React.useRef(false)

	const shouldResume =
		searchParams.get("resumeLandingUpload") === "1" || hasLandingPendingUploadDraft()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const profileEmail = profile?.email

	const clearResumeQuery = React.useCallback(() => {
		const params = new URLSearchParams(searchParams.toString())
		params.delete("resumeLandingUpload")
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}, [pathname, router, searchParams])

	const submitPendingDraft = React.useCallback(async () => {
		const meta = readLandingPendingUploadDraftMeta()
		if (!meta) {
			clearResumeQuery()
			return
		}

		const isConsultation = meta.appointmentPurpose === "consultation"
		if (isConsultation && !isFutureSlot(meta.scheduledAtIso)) {
			await clearLandingPendingUploadDraft()
			clearResumeQuery()
			toast.error(
				"Your requested consultation time has passed. Please request the consultation again and choose a new date and time."
			)
			return
		}

		let hybridParticipants: HybridParticipant[] = []
		if (meta.sessionMode === "hybrid" && meta.hybridParticipants?.length) {
			// Re-check now that the client's own email is known (guest form could not).
			const resolved = resolveResumeHybridParticipants(meta.hybridParticipants, profileEmail)
			if (!resolved.ok) {
				// Never leave the user stuck on an un-resumable draft.
				await clearLandingPendingUploadDraft()
				clearResumeQuery()
				toast.error(`${resolved.message} Please submit your upload again.`)
				return
			}
			if (resolved.removedOwnEmail) {
				toast.message(
					"We removed your own email from the participants because it is the email of the account you signed in with."
				)
			}
			hybridParticipants = resolved.participants
		}

		const files = await loadLandingPendingUploadDraftFiles(meta)
		if (files.length === 0 && !isConsultation) {
			await clearLandingPendingUploadDraft()
			clearResumeQuery()
			toast.error("Your saved upload could not be found. Please upload your documents again.")
			return
		}

		const uploadedDocs = []
		for (const file of files) {
			const pdfFile = new File([file.blob], file.displayName, {
				type: file.mimeType || "application/pdf",
				lastModified: Date.now(),
			})
			const { fileObjectId } = await uploadOpenDocumentFile({ file: pdfFile })
			uploadedDocs.push({
				fileObjectId,
				displayName: file.displayName,
				sizeBytes: file.sizeBytes,
				mimeType: file.mimeType,
			})
		}

		const title = resolveUploadRequestTitle(uploadedDocs, {
			appointmentPurpose: meta.appointmentPurpose,
		})
		await createMutation.mutateAsync({
			title,
			note: meta.note,
			sessionMode: meta.sessionMode,
			signingMode: "live",
			appointmentPurpose: meta.appointmentPurpose,
			...(meta.sessionMode === "hybrid"
				? {
						clientAppearanceMode: meta.clientAppearanceMode === "remote" ? "remote" : "in_person",
					}
				: {}),
			hybridParticipants,
			clientRecordingRequested:
				meta.sessionMode === "remote" || meta.sessionMode === "hybrid"
					? Boolean(meta.clientRecordingRequested)
					: false,
			documentTypeIds: [],
			documents: uploadedDocs.map(doc => ({
				fileObjectId: doc.fileObjectId,
				displayName: doc.displayName,
			})),
			proposedSlots: isConsultation && meta.scheduledAtIso ? [meta.scheduledAtIso] : [],
			...(meta.appointmentPurpose === "consultation"
				? {
						durationMinutes:
							typeof meta.durationMinutes === "number"
								? meta.durationMinutes
								: DEFAULT_CONSULTATION_DURATION_MINUTES,
						legalSpecializations: meta.legalSpecializations ?? [],
						// Accepted before the draft was saved; replayed, not re-asked.
						disclaimerAccepted: meta.disclaimerAccepted === true,
					}
				: {
						durationMinutes:
							typeof meta.durationMinutes === "number"
								? meta.durationMinutes
								: DEFAULT_REN_SESSION_DURATION_MINUTES,
					}),
		})

		await clearLandingPendingUploadDraft()
		clearResumeQuery()
		toast.success(
			isConsultation && meta.scheduledAtIso
				? `${
						uploadedDocs.length > 0 ? "Document uploaded." : "Consultation request submitted."
					} Requested time: ${formatConsultationSchedule(
						meta.scheduledAtIso,
						meta.durationMinutes
					)}. A certified lawyer will confirm it with their quote.`
				: `Document uploaded. A certified notary will review it and contact you through ${brand.shortName}.`
		)
	}, [clearResumeQuery, createMutation, profileEmail])

	React.useEffect(() => {
		if (!shouldResume || resumeAttemptedRef.current) return
		if (profileQ.isLoading) return
		if (!profile) {
			if (searchParams.get("resumeLandingUpload") === "1") {
				clearResumeQuery()
			}
			return
		}

		const meta = readLandingPendingUploadDraftMeta()
		if (!meta) {
			clearResumeQuery()
			return
		}

		resumeAttemptedRef.current = true

		if (!kycVerified) {
			setKycDialogOpen(true)
			toast.message("Verify your identity to finish submitting your document.")
			return
		}

		if (!phoneReadyRef.current && !hasProfileMobile(profile.phone)) {
			setPhoneDialogOpen(true)
			return
		}

		void submitPendingDraft().catch(error => {
			resumeAttemptedRef.current = false
			toast.error(resumeErrorMessage(error))
		})
	}, [
		clearResumeQuery,
		kycVerified,
		profile,
		profileQ.isLoading,
		searchParams,
		shouldResume,
		submitPendingDraft,
	])

	function submitAfterPhone() {
		if (!phoneReadyRef.current && !hasProfileMobile(profile?.phone)) {
			setPhoneDialogOpen(true)
			return
		}
		void submitPendingDraft().catch(error => {
			toast.error(resumeErrorMessage(error))
		})
	}

	return profile ? (
		<>
			<ProfileKycRequiredDialog
				open={kycDialogOpen}
				onOpenChange={setKycDialogOpen}
				profile={profile}
				context="booking"
				onVerified={submitAfterPhone}
			/>
			<ClientUploadPhoneDialog
				open={phoneDialogOpen}
				onOpenChange={setPhoneDialogOpen}
				onSaved={() => {
					phoneReadyRef.current = true
					setPhoneDialogOpen(false)
					void submitPendingDraft().catch(error => {
						toast.error(resumeErrorMessage(error))
					})
				}}
			/>
		</>
	) : null
}
