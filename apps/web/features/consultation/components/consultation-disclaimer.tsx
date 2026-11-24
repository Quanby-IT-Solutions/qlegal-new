"use client"

import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Checkbox } from "@/core/components/ui/checkbox"

interface ConsultationDisclaimerProps {
	accepted: boolean
	onAcceptedChange: (accepted: boolean) => void
}

/**
 * What a client is agreeing to before a consultation, and the tick that records it.
 *
 * **The platform is not the lawyer.** Everything here turns on that one point: the advice
 * belongs to the lawyer who gives it, not to the company whose site the client is reading.
 * Saying it once in small print at the bottom of a page is not the same as being told
 * before booking, which is why this sits in the booking flow and the request cannot be
 * sent until the box is ticked.
 *
 * The scroll region is deliberate — the text is long, and letting it push the schedule and
 * the submit button off the screen would make people scroll past it rather than read it.
 */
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
				Online Consultation Disclaimer
			</h3>
			<div
				role="region"
				aria-labelledby="e-consultation-disclaimer-title"
				tabIndex={0}
				className="max-h-56 space-y-3 overflow-y-auto overscroll-contain rounded-sm pr-3 text-sm leading-relaxed text-yellow-900 focus-visible:ring-2 focus-visible:ring-yellow-600 focus-visible:outline-none"
			>
				<p>I understand and acknowledge that:</p>
				<ul className="list-disc space-y-3 pl-5">
					<li>
						<span className="font-semibold">No automatic attorney-client relationship:</span> Using{" "}
						{brand.name} or its online consultation service does not, by itself, establish an
						attorney-client relationship with {brand.shortName} or Quanby Solutions, Inc. Any
						attorney-client relationship arising from the consultation is solely between me and the
						consulting lawyer, subject to our separate engagement, applicable laws, and professional
						rules.
					</li>
					<li>
						<span className="font-semibold">Independent legal professionals:</span> The consulting
						lawyer acts in their independent professional capacity and exercises their own
						professional judgment. Any legal advice, opinion, or recommendation provided is solely
						that of the consulting lawyer and does not represent the views or position of{" "}
						{brand.shortName} or Quanby Solutions, Inc.
					</li>
					<li>
						<span className="font-semibold">No employment or agency relationship:</span> A lawyer’s
						participation in or use of the platform does not, by itself, create an
						employer-employee, principal-agent, partnership, joint venture, or similar relationship
						between the lawyer and {brand.shortName} or Quanby Solutions, Inc.
					</li>
					<li>
						<span className="font-semibold">Independent legal advice:</span> {brand.shortName} and
						Quanby Solutions, Inc. do not direct, control, supervise, adopt, or guarantee the legal
						advice or professional judgment of any consulting lawyer.
					</li>
				</ul>
				<p>
					By checking this box, I confirm that I have read, understood, and agreed to this
					disclaimer before proceeding with the online consultation.
				</p>
			</div>
			<div className="flex items-start gap-3">
				<Checkbox
					id="e-consultation-disclaimer-accepted"
					className="mt-0.5 border-yellow-700 bg-white focus-visible:border-yellow-600 focus-visible:ring-yellow-600/50 data-checked:border-yellow-700 data-checked:bg-yellow-700 data-checked:text-white dark:bg-white dark:data-checked:border-yellow-700 dark:data-checked:bg-yellow-700 dark:data-checked:text-white"
					checked={accepted}
					onCheckedChange={onAcceptedChange}
					required
					// The primitive renders a button, which `htmlFor` cannot name — so it carries
					// its own label, worded exactly like the one beside it.
					aria-label="I have read and agree to the Online Consultation Disclaimer."
				/>
				<label
					htmlFor="e-consultation-disclaimer-accepted"
					className="cursor-pointer text-sm leading-5"
				>
					I have read and agree to the Online Consultation Disclaimer.
				</label>
			</div>
		</section>
	)
}
