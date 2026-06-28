"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"

function safeFilename(filename: string) {
	return filename.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "")
}

export function downloadText(text: string, filename: string) {
	const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }))
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = `${safeFilename(filename) || "contract-copilot"}.txt`
	anchor.click()
	URL.revokeObjectURL(url)
}

export function ResultActions({
	text,
	filename,
	onEdit,
	extra,
}: {
	text: string
	filename: string
	onEdit?: () => void
	extra?: React.ReactNode
}) {
	const [copying, setCopying] = useState(false)

	async function copyResult() {
		setCopying(true)
		try {
			await navigator.clipboard.writeText(text)
			toast.success("Copied to clipboard")
		} catch {
			toast.error("Could not copy to clipboard")
		} finally {
			setCopying(false)
		}
	}

	return (
		<div className="flex flex-wrap gap-2">
			<Button type="button" size="sm" variant="outline" onClick={copyResult} disabled={copying}>
				{copying ? "Copying..." : "Copy"}
			</Button>
			<Button
				type="button"
				size="sm"
				variant="outline"
				onClick={() => downloadText(text, filename)}
			>
				Download .txt
			</Button>
			{onEdit ? (
				<Button type="button" size="sm" variant="outline" onClick={onEdit}>
					Edit in place
				</Button>
			) : null}
			{extra}
		</div>
	)
}
