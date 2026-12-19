"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	ArrowRight01Icon,
	ArrowUp01Icon,
	Copy01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { EnbAccessRequest } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import {
	displayDocNo,
	displayEntryNumber,
	formatLedgerEnpRemarks,
	isCancelledRegistryAct,
	SC_SYNC_LABELS,
	type RegistryAct,
	type SCSyncStatus,
} from "../lib/fixtures"
import { formatRegistryDateTime } from "../lib/format-registry-date-time"
import { formatRegistryScreenFee } from "../lib/format-registry-fees-charged"
import { bookNoFromAct } from "../lib/notarial-book-filters"
import { scNotarialActLabel } from "../lib/sc-notarial-act-labels"
import { RegistryActDetailDialog } from "./registry-act-detail-dialog"
import { RegistryNotarizedPdfCell } from "./registry-notarized-pdf-cell"
import { ScSyncButton } from "./sc-sync-button"

interface RegistryTableProps {
	acts: RegistryAct[]
	runSync: (id: string) => Promise<void>
	/** Shown when `acts` is empty (e.g. no rows yet vs filters excluded everything). */
	emptyMessage?: string
	enbAccessRequests?: EnbAccessRequest[]
	onReviewEnbRequest?: (request: EnbAccessRequest) => void
	/** Secretaries view the book only: hides the per-row SC "Sync" action. */
	readOnly?: boolean
}

const SC_VARIANT: Record<SCSyncStatus, "default" | "secondary" | "destructive" | "outline"> = {
	synced: "default",
	pending: "outline",
	failed: "destructive",
	not_started: "secondary",
}

const SC_DOT: Record<SCSyncStatus, string> = {
	synced: "bg-green-500",
	pending: "bg-amber-500",
	failed: "bg-destructive",
	not_started: "bg-muted-foreground/60",
}

function hasValue(value: string | null | undefined): value is string {
	const v = value?.trim()
	return Boolean(v) && v !== "—" && v !== "-"
}

function pageBook(act: RegistryAct): string {
	return `${act.pageNo?.trim() || "—"} / ${bookNoFromAct(act) ?? "—"}`
}

function ScStatusBadge({
	status,
	className,
	dot = true,
}: {
	status: SCSyncStatus
	className?: string
	dot?: boolean
}) {
	return (
		<Badge variant={SC_VARIANT[status]} className={cn("text-[0.625rem]", className)}>
			{dot ? (
				<span className={cn("size-1.5 shrink-0 rounded-full", SC_DOT[status])} aria-hidden />
			) : null}
			SC: {SC_SYNC_LABELS[status]}
		</Badge>
	)
}

/** Cancelled / incomplete / void / storage / CTC badges shown next to the SC status. */
function EntryStatusBadges({
	act,
	accessRequests,
}: {
	act: RegistryAct
	accessRequests: EnbAccessRequest[]
}) {
	const isCancelled = isCancelledRegistryAct(act)
	const storageExpired = act.storageStatus === "expired"
	const pendingCtc = accessRequests.some(r => r.certifiedTrueCopy && r.outcome === "pending")
	const pendingVoidRequest = Boolean(
		act.completionStatus === "completed" && act.voidRequestReason?.trim() && act.voidRequestedAt
	)
	const destructive = "border-destructive/40 text-destructive text-[0.625rem]"

	return (
		<>
			{isCancelled ? (
				<Badge
					variant="outline"
					className={destructive}
					title={
						act.appointmentCancelReason?.trim() || act.incompleteReason?.trim() || undefined
					}
				>
					Cancelled
				</Badge>
			) : act.completionStatus === "incomplete" ? (
				<Badge variant="outline" className="text-[0.625rem]">
					Incomplete
				</Badge>
			) : null}
			{act.completionStatus === "void" ? (
				<Badge variant="outline" className={destructive}>
					Void
				</Badge>
			) : null}
			{pendingVoidRequest ? (
				<Badge variant="outline" className={destructive} title={act.voidRequestReason ?? undefined}>
					Void request
				</Badge>
			) : null}
			{act.signingMode === "pre_signed" ? (
				<Badge variant="secondary" className="text-[0.625rem]">
					Pre-signed
				</Badge>
			) : null}
			{storageExpired ? (
				<Badge variant="outline" className={destructive}>
					Storage expired
				</Badge>
			) : null}
			{pendingCtc ? (
				<Badge variant="secondary" className="text-[0.625rem]">
					CTC pending
				</Badge>
			) : null}
		</>
	)
}

