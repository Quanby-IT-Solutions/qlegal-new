"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import type { UserProfile } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { useDismissEnpCommissionCertificateNoticeMutation } from "@/features/enp-commission-certificate/api/enp-commission-certificate.hooks"

export function EnpCommissionCertificateNoticeDialog({ profile }: { profile: UserProfile }) {
	const router = useRouter()
	const dismiss = useDismissEnpCommissionCertificateNoticeMutation()
	const [open, setOpen] = React.useState(true)
	const certificate = profile.enpCommissionCertificate
	// Existing ENPs created before the commission-certificate upload flow do not
	// have a fileObjectId. Legacy certified status, certificate id, or an already
	// issued NPN + commission term are proof a certificate was already accepted.
	const hasExistingCommissionCertificate =
		certificate?.status === "approved" ||
		Boolean(certificate?.fileObjectId) ||
		profile.certificateStatus === "active" ||
		Boolean(profile.certificateId) ||
		(Boolean(profile.commissionNumber?.trim()) && Boolean(profile.commissionExpiry))

	if (
		profile.accountRoleBadge !== "lawyer" ||
		hasExistingCommissionCertificate ||
		certificate?.noticeDismissedAt
	) {
		return null
	}

	const dismissAnd = (next: () => void) => {
		void dismiss.mutateAsync().then(() => {
			setOpen(false)
			next()
		})
	}

	return (
		<Dialog
			open={open}
			onOpenChange={nextOpen => {
				if (nextOpen) {
					setOpen(true)
					return
				}
				if (!dismiss.isPending) dismissAnd(() => undefined)
			}}
		>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Commission certificate required for ENP status</DialogTitle>
					<DialogDescription>
						To protect the privacy, security, and integrity of electronic notarization, {brand.name}
						requires course-complete Lawyer accounts seeking ENP status to submit a valid Supreme
						Court ENP Commission Certificate for Superadmin review.
					</DialogDescription>
				</DialogHeader>
				<div className="text-muted-foreground space-y-2 text-sm leading-relaxed">
					<p>
						Your account will remain in Lawyer status, and notarization will remain unavailable,
						until the certificate is approved.
					</p>
					<p>You can upload the certificate now or return to it later from your Profile.</p>
				</div>
				<DialogFooter className="sm:flex-row sm:justify-end">
					<Button
						variant="outline"
						disabled={dismiss.isPending}
						onClick={() => dismissAnd(() => undefined)}
					>
						{dismiss.isPending ? "Saving…" : "Upload later"}
					</Button>
					<Button
						disabled={dismiss.isPending}
						onClick={() => dismissAnd(() => router.push("/profile?focus=commission-certificate"))}
					>
						Upload commission certificate
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
