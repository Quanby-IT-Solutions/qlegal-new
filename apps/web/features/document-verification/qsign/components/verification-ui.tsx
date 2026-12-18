"use client"

import * as React from "react"
import {
	Alert02Icon,
	Cancel01Icon,
	CheckmarkCircle02Icon,
	Copy01Icon,
	HelpCircleIcon,
	SearchRemoveIcon,
	Shield01Icon,
	Time04Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"

/**
 * Shared building blocks for the public verification results (`/verify/document/{code}`
 * and the pre-#1011 upload match), aligned with SC QR Verification V3 and WCAG AA contrast.
 */

export type VerificationStatus = "verified" | "voided" | "not_found" | "rate_limited" | "error"

const STATUS: Record<
	VerificationStatus,
	{
		label: string
		icon: typeof CheckmarkCircle02Icon
		chip: string
		panel: string
		circle: string
		heading: string
	}
> = {
	verified: {
		label: "VERIFIED",
		icon: CheckmarkCircle02Icon,
		chip: "border border-[#9FD3B0] bg-[#E9F6EE] text-[#1B7A3A]",
		panel: "border-[#9FD3B0] bg-[#E9F6EE]",
		circle: "bg-[#1B7A3A] text-white",
		heading: "text-[#1B7A3A]",
	},
	voided: {
		label: "VOIDED",
		icon: Cancel01Icon,
		chip: "border border-[#F2B2B4] bg-[#FDECEC] text-[#B3141A]",
		panel: "border-[#F2B2B4] bg-[#FDECEC]",
		circle: "bg-[#B3141A] text-white",
		heading: "text-[#B3141A]",
	},
	not_found: {
		label: "DOCUMENT NOT FOUND",
		icon: SearchRemoveIcon,
		chip: "border border-[#F2B2B4] bg-[#FDECEC] text-[#B3141A]",
		panel: "border-[#F2B2B4] bg-[#FDECEC]",
		circle: "bg-[#B3141A] text-white",
		heading: "text-[#B3141A]",
	},
	rate_limited: {
		label: "TOO MANY CHECKS",
		icon: Time04Icon,
		chip: "border border-[#F0D48A] bg-[#FFF6DD] text-[#8A5A00]",
		panel: "border-[#F0D48A] bg-[#FFF6DD]",
		circle: "bg-[#8A5A00] text-white",
		heading: "text-[#8A5A00]",
	},
	error: {
		label: "UNAVAILABLE",
		icon: Alert02Icon,
		chip: "border border-[#D6DCE8] bg-[#EEF1F6] text-[#3A3F4B]",
		panel: "border-[#D6DCE8] bg-[#EEF1F6]",
		circle: "bg-[#5B6170] text-white",
		heading: "text-[#3A3F4B]",
	},
}

/**
 * Status hero panel (`role="status"`): icon plus status word (never colour alone),
 * WCAG AA contrast tokens (`#1B7A3A`/`#E9F6EE`, `#B3141A`/`#FDECEC`, `#8A5A00`/`#FFF6DD`).
 */
export function VerificationStatusHero({
	status,
	title,
	headingLevel = 1,
	aside,
	children,
	className,
	centered = false,
}: {
	status: VerificationStatus
	title: React.ReactNode
	/** `2` where the page already has its own `h1` (the upload page). */
	headingLevel?: 1 | 2
	/** Shown next to the status chip, e.g. the QS code with its copy button. */
	aside?: React.ReactNode
	children?: React.ReactNode
	className?: string
	/** SC centered status panel layout (64px circular icon over status word). */
	centered?: boolean
}) {
	const meta = STATUS[status]
	const Heading = headingLevel === 1 ? "h1" : "h2"

	if (centered) {
		return (
			<div
				role="status"
				aria-live="polite"
				className={cn(
					"flex flex-col items-center rounded-xl border px-4 py-5 text-center sm:p-6",
					meta.panel,
					className
				)}
			>
				<span
					className={cn(
						"mb-2 inline-flex size-16 items-center justify-center rounded-full",
						meta.circle
					)}
					aria-hidden
				>
					<HugeiconsIcon icon={meta.icon} strokeWidth={2.25} className="size-8" />
				</span>
				<Heading
					className={cn(
						"text-[22px] font-extrabold tracking-[0.04em] sm:text-[26px]",
						meta.heading
					)}
				>
					{title}
				</Heading>
				{children ? (
					<div className="mt-1.5 flex max-w-[520px] flex-col gap-2 text-sm leading-relaxed text-[#3A3F4B] sm:text-[15px]">
						{children}
					</div>
				) : null}
			</div>
		)
	}

	return (
		<div
			role="status"
			aria-live="polite"
			className={cn(
				"flex flex-col gap-3 rounded-xl border p-4 sm:p-6 print:rounded-none print:border-x-0 print:border-t-0 print:bg-transparent print:px-0",
				meta.panel,
				className
			)}
		>
			<Heading className="flex flex-col gap-2">
				<span className="flex flex-wrap items-center gap-2">
					<span
						className={cn(
							"inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tracking-wide print:border print:border-current print:bg-transparent print:text-black",
							meta.chip
						)}
					>
						<HugeiconsIcon icon={meta.icon} strokeWidth={2} className="size-4" aria-hidden />
						{meta.label}
					</span>
					{aside ? <span className="contents">{aside}</span> : null}
				</span>
				<span className="text-xl leading-tight font-bold break-words text-[#0B2A68] sm:text-2xl">
					{title}
				</span>
			</Heading>
			{children ? (
				<div className="flex flex-col gap-3 text-sm leading-relaxed text-[#3A3F4B]">
					{children}
				</div>
			) : null}
		</div>
	)
}

/** A labelled record section: an `h2` and a definition list. */
export function RecordSection({
	id,
	title,
	children,
	className,
}: {
	id: string
	title: string
	children: React.ReactNode
	className?: string
}) {
	const headingId = `${id}-heading`
	return (
		<section
			aria-labelledby={headingId}
			className={cn(
				"rounded-xl border border-[#D6DCE8] bg-white p-4 print:break-inside-avoid print:rounded-none print:p-3",
				className
			)}
		>
			<h2
				id={headingId}
				className="mb-1 text-xs font-bold tracking-wider text-[#5B6170] uppercase"
			>
				{title}
			</h2>
			<dl>{children}</dl>
		</section>
	)
}

export function RecordRow({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="grid gap-1 border-b border-[#E7EBF2] py-2.5 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:gap-4 print:break-inside-avoid">
			<dt className="text-sm text-[#5B6170]">{label}</dt>
			<dd className="min-w-0 text-sm font-semibold break-words text-[#0B2A68]">{children}</dd>
		</div>
	)
}

/**
 * Copy an identifier (QS code, session ID, NRID). Confirms with a toast for sighted users
 * and a polite live region for screen readers; hidden on paper. Minimum 28px hit target.
 */
export function CopyValueButton({ value, label }: { value: string; label: string }) {
	const [announcement, setAnnouncement] = React.useState("")
	const copy = React.useCallback(async () => {
		try {
			await navigator.clipboard.writeText(value)
			toast.success(`${label} copied`)
			setAnnouncement(`${label} copied to the clipboard`)
		} catch {
			toast.error(`Could not copy the ${label.toLowerCase()}. Select it and copy it instead.`)
			setAnnouncement(`Could not copy the ${label.toLowerCase()}`)
		}
	}, [label, value])
	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="icon-sm"
				className="sc-focus-ring ml-1 inline-flex size-7 min-h-7 min-w-7 rounded-md border-[#D6DCE8] bg-white align-middle text-[#0B2A68] hover:bg-[#EEF1F6] print:hidden"
				onClick={() => void copy()}
				aria-label={`Copy ${label.toLowerCase()}`}
				title={`Copy ${label.toLowerCase()}`}
			>
				<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-3.5" aria-hidden />
			</Button>
			<span className="sr-only" aria-live="polite">
				{announcement}
			</span>
		</>
	)
}

