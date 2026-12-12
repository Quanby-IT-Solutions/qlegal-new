"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type {
	RevisionDiff,
	RevisionEditorState,
	RevisionOverrides,
	RevisionWarning,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { formatManilaDateTime } from "@/features/document-verification/qsign/lib/format"

import {
	revisionBackdropUrl,
	useDiscardRevisionDraft,
	useRevisionEditorStateQuery,
	useSaveRevisionDraft,
	versionPdfUrl,
} from "../api/notarized-revisions.hooks"
import {
	certificateSummary,
	counterLabel,
	isBlockingFinding,
	publishBlockedCopy,
} from "../lib/certificate"
import { revisionDiffIsEmpty } from "../lib/diff-hash"
import { normalizedOverrides, sameOverrides } from "../lib/overrides"
import {
	isStaleRevisionError,
	revisionErrorMessage,
	STALE_DRAFT_COPY,
} from "../lib/revision-errors"
import { autosaveLabel } from "../lib/revision-labels"
import { AffiantForm } from "./affiant-form"
import { CertificateDetailsPanel } from "./certificate-details-panel"
import { DraftPreviewDialog } from "./draft-preview-dialog"
import { PublishRevisionDialog } from "./publish-revision-dialog"
import { RevisionCanvas } from "./revision-canvas"
import { useRevisionPdf } from "./revision-pdf"

const AUTOSAVE_MS = 1000
const HISTORY_MAX = 100
const DESKTOP_MIN_PX = 1100

/** Loads the draft's editor state, then hands it to the editor (remounted on reload). */
export function RevisionEditor({ revisionId }: { revisionId: string }) {
	const query = useRevisionEditorStateQuery(revisionId)
	const [generation, setGeneration] = React.useState(0)
	const reload = React.useCallback(() => {
		void query.refetch().then(() => setGeneration(current => current + 1))
	}, [query])

	if (query.isPending) {
		return (
			<div className="space-y-4" aria-busy="true">
				<Skeleton className="h-10 w-1/2" />
				<Skeleton className="h-[70vh] w-full" />
			</div>
		)
	}
	if (query.isError || !query.data) {
		return (
			<p
				role="alert"
				className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
			>
				{revisionErrorMessage(query.error, "This draft could not be opened.")}
			</p>
		)
	}
	return (
		<LoadedRevisionEditor
			key={`${query.data.revisionId}-${query.data.draftVersion}-${generation}`}
			state={query.data}
			onReload={reload}
		/>
	)
}

type SaveState = "idle" | "saving" | "saved" | "error"

const ROW_FIT_KEYS = ["clause.text", "enp.fullName", "enp.rollNumber"]