/** DocOnChain open password only; QSign acts leave this null. */
function RegistryPasswordCell({
	password,
	disabled = false,
}: {
	password: string | null
	disabled?: boolean
}) {
	if (!password) {
		return <span className="text-muted-foreground text-xs">Not issued</span>
	}

	if (disabled) {
		return (
			<span className="text-muted-foreground truncate font-mono text-xs" title={password}>
				••••••••
			</span>
		)
	}

	return (
		<div className="flex min-w-0 items-center gap-1">
			<span className="min-w-0 font-mono text-xs break-all" title={password}>
				{password}
			</span>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				className="text-muted-foreground size-6 shrink-0"
				aria-label="Copy document password"
				onClick={() => {
					void navigator.clipboard.writeText(password)
					toast.success("Password copied")
				}}
			>
				<HugeiconsIcon icon={Copy01Icon} className="size-3" />
			</Button>
		</div>
	)
}

function ScIdentifier({
	label,
	value,
	id,
	copyLabel,
}: {
	label: string
	value: string | null | undefined
	id?: string
	copyLabel: string
}) {
	const present = hasValue(value)
	return (
		<div id={id} className="bg-muted/40 min-w-0 rounded-md border px-3 py-2">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="mt-0.5 flex min-w-0 items-center gap-1">
				{present ? (
					<>
						<span className="min-w-0 font-mono text-xs break-all" title={value}>
							{value}
						</span>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							className="text-muted-foreground size-6 shrink-0"
							aria-label={copyLabel}
							onClick={() => {
								void navigator.clipboard.writeText(value)
								toast.success(`${label} copied`)
							}}
						>
							<HugeiconsIcon icon={Copy01Icon} className="size-3" />
						</Button>
					</>
				) : (
					<span className="text-muted-foreground text-xs">Not issued</span>
				)}
			</dd>
		</div>
	)
}

function resolveActAccessRequests(
	act: RegistryAct,
	enbAccessRequests: EnbAccessRequest[]
): EnbAccessRequest[] {
	if (act.enbAccessRequests.length > 0) return act.enbAccessRequests
	return enbAccessRequests.filter(
		r =>
			r.registryActId === act.id ||
			(Boolean(act.documentFileObjectId) && r.documentFileObjectId === act.documentFileObjectId)
	)
}

function DetailField({
	label,
	value,
	mono = false,
	id,
	className,
}: {
	label: string
	value: React.ReactNode
	mono?: boolean
	id?: string
	className?: string
}) {
	return (
		<div id={id} className={cn("bg-muted/40 min-w-0 rounded-md border px-3 py-2", className)}>
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className={cn("mt-0.5 text-sm break-words", mono && "font-mono text-xs break-all")}>
				{value}
			</dd>
		</div>
	)
}

/** One compact row in the left-hand entry index. */
function EntryIndexRow({
	act,
	accessRequests,
	selected,
	isFirst,
	onSelect,
}: {
	act: RegistryAct
	accessRequests: EnbAccessRequest[]
	selected: boolean
	isFirst: boolean
	onSelect: () => void
}) {
	const storageExpired = act.storageStatus === "expired"
	return (
		<li className="min-w-0">
			<button
				type="button"
				data-testid="registry-act-card"
				data-entry-id={act.id}
				aria-pressed={selected}
				aria-current={selected ? "true" : undefined}
				onClick={onSelect}
				className={cn(
					"relative flex w-full min-w-0 items-start gap-3 border-b border-l-4 px-3 py-2.5 text-left text-sm transition-colors",
					"hover:bg-muted/50 focus-visible:ring-ring/50 outline-none focus-visible:ring-2 focus-visible:ring-inset",
					selected
						? "border-l-primary bg-primary/10 hover:bg-primary/10"
						: "border-l-transparent",
					storageExpired && "text-muted-foreground"
				)}
			>
				<span className="min-w-0 flex-1">
					<span
						id={isFirst ? tourAnchors.notarialBookRowDocNo : undefined}
						className={cn(
							"block font-mono text-xs font-semibold",
							selected ? "text-primary" : "text-foreground"
						)}
					>
						Doc {displayDocNo(act)} · Pg {pageBook(act)}
					</span>
					<span
						id={isFirst ? tourAnchors.notarialBookRowDocument : undefined}
						className="mt-0.5 block truncate font-medium"
						title={act.documentTitle}
					>
						{act.documentTitle}
					</span>
					<span className="text-muted-foreground mt-0.5 block truncate text-xs">
						<span id={isFirst ? tourAnchors.notarialBookRowAct : undefined}>
							{scNotarialActLabel(act.actType)}
						</span>
						{" · "}
						<span id={isFirst ? tourAnchors.notarialBookRowDate : undefined}>{act.date}</span>
					</span>
					<span className="mt-1.5 flex flex-wrap gap-1 lg:hidden">
						<ScStatusBadge status={act.scSync} />
						<EntryStatusBadges act={act} accessRequests={accessRequests} />
					</span>
				</span>
				<span className="flex shrink-0 flex-col items-end gap-1.5">
					<span
						id={isFirst ? tourAnchors.notarialBookRowFee : undefined}
						className="text-sm font-semibold tabular-nums"
					>
						{formatRegistryScreenFee(act)}
					</span>
					<span
						id={isFirst ? tourAnchors.notarialBookRowScSync : undefined}
						className="hidden flex-wrap justify-end gap-1 lg:flex"
					>
						<ScStatusBadge status={act.scSync} />
						<EntryStatusBadges act={act} accessRequests={accessRequests} />
					</span>
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						className="text-muted-foreground size-4 lg:hidden"
						strokeWidth={2}
						aria-hidden
					/>
				</span>
			</button>
		</li>
	)
}

