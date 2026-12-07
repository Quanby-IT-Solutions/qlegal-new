"use client"

import * as React from "react"
import { toast } from "sonner"

import { SignaturePad, type SignaturePadRef } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"

import { typedSignatureDataUrl } from "../lib/typed-signature-image"

export type NotarialSignatureValue = {
	imageDataUrl: string
	signatureType: "drawn" | "typed" | "uploaded"
}

/**
 * The shared e-signature pad (draw or upload; a saved signature preloads on the pad's Default
 * tab and can be cleared and redrawn). Only an image goes on a letter, so a typed name is
 * refused. Nothing is signed until "Use this signature".
 */
export function NotarialSignatureField({
	value,
	onChange,
	disabled,
	label = "E-signature",
	hint,
	defaultSignature,
}: {
	value: NotarialSignatureValue | null
	onChange: (value: NotarialSignatureValue | null) => void
	disabled?: boolean
	label?: string
	hint?: string
	/** A saved signature (image data URL + how it was made) to offer as the default. */
	defaultSignature?: NotarialSignatureValue | null
}) {
	const padRef = React.useRef<SignaturePadRef>(null)
	const [padHasSignature, setPadHasSignature] = React.useState(false)

	function apply() {
		const pad = padRef.current
		const padType = pad?.getSignatureType()
		const usingDefault = padType === "default" && defaultSignature
		// A typed name has no image of its own: render it to one so it prints like any mark.
		const typedImage =
			!usingDefault && padType === "typed" ? typedSignatureDataUrl(pad?.getSignatureText() ?? "") : null
		const imageDataUrl = usingDefault
			? defaultSignature.imageDataUrl
			: (typedImage ?? pad?.getSignatureData())
		const signatureType = usingDefault ? defaultSignature.signatureType : padType
		if (!imageDataUrl || !signatureType || signatureType === "default") {
			toast.error("Draw, type or upload your signature first.")
			return
		}
		if (!/^data:image\/(png|jpe?g);base64,/i.test(imageDataUrl)) {
			toast.error("Could not turn your signature into an image. Draw or upload it instead.")
			return
		}
		onChange({
			imageDataUrl,
			signatureType: signatureType as NotarialSignatureValue["signatureType"],
		})
		setPadHasSignature(false)
	}

	return (
		<div className="space-y-2">
			<p className="text-primary text-sm font-semibold">{label}</p>
			{hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
			{value ? (
				<div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
					{/* eslint-disable-next-line @next/next/no-img-element -- data URL signature preview */}
					<img
						src={value.imageDataUrl}
						alt="Your signature"
						className="h-14 max-w-full object-contain"
					/>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={disabled}
						onClick={() => onChange(null)}
					>
						Change
					</Button>
				</div>
			) : (
				<div className="space-y-2">
					<SignaturePad
						ref={padRef}
						onSignatureChange={setPadHasSignature}
						defaultSignature={defaultSignature?.imageDataUrl ?? null}
					/>
					<Button
						type="button"
						size="sm"
						onClick={apply}
						disabled={disabled || (!padHasSignature && !defaultSignature)}
					>
						Use this signature
					</Button>
				</div>
			)}
		</div>
	)
}
