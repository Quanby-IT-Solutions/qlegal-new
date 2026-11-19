"use client"

import * as React from "react"
import Link from "next/link"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { commissionNotarizationGaps, type UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { COMMISSION_CERTIFICATE_PROFILE_HREF } from "@/features/enp-commission-certificate/components/enp-commission-revoked-notice"
import { formatManilaDateTimePht } from "@/features/enp-commission-certificate/lib/format-manila"

/**
 * What a user sees after a superadmin uploaded and approved their certificate for them, while Roll
 * number, NPN number or validity are still missing so notarization stays paused (T-007 upload on
 * behalf). Same region style as the revocation notice; it goes away once those are filled in.
 * Never says which admin.
 */
export function EnpCommissionUploadedForYouNotice({ profile }: { profile: UserProfile }) {
	const titleId = React.useId()
	const certificate = profile.enpCommissionCertificate
	const uploadedAt = certificate?.uploadedForYouAt
	if (!certificate || certificate.status !== "approved" || !uploadedAt) return null
	const gaps = commissionNotarizationGaps({
		rollNo: profile.rollNumber,
		npnCommissionNo: profile.commissionNumber,
		commissionValidUntil: profile.commissionExpiry,
		scCommissionStatus: null,
	})
	const missing = [...gaps.missing, ...(gaps.validityExpired ? ["a current validity date"] : [])]
	if (missing.length === 0) return null

	return (
		<section
			role="region"
			aria-labelledby={titleId}
			data-testid="enp-commission-uploaded-for-you-notice"
			className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-5"
		>
			<div className="flex gap-3">
				<HugeiconsIcon
					icon={CheckmarkCircle02Icon}
					className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-300"
					strokeWidth={1.8}
				/>
				<div className="min-w-0 flex-1 space-y-3">
					<div className="space-y-1">
						<h3 id={titleId} className="font-bold">
							Your commission certificate was uploaded for you
						</h3>
						<p className="text-muted-foreground text-sm">
							Approved {formatManilaDateTimePht(uploadedAt)}
						</p>
					</div>
					<p className="text-sm">
						The {brand.shortName} team uploaded and approved your commission status certificate, so
						you don&apos;t need to upload it yourself.
					</p>
					<p className="text-sm">
						Notarization stays paused until you add: {missing.join(", ")}. Consultations are
						available as usual.
					</p>
					<Button
						size="lg"
						nativeButton={false}
						render={<Link href={COMMISSION_CERTIFICATE_PROFILE_HREF} />}
						className="max-sm:h-11 max-sm:w-full"
					>
						Complete your credentials
					</Button>
				</div>
			</div>
		</section>
	)
}
