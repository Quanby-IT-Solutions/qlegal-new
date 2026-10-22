"use client"

import { File01Icon, PencilEdit02Icon, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useLegalTemplateUploadAccessMutation } from "@/features/legal-templates/api/legal-templates.hooks"

function formatFileSize(sizeBytes: number) {
	if (sizeBytes < 1024) return `${sizeBytes} B`
	if (sizeBytes < 1024 * 1024) return `${Math.round(sizeBytes / 1024)} KB`
	return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatUpdatedDate(value: string) {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return null
	return new Intl.DateTimeFormat("en", {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(date)
}

export function CustomTemplateCard({
	uploadId,
	title,
	description,
	fileName,
	contentType,
	sizeBytes,
	updatedAt,
	badgeLabel = "Custom",
	onEdit,
}: {
	uploadId: string
	title: string
	description?: string | null
	fileName: string
	contentType: string
	sizeBytes: number
	updatedAt: string
	badgeLabel?: string
	onEdit?: () => void
}) {
	const accessMutation = useLegalTemplateUploadAccessMutation()
	const updatedDate = formatUpdatedDate(updatedAt)

	async function handleOpen() {
		try {
			const access = await accessMutation.mutateAsync({ uploadId })
			const opened = window.open(access.accessUrl, "_blank", "noopener,noreferrer")
			if (!opened) toast.error("Pop-up blocked. Allow pop-ups for this site, then try again.")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open uploaded template.")
		}
	}

	return (
		<div
			className={cn(
				"flex flex-col gap-4 rounded-xl border p-6 text-left transition-all duration-200",
				"bg-card hover:border-primary/40 hover:shadow-primary/5 hover:shadow-md"
			)}
		>
			<div className="flex items-start justify-between gap-3">
				<div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-lg">
					<HugeiconsIcon icon={File01Icon} className="size-6" />
				</div>
				<span className="bg-primary/10 text-primary shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-medium">
					{badgeLabel}
				</span>
			</div>

			<div className="min-h-24">
				<div className="mb-1.5 text-sm leading-snug font-semibold">{title}</div>
				<p className="text-muted-foreground text-xs leading-relaxed">
					{description || "Private uploaded legal form."}
				</p>
			</div>

			<div className="text-muted-foreground space-y-1 text-xs">
				<p className="truncate" title={fileName}>
					{fileName}
				</p>
				<p>
					{contentType}, {formatFileSize(sizeBytes)}
					{updatedDate ? `, Updated ${updatedDate}` : ""}
				</p>
			</div>

			<div className="mt-auto flex flex-col gap-2">
				{onEdit ? (
					<Button type="button" onClick={onEdit}>
						<HugeiconsIcon icon={PencilEdit02Icon} className="size-4" />
						Fill in template
					</Button>
				) : null}
				<Button
					type="button"
					variant="outline"
					onClick={handleOpen}
					disabled={accessMutation.isPending}
				>
					<HugeiconsIcon icon={ViewFreeIcons} className="size-4" />
					{accessMutation.isPending ? "Opening..." : "Open uploaded file"}
				</Button>
			</div>
		</div>
	)
}
