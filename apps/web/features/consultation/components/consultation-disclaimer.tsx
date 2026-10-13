"use client"

import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Checkbox } from "@/core/components/ui/checkbox"

interface ConsultationDisclaimerProps {
	accepted: boolean
	onAcceptedChange: (accepted: boolean) => void
}

export function ConsultationDisclaimer({
	accepted,
	onAcceptedChange,
}: ConsultationDisclaimerProps) {
	return (
		<section
			aria-labelledby="e-consultation-disclaimer-title"
			className="space-y-3 rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-yellow-950"
		>
			<h3
				id="e-consultation-disclaimer-title"
				className="flex items-center gap-2 text-sm font-semibold"
			>
				<HugeiconsIcon
					icon={Alert02Icon}
					strokeWidth={1.75}
					className="size-5 shrink-0 text-yellow-700"
					aria-hidden
				/>
				e-Consultation Disclaimer
			</h3>
			<div
				role="region"
				aria-labelledby="e-consultation-disclaimer-title"
				tabIndex={0}
				className="max-h-56 space-y-3 overflow-y-auto overscroll-contain rounded-sm pr-3 text-sm leading-relaxed text-yellow-900 focus-visible:ring-2 focus-visible:ring-yellow-600 focus-visible:outline-none"
			>
				<p>
					Use of the electronic consultation service does not, by itself, create an attorney-client
					relationship between the user and {brand.shortName} or Quanby. Any attorney-client
					relationship that may arise in connection with a consultation shall be solely between the
					user and the consulting lawyer, subject to their separate engagement and applicable law
					and professional rules.
				</p>
				<p>
					No employer-employee, principal-agent, partnership, joint venture, or similar relationship
					is created between {brand.shortName} or Quanby, on the one hand, and the consulting
					lawyer, on the other, solely by reason of the lawyer’s participation in or use of the
					platform.
				</p>
				<p>
					Each consulting lawyer renders legal advice in his or her independent professional
					capacity and exercises independent professional judgment. Any opinion, advice,
					recommendation, or other statement made by a consulting lawyer is solely that of such
					lawyer. It shall not be construed as an opinion, advice, representation, or position of
					{brand.shortName}, Quanby, any other lawyer using or participating in the platform, or the
					platform as a whole. Neither {brand.shortName} nor Quanby directs, controls, supervises,
					adopts, or guarantees the legal advice or professional judgment of any consulting lawyer.
				</p>
			</div>
			<div className="flex items-start gap-3">
				<Checkbox
					id="e-consultation-disclaimer-accepted"
					className="mt-0.5 border-yellow-600 bg-white focus-visible:border-yellow-600 focus-visible:ring-yellow-600/50 data-checked:border-yellow-700 data-checked:bg-yellow-700 data-checked:text-white"
					checked={accepted}
					onCheckedChange={onAcceptedChange}
					required
				/>
				<label
					htmlFor="e-consultation-disclaimer-accepted"
					className="cursor-pointer text-sm leading-5"
				>
					I have read and acknowledge the e-Consultation Disclaimer.
				</label>
			</div>
		</section>
	)
}
