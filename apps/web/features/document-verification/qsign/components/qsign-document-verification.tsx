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
	Shield01Icon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { DocumentAccessIntegrity, DocumentAccessSummary } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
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

type VerifyTab = "document" | "history" | "users" | "certificate"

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
 * Our own verification page for a sealed qsign document: a "Sealed" record with its
 * SHA-256 fingerprint and a live integrity check, then Document / History / Users /
 * Certificate of Completion tabs. Every request carries the unlock token.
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
			<Alert variant="destructive" className="mx-auto max-w-2xl">
				<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
				<AlertTitle>We could not load this document</AlertTitle>
				<AlertDescription>{summaryError}</AlertDescription>
			</Alert>
		)
	}

	if (!summary) {
		return (
			<div className="flex flex-col gap-4">
				<Skeleton className="h-40 w-full rounded-xl" />
				<Skeleton className="h-8 w-80 rounded-lg" />
				<Skeleton className="h-[60vh] w-full rounded-xl" />
			</div>
		)
	}

	const verified = integrity.status === "done" && integrity.result.matches
	const tampered = integrity.status === "done" && !integrity.result.matches

	return (
		<div className="flex flex-col gap-6">
			<Card>
				<CardHeader className="gap-3">
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="secondary" className="gap-1">
							<HugeiconsIcon icon={Shield01Icon} strokeWidth={2} />
							Sealed
						</Badge>
						{verified ? (
							<Badge className="gap-1 bg-emerald-600 text-white dark:bg-emerald-500">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} />
								Verified
							</Badge>
						) : tampered ? (
							<Badge variant="destructive" className="gap-1">
								<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
								Integrity mismatch
							</Badge>
						) : integrity.status === "checking" ? (
							<Badge variant="outline" className="gap-1">
								<Spinner className="size-3" />
								Verifying
							</Badge>
						) : null}
						<span className="text-muted-foreground font-mono text-xs">
							{summary.verificationCode}
						</span>
					</div>
					<CardTitle className="text-xl leading-tight sm:text-2xl">{summary.title}</CardTitle>
					<CardDescription>
						Notarized electronically and sealed on {formatManilaDateTime(summary.sealedAt)}.
					</CardDescription>
					<QsignRevisionBanners revision={summary.revision} />
				</CardHeader>
				<CardContent className="flex flex-col gap-6">
					<dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
						<SummaryItem label="Notary public">
							<span className="font-medium">{summary.notary.name}</span>
							{summary.notary.rollNumber || summary.notary.commissionNumber ? (
								<span className="text-muted-foreground block text-xs">
									{[
										summary.notary.rollNumber ? `Roll No. ${summary.notary.rollNumber}` : null,
										summary.notary.commissionNumber
											? `Commission ${summary.notary.commissionNumber}`
											: null,
									]
										.filter(Boolean)
										.join(" · ")}
								</span>
							) : null}
						</SummaryItem>
						<SummaryItem label="Notarial book entry">{summary.enbEntryNumber ?? "—"}</SummaryItem>
						<SummaryItem label="Signers">{summary.signerCount}</SummaryItem>
						<SummaryItem label="Sealed">{formatManilaDateTime(summary.sealedAt)}</SummaryItem>
					</dl>

					<section className="bg-muted/40 rounded-lg border p-4" aria-labelledby="qsign-integrity">
						<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
							<div className="min-w-0 flex-1">
								<h2 id="qsign-integrity" className="flex items-center gap-2 text-sm font-medium">
									<HugeiconsIcon icon={SecurityCheckIcon} strokeWidth={2} className="size-4" />
									Integrity
								</h2>
								<p className="text-muted-foreground mt-1 text-xs">
									SHA-256 fingerprint recorded when the document was sealed. Any change to the file
									changes this value.
								</p>
								<div className="mt-3 flex min-w-0 items-start gap-2">
									<code className="bg-background min-w-0 flex-1 rounded-md border px-3 py-2 font-mono text-xs break-all">
										{groupedHex(summary.sha256)}
									</code>
									<Button
										type="button"
										variant="outline"
										size="icon-sm"
										aria-label="Copy SHA-256 fingerprint"
										onClick={() => {
											void navigator.clipboard.writeText(summary.sha256).then(
												() => toast.success("Fingerprint copied"),
												() => toast.error("Could not copy the fingerprint")
											)
										}}
									>
										<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} />
									</Button>
								</div>
								<IntegrityResult state={integrity} />
								<LocalCheckResult state={localCheck} />
							</div>
							<div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
								<Button
									type="button"
									onClick={() => void runIntegrityCheck()}
									disabled={integrity.status === "checking"}
								>
									{integrity.status === "checking" ? (
										<Spinner />
									) : (
										<HugeiconsIcon icon={FileValidationIcon} strokeWidth={2} />
									)}
									Verify integrity
								</Button>
								<Button
									type="button"
									variant="outline"
									onClick={() => fileInputRef.current?.click()}
									disabled={localCheck.status === "hashing"}
								>
									{localCheck.status === "hashing" ? <Spinner /> : null}
									Check a copy you have
								</Button>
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
						</div>
					</section>
				</CardContent>
			</Card>

			<Tabs value={tab} onValueChange={value => selectTab(value as VerifyTab)}>
				<TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
					<TabsTrigger value="document" className="flex-none px-3">
						<HugeiconsIcon icon={File01Icon} strokeWidth={2} />
						Document
					</TabsTrigger>
					<TabsTrigger value="history" className="flex-none px-3">
						<HugeiconsIcon icon={Clock01Icon} strokeWidth={2} />
						History
					</TabsTrigger>
					<TabsTrigger value="users" className="flex-none px-3">
						<HugeiconsIcon icon={UserMultiple02Icon} strokeWidth={2} />
						Users
					</TabsTrigger>
					<TabsTrigger value="certificate" className="flex-none px-3">
						<HugeiconsIcon icon={Download01Icon} strokeWidth={2} />
						Certificate of Completion
					</TabsTrigger>
				</TabsList>
				<TabsContent value="document" className="mt-2">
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
				</TabsContent>
				<TabsContent value="history" className="mt-2">
					{visited.has("history") ? (
						<QsignHistoryTab code={code} token={token} onAccessError={handleAccessError} />
					) : null}
				</TabsContent>
				<TabsContent value="users" className="mt-2">
					{visited.has("users") ? (
						<QsignUsersTab code={code} token={token} onAccessError={handleAccessError} />
					) : null}
				</TabsContent>
				<TabsContent value="certificate" className="mt-2">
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
			</Tabs>
		</div>
	)
}

