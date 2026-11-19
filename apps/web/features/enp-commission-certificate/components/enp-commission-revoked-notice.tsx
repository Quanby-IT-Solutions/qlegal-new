"use client"

import * as React from "react"
import Link from "next/link"
import { Clock01Icon, Upload04Icon, UserBlock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { formatManilaDateTimePht } from "@/features/enp-commission-certificate/lib/format-manila"
import { SUPPORT_URL } from "@/features/navigation/lib/support-link"

export const COMMISSION_CERTIFICATE_PROFILE_HREF = "/profile?focus=commission-certificate"

/**
 * The ENP's persistent notice that a superadmin revoked their certificate approval (T-007 design
 * §7). Shown while `enpCommissionCertificate.revocation` is set, whatever the role or badge, and
 * not dismissible. A region, not an alert, so it does not re-announce on every visit. The reason
 * is a text node (React escapes it). The actor is never shown; the applicant DTO doesn't carry it.
 */
export function EnpCommissionRevokedNotice({
	profile,
	placement,
}: {
	profile: UserProfile
	placement: "dashboard" | "profile"
}) {
	const titleId = React.useId()
	const certificate = profile.enpCommissionCertificate
	const revocation = certificate?.revocation
	if (!certificate || !revocation) return null
	const pendingReplacement = certificate.status === "pending"

	return (
		<section
			role="region"
			aria-labelledby={titleId}
			data-testid="enp-commission-revoked-notice"
			className="border-destructive/40 bg-destructive/5 dark:bg-destructive/10 rounded-xl border p-5"
		>
			<div className="flex gap-3">
				<HugeiconsIcon
					icon={UserBlock01Icon}
					className="mt-0.5 size-5 shrink-0 text-red-700 dark:text-red-300"
					strokeWidth={1.8}
				/>
				<div className="min-w-0 flex-1 space-y-3">
					<div className="space-y-1">
						<h3 id={titleId} className="font-bold text-red-800 dark:text-red-200">
							Commission certificate approval revoked
						</h3>
						<p className="text-muted-foreground text-sm">
							Effective {formatManilaDateTimePht(revocation.revokedAt)}
						</p>
					</div>
					<div className="bg-card rounded-lg border p-3 text-sm">
						<p className="text-muted-foreground text-xs font-medium">Reason</p>
						<p className="break-words whitespace-pre-wrap">{revocation.reason}</p>
					</div>
					<p className="text-sm">
						Notarization is unavailable. You may continue consultations and submit a replacement
						certificate for review by the {brand.shortName} team.
					</p>
					<p className="text-muted-foreground text-sm">
						Existing records are kept. Bookings aren&apos;t cancelled or refunded automatically;
						notarization bookings can&apos;t move forward, so{" "}
						<a
							href={SUPPORT_URL}
							target="_blank"
							rel="noopener noreferrer"
							className="text-foreground underline underline-offset-3"
						>
							contact support
							<span className="sr-only"> (opens in a new tab)</span>
						</a>{" "}
						about them.
					</p>
					{pendingReplacement ? (
						<div className="space-y-2">
							<Badge variant="secondary">
								<HugeiconsIcon icon={Clock01Icon} data-icon="inline-start" strokeWidth={1.8} />
								Pending review
							</Badge>
							<p className="text-sm">
								Replacement submitted {formatManilaDateTimePht(certificate.submittedAt)}.
								Notarization stays unavailable until the {brand.shortName} team approves it.
							</p>
							{placement === "dashboard" ? (
								<Button
									variant="outline"
									nativeButton={false}
									render={<Link href={COMMISSION_CERTIFICATE_PROFILE_HREF} />}
									className="max-sm:h-11 max-sm:w-full"
								>
									View certificate status
								</Button>
							) : null}
						</div>
					) : (
						<Button
							size="lg"
							nativeButton={false}
							render={<Link href={COMMISSION_CERTIFICATE_PROFILE_HREF} />}
							className="max-sm:h-11 max-sm:w-full"
						>
							<HugeiconsIcon icon={Upload04Icon} data-icon="inline-start" strokeWidth={1.8} />
							Submit replacement certificate
						</Button>
					)}
				</div>
			</div>
		</section>
	)
}

const FROZEN_STATUSES = new Set(["pending", "quote_sent", "confirmed"])

/**
 * Whether an ENP's own appointment row should say notarization can't move forward: their approval
 * is revoked, and it is an open notarization booking (consultations and hearings are unaffected).
 * Display only; the backend refuses the notarial steps either way.
 */
export function isEnpNotarizationRowFrozen(
	profile: Pick<UserProfile, "enpCommissionCertificate">,
	appointment: { appointmentPurpose?: string | null; kind?: string | null; status: string }
): boolean {
	if (!profile.enpCommissionCertificate?.revocation) return false
	if (profile.enpCommissionCertificate.status === "approved") return false
	if ((appointment.appointmentPurpose ?? "notarization") !== "notarization") return false
	if (appointment.kind === "commission_hearing") return false
	return FROZEN_STATUSES.has(appointment.status)
}

export function NotarizationUnavailableLine() {
	return (
		<p className="text-xs font-medium text-red-700 dark:text-red-300">
			Notarization unavailable;{" "}
			<a
				href={SUPPORT_URL}
				target="_blank"
				rel="noopener noreferrer"
				className="underline underline-offset-3"
			>
				contact support
				<span className="sr-only"> (opens in a new tab)</span>
			</a>
			.
		</p>
	)
}
