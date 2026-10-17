"use client"

import * as React from "react"
import { Download01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"
import { env } from "@/env"

import {
	buildEnpVerificationUrl,
	formatNotarialSealDisplayName,
	notarialSealFileSlug,
} from "../lib/notarial-seal"
import { renderNotarialSeal } from "../lib/render-notarial-seal"

const CRC32_TABLE = new Uint32Array(256).map((_, index) => {
	let crc = index
	for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
	return crc >>> 0
})

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff
	for (const byte of bytes) crc = CRC32_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
	return (crc ^ 0xffffffff) >>> 0
}

/** So a downloaded file prints at 3 by 1.5 inches instead of the screen's 96 DPI. */
function withPrintDensity(dataUrl: string, dpi: number): string {
	const encoded = dataUrl.split(",")[1]
	if (!encoded) return dataUrl
	const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0))
	const ppm = Math.round(dpi / 0.0254)
	let next = bytes

	if (dataUrl.startsWith("data:image/png") && bytes.length > 24) {
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
		const ihdrLength = view.getUint32(8)
		const insertAt = 8 + 8 + ihdrLength + 4
		const chunk = new Uint8Array(21)
		const chunkView = new DataView(chunk.buffer)
		chunkView.setUint32(0, 9)
		chunk.set([0x70, 0x48, 0x59, 0x73], 4)
		chunkView.setUint32(8, ppm)
		chunkView.setUint32(12, ppm)
		chunk[16] = 1
		chunkView.setUint32(17, crc32(chunk.subarray(4, 17)))
		next = new Uint8Array(bytes.length + chunk.length)
		next.set(bytes.subarray(0, insertAt), 0)
		next.set(chunk, insertAt)
		next.set(bytes.subarray(insertAt), insertAt + chunk.length)
	} else if (
		dataUrl.startsWith("data:image/jpeg") &&
		bytes[0] === 0xff &&
		bytes[1] === 0xd8 &&
		bytes[2] === 0xff &&
		bytes[3] === 0xe0 &&
		bytes[6] === 0x4a &&
		bytes[7] === 0x46 &&
		bytes[8] === 0x49 &&
		bytes[9] === 0x46
	) {
		next = bytes.slice()
		next[13] = 1
		next[14] = (dpi >> 8) & 0xff
		next[15] = dpi & 0xff
		next[16] = (dpi >> 8) & 0xff
		next[17] = dpi & 0xff
	}

	const binary = Array.from(next, byte => String.fromCharCode(byte)).join("")
	return `data:${dataUrl.slice(5, dataUrl.indexOf(";"))};base64,${btoa(binary)}`
}

function downloadCanvas(
	canvas: HTMLCanvasElement,
	filename: string,
	type: "image/png" | "image/jpeg"
) {
	const link = document.createElement("a")
	link.href = withPrintDensity(canvas.toDataURL(type, 0.95), 300)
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
	const updateProfile = useUpdateAuthProfileMutation()
	const rollNumber = profile.rollNumber?.trim() ?? ""
	const automaticName = formatNotarialSealDisplayName(
		[profile.firstName, profile.lastName, profile.nameSuffix].filter(Boolean).join(" ") ||
			profile.name
	)
	const savedName = profile.sealDisplayName?.trim() || automaticName
	const [draftName, setDraftName] = React.useState(savedName)
	React.useEffect(() => {
		setDraftName(savedName)
	}, [savedName])
	const name = draftName.trim() || automaticName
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
		<div className={cn("flex w-fit max-w-full shrink-0 flex-col gap-2", className)}>
			{rollNumber ? (
				<>
					<div className="w-fit max-w-full overflow-hidden bg-white">
						<canvas
							ref={canvasRef}
							aria-label={`Notarial seal for ${name}`}
							className="block h-auto w-[3in] max-w-full"
						/>
					</div>
					{error ? <p className="text-destructive text-xs">{error}</p> : null}
					{!ready && !error ? (
						<p className="text-muted-foreground text-xs">Preparing seal…</p>
					) : null}
					<label className="flex w-[3in] max-w-full flex-col gap-1">
						<span className="text-muted-foreground text-xs">Name on seal</span>
						<Input
							value={draftName}
							maxLength={120}
							aria-label="Name on seal"
							onChange={event => setDraftName(event.target.value)}
						/>
					</label>
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							size="sm"
							variant="secondary"
							disabled={!name || name === savedName || updateProfile.isPending}
							onClick={() => {
								void updateProfile
									.mutateAsync({
										sealDisplayName: draftName.trim() === automaticName ? "" : draftName.trim(),
									})
									.then(() => toast.success("Seal name saved"))
									.catch(() => toast.error("Could not save the seal name"))
							}}
						>
							Save name
						</Button>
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