/** A monospace identifier pill with its copy button; wraps on narrow screens. */
export function CopyableValue({
	value,
	label,
	pill = false,
}: {
	value: string
	label: string
	pill?: boolean
}) {
	return (
		<span className="inline-flex max-w-full flex-wrap items-center gap-1">
			<span
				className={cn(
					"font-mono font-bold break-all text-[#0B2A68]",
					pill && "rounded-md border border-[#D6DCE8] bg-white px-1.5 py-0.5 text-[13px]"
				)}
			>
				{value}
			</span>
			<CopyValueButton value={value} label={label} />
		</span>
	)
}

export const PENDING_SC_SYNC_TEXT =
	"The notary's entry hasn't been confirmed in the Supreme Court's Central Notarial Database yet. The seal check above is unaffected."

/** "Pending SC sync" with its amber AA chip and explanation: popover on screen, plain line on paper. */
export function PendingScSyncHelp() {
	return (
		<span className="flex flex-col gap-1.5">
			<span className="inline-flex flex-wrap items-center gap-1.5">
				<span className="inline-flex items-center gap-1 rounded-full border border-[#F0D48A] bg-[#FFF6DD] px-2.5 py-0.5 text-xs font-bold text-[#8A5A00]">
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-3.5" aria-hidden />
					Pending SC sync
				</span>
				<Popover>
					<PopoverTrigger
						className="sc-focus-ring inline-flex size-7 items-center justify-center rounded-full text-[#5B6170] hover:text-[#0B2A68] print:hidden"
						aria-label="What does Pending SC sync mean?"
					>
						<HugeiconsIcon icon={HelpCircleIcon} strokeWidth={2} className="size-4" aria-hidden />
					</PopoverTrigger>
					<PopoverContent className="text-sm leading-relaxed">
						<p className="font-semibold text-[#0B2A68]">Pending SC sync</p>
						<p className="mt-1 text-[#3A3F4B]">{PENDING_SC_SYNC_TEXT}</p>
					</PopoverContent>
				</Popover>
			</span>
			<span className="text-xs leading-snug font-normal text-[#5B6170]">
				{PENDING_SC_SYNC_TEXT}
			</span>
		</span>
	)
}