function EntryInspector({
	act,
	accessRequests,
	readOnly,
	runSync,
	index,
	total,
	onPrev,
	onNext,
	onBack,
	onOpenDetails,
}: {
	act: RegistryAct
	accessRequests: EnbAccessRequest[]
	readOnly: boolean
	runSync: (id: string) => Promise<void>
	index: number
	total: number
	onPrev: () => void
	onNext: () => void
	onBack: () => void
	onOpenDetails: () => void
}) {
	const storageExpired = act.storageStatus === "expired"
	const isCancelled = isCancelledRegistryAct(act)
	const enpRemarks = formatLedgerEnpRemarks(act)
	const failed = act.scSync === "failed"

	return (
		<section
			data-testid="registry-entry-inspector"
			aria-label="Entry inspector"
			className="bg-card min-w-0 overflow-hidden rounded-lg border"
		>
			<div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="-ml-2 lg:hidden"
					onClick={onBack}
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
					Back to entries
				</Button>
				<h2 className="hidden text-sm font-semibold lg:block">Entry inspector</h2>
				<div className="ml-auto flex items-center gap-1">
					<span className="text-muted-foreground mr-1 text-xs tabular-nums">
						{index + 1} of {total}
					</span>
					<Button
						type="button"
						variant="outline"
						size="icon-sm"
						aria-label="Previous entry"
						disabled={index <= 0}
						onClick={onPrev}
					>
						<HugeiconsIcon icon={ArrowUp01Icon} className="size-4" aria-hidden />
					</Button>
					<Button
						type="button"
						variant="outline"
						size="icon-sm"
						aria-label="Next entry"
						disabled={index >= total - 1}
						onClick={onNext}
					>
						<HugeiconsIcon icon={ArrowDown01Icon} className="size-4" aria-hidden />
					</Button>
				</div>
			</div>

			<div className="min-w-0 space-y-4 p-4">
				<div className="min-w-0">
					<div className="flex min-w-0 flex-wrap items-start gap-2">
						<h3 className="min-w-0 text-base font-semibold break-words">{act.documentTitle}</h3>
						<ScStatusBadge status={act.scSync} />
						<EntryStatusBadges act={act} accessRequests={accessRequests} />
					</div>
					<p className="text-muted-foreground mt-1 text-xs break-words">
						Doc {displayDocNo(act)} · Pg {pageBook(act)} · {scNotarialActLabel(act.actType)} ·{" "}
						{act.date}
					</p>
				</div>

				<div className="flex min-w-0 flex-wrap items-center gap-2">
					<span id={tourAnchors.notarialBookRowNotarizedPdf} className="min-w-0">
						<RegistryNotarizedPdfCell act={act} />
					</span>
					{readOnly ? null : (
						<span id={tourAnchors.notarialBookRowSync}>
							<ScSyncButton act={act} runSync={runSync} />
						</span>
					)}
					<Button
						type="button"
						variant="outline"
						size="sm"
						id={tourAnchors.notarialBookRowExpand}
						disabled={storageExpired}
						title={storageExpired ? "Storage expired — upgrade to restore access" : undefined}
						onClick={onOpenDetails}
					>
						Full details
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" aria-hidden />
					</Button>
				</div>

				<div className="min-w-0">
					<p className="mb-2 text-sm font-semibold">Entry details</p>
					<dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
						<DetailField label="Doc No." value={displayDocNo(act)} mono />
						<DetailField
							label="Page / Book"
							value={
								<>
									<span id={tourAnchors.notarialBookRowPage}>{act.pageNo?.trim() || "—"}</span>
									{" / "}
									<span id={tourAnchors.notarialBookRowBook}>{bookNoFromAct(act) ?? "—"}</span>
								</>
							}
							mono
						/>
						<DetailField
							id={tourAnchors.notarialBookRowEntry}
							label="Entry no."
							value={displayEntryNumber(act)}
							mono
						/>
						<DetailField label="Fee" value={formatRegistryScreenFee(act)} />
						<DetailField label="Remarks" value={enpRemarks || "—"} />
						<DetailField label="Act type" value={scNotarialActLabel(act.actType)} />
						{act.completionStatus === "incomplete" && act.incompleteReason ? (
							<DetailField
								label="Incomplete reason"
								value={act.incompleteReason}
								className="col-span-2 sm:col-span-3"
							/>
						) : null}
						{isCancelled && (act.appointmentCancelReason || act.incompleteReason) ? (
							<DetailField
								label="Cancellation reason"
								value={act.appointmentCancelReason?.trim() || act.incompleteReason}
								className="col-span-2 sm:col-span-3"
							/>
						) : null}
						{act.completionStatus === "void" && act.voidReason ? (
							<DetailField
								label="Void reason"
								value={act.voidReason}
								className="col-span-2 sm:col-span-3"
							/>
						) : null}
					</dl>
				</div>

				<div className="min-w-0 rounded-lg border p-3">
					<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
						<p className="text-sm font-semibold">SC / Supreme Court Sync</p>
						<ScStatusBadge status={act.scSync} dot={false} />
					</div>

					{failed ? (
						<div className="border-destructive/20 bg-destructive/5 mb-3 flex min-w-0 flex-wrap items-start gap-3 rounded-lg border p-3">
							<div className="min-w-0 flex-1 basis-56">
								<p className="text-destructive text-sm font-medium">
									Sync to Supreme Court failed
								</p>
								<p className="text-muted-foreground mt-1 text-xs break-words">
									{act.scFailureReason?.trim() ||
										"This entry has not been submitted to SCP / ENA yet. No NRID, Project UUID or password has been issued."}
								</p>
								{act.scFailureTimestamp ? (
									<p className="text-muted-foreground mt-1 text-xs">
										{formatRegistryDateTime(act.scFailureTimestamp)}
									</p>
								) : null}
							</div>
							{readOnly ? null : <ScSyncButton act={act} runSync={runSync} />}
						</div>
					) : null}

					<dl className="grid min-w-0 gap-2 sm:grid-cols-3">
						<ScIdentifier
							id={tourAnchors.notarialBookRowNrid}
							label="NRID"
							value={act.nrid}
							copyLabel="Copy NRID"
						/>
						<ScIdentifier
							id={tourAnchors.notarialBookRowProjectUuid}
							label="Project UUID"
							value={act.projectUuid}
							copyLabel="Copy Project UUID"
						/>
						<div
							id={tourAnchors.notarialBookRowPassword}
							className="bg-muted/40 min-w-0 rounded-md border px-3 py-2"
						>
							<dt className="text-muted-foreground text-xs">Password</dt>
							<dd className="mt-0.5">
								<RegistryPasswordCell
									password={isCancelled ? null : act.documentPassword}
									disabled={storageExpired}
								/>
							</dd>
						</div>
					</dl>
				</div>
			</div>
		</section>
	)
}