function LoadedRevisionEditor({
	state,
	onReload,
}: {
	state: RevisionEditorState
	onReload: () => void
}) {
	const router = useRouter()
	const save = useSaveRevisionDraft()
	const discard = useDiscardRevisionDraft()
	// T-015b: certificate edits redraw the certificate page, so the backdrop reloads after a save.
	const [backdropKey, setBackdropKey] = React.useState(0)
	const backdrop = useRevisionPdf(revisionBackdropUrl(state.revisionId), backdropKey)
	const [tab, setTab] = React.useState<string>("layout")
	const [highlightKey, setHighlightKey] = React.useState<string | null>(null)
	const [focusKey, setFocusKey] = React.useState<{ key: string; at: number } | null>(null)
	const detailHref = `/admin/notarized-documents/${encodeURIComponent(state.projectId)}` as Route

	const [overrides, setOverrides] = React.useState<RevisionOverrides>(state.overrides)
	const [past, setPast] = React.useState<RevisionOverrides[]>([])
	const [future, setFuture] = React.useState<RevisionOverrides[]>([])
	const [saved, setSaved] = React.useState<RevisionOverrides>(state.overrides)
	const [draftVersion, setDraftVersion] = React.useState(state.draftVersion)
	const [diff, setDiff] = React.useState<RevisionDiff>(state.diff)
	const [warnings, setWarnings] = React.useState<RevisionWarning[]>(state.warnings)
	const [saveState, setSaveState] = React.useState<SaveState>("idle")
	const [savedAt, setSavedAt] = React.useState<number | null>(null)
	const [saveError, setSaveError] = React.useState<string | null>(null)
	const [stale, setStale] = React.useState(false)
	const [now, setNow] = React.useState(() => Date.now())
	const [previewOpen, setPreviewOpen] = React.useState(false)
	const [publishOpen, setPublishOpen] = React.useState(false)
	const [discardOpen, setDiscardOpen] = React.useState(false)
	const [published, setPublished] = React.useState(false)
	const narrow = useNarrowViewport()

	const dirty = !sameOverrides(overrides, saved)
	const nameMissing = overrides.affiants.some(
		affiant => affiant.fullName !== undefined && affiant.fullName.trim().length < 2
	)
	const locked = stale || published

	// Tick the "Saved n seconds ago" label.
	React.useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), 5000)
		return () => window.clearInterval(timer)
	}, [])

	// Debounced autosave with compare-and-set on draftVersion.
	const inFlight = React.useRef(false)
	React.useEffect(() => {
		if (!dirty || locked || nameMissing || saveState === "error" || inFlight.current) return
		const timer = window.setTimeout(() => {
			const sending = normalizedOverrides(overrides)
			inFlight.current = true
			setSaveState("saving")
			save.mutate(
				{ revisionId: state.revisionId, draftVersion, overrides: sending },
				{
					onSuccess: result => {
						if (
							JSON.stringify(sending.certificate ?? null) !==
							JSON.stringify(saved.certificate ?? null)
						) {
							setBackdropKey(key => key + 1)
						}
						setDraftVersion(result.draftVersion)
						setDiff(result.diff)
						setWarnings(result.warnings)
						setSaved(sending)
						setSaveState("saved")
						setSaveError(null)
						setSavedAt(Date.now())
					},
					onError: error => {
						if (isStaleRevisionError(error)) setStale(true)
						setSaveState("error")
						setSaveError(revisionErrorMessage(error))
					},
					onSettled: () => {
						inFlight.current = false
					},
				}
			)
		}, AUTOSAVE_MS)
		return () => window.clearTimeout(timer)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [overrides, saved, draftVersion, locked, nameMissing, saveState])

	const commit = (next: RevisionOverrides) => {
		if (locked) return
		setPast(stack => [...stack, overrides].slice(-HISTORY_MAX))
		setFuture([])
		setOverrides(next)
	}
	const undo = () => {
		const previous = past.at(-1)
		if (!previous) return
		setPast(stack => stack.slice(0, -1))
		setFuture(stack => [overrides, ...stack])
		setOverrides(previous)
	}
	const redo = () => {
		const next = future[0]
		if (!next) return
		setFuture(stack => stack.slice(1))
		setPast(stack => [...stack, overrides])
		setOverrides(next)
	}

	// Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z (not while typing in a field).
	React.useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return
			const target = event.target as HTMLElement | null
			if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return
			event.preventDefault()
			if (event.shiftKey) redo()
			else undo()
		}
		window.addEventListener("keydown", onKey)
		return () => window.removeEventListener("keydown", onKey)
	})

	const certificate = certificateSummary(state.certificate, overrides, warnings)
	const certificateBlocked = publishBlockedCopy(certificate)
	// The whole certificate can't be drawn (the preview falls back). Wording or an ENP name too
	// long to print is that row's own finding and shows on the row.
	const unrenderable = warnings.find(
		warning =>
			warning.code === "CERTIFICATE_UNRENDERABLE" && !ROW_FIT_KEYS.includes(warning.fieldKey ?? "")
	)
	const blockingFinding = warnings.some(isBlockingFinding)
	const goToFirst = () => {
		const key =
			certificate.cantPrint[0] ??
			certificate.unconfirmed[0] ??
			(certificate.clauseMismatch ? "clause.text" : certificate.changed[0]) ??
			certificate.signers?.[0]
		if (!key) return
		setTab("certificate")
		setFocusKey({ key, at: Date.now() })
	}
	const overflow = warnings.some(
		warning => warning.code === "TEXT_OVERFLOW" && warning.fieldKey === undefined
	)
	const enbMismatch = warnings.filter(warning => warning.code === "ENB_NAME_MISMATCH")
	const canPublish =
		!locked &&
		!dirty &&
		saveState !== "saving" &&
		saveState !== "error" &&
		!overflow &&
		!nameMissing &&
		!certificateBlocked &&
		!unrenderable &&
		!blockingFinding &&
		!revisionDiffIsEmpty(diff)

	const label =
		saveState === "error" ? "Couldn't save — retry" : autosaveLabel(saveState, savedAt, now)

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0 space-y-1">
					<h1 className="text-2xl font-semibold tracking-tight">{state.title}</h1>
					<p className="text-muted-foreground text-sm">
						Correcting {state.baseCode} · Notarized {formatManilaDateTime(state.notarizedAt)}
					</p>
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="secondary">Editing revision {state.revisionNumber} (draft)</Badge>
						<span className="text-muted-foreground text-xs" aria-live="polite">
							{dirty && saveState !== "saving" && !locked ? "Unsaved changes" : label}
						</span>
						{saveState === "error" && !stale ? (
							<Button
								type="button"
								size="sm"
								variant="ghost"
								onClick={() => {
									setSaveState("idle")
									setSaveError(null)
								}}
							>
								Retry
							</Button>
						) : null}
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						variant="ghost"
						onClick={() => setDiscardOpen(true)}
						disabled={published}
					>
						Discard draft
					</Button>
					<Button
						type="button"
						variant="outline"
						onClick={() => setPreviewOpen(true)}
						disabled={dirty || saveState === "saving"}
					>
						Preview
					</Button>
					<Button type="button" onClick={() => setPublishOpen(true)} disabled={!canPublish}>
						Publish corrected copy…
					</Button>
				</div>
				{state.certificate ? (
					<div className="flex w-full flex-wrap items-center justify-end gap-2 text-xs">
						<Button
							type="button"
							size="sm"
							variant="secondary"
							className={
								certificate.unconfirmed.length
									? "text-foreground border-foreground/40 border bg-amber-500/12"
									: undefined
							}
							aria-label={`${counterLabel(certificate)} Go to Certificate details.`}
							onClick={goToFirst}
							disabled={certificate.changed.length + (certificate.signers?.length ?? 0) === 0}
						>
							{counterLabel(certificate)}
						</Button>
						{certificateBlocked ? (
							<span className="text-muted-foreground">
								{certificateBlocked}{" "}
								<button
									type="button"
									className="text-foreground underline underline-offset-2"
									onClick={goToFirst}
								>
									Go to the first unconfirmed row
								</button>
							</span>
						) : null}
					</div>
				) : null}
			</div>

			{narrow ? (
				<p role="status" className="bg-muted/50 rounded-md p-3 text-sm">
					The editor works best on a screen at least 1100 pixels wide. You can review the changes
					here, but moving boxes is easier on a larger screen.
				</p>
			) : null}

			{stale ? (
				<div
					role="alert"
					className="bg-destructive/10 dark:bg-destructive/20 flex flex-wrap items-center justify-between gap-2 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
				>
					<span>{STALE_DRAFT_COPY}</span>
					<Button type="button" size="sm" variant="outline" onClick={onReload}>
						Reload
					</Button>
				</div>
			) : saveError ? (
				<p
					role="alert"
					className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
				>
					{saveError}
				</p>
			) : null}

			{state.snapshotSource === "backfill" ? (
				<p role="status" className="bg-muted/50 rounded-md p-3 text-sm">
					Values re-derived on {formatManilaDateTime(state.snapshotCreatedAt)} · Asia/Manila from
					the sealed copy, because this document was sealed before corrections were recorded. Check
					them against the{" "}
					<a
						className="underline underline-offset-2"
						href={versionPdfUrl(state.projectId, state.originalVersionAccessId)}
						target="_blank"
						rel="noreferrer"
					>
						original
					</a>
					.
				</p>
			) : null}

			{enbMismatch.length ? (
				<div role="status" className="bg-muted/50 space-y-1 rounded-md p-3 text-sm">
					<p className="font-medium">The notarial book entry is not changed by this correction.</p>
					{enbMismatch.map(warning => (
						<p key={`${warning.affiantIndex}-${warning.message}`}>{warning.message}</p>
					))}
					{state.enbPartyNames.length ? (
						<p className="text-muted-foreground">
							Names on the entry: {state.enbPartyNames.join(", ")}
						</p>
					) : null}
				</div>
			) : null}

			{unrenderable ? (
				<p
					role="alert"
					className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
				>
					The certificate can&apos;t be generated with these details. {unrenderable.message} The
					last good preview is shown.
				</p>
			) : null}

			{overflow ? (
				<p
					role="alert"
					className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
				>
					A text box does not fit its box. Resize the box or shorten the text before publishing.
				</p>
			) : null}

			{/* From xl the editor fills the window under the admin header: the page and the aside
			    each scroll inside, so the page stays on screen while the aside is edited (sidebar
			    UX §4 Alt A). The shell's main is overflow-x-hidden, which defeats position: sticky.
			    Below xl the aside stacks under the page as before. */}
			<div className="grid gap-4 xl:h-[calc(100dvh-6rem)] xl:grid-cols-[minmax(0,1fr)_24rem] xl:grid-rows-[minmax(0,1fr)]">
				<RevisionCanvas
					backdrop={backdrop}
					pages={state.pages}
					overrides={overrides}
					warnings={warnings}
					disabled={locked}
					canUndo={past.length > 0}
					canRedo={future.length > 0}
					onUndo={undo}
					onRedo={redo}
					onCommit={commit}
					regions={state.certificate?.certificateRegions}
					regionFields={state.certificate?.fields}
					regionHints={tab === "certificate"}
					highlightKey={tab === "certificate" ? highlightKey : null}
					onRegionClick={key => {
						setTab("certificate")
						setFocusKey({ key, at: Date.now() })
					}}
				/>
				<aside className="flex min-h-0 flex-col" aria-label="Correction tools">
					<Tabs
						value={tab}
						onValueChange={value => setTab(String(value))}
						className="min-h-0 flex-1"
					>
						<TabsList className="w-full">
							<TabsTrigger value="layout">Page layout</TabsTrigger>
							<TabsTrigger value="certificate" disabled={!state.certificate}>
								Certificate details
							</TabsTrigger>
						</TabsList>
						<TabsContent value="layout" className="min-h-0 flex-1 space-y-4 overflow-y-auto pt-3">
							{state.certificate ? (
								<p className="text-muted-foreground text-xs">
									Signer names and ID details are in Certificate details.
								</p>
							) : (
								<>
									<div className="space-y-1">
										<h2 className="text-base font-semibold">Signer details</h2>
										<p className="text-muted-foreground text-xs">
											Correct names and ID details on the certificate. Signers cannot be added or
											removed, and signatures are locked.
										</p>
									</div>
									<AffiantForm
										affiants={state.affiants}
										originalAffiants={state.originalAffiants}
										overrides={overrides}
										disabled={locked}
										onChange={commit}
									/>
								</>
							)}
							{!state.fieldTextRendered ? (
								<div className="flex items-start gap-2">
									<Checkbox
										id="revision-include-text"
										checked={overrides.includeTextFields === true}
										disabled={locked}
										onCheckedChange={value =>
											commit({ ...overrides, includeTextFields: value === true ? true : undefined })
										}
									/>
									<Label htmlFor="revision-include-text" className="leading-snug font-normal">
										Also print the text and date fields the signers filled in
									</Label>
								</div>
							) : null}
							<p className="text-sm">
								<Link className="underline underline-offset-2" href={detailHref}>
									Back to document
								</Link>
							</p>
						</TabsContent>
						<TabsContent value="certificate" className="flex min-h-0 flex-1 flex-col pt-3">
							{state.certificate ? (
								<CertificateDetailsPanel
									state={state.certificate}
									overrides={overrides}
									affiants={state.affiants}
									originalAffiants={state.originalAffiants}
									warnings={warnings}
									disabled={locked}
									onChange={commit}
									onHighlight={setHighlightKey}
									focusKey={focusKey}
								/>
							) : null}
						</TabsContent>
					</Tabs>
				</aside>
			</div>

			<DraftPreviewDialog
				open={previewOpen}
				onOpenChange={setPreviewOpen}
				revisionId={state.revisionId}
				draftVersion={draftVersion}
			/>
			<PublishRevisionDialog
				open={publishOpen}
				onOpenChange={setPublishOpen}
				revisionId={state.revisionId}
				draftVersion={draftVersion}
				baseAccessId={state.baseAccessId}
				baseCode={state.baseCode}
				diff={diff}
				platformSealConfigured={state.platformSealConfigured}
				scReuploadExpected={state.scReuploadExpected}
				certificate={state.certificate}
				revisionNumber={state.revisionNumber}
				onPublished={() => {
					setPublished(true)
					setPublishOpen(false)
					router.push(detailHref)
				}}
				onStale={() => {
					setPublishOpen(false)
					onReload()
				}}
			/>
			<AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Discard this draft?</AlertDialogTitle>
						<AlertDialogDescription>The original is unchanged.</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={discard.isPending}>Keep editing</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={discard.isPending}
							onClick={() =>
								discard.mutate(
									{ revisionId: state.revisionId, draftVersion },
									{
										onSuccess: () => {
											setPublished(true)
											toast.success("Draft discarded.")
											router.push(detailHref)
										},
										onError: error => {
											setDiscardOpen(false)
											if (isStaleRevisionError(error)) setStale(true)
											toast.error(revisionErrorMessage(error))
										},
									}
								)
							}
						>
							Discard draft
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}

function useNarrowViewport(): boolean {
	const [narrow, setNarrow] = React.useState(false)
	React.useEffect(() => {
		const media = window.matchMedia(`(max-width: ${DESKTOP_MIN_PX - 1}px)`)
		const update = () => setNarrow(media.matches)
		update()
		media.addEventListener("change", update)
		return () => media.removeEventListener("change", update)
	}, [])
	return narrow
}
