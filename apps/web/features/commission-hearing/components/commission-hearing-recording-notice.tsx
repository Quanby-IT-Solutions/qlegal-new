"use client"

import { CameraVideoFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { CommissionHearingStatus } from "@repo/contracts"

export function CommissionHearingRecordingNotice({ status }: { status: CommissionHearingStatus }) {
	if (status !== "in_session") return null

	return (
		<div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex justify-center">
			<div className="border-destructive/40 bg-background/95 text-foreground shadow-lg backdrop-blur rounded-md border px-3 py-2">
				<div className="flex items-start gap-2">
					<span className="bg-destructive/10 text-destructive mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full">
						<HugeiconsIcon icon={CameraVideoFreeIcons} className="size-3.5" />
					</span>
					<div className="max-w-sm">
						<p className="text-xs font-semibold">This hearing is being recorded</p>
						<p className="text-muted-foreground text-[11px] leading-relaxed">
							Server-side recording is active for the commission hearing record. By staying in
							the meeting, you acknowledge that audio, video, and screen sharing may be captured.
						</p>
					</div>
				</div>
			</div>
		</div>
	)
}
