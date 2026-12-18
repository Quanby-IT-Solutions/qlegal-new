"use client"

import * as React from "react"
import {
	Alert02Icon,
	CheckmarkCircle02Icon,
	InformationCircleIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { VerifierCodeVerifyResult } from "@repo/contracts"

import { DocumentAccessError, type DocumentAccessChannel } from "../lib/document-access-client"
import { formatManilaDateTime } from "../lib/format"
import { QsignDocumentTab } from "./qsign-document-tab"

interface QsignVerifierDocumentViewProps {
	verified: VerifierCodeVerifyResult
	title: string
	channel: DocumentAccessChannel
	onClose: () => void
}

const WATERMARK_TILES = 18

/**
 * Screen 5 Variant 1: The sealed PDF for a verifier who passed the email OTP, labelled on
 * screen with the SC "Document Viewer Identification" block, "You are viewing the complete
 * eNotarized Document" info bar, watermark tiles over the viewer, and no download.
 */
export function QsignVerifierDocumentView({
	verified,
	title,
	channel,
	onClose,
}: QsignVerifierDocumentViewProps) {
	const label = `${verified.verifierEmail} · ${verified.verificationSessionId}`
	const [ended, setEnded] = React.useState<string | null>(null)

	const onAccessError = React.useCallback((error: unknown) => {
		if (error instanceof DocumentAccessError) {
			if (error.code === "VERIFIER_VIEW_DISABLED") {
				setEnded(error.message)
				return error.message
			}
			if (error.status === 401 || error.status === 403) {
				const message =
					"This view has ended. Request a new code or enter your active code (valid for 5 minutes) to reopen the document."
				setEnded(message)
				return message
			}
		}
		return error instanceof Error && error.message
			? error.message
			: "We could not load the sealed PDF."
	}, [])

	return (
		<div className="sc-verifier-document flex flex-col gap-3 print:hidden">
			{/* SC Document Viewer Identification Bar */}
			<div className="flex flex-wrap items-start justify-between gap-3 text-[13px]">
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
					Access granted · view only
				</span>
				<div className="text-left text-[#5B6170] sm:text-right">
					<div>Document Viewer Identification:</div>
					<div>
						<strong className="font-bold text-[#0B2A68]">{verified.verifierEmail}</strong> (verified
						email)
					</div>
					<div>
						Session ID{" "}
						<strong className="font-mono font-bold text-[#0B2A68]">
							{verified.verificationSessionId}
						</strong>{" "}
						· Viewing as {verified.verifierEmail} until {formatManilaDateTime(verified.expiresAt)}
					</div>
				</div>
			</div>

			{/* SC Info Banner */}
			<div
				role="status"
				className="flex items-start gap-3 rounded-xl border border-[#BFD0FF] bg-[#EAF0FF] px-4 py-3 text-sm text-[#0B2A68]"
			>
				<HugeiconsIcon
					icon={InformationCircleIcon}
					strokeWidth={2}
					className="mt-0.5 size-4 shrink-0 text-[#0B2A68]"
					aria-hidden
				/>
				<p>
					You are viewing the complete eNotarized Document. Compare it with the copy on hand.
					Download is not available on this route.
				</p>
			</div>

			{ended ? (
				<div
					role="alert"
					className="flex items-start gap-3 rounded-xl border border-[#F0D48A] bg-[#FFF6DD] px-4 py-3.5 text-sm text-[#5C3D00]"
				>
					<HugeiconsIcon
						icon={Alert02Icon}
						strokeWidth={2}
						className="mt-0.5 size-4 shrink-0 text-[#8A5A00]"
						aria-hidden
					/>
					<div>
						<p className="font-bold text-[#8A5A00]">This view has ended</p>
						<p className="mt-0.5">{ended}</p>
					</div>
				</div>
			) : (
				<div className="relative">
					<QsignDocumentTab
						code={verified.verificationCode}
						token={verified.token}
						channel={channel}
						summary={{ title, verificationCode: verified.verificationCode }}
						onAccessError={onAccessError}
						viewOnly
					/>
					<div
						aria-hidden
						className="pointer-events-none absolute inset-x-0 top-14 bottom-0 grid grid-cols-2 content-around overflow-hidden rounded-b-xl select-none sm:grid-cols-3"
					>
						{Array.from({ length: WATERMARK_TILES }, (_, index) => (
							<span
								key={index}
								className="-rotate-[24deg] truncate py-6 text-center font-mono text-[11px] font-bold text-[#0B2A68]/15"
							>
								{label}
							</span>
						))}
					</div>
				</div>
			)}

			<div className="sc-print-chrome mt-2 flex justify-center print:hidden">
				<button
					type="button"
					onClick={onClose}
					className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[#0B2A68] bg-white px-6 text-[15px] font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] sm:w-auto"
				>
					Close viewer
				</button>
			</div>
		</div>
	)
}
