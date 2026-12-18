import type { Route } from "next"
import Link from "next/link"
import { InformationCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentRevisionInfo } from "@repo/contracts"

import { formatManilaDateTime } from "../lib/format"

/**
 * T-015 corrected-copy banners on the verify pages. Codes and dates only: the reason, who
 * issued the correction and which fields changed are never shown publicly (Q5, T-015b §9).
 * The "current copy" link follows the chain head, so every older code points to the newest one.
 */
export function QsignRevisionBanners({
	revision,
}: {
	revision: DocumentRevisionInfo | null | undefined
}) {
	if (!revision) return null
	const nextCode = revision.currentCode ?? revision.supersededByCode
	return (
		<div className="flex flex-col gap-2.5">
			{revision.supersededAt ? (
				<div
					role="status"
					className="flex items-start gap-3 rounded-xl border border-[#F0D48A] bg-[#FFF6DD] px-4 py-3.5 text-sm text-[#5C3D00]"
				>
					<HugeiconsIcon
						icon={RefreshIcon}
						strokeWidth={2}
						className="mt-0.5 size-4 shrink-0 text-[#8A5A00]"
						aria-hidden
					/>
					<div className="min-w-0">
						<p className="font-bold text-[#8A5A00]">
							Superseded{nextCode ? ` / replaced by ${nextCode}` : ""}
						</p>
						<p className="mt-0.5 leading-relaxed">
							A corrected copy of this notarized document was issued on{" "}
							{formatManilaDateTime(revision.supersededAt)}. This copy remains on record and can
							still be downloaded.
						</p>
						{nextCode ? (
							<Link
								href={`/verify/document/${encodeURIComponent(nextCode)}` as Route}
								className="sc-focus-ring mt-1 inline-block font-semibold text-[#2556D0] underline underline-offset-2"
							>
								View the current copy
							</Link>
						) : null}
					</div>
				</div>
			) : null}
			{revision.number > 0 ? (
				<div
					role="status"
					className="flex items-start gap-3 rounded-xl border border-[#BFD0FF] bg-[#EAF0FF] px-4 py-3.5 text-sm text-[#0B2A68]"
				>
					<HugeiconsIcon
						icon={InformationCircleIcon}
						strokeWidth={2}
						className="mt-0.5 size-4 shrink-0 text-[#0B2A68]"
						aria-hidden
					/>
					<div className="min-w-0">
						<p className="font-bold">Corrected copy</p>
						<p className="mt-0.5 leading-relaxed text-[#3A3F4B]">
							This is revision {revision.number}
							{revision.originalCode ? ` of ${revision.originalCode}` : ""}, issued{" "}
							{formatManilaDateTime(revision.issuedAt)}. The original copy remains on record and is
							still downloadable from that code. The reason for the correction is not shown on this
							public page.
						</p>
					</div>
				</div>
			) : null}
		</div>
	)
}
