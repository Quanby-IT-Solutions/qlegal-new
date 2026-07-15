"use client"

import * as React from "react"

import type { DocumentReviewRequestFile } from "@repo/contracts"

import { Spinner } from "@/core/components/ui/spinner"
import { useDocumentReviewRequestQuery } from "@/features/document-review/api/document-review.hooks"
import { useQuicksignProjectsQuery } from "@/features/quicksign/api/quicksign.hooks"

import type { MeetingPayload, NotarizationType, SignerPayload } from "../lib/fixtures"
import { IenReviewDocumentCard } from "./ien-review-document-card"
import { QuicksignEnbSigningSection } from "./quicksign-enb-signing-section"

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
	const [completedProjectIds, setCompletedProjectIds] = React.useState<Set<string>>(() => new Set())
	const [sessionMetaByProject, setSessionMetaByProject] = React.useState<
		Map<string, { appointmentId: string | null; documentFileId: string | null }>
	>(() => new Map())
	const enbSectionRef = React.useRef<HTMLDivElement | null>(null)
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
				signingMode?: "live" | "pre_signed"
				signingComplete?: boolean
				signatories?: Array<{ role: "principal" | "witness" | "notary"; signedAt: string | null }>
			}
		>()
		const projects = (projectsQ.data ?? []) as Array<{
			id: string
			appointmentId: string | null
			documentFileId: string | null
			signingMode?: "live" | "pre_signed"
			signingComplete?: boolean
			signatories?: Array<{ role: "principal" | "witness" | "notary"; signedAt: string | null }>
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

	/** Live: every document’s principal finished (unlocks ENB). Pre-signed: each card reports ENP seal. */
	const allDocumentsSigned = React.useMemo(() => {
		if (!rows.length) return false
		if (rows.every(row => completedProjectIds.has(row.projectId))) return true
		if (isPreSignedReview) return false
		return rows.every(row => {
			const project = projectById.get(row.projectId)
			const principal = project?.signatories?.find(s => s.role === "principal")
			return Boolean(principal?.signedAt)
		})
	}, [completedProjectIds, isPreSignedReview, projectById, rows])

	React.useEffect(() => {
		onAllLinksSentChange?.(allLinksSent)
	}, [allLinksSent, onAllLinksSentChange])

	const handleDocumentCompleteChange = React.useCallback(
		(
			projectId: string,
			complete: boolean,
			meta?: { appointmentId: string | null; documentFileId: string | null }
		) => {
			if (meta) {
				setSessionMetaByProject(prev => {
					const existing = prev.get(projectId)
					if (
						existing?.appointmentId === meta.appointmentId &&
						existing?.documentFileId === meta.documentFileId
					) {
						return prev
					}
					const next = new Map(prev)
					next.set(projectId, meta)
					return next
				})
			}
			setCompletedProjectIds(prev => {
				const has = prev.has(projectId)
				if (complete === has) return prev
				const next = new Set(prev)
				if (complete) next.add(projectId)
				else next.delete(projectId)
				return next
			})
		},
		[]
	)

	function handleStatusChange() {
		void reviewQ.refetch()
		void projectsQ.refetch()
	}

	const sharedAppointment = React.useMemo(() => {
		for (const meta of sessionMetaByProject.values()) {
			if (meta.appointmentId?.trim()) return meta.appointmentId.trim()
		}
		const aptIds = rows
			.map(r => projectById.get(r.projectId)?.appointmentId?.trim())
			.filter((id): id is string => Boolean(id))
		const unique = [...new Set(aptIds)]
		return unique.length === 1 ? unique[0] : (unique[0] ?? null)
	}, [projectById, rows, sessionMetaByProject])

	const sharedDocumentFileId = React.useMemo(() => {
		for (const meta of sessionMetaByProject.values()) {
			if (meta.documentFileId?.trim()) return meta.documentFileId.trim()
		}
		const fileIds = rows
			.map(r => projectById.get(r.projectId)?.documentFileId?.trim())
			.filter((id): id is string => Boolean(id))
		return fileIds[0] ?? null
	}, [projectById, rows, sessionMetaByProject])

	const showEnbSection = Boolean(sharedAppointment && sharedDocumentFileId && allDocumentsSigned)

	React.useEffect(() => {
		if (!showEnbSection) return
		enbSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
	}, [showEnbSection])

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
						Plot notary fields and sign as ENP for each document. After the sealed PDF is ready,
						principal and witnesses confirm the notarial book (ENB) with the same DocOnChain
						signature checkbox (email + Messages) — then the book is complete.
					</>
				) : (
					<>
						All {rows.length} documents are ready. Order for live signing: principal and witnesses
						finish their assigned documents → you seal as ENP → notarial book (ENB) confirmations can
						run in parallel once each party has finished their documents.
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
							onDocumentCompleteChange={handleDocumentCompleteChange}
						/>
					))}
				</div>
			</div>

			{showEnbSection ? (
				<div ref={enbSectionRef} className="scroll-mt-4">
					<QuicksignEnbSigningSection
						appointmentId={sharedAppointment!}
						documentFileId={sharedDocumentFileId!}
						documentTitle={`Document review (${rows.length} documents)`}
						notarizationType={defaultNotarizationType}
						signerEmail={principal.email}
						documentSigningComplete={allDocumentsSigned}
						singleButton
					/>
				</div>
			) : null}
		</div>
	)
}