export function RegistryTable({
	acts,
	runSync,
	emptyMessage,
	enbAccessRequests = [],
	onReviewEnbRequest,
	readOnly = false,
}: RegistryTableProps) {
	const [selectedId, setSelectedId] = React.useState<string | null>(null)
	const [detailsId, setDetailsId] = React.useState<string | null>(null)
	const [mobileInspectorOpen, setMobileInspectorOpen] = React.useState(false)
	const listRef = React.useRef<HTMLUListElement>(null)

	// Keep a valid selection: fall back to the first visible entry when the selected one is
	// filtered out (search, book, sort, act type) or on first render.
	const selectedIndex = React.useMemo(() => {
		const i = selectedId ? acts.findIndex(a => a.id === selectedId) : -1
		return i >= 0 ? i : acts.length > 0 ? 0 : -1
	}, [acts, selectedId])
	const selectedAct = selectedIndex >= 0 ? (acts[selectedIndex] ?? null) : null

	const detailsAct = React.useMemo(
		() => (detailsId ? (acts.find(a => a.id === detailsId) ?? null) : null),
		[acts, detailsId]
	)
	const detailsAccessRequests = React.useMemo(
		() => (detailsAct ? resolveActAccessRequests(detailsAct, enbAccessRequests) : []),
		[detailsAct, enbAccessRequests]
	)

	function selectIndex(next: number) {
		const target = acts[next]
		if (!target) return
		setSelectedId(target.id)
		const el = listRef.current?.querySelector<HTMLElement>(
			`[data-entry-id="${CSS.escape(target.id)}"]`
		)
		el?.scrollIntoView?.({ block: "nearest" })
	}

	function handleListKeyDown(e: React.KeyboardEvent<HTMLUListElement>) {
		if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
		if (selectedIndex < 0) return
		e.preventDefault()
		const next = e.key === "ArrowDown" ? selectedIndex + 1 : selectedIndex - 1
		const target = acts[next]
		if (!target) return
		selectIndex(next)
		listRef.current
			?.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(target.id)}"]`)
			?.focus()
	}

	if (acts.length === 0 || !selectedAct) {
		return (
			<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
				{emptyMessage ?? "No registry acts match your filters."}
			</div>
		)
	}

	const failedCount = acts.filter(a => a.scSync === "failed").length

	return (
		<>
			{/*
			 * Master–detail split view. Desktop (lg+): compact entry index on the left, sticky
			 * inspector on the right. Narrower screens: single-column index; tapping an entry swaps
			 * to its inspector with a "Back to entries" button. Never scrolls horizontally.
			 */}
			<div
				data-testid="registry-master-detail"
				className="grid w-full min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(18rem,38%)_minmax(0,1fr)] lg:items-start"
			>
				<div
					data-testid="registry-act-cards"
					className={cn(
						"bg-card min-w-0 overflow-hidden rounded-lg border",
						mobileInspectorOpen && "hidden lg:block"
					)}
				>
					<div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
						<h2 className="text-sm font-semibold">Entries</h2>
						<span className="text-muted-foreground text-xs tabular-nums">
							{acts.length} {acts.length === 1 ? "entry" : "entries"}
							{failedCount > 0 ? ` · ${failedCount} failed` : ""}
						</span>
					</div>
					<ul
						ref={listRef}
						aria-label="Notarial book entries"
						onKeyDown={handleListKeyDown}
						className="max-h-[calc(100vh-16rem)] min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain"
					>
						{acts.map((act, index) => (
							<EntryIndexRow
								key={act.id}
								act={act}
								accessRequests={resolveActAccessRequests(act, enbAccessRequests)}
								selected={index === selectedIndex}
								isFirst={index === 0}
								onSelect={() => {
									setSelectedId(act.id)
									setMobileInspectorOpen(true)
								}}
							/>
						))}
					</ul>
				</div>

				<div
					className={cn(
						"min-w-0 lg:sticky lg:top-4",
						!mobileInspectorOpen && "hidden lg:block"
					)}
				>
					<EntryInspector
						act={selectedAct}
						accessRequests={resolveActAccessRequests(selectedAct, enbAccessRequests)}
						readOnly={readOnly}
						runSync={runSync}
						index={selectedIndex}
						total={acts.length}
						onPrev={() => selectIndex(selectedIndex - 1)}
						onNext={() => selectIndex(selectedIndex + 1)}
						onBack={() => setMobileInspectorOpen(false)}
						onOpenDetails={() => setDetailsId(selectedAct.id)}
					/>
				</div>
			</div>

			<RegistryActDetailDialog
				act={detailsAct}
				acts={acts}
				open={detailsAct !== null}
				onOpenChange={open => {
					if (!open) setDetailsId(null)
				}}
				accessRequests={detailsAccessRequests}
				onReviewAccessRequest={onReviewEnbRequest}
			/>
		</>
	)
}
