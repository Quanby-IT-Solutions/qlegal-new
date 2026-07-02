"use client"

import * as React from "react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { witnessAttestationApplies, type ListIenAttestationsResponse, type QuicksignProject } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useListQuicksignIenAttestationsQuery,
	useRecordQuicksignIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import { PlotConfirmDialog } from "@/features/appointments/components/meeting/dialogs/plot-confirm-dialog"

import {
	useFinalizeQuicksignMutation,
	useQuicksignProjectQuery,
	useSetQuicksignWitnessesMutation,
} from "../api/quicksign.hooks"
import { useQuicksignPlotting } from "../api/use-quicksign-plotting"
import { buildScheduledAtIso } from "../lib/build-meeting-schedule"
import type { MeetingPayload, NotarizationType, SignerPayload, WitnessPayload } from "../lib/fixtures"
import {
	normalizedWitnessPayloads,
	QuicksignWitnessEditor,
	witnessesFormValid,
} from "./quicksign-witness-editor"

function buildIenPrincipalSignUrl(appointmentId: string, documentFileId: string): string {
	if (typeof window === "undefined") return ""
	const params = new URLSearchParams({ documentFileId, role: "principal" })
	return `${window.location.origin}/appointments/${appointmentId}/ien-sign?${params.toString()}`
}

function witnessesFromProject(project: QuicksignProject | undefined): WitnessPayload[] {
	if (!project?.signatories?.length) return []
	return project.signatories
		.filter(s => s.role === "witness")
		.sort((a, b) => a.order - b.order)
		.map(s => {
			const parts = s.name.trim().split(/\s+/)
			const firstName = parts[0] ?? ""
			const lastName = parts.slice(1).join(" ")
			return { email: s.email, firstName, lastName }
		})
}

interface FinalizeResult {
	appointmentId: string
	documentFileId: string
	signDocumentUrl: string
}

interface IenReviewDocumentCardProps {
	projectId: string
	documentIndex: number
	documentTitle: string
	principal: SignerPayload
	notarizationType: NotarizationType
	meeting: MeetingPayload
	onStatusChange?: () => void
}