/** NRID when synced (copyable), otherwise the pending-sync explanation. */
export function NotarialRegistryIdValue({ nrid }: { nrid: string | null }) {
	return nrid ? <CopyableValue value={nrid} label="NRID" /> : <PendingScSyncHelp />
}

export function officialHost(): string | null {
	try {
		return new URL(env.NEXT_PUBLIC_APP_URL).host
	} catch {
		return null
	}
}

/** The verify URL for a code on the official site (for print and the QR). */
export function officialVerifyUrl(code: string): string {
	return `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/verify/document/${encodeURIComponent(code)}`
}

/**
 * Names the official verification site and warns when this page is served from any other
 * host (a look-alike page could fake every detail above). The host is read after mount so
 * server and client render the same markup.
 */
export function OfficialDomainNotice() {
	const official = officialHost()
	const [current, setCurrent] = React.useState<string | null>(null)
	React.useEffect(() => {
		setCurrent(window.location.host)
	}, [])
	if (!official) return null
	const mismatch = current !== null && current !== official
	if (mismatch) {
		return (
			<Alert
				variant="destructive"
				className="border-[#F2B2B4] bg-[#FDECEC] text-[#7A0D11] print:hidden"
			>
				<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
				<AlertTitle className="font-bold text-[#B3141A]">
					This is not the official verification site
				</AlertTitle>
				<AlertDescription className="text-[#7A0D11]">
					Results are only trustworthy on <span className="font-mono font-semibold">{official}</span>
					. This page is on <span className="font-mono font-semibold">{current}</span>. Type{" "}
					<span className="font-mono">{official}</span> into your browser and check the code there.
				</AlertDescription>
			</Alert>
		)
	}
	return (
		<div className="flex flex-col gap-1 text-sm text-[#3A3F4B]">
			<h3 className="flex items-center gap-1.5 text-[15px] font-bold text-[#0B2A68]">
				<HugeiconsIcon icon={Shield01Icon} strokeWidth={2} className="size-4 shrink-0" aria-hidden />
				Official site
			</h3>
			<p className="text-sm text-[#3A3F4B]">
				Results are only trustworthy on{" "}
				<strong className="font-mono font-bold text-[#0B2A68]">{official}</strong>. Check that your
				browser&apos;s address bar shows this domain.
			</p>
		</div>
	)
}

