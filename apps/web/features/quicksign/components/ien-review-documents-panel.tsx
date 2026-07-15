"use client"

import * as React from "react"

import type { DocumentReviewRequestFile } from "@repo/contracts"

import { Spinner } from "@/core/components/ui/spinner"
import { useDocumentReviewRequestQuery } from "@/features/document-review/api/document-review.hooks"
import { useQuicksignProjectsQuery } from "@/features/quicksign/api/quicksign.hooks"

import type { MeetingPayload, NotarizationType, SignerPayload } from "../lib/fixtures"
import { IenReviewDocumentCard } from "./ien-review-document-card"

interface ReviewDocumentRow {
	projectId: string
	documentIndex: number
	documentTitle: string
	notarizationType: NotarizationType
}

interface IenReviewDocumentsPanelProps {
	reviewRequestId: string
	principal: SignerPayload
	defaultNotarizationType: NotarizationType
	meeting: MeetingPayload
	isPreSignedReview?: boolean
	onAllLinksSentChange?: (allSent: boolean) => void
}

function resolveDocumentTitle(
	file: DocumentReviewRequestFile,
	index: number,
	total: number
): string {
	const name = file.displayName?.trim()
	if (name) return name
	return total > 1 ? `Document ${index}` : "Document"
}

export function IenReviewDocumentsPanel({
	reviewRequestId,
	principal,
	defaultNotarizationType,
	meeting,
	isPreSignedReview = false,
	onAllLinksSentChange,
}: IenReviewDocumentsPanelProps) {
	const reviewQ = useDocumentReviewRequestQuery(reviewRequestId)

	const rows = React.useMemo((): ReviewDocumentRow[] => {
		const review = reviewQ.data
		if (!review?.files?.length) return []

		const sorted = [...review.files].sort((a, b) => a.sortOrder - b.sortOrder)
		const total = sorted.length

		return sorted
			.map((file, index) => {
				const projectId = file.quicksignProjectId?.trim()
				if (!projectId) return null
				return {
					projectId,
					documentIndex: index + 1,
					documentTitle: resolveDocumentTitle(file, index + 1, total),
					notarizationType: (file.notarizationType ??
						review.notarizationType ??
						defaultNotarizationType) as NotarizationType,
				}
			})
			.filter((row): row is ReviewDocumentRow => row !== null)
	}, [defaultNotarizationType, reviewQ.data])

	const projectsQ = useQuicksignProjectsQuery({ enabled: rows.length > 0 })
	const projectById = React.useMemo(() => {
		const map = new Map<
			string,
			{
				appointmentId: string | null
				documentFileId: string | null
			}
		>()
		const projects = (projectsQ.data ?? []) as Array<{
			id: string
			appointmentId: string | null
			documentFileId: string | null
		}>
		for (const project of projects) {
			map.set(project.id, project)
		}
		return map
	}, [projectsQ.data])

	const allLinksSent = React.useMemo(() => {
		if (!rows.length) return false
		return rows.every(row => Boolean(projectById.get(row.projectId)?.appointmentId))
	}, [projectById, rows])

	React.useEffect(() => {
		onAllLinksSentChange?.(allLinksSent)
	}, [allLinksSent, onAllLinksSentChange])

	function handleStatusChange() {
		void reviewQ.refetch()
		void projectsQ.refetch()
	}

	if (reviewQ.isLoading) {
		return (
			<div className="text-muted-foreground flex items-center gap-2 text-xs">
				<Spinner className="size-4" />
				Loading review documents…
			</div>
		)
	}

	if (reviewQ.isError) {
		return (
			<p className="text-destructive text-xs" role="alert">
				Could not load documents for this review.
			</p>
		)
	}

	if (!rows.length) {
		return (
			<p className="text-muted-foreground text-xs leading-relaxed">
				No signing projects found yet. Use Initiate Signing Process above first.
			</p>
		)
	}

	return (
		<div className="space-y-3">
			<p className="text-muted-foreground text-xs leading-relaxed">
				{isPreSignedReview ? (
					<>
						Plot notary fields and sign as ENP for each document. When you seal, the session is
						complete — pre-sign acknowledgments and DocOnChain signatures are recorded on the
						notarial book automatically.
					</>
				) : (
					<>
						All {rows.length} documents are ready. Live signing order: principal and witnesses
						finish assigned documents → you seal as ENP. That finishes the session; the notarial
						book records DocOnChain signatures from the pre-sign acknowledgments automatically.
					</>
				)}
			</p>

			<div className="max-h-[70vh] overflow-auto pr-1">
				<div
					className={
						isPreSignedReview
							? "grid gap-3 lg:grid-cols-2"
							: "mx-auto grid max-w-4xl grid-cols-1 gap-4"
					}
				>
					{rows.map(row => (
						<IenReviewDocumentCard
							key={row.projectId}
							projectId={row.projectId}
							documentIndex={row.documentIndex}
							documentTitle={row.documentTitle}
							principal={principal}
							notarizationType={row.notarizationType}
							meeting={meeting}
							onStatusChange={handleStatusChange}
						/>
					))}
				</div>
			</div>
		</div>
	)
}
