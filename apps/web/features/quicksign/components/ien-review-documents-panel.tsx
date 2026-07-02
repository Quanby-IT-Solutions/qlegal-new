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
	onAllLinksSentChange?: (allSent: boolean) => void
}

function resolveDocumentTitle(file: DocumentReviewRequestFile, index: number, total: number): string {
	const name = file.displayName?.trim()
	if (name) return name
	return total > 1 ? `Document ${index}` : "Document"
}

export function IenReviewDocumentsPanel({
	reviewRequestId,
	principal,
	defaultNotarizationType,
	meeting,
	onAllLinksSentChange,
}: IenReviewDocumentsPanelProps) {
	const [refreshKey, setRefreshKey] = React.useState(0)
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
					notarizationType: (file.notarizationType ?? review.notarizationType ?? defaultNotarizationType) as NotarizationType,
				}
			})
			.filter((row): row is ReviewDocumentRow => row !== null)
	}, [defaultNotarizationType, reviewQ.data])

	const projectsQ = useQuicksignProjectsQuery({ enabled: rows.length > 0 })
	const projectById = React.useMemo(() => {
		const map = new Map<string, { appointmentId: string | null }>()
		const projects = (projectsQ.data ?? []) as { id: string; appointmentId: string | null }[]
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
		setRefreshKey(key => key + 1)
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
		<div className="space-y-3" key={refreshKey}>
			<p className="text-muted-foreground text-xs leading-relaxed">
				All {rows.length} documents are ready. Add witnesses per document if needed, then plot
				fields, send links, and copy the principal link — work on them in any order.
			</p>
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
	)
}
