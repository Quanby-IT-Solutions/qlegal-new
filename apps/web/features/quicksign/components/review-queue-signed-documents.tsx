"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQuery } from "@tanstack/react-query"

import type {
	DocumentReviewRequest,
	ListMeetingDocumentSignersResult,
	QuicksignProject,
	SigningMode,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { useQuicksignProjectQuery } from "@/features/quicksign/api/quicksign.hooks"
import { hasQuicksignSigningProject } from "@/features/quicksign/lib/quicksign-plot-ready"

import { QuicksignNotarizedPdfActions } from "./quicksign-notarized-pdf-actions"

/** OpenAPI client typing is looser than the contract router. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

interface ReviewQueueSignedDocumentsProps {
	reviewRequestId: string
}

type ReviewNotarizationType = NonNullable<DocumentReviewRequest["notarizationType"]>

function isReviewPreSignedEligible(
	reviewSigningMode: SigningMode | undefined,
	notarizationType: ReviewNotarizationType | undefined
): boolean {
	if (reviewSigningMode !== "pre_signed") return false
	return notarizationType === "acknowledgment" || notarizationType === "oath_affirmation"
}

function ReviewQueueSignedDocumentRow({
	projectId,
	index,
	total,
	title,
	reviewSigningMode,
	notarizationType,
}: {
	projectId: string
	index: number
	total: number
	title: string
	reviewSigningMode: SigningMode | undefined
	notarizationType: ReviewNotarizationType | undefined
}) {
	const projectQ = useQuicksignProjectQuery(projectId)
	const project = projectQ.data as QuicksignProject | undefined

	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		project?.appointmentId ?? undefined,
		project?.documentFileId ?? undefined,
		{ pollWhileSigning: true }
	)

	const signersResult = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined

	const allSignersSigned = signersResult?.completed === true
	const isPreSigned =
		project?.signingMode === "pre_signed" ||
		isReviewPreSignedEligible(reviewSigningMode, notarizationType)
	const presignedUsesEnpSeal =
		isPreSigned &&
		Boolean(project?.plotCompletedAt ?? hasQuicksignSigningProject(project))
	const enpSigner = signersResult?.signers.find(s => s.role === "notary")
	const appointmentQ = useAppointmentQuery(project?.appointmentId ?? undefined)
	const sessionStartedAtMs = React.useMemo(() => {
		const apt = (appointmentQ.data ?? {}) as Record<string, unknown>
		const raw =
			typeof apt.confirmedAt === "string"
				? apt.confirmedAt
				: typeof apt.createdAt === "string"
					? apt.createdAt
					: null
		if (!raw) return null
		const ms = new Date(raw).getTime()
		return Number.isNaN(ms) ? null : ms
	}, [appointmentQ.data])
	const enpSignedAtMs = enpSigner?.signedAt ? new Date(enpSigner.signedAt).getTime() : null
	const enpSignedDuringSession =
		sessionStartedAtMs !== null &&
		enpSignedAtMs !== null &&
		!Number.isNaN(enpSignedAtMs) &&
		enpSignedAtMs >= sessionStartedAtMs
	const enpHasSigned =
		enpSigner?.status === "signed" && (!presignedUsesEnpSeal || enpSignedDuringSession)
	const signingComplete = isPreSigned
		? enpHasSigned
		: allSignersSigned || project?.signingComplete === true
	const registrySynced = project?.registrySynced ?? false

	if (!signingComplete || !project?.appointmentId || !project.documentFileId) {
		return null
	}

	const label = title.trim() || `Document ${index}`

	return (
		<div className="bg-background/60 space-y-2 rounded-md border border-green-500/20 p-3">
			<p className="text-sm font-medium">
				Document {index} of {total}: {label}
			</p>
			<QuicksignNotarizedPdfActions
				quicksignProjectId={projectId}
				appointmentId={project.appointmentId}
				documentFileId={project.documentFileId}
				documentTitle={label}
				registrySynced={registrySynced}
				registryActId={project.registryActId ?? null}
				canAccessNotarized={signingComplete}
				isPreSigned={isPreSigned && !presignedUsesEnpSeal}
				documentPassword={project.documentPassword ?? null}
			/>
		</div>
	)
}

export function ReviewQueueSignedDocuments({ reviewRequestId }: ReviewQueueSignedDocumentsProps) {
	const reviewQ = useQuery<DocumentReviewRequest>({
		...api.documentReviewRequest.get.queryOptions({
			input: { id: reviewRequestId },
		}),
		staleTime: 10 * 1000,
		refetchInterval: 10 * 1000,
	})
	const files = reviewQ.data?.files ?? []
	const total = files.length
	const reviewSigningMode = reviewQ.data?.signingMode
	const notarizationType = reviewQ.data?.notarizationType

	const rows = files
		.map((file, i) => ({
			projectId: file.quicksignProjectId,
			index: i + 1,
			title: file.displayName?.trim() || `Document ${i + 1}`,
		}))
		.filter((row): row is { projectId: string; index: number; title: string } =>
			Boolean(row.projectId)
		)

	if (!rows.length) return null

	return (
		<div
			className="flex items-start gap-3 rounded-lg border border-green-500/30 bg-green-500/5 p-3"
			role="status"
		>
			<HugeiconsIcon
				icon={CheckmarkCircle02Icon}
				strokeWidth={2}
				className="mt-0.5 size-5 shrink-0 text-green-600 dark:text-green-500"
				aria-hidden
			/>
			<div className="min-w-0 flex-1 space-y-3">
				<div className="space-y-1">
					<p className="text-sm font-medium text-green-700 dark:text-green-400">Signed documents</p>
					<p className="text-muted-foreground text-xs leading-relaxed">
						{total > 1
							? `${total} documents from this review — view or download each notarized PDF below.`
							: "View or download the notarized PDF below."}
					</p>
				</div>
				<div className="space-y-2">
					{rows.map(row => (
						<ReviewQueueSignedDocumentRow
							key={row.projectId}
							projectId={row.projectId}
							index={row.index}
							total={total}
							title={row.title}
							reviewSigningMode={reviewSigningMode}
							notarizationType={notarizationType ?? undefined}
						/>
					))}
				</div>
			</div>
		</div>
	)
}
