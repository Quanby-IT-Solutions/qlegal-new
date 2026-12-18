"use client"

import * as React from "react"
import {
	Alert02Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	Copy01Icon,
	Download01Icon,
	File01Icon,
	FileValidationIcon,
	SecurityCheckIcon,
	Upload04Icon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { DocumentAccessIntegrity, DocumentAccessSummary } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"

import {
	DocumentAccessError,
	fetchDocumentIntegrity,
	fetchDocumentSummary,
	sha256HexOfFile,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import { formatManilaDateTime, groupedHex } from "../lib/format"
import { QsignCertificateTab } from "./qsign-certificate-tab"
import { QsignDocumentTab } from "./qsign-document-tab"
import { QsignHistoryTab } from "./qsign-history-tab"
import { QsignRevisionBanners } from "./qsign-revision-banners"
import { QsignUsersTab } from "./qsign-users-tab"

/** Sub-tab order locked per SC V3: Document · Users · Certificate · History. */
type VerifyTab = "document" | "users" | "certificate" | "history"

interface QsignDocumentVerificationProps {
	code: string
	/** Unlock token, or null when a signed-in party/ENP opens via session cookie. */
	token: string | null
	/** The password typed at the gate (memory only); opens a password-protected PDF. */
	password?: string
	channel: DocumentAccessChannel
	/** The token was rejected (expired or revoked): go back to options / password. */
	onLocked: () => void
}

type IntegrityState =
	| { status: "idle" }
	| { status: "checking" }
	| { status: "done"; result: DocumentAccessIntegrity }
	| { status: "error"; message: string }

type LocalCheckState =
	| { status: "idle" }
	| { status: "hashing"; fileName: string }
	| { status: "done"; fileName: string; sha256: string; matches: boolean }
	| { status: "error"; message: string }

/**
 * Screen 5 Variant 2: Full record for signed-in party / ENP (`?via=enb`) or legacy document
 * password. Sub-tabs in exact order: Document · Users · Certificate of Completion · History,
 * with the Integrity card (SHA-256, Verify integrity, Check a copy you have) under the viewer.
 */
export function QsignDocumentVerification({
	code,
	token,
	password,
	channel,
	onLocked,
}: QsignDocumentVerificationProps) {
	const [summary, setSummary] = React.useState<DocumentAccessSummary | null>(null)
	const [summaryError, setSummaryError] = React.useState<string | null>(null)
	const [integrity, setIntegrity] = React.useState<IntegrityState>({ status: "idle" })
	const [localCheck, setLocalCheck] = React.useState<LocalCheckState>({ status: "idle" })
	const [tab, setTab] = React.useState<VerifyTab>("document")
	const [visited, setVisited] = React.useState<ReadonlySet<VerifyTab>>(() => new Set(["document"]))
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	const handleAccessError = React.useCallback(
		(error: unknown): string => {
			if (error instanceof DocumentAccessError && error.needsPassword) {
				onLocked()
				return error.message
			}
			return error instanceof Error && error.message
				? error.message
				: "Something went wrong. Try again."
		},
		[onLocked]
	)

	const runIntegrityCheck = React.useCallback(async () => {
		setIntegrity({ status: "checking" })
		try {
			const result = await fetchDocumentIntegrity(code, token)
			setIntegrity({ status: "done", result })
		} catch (error) {
			setIntegrity({ status: "error", message: handleAccessError(error) })
		}
	}, [code, token, handleAccessError])

	React.useEffect(() => {
		let cancelled = false
		void (async () => {
			try {
				const result = await fetchDocumentSummary(code, token, channel)
				if (cancelled) return
				setSummary(result)
				void runIntegrityCheck()
			} catch (error) {
				if (!cancelled) setSummaryError(handleAccessError(error))
			}
		})()
		return () => {
			cancelled = true
		}
		// Summary logs a "viewed" event: load it once per token, not on every re-render.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [code, token])

	async function handleLocalFile(file: File | undefined) {
		if (!file || !summary) return
		setLocalCheck({ status: "hashing", fileName: file.name })
		try {
			const sha256 = await sha256HexOfFile(file)
			setLocalCheck({
				status: "done",
				fileName: file.name,
				sha256,
				matches: sha256.toLowerCase() === summary.sha256.toLowerCase(),
			})
		} catch {
			setLocalCheck({ status: "error", message: "We could not read that file." })
		} finally {
			if (fileInputRef.current) fileInputRef.current.value = ""
		}
	}

	function selectTab(value: VerifyTab) {
		setTab(value)
		setVisited(prev => (prev.has(value) ? prev : new Set([...prev, value])))
	}

	if (summaryError) {
		return (
			<Alert
				variant="destructive"
				className="rounded-xl border-[#F2B2B4] bg-[#FDECEC] text-[#7A0D11]"
			>
				<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="text-[#B3141A]" />
				<AlertTitle className="font-bold text-[#B3141A]">We could not load this document</AlertTitle>
				<AlertDescription className="text-[#7A0D11]">{summaryError}</AlertDescription>
			</Alert>
		)
	}

	if (!summary) {
		return (
			<div className="flex flex-col gap-4" aria-busy="true">
				<Skeleton className="h-12 w-full rounded-xl" />
				<Skeleton className="h-10 w-80 rounded-lg" />
				<Skeleton className="h-[55vh] w-full rounded-xl" />
			</div>
		)
	}

	const verified = integrity.status === "done" && integrity.result.matches
	const tampered = integrity.status === "done" && !integrity.result.matches

	return (
		<div className="flex flex-col gap-4">
			{/* Compact SC Status & Document Header */}
			<div className="flex flex-wrap items-start justify-between gap-3 text-[13px]">
				<div className="flex flex-wrap items-center gap-2">
					{verified ? (
						<span
							data-panel-heading
							tabIndex={-1}
							className="sc-focus-ring inline-flex items-center gap-1.5 rounded-full border border-[#9FD3B0] bg-[#E9F6EE] px-3 py-1 text-xs font-bold text-[#1B7A3A] outline-none"
						>
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								strokeWidth={2}
								className="size-3.5"
								aria-hidden
							/>
							Sealed · Verified
						</span>
					) : tampered ? (
						<span
							data-panel-heading
							tabIndex={-1}
							className="sc-focus-ring inline-flex items-center gap-1.5 rounded-full border border-[#F2B2B4] bg-[#FDECEC] px-3 py-1 text-xs font-bold text-[#B3141A] outline-none"
						>
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-3.5" aria-hidden />
							Integrity mismatch
						</span>
					) : (
						<span
							data-panel-heading
							tabIndex={-1}
							className="sc-focus-ring inline-flex items-center gap-1.5 rounded-full border border-[#D6DCE8] bg-[#EEF1F6] px-3 py-1 text-xs font-bold text-[#0B2A68] outline-none"
						>
							{integrity.status === "checking" ? <Spinner className="size-3" /> : null}
							Sealed · {integrity.status === "checking" ? "Verifying" : "Record open"}
						</span>
					)}
					<span className="rounded-md border border-[#D6DCE8] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#0B2A68]">
						{summary.verificationCode}
					</span>
				</div>
				<div className="text-left text-[#5B6170] sm:text-right">
					<div className="font-bold text-[#0B2A68]">{summary.title}</div>
					<div>Sealed {formatManilaDateTime(summary.sealedAt)}</div>
				</div>
			</div>

			<QsignRevisionBanners revision={summary.revision} />

			{/* Sub-tabs: Document · Users · Certificate of Completion · History */}
			<Tabs value={tab} onValueChange={value => selectTab(value as VerifyTab)}>
				<TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-none border-b border-[#D6DCE8] bg-transparent p-0">
					<TabsTrigger
						value="document"
						className="sc-focus-ring min-h-12 flex-none rounded-none border-b-[3px] border-transparent px-4 text-sm font-bold text-[#5B6170] shadow-none data-[state=active]:border-[#0B2A68] data-[state=active]:bg-transparent data-[state=active]:text-[#0B2A68] data-[state=active]:shadow-none"
					>
						<HugeiconsIcon icon={File01Icon} strokeWidth={2} className="size-4" aria-hidden />
						Document
					</TabsTrigger>
					<TabsTrigger
						value="users"
						className="sc-focus-ring min-h-12 flex-none rounded-none border-b-[3px] border-transparent px-4 text-sm font-bold text-[#5B6170] shadow-none data-[state=active]:border-[#0B2A68] data-[state=active]:bg-transparent data-[state=active]:text-[#0B2A68] data-[state=active]:shadow-none"
					>
						<HugeiconsIcon icon={UserMultiple02Icon} strokeWidth={2} className="size-4" aria-hidden />
						Users
					</TabsTrigger>
					<TabsTrigger
						value="certificate"
						className="sc-focus-ring min-h-12 flex-none rounded-none border-b-[3px] border-transparent px-4 text-sm font-bold text-[#5B6170] shadow-none data-[state=active]:border-[#0B2A68] data-[state=active]:bg-transparent data-[state=active]:text-[#0B2A68] data-[state=active]:shadow-none"
					>
						<HugeiconsIcon icon={Download01Icon} strokeWidth={2} className="size-4" aria-hidden />
						Certificate of Completion
					</TabsTrigger>
					<TabsTrigger
						value="history"
						className="sc-focus-ring min-h-12 flex-none rounded-none border-b-[3px] border-transparent px-4 text-sm font-bold text-[#5B6170] shadow-none data-[state=active]:border-[#0B2A68] data-[state=active]:bg-transparent data-[state=active]:text-[#0B2A68] data-[state=active]:shadow-none"
					>
						<HugeiconsIcon icon={Clock01Icon} strokeWidth={2} className="size-4" aria-hidden />
						History
					</TabsTrigger>
				</TabsList>

				<TabsContent value="document" className="mt-4 flex flex-col gap-4">
					{visited.has("document") ? (
						<QsignDocumentTab
							code={code}
							token={token}
							password={password}
							channel={channel}
							summary={summary}
							onAccessError={handleAccessError}
						/>
					) : null}

					{/* Integrity Card under the viewer */}
					<section
						aria-labelledby="qsign-integrity"
						className="rounded-xl border border-[#D6DCE8] bg-white p-4 sm:p-5"
					>
						<h3
							id="qsign-integrity"
							className="flex items-center gap-2 text-sm font-bold text-[#0B2A68]"
						>
							<HugeiconsIcon icon={SecurityCheckIcon} strokeWidth={2} className="size-4" aria-hidden />
							Integrity
						</h3>
						<p className="mt-1 text-[13px] text-[#5B6170]">
							SHA-256 fingerprint recorded when the document was sealed. Any change to the file
							changes this value.
						</p>
						<div className="mt-2.5 flex min-w-0 items-start gap-2">
							<code className="min-w-0 flex-1 rounded-lg bg-[#EEF1F6] px-3 py-2 font-mono text-[13px] font-semibold break-all text-[#0B2A68]">
								{groupedHex(summary.sha256)}
							</code>
							<button
								type="button"
								aria-label="Copy SHA-256 fingerprint"
								onClick={() => {
									void navigator.clipboard.writeText(summary.sha256).then(
										() => toast.success("Fingerprint copied"),
										() => toast.error("Could not copy the fingerprint")
									)
								}}
								className="sc-focus-ring inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#D6DCE8] bg-white text-[#0B2A68] hover:bg-[#EEF1F6]"
							>
								<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-4" aria-hidden />
							</button>
						</div>

						<div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
							<button
								type="button"
								onClick={() => void runIntegrityCheck()}
								disabled={integrity.status === "checking"}
								className="sc-focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-white px-5 text-sm font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-50"
							>
								{integrity.status === "checking" ? (
									<Spinner className="size-4" />
								) : (
									<HugeiconsIcon icon={FileValidationIcon} strokeWidth={2} className="size-4" aria-hidden />
								)}
								Verify integrity
							</button>
							<button
								type="button"
								onClick={() => fileInputRef.current?.click()}
								disabled={localCheck.status === "hashing"}
								className="sc-focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-white px-5 text-sm font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-50"
							>
								{localCheck.status === "hashing" ? (
									<Spinner className="size-4" />
								) : (
									<HugeiconsIcon icon={Upload04Icon} strokeWidth={2} className="size-4" aria-hidden />
								)}
								Check a copy you have
							</button>
							<input
								ref={fileInputRef}
								type="file"
								accept="application/pdf,.pdf"
								className="sr-only"
								tabIndex={-1}
								aria-hidden
								onChange={event => void handleLocalFile(event.target.files?.[0])}
							/>
						</div>

						<IntegrityResult state={integrity} />
						<LocalCheckResult state={localCheck} />
					</section>
				</TabsContent>

				<TabsContent value="users" className="mt-4">
					{visited.has("users") ? (
						<QsignUsersTab code={code} token={token} onAccessError={handleAccessError} />
					) : null}
				</TabsContent>

				<TabsContent value="certificate" className="mt-4">
					{visited.has("certificate") ? (
						<QsignCertificateTab
							code={code}
							token={token}
							channel={channel}
							summary={summary}
							onAccessError={handleAccessError}
						/>
					) : null}
				</TabsContent>

				<TabsContent value="history" className="mt-4">
					{visited.has("history") ? (
						<QsignHistoryTab code={code} token={token} onAccessError={handleAccessError} />
					) : null}
				</TabsContent>
			</Tabs>
		</div>
	)
}

function IntegrityResult({ state }: { state: IntegrityState }) {
	if (state.status === "error") {
		return (
			<div
				role="alert"
				className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#F2B2B4] bg-[#FDECEC] px-3.5 py-3 text-sm text-[#7A0D11]"
			>
				<HugeiconsIcon
					icon={Alert02Icon}
					strokeWidth={2}
					className="mt-0.5 size-4 shrink-0 text-[#B3141A]"
					aria-hidden
				/>
				<span>{state.message}</span>
			</div>
		)
	}
	if (state.status !== "done") return null
	const { result } = state
	return (
		<div
			role="status"
			className={cn(
				"mt-3 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm",
				result.matches
					? "border-[#9FD3B0] bg-[#E9F6EE] text-[#0F4D24]"
					: "border-[#F2B2B4] bg-[#FDECEC] text-[#7A0D11]"
			)}
		>
			<HugeiconsIcon
				icon={result.matches ? CheckmarkCircle02Icon : Alert02Icon}
				strokeWidth={2}
				className={cn(
					"mt-0.5 size-4 shrink-0",
					result.matches ? "text-[#1B7A3A]" : "text-[#B3141A]"
				)}
				aria-hidden
			/>
			<div>
				<p className={cn("font-bold", result.matches ? "text-[#1B7A3A]" : "text-[#B3141A]")}>
					{result.matches ? "Integrity verified" : "Integrity mismatch"}
				</p>
				<p className="mt-0.5 text-xs leading-relaxed">
					{result.matches
						? "The stored file was re-hashed and matches the sealed fingerprint."
						: "The stored file no longer matches the fingerprint recorded at sealing. Do not rely on this copy."}{" "}
					Checked {formatManilaDateTime(result.checkedAt)}.
				</p>
			</div>
		</div>
	)
}

function LocalCheckResult({ state }: { state: LocalCheckState }) {
	if (state.status === "idle" || state.status === "hashing") return null
	if (state.status === "error") {
		return (
			<div
				role="alert"
				className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#F2B2B4] bg-[#FDECEC] px-3.5 py-3 text-sm text-[#7A0D11]"
			>
				<HugeiconsIcon
					icon={Alert02Icon}
					strokeWidth={2}
					className="mt-0.5 size-4 shrink-0 text-[#B3141A]"
					aria-hidden
				/>
				<span>{state.message}</span>
			</div>
		)
	}
	return (
		<div
			role="status"
			className={cn(
				"mt-3 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm",
				state.matches
					? "border-[#9FD3B0] bg-[#E9F6EE] text-[#0F4D24]"
					: "border-[#F2B2B4] bg-[#FDECEC] text-[#7A0D11]"
			)}
		>
			<HugeiconsIcon
				icon={state.matches ? CheckmarkCircle02Icon : Alert02Icon}
				strokeWidth={2}
				className={cn(
					"mt-0.5 size-4 shrink-0",
					state.matches ? "text-[#1B7A3A]" : "text-[#B3141A]"
				)}
				aria-hidden
			/>
			<div className="min-w-0">
				<p className={cn("font-bold", state.matches ? "text-[#1B7A3A]" : "text-[#B3141A]")}>
					{state.matches ? "Your copy matches" : "Integrity mismatch"}
				</p>
				<p className="mt-0.5 text-xs leading-relaxed break-words">
					{state.matches
						? `"${state.fileName}" is an exact copy of the sealed document (hashed on this device, never uploaded).`
						: `"${state.fileName}" does not match the sealed fingerprint. It was changed after sealing, or is a different file (${state.sha256.slice(0, 16)}…).`}
				</p>
			</div>
		</div>
	)
}