/** "What we checked": the checks behind the status, each with AA circular badge plus text. */
export function WhatWeChecked({
	items,
}: {
	items: ReadonlyArray<{ ok: boolean; pending?: boolean; text: React.ReactNode }>
}) {
	return (
		<div className="flex flex-col gap-2">
			<h3 className="text-sm font-bold text-[#0B2A68]">What we checked</h3>
			<ul className="flex flex-col gap-2 text-sm text-[#3A3F4B]">
				{items.map((item, index) => (
					<li key={index} className="flex items-start gap-2.5">
						<span
							aria-hidden
							className={cn(
								"mt-0.5 inline-flex size-[22px] shrink-0 items-center justify-center rounded-full text-white",
								item.ok
									? "bg-[#1B7A3A]"
									: item.pending
										? "bg-[#8A5A00]"
										: "bg-[#B3141A]"
							)}
						>
							<HugeiconsIcon
								icon={item.ok ? CheckmarkCircle02Icon : item.pending ? Time04Icon : Alert02Icon}
								strokeWidth={2.25}
								className="size-3.5"
							/>
						</span>
						<span>
							<span className="sr-only">
								{item.ok ? "Passed: " : item.pending ? "Pending: " : "Failed: "}
							</span>
							{item.text}
						</span>
					</li>
				))}
			</ul>
		</div>
	)
}

/** Text only on purpose: we do not link to an SC address we cannot vouch for. */
export function ScLastResortNote() {
	return (
		<div className="flex flex-col gap-1">
			<h3 className="text-[15px] font-bold text-[#0B2A68]">
				Last resort: SC Central Notarial Database
			</h3>
			<p className="text-sm leading-relaxed text-[#3A3F4B]">
				As a last resort, check the document against the Supreme Court Central Notarial Database
				through the Supreme Court&apos;s Electronic Notary Services, quoting the verification
				session ID shown here.
			</p>
		</div>
	)
}

/**
 * "Something doesn't match?": the notary first (they hold the record), then what to do, then
 * the SC note. The only contact link is the site footer's existing contact section (`#contact`).
 */
export function MismatchHelp({
	notary,
	sessionId,
}: {
	notary: { name: string; rollNumber: string | null }
	sessionId: string
}) {
	return (
		<section
			aria-labelledby="mismatch-help-heading"
			className="flex flex-col gap-3.5 text-sm text-[#3A3F4B]"
		>
			<div className="flex flex-col gap-1.5">
				<h2 id="mismatch-help-heading" className="text-[15px] font-bold text-[#0B2A68]">
					Something doesn&apos;t match?
				</h2>
				<p>
					Compare the details above with your copy: title, date of notarization, parties and notary.
					Contact the notary public who notarized it:{" "}
					<strong className="font-bold text-[#0B2A68]">{notary.name}</strong>
					{notary.rollNumber ? (
						<span className="text-[#5B6170]"> (Roll No. {notary.rollNumber})</span>
					) : null}
					, quoting session ID{" "}
					<span className="rounded-md border border-[#D6DCE8] bg-[#EEF1F6] px-1.5 py-0.5 font-mono text-xs font-bold break-all text-[#0B2A68]">
						{sessionId}
					</span>
					.
				</p>
				<ol className="list-decimal space-y-1 pl-5 text-[#5B6170]">
					<li>
						Compare the details above with your copy: title, date of notarization, parties and
						notary.
					</li>
					<li>Do not rely on the document until the difference is explained.</li>
				</ol>
				<p className="print:hidden">
					Problem with this verification page?{" "}
					<a
						href="#contact"
						className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-4"
					>
						Contact us
					</a>
					.
				</p>
			</div>
			<ScLastResortNote />
		</section>
	)
}
