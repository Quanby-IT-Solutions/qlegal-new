"use client"

import * as React from "react"
import { Download01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { env } from "@/env"

import {
	buildEnpVerificationUrl,
	formatNotarialSealDisplayName,
	notarialSealFileSlug,
} from "../lib/notarial-seal"
import { renderNotarialSeal } from "../lib/render-notarial-seal"

function downloadCanvas(
	canvas: HTMLCanvasElement,
	filename: string,
	type: "image/png" | "image/jpeg"
) {
	const link = document.createElement("a")
	link.href = canvas.toDataURL(type, 0.95)
	link.download = filename
	link.rel = "noopener"
	document.body.appendChild(link)
	link.click()
	link.remove()
}

export function EnpNotarialSealBesideName({
	profile,
	className,
}: {
	profile: UserProfile
	className?: string
}) {
	const canvasRef = React.useRef<HTMLCanvasElement>(null)
	const bitmapRef = React.useRef<HTMLCanvasElement | null>(null)
	const rollNumber = profile.rollNumber?.trim() ?? ""
	const name = formatNotarialSealDisplayName(
		[profile.firstName, profile.lastName, profile.nameSuffix].filter(Boolean).join(" ") ||
			profile.name
	)
	const verifyUrl = buildEnpVerificationUrl(env.NEXT_PUBLIC_APP_URL, profile.id)
	const [ready, setReady] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!rollNumber) return
		let cancelled = false
		setReady(false)
		setError(null)
		void renderNotarialSeal({ name, rollNumber, verifyUrl })
			.then(canvas => {
				if (cancelled) return
				bitmapRef.current = canvas
				const target = canvasRef.current
				if (target) {
					target.width = canvas.width
					target.height = canvas.height
					target.getContext("2d")?.drawImage(canvas, 0, 0)
				}
				setReady(true)
			})
			.catch(err => {
				if (cancelled) return
				setError(err instanceof Error ? err.message : "Could not generate the seal.")
			})
		return () => {
			cancelled = true
		}
	}, [name, rollNumber, verifyUrl])

	function download(kind: "png" | "jpg") {
		const canvas = bitmapRef.current
		if (!canvas) return
		const slug = notarialSealFileSlug(name)
		if (kind === "png") {
			downloadCanvas(canvas, `notarial-seal-${slug}.png`, "image/png")
			return
		}
		downloadCanvas(canvas, `notarial-seal-${slug}.jpg`, "image/jpeg")
	}

	return (
		<div className={cn("flex w-full max-w-md shrink-0 flex-col gap-2", className)}>
			{rollNumber ? (
				<>
					<div className="overflow-hidden rounded-md bg-white">
						<canvas
							ref={canvasRef}
							aria-label={`Notarial seal for ${name}`}
							className="h-auto w-full"
						/>
					</div>
					{error ? <p className="text-destructive text-xs">{error}</p> : null}
					{!ready && !error ? (
						<p className="text-muted-foreground text-xs">Preparing seal…</p>
					) : null}
					<div className="flex flex-wrap gap-2">
						<Button type="button" size="sm" disabled={!ready} onClick={() => download("png")}>
							<HugeiconsIcon icon={Download01Icon} strokeWidth={2} className="size-3.5" />
							PNG
						</Button>
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={!ready}
							onClick={() => download("jpg")}
						>
							<HugeiconsIcon icon={Download01Icon} strokeWidth={2} className="size-3.5" />
							JPG
						</Button>
						<Button
							type="button"
							size="sm"
							variant="ghost"
							onClick={() => {
								void navigator.clipboard.writeText(verifyUrl).then(
									() => toast.success("Verification link copied"),
									() => toast.error("Could not copy the verification link")
								)
							}}
						>
							Copy link
						</Button>
					</div>
				</>
			) : (
				<p className="text-muted-foreground text-xs leading-relaxed">
					Add your Roll of Attorneys number to generate your seal.
				</p>
			)}
		</div>
	)
}
