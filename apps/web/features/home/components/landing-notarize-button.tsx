"use client"

import * as React from "react"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { trackLandingConversion } from "@/core/lib/google-ads-conversions"
import { cn } from "@/core/lib/utils"
import { UploadDocumentDialog } from "@/features/document-review/components/upload-document-dialog"

interface LandingNotarizeButtonProps {
	className?: string
	size?: "default" | "sm" | "lg"
	children?: React.ReactNode
}

export function LandingNotarizeButton({
	className,
	size = "lg",
	children = "Notarize now",
}: LandingNotarizeButtonProps) {
	const [open, setOpen] = React.useState(false)

	return (
		<>
			<Button
				type="button"
				size={size}
				className={className}
				onClick={() => {
					trackLandingConversion("notarize_start")
					setOpen(true)
				}}
			>
				{children}
			</Button>
			<UploadDocumentDialog open={open} onOpenChange={setOpen} guestMode />
		</>
	)
}

export function LandingNotarizeLinkButton({
	className,
	size = "sm",
	children = "Notarize now",
}: LandingNotarizeButtonProps) {
	const [open, setOpen] = React.useState(false)

	return (
		<>
			<button
				type="button"
				className={cn(buttonVariants({ size }), className)}
				onClick={() => {
					trackLandingConversion("notarize_start")
					setOpen(true)
				}}
			>
				{children}
			</button>
			<UploadDocumentDialog open={open} onOpenChange={setOpen} guestMode />
		</>
	)
}