function SummaryItem({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="min-w-0">
			<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
			<dd className="mt-1 break-words">{children}</dd>
		</div>
	)
}

function IntegrityResult({ state }: { state: IntegrityState }) {
	if (state.status === "error") {
		return <p className="text-destructive mt-3 text-xs">{state.message}</p>
	}
	if (state.status !== "done") return null
	const { result } = state
	return (
		<p
			className={cn(
				"mt-3 flex items-start gap-1.5 text-xs",
				result.matches ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"
			)}
		>
			<HugeiconsIcon
				icon={result.matches ? CheckmarkCircle02Icon : Alert02Icon}
				strokeWidth={2}
				className="mt-px size-3.5 shrink-0"
			/>
			<span>
				{result.matches
					? "The stored file was re-hashed and matches the sealed fingerprint."
					: "The stored file no longer matches the fingerprint recorded at sealing. Do not rely on this copy."}{" "}
				<span className="text-muted-foreground">
					Checked {formatManilaDateTime(result.checkedAt)}.
				</span>
			</span>
		</p>
	)
}

function LocalCheckResult({ state }: { state: LocalCheckState }) {
	if (state.status === "idle" || state.status === "hashing") return null
	if (state.status === "error") {
		return <p className="text-destructive mt-2 text-xs">{state.message}</p>
	}
	return (
		<p
			className={cn(
				"mt-2 flex items-start gap-1.5 text-xs",
				state.matches ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"
			)}
		>
			<HugeiconsIcon
				icon={state.matches ? CheckmarkCircle02Icon : Alert02Icon}
				strokeWidth={2}
				className="mt-px size-3.5 shrink-0"
			/>
			<span className="min-w-0 break-words">
				{state.matches
					? `"${state.fileName}" is an exact copy of the sealed document.`
					: `"${state.fileName}" is not the sealed document. Its fingerprint is ${state.sha256.slice(0, 16)}…`}
			</span>
		</p>
	)
}