export function IenReviewDocumentCard({
	projectId,
	documentIndex,
	documentTitle,
	principal,
	notarizationType,
	meeting,
	onStatusChange,
}: IenReviewDocumentCardProps) {
	const [copied, setCopied] = React.useState(false)
	const [finalizeResult, setFinalizeResult] = React.useState<FinalizeResult | null>(null)
	const [witnesses, setWitnesses] = React.useState<WitnessPayload[]>([])
	const [witnessesDirty, setWitnessesDirty] = React.useState(false)
	const [witnessesExpanded, setWitnessesExpanded] = React.useState(false)

	const projectQ = useQuicksignProjectQuery(projectId)
	const project = projectQ.data as QuicksignProject | undefined
	const plotting = useQuicksignPlotting(projectId)
	const finalizeMeeting = useFinalizeQuicksignMutation()
	const setWitnessesMutation = useSetQuicksignWitnessesMutation()
	const recordEnpAttestation = useRecordQuicksignIenAttestationMutation()

	const ienAttestationsQ = useListQuicksignIenAttestationsQuery(projectId, {
		enabled: Boolean(projectId) && !project?.appointmentId,
	})
	const enpAlreadyAttested = React.useMemo(() => {
		const rows =
			(ienAttestationsQ.data as ListIenAttestationsResponse | undefined)?.attestations ?? []
		return rows.some(a => a.role === "enp")
	}, [ienAttestationsQ.data])

	const witnessesAllowed = witnessAttestationApplies(notarizationType)
	const plotDone = Boolean(project?.plotCompletedAt)
	const linksSent = Boolean(project?.appointmentId || finalizeResult?.appointmentId)
	const plotReady =
		Boolean(project?.doconchainProjectUuid?.trim()) &&
		(project?.status === "draft" || plotDone)
	const signersLocked = linksSent
	const savedWitnessCount = witnessesFromProject(project).length

	React.useEffect(() => {
		if (!project || witnessesDirty) return
		setWitnesses(witnessesFromProject(project))
		if (witnessesFromProject(project).length > 0) {
			setWitnessesExpanded(true)
		}
	}, [project, witnessesDirty])

	const principalSignUrl = React.useMemo(() => {
		if (finalizeResult?.appointmentId && finalizeResult.documentFileId) {
			return buildIenPrincipalSignUrl(finalizeResult.appointmentId, finalizeResult.documentFileId)
		}
		if (project?.appointmentId && project.documentFileId) {
			return buildIenPrincipalSignUrl(project.appointmentId, project.documentFileId)
		}
		return finalizeResult?.signDocumentUrl ?? ""
	}, [finalizeResult, project?.appointmentId, project?.documentFileId])

	const principalLabel =
		[principal.firstName, principal.lastName].filter(Boolean).join(" ").trim() || principal.email

	async function handleSaveWitnesses() {
		if (!witnessesFormValid(witnesses)) {
			toast.error("Complete every witness field (name and email) or remove the witness row.")
			return
		}

		try {
			await setWitnessesMutation.mutateAsync({
				id: projectId,
				witnesses: normalizedWitnessPayloads(witnesses),
			})
			setWitnessesDirty(false)
			void projectQ.refetch()
			onStatusChange?.()
			if (plotDone) {
				toast.success("Witnesses saved. Re-open the plotter to place witness signature fields.")
			} else {
				toast.success("Witnesses saved for this document.")
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save witnesses for this document."))
		}
	}

	async function handleSendSignLink() {
		if (!plotDone) {
			toast.error("Plot signature fields before sending signing links.")
			return
		}
		if (witnessesDirty) {
			toast.error("Save witnesses for this document before sending signing links.")
			return
		}
		if (linksSent) return

		try {
			if (!enpAlreadyAttested) {
				await recordEnpAttestation.mutateAsync({
					id: projectId,
					role: "enp",
					acknowledged: true,
					notarizationType,
				})
			}

			const result = (await finalizeMeeting.mutateAsync({
				id: projectId,
				scheduledAt: buildScheduledAtIso(meeting.date, meeting.time),
				title: documentTitle.trim() || undefined,
				notarizationType,
				sessionMode: "in_person",
				notes: meeting.notes.trim() || undefined,
			})) as FinalizeResult

			setFinalizeResult(result)
			void projectQ.refetch()
			onStatusChange?.()
			toast.success(`Signing link sent for document ${documentIndex}.`)
		} catch (e) {
			const message = getOrpcMutationErrorMessage(e, "Could not send signing links.")
			const displayMessage =
				(e as { data?: { quicksign?: { code?: string } } })?.data?.quicksign?.code ===
				"SIGNER_NOT_REGISTERED"
					? "The principal email must match a registered client account."
					: message
			toast.error(displayMessage)
		}
	}

	async function handleCopyLink() {
		if (!principalSignUrl) return
		try {
			await navigator.clipboard.writeText(principalSignUrl)
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
			toast.success("Principal signing link copied.")
		} catch {
			toast.error("Could not copy the link.")
		}
	}

	async function handleConfirmPlotDone() {
		if (witnessesDirty) {
			toast.error("Save witnesses before confirming plotting.")
			return false
		}
		const ok = await plotting.handleConfirmPlotDone()
		if (ok) onStatusChange?.()
		return ok
	}

	async function handlePlotClick() {
		if (witnessesDirty) {
			toast.error("Save witnesses for this document before plotting.")
			return
		}
		await plotting.handlePlotClick()
	}

	const sendLoading =
		finalizeMeeting.isPending || recordEnpAttestation.isPending || setWitnessesMutation.isPending

	return (
		<>
			<div
				className={cn(
					"space-y-3 rounded-lg border p-3",
					linksSent && "border-emerald-500/30 bg-emerald-500/5"
				)}
			>
				<div className="flex flex-wrap items-start justify-between gap-2">
					<div className="min-w-0 space-y-1">
						<p className="text-sm font-medium leading-snug">
							Document {documentIndex}
							<span className="text-muted-foreground font-normal"> · </span>
							{documentTitle}
						</p>
						<p className="text-muted-foreground text-[11px] leading-snug">
							Principal: {principalLabel || "—"}
							{principal.email ? ` (${principal.email})` : null}
						</p>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{savedWitnessCount > 0 ? (
							<Badge variant="outline" className="text-[10px] font-normal">
								{savedWitnessCount} witness{savedWitnessCount === 1 ? "" : "es"}
							</Badge>
						) : null}
						{plotDone ? (
							<Badge variant="secondary" className="text-[10px] font-normal">
								Plotted
							</Badge>
						) : null}
						{linksSent ? (
							<Badge className="gap-1 text-[10px] font-normal">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
								Links sent
							</Badge>
						) : null}
					</div>
				</div>

				{witnessesAllowed ? (
					<div className="space-y-2 rounded-md border border-dashed p-2.5">
						<div className="flex items-center justify-between gap-2">
							<p className="text-xs font-medium">Signers for this document</p>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="h-7 text-[11px]"
								disabled={signersLocked}
								onClick={() => setWitnessesExpanded(open => !open)}
							>
								{witnessesExpanded ? "Hide" : "Add witnesses"}
							</Button>
						</div>

						{witnessesExpanded ? (
							<>
								<QuicksignWitnessEditor
									witnesses={witnesses}
									disabled={signersLocked || setWitnessesMutation.isPending}
									compact
									onChange={next => {
										setWitnesses(next)
										setWitnessesDirty(true)
									}}
								/>
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="w-full sm:w-auto"
									disabled={
										signersLocked ||
										setWitnessesMutation.isPending ||
										!witnessesFormValid(witnesses)
									}
									onClick={() => void handleSaveWitnesses()}
								>
									{setWitnessesMutation.isPending && <Spinner className="mr-2" />}
									Save witnesses
								</Button>
								{witnessesDirty ? (
									<p className="text-muted-foreground text-[11px] leading-snug">
										Save witnesses before plotting so their fields appear in the signature plotter.
									</p>
								) : null}
							</>
						) : (
							<p className="text-muted-foreground text-[11px] leading-snug">
								{savedWitnessCount > 0
									? `${savedWitnessCount} witness${savedWitnessCount === 1 ? "" : "es"} saved for this document.`
									: "No witnesses yet. Add them here if this document requires witness attestation."}
							</p>
						)}
					</div>
				) : null}

				<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
					<Button
						type="button"
						size="sm"
						variant={plotDone ? "outline" : "default"}
						className="sm:flex-1"
						disabled={!plotReady || plotting.isPlottingPending || sendLoading || witnessesDirty}
						onClick={() => void handlePlotClick()}
					>
						{plotting.isPlottingPending && <Spinner className="mr-2" />}
						{plotDone ? "Re-open plotter" : "Plot signature"}
					</Button>

					<Button
						type="button"
						size="sm"
						variant="secondary"
						className="sm:flex-1"
						disabled={!plotDone || linksSent || sendLoading || witnessesDirty}
						onClick={() => void handleSendSignLink()}
					>
						{sendLoading && <Spinner className="mr-2" />}
						{linksSent ? "Sign link sent" : "Send sign link"}
					</Button>

					<Button
						type="button"
						size="sm"
						variant="outline"
						className="sm:w-auto"
						disabled={!principalSignUrl}
						onClick={() => void handleCopyLink()}
					>
						{copied ? "Copied!" : "Copy link"}
					</Button>
				</div>

				{principalSignUrl && linksSent ? (
					<div className="space-y-1">
						<p className="text-muted-foreground text-[10px] font-medium uppercase tracking-wide">
							Principal signing link
						</p>
						<Input readOnly value={principalSignUrl} className="h-8 text-[11px]" />
					</div>
				) : null}
			</div>

			<PlotConfirmDialog
				open={Boolean(plotting.plotConfirmOpen)}
				onOpenChange={open => {
					if (!open) plotting.setPlotConfirmOpen(false)
				}}
				documentName={documentTitle}
				isConfirming={plotting.isConfirmingPlot}
				onConfirm={() => void handleConfirmPlotDone()}
			/>
		</>
	)
}
