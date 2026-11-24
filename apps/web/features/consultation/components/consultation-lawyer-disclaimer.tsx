"use client"

import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { Checkbox } from "@/core/components/ui/checkbox"

interface ConsultationLawyerDisclaimerProps {
	accepted: boolean
	onAcceptedChange: (accepted: boolean) => void
	disabled?: boolean
}

/**
 * What a lawyer undertakes before taking a consultation, and the tick that records it.
 *
 * The client's disclaimer says the platform is not their lawyer. This is the other half of
 * the same sentence, and the obligations only one of the two parties carries: the advice is
 * the lawyer's own, so is the attorney-client relationship, and so is the duty of
 * confidentiality over everything said in the session — including the undertaking not to
 * record it, which matters here because the room the platform opens could technically be
 * captured by anyone in it.
 *
 * Asked once per quote rather than once per account, deliberately: it is an undertaking
 * about *this* consultation, and a lawyer who sends a quote has committed to conducting it.
 */
export function ConsultationLawyerDisclaimer({
	accepted,
	onAcceptedChange,
	disabled = false,
}: ConsultationLawyerDisclaimerProps) {
	return (
		<section
			aria-labelledby="lawyer-consultation-disclaimer-title"
			className="space-y-3 rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-yellow-950"
		>
			<h3
				id="lawyer-consultation-disclaimer-title"
				className="flex items-start gap-2 text-sm font-semibold"
			>
				<HugeiconsIcon
					icon={Alert02Icon}
					strokeWidth={1.75}
					className="mt-0.5 size-5 shrink-0 text-yellow-700"
					aria-hidden
				/>
				Online Consultation Disclaimer and Professional Acknowledgment for Lawyers
			</h3>
			<div
				role="region"
				aria-labelledby="lawyer-consultation-disclaimer-title"
				tabIndex={0}
				className="max-h-56 space-y-3 overflow-y-auto overscroll-contain rounded-sm pr-3 text-sm leading-relaxed text-yellow-900 focus-visible:ring-2 focus-visible:ring-yellow-600 focus-visible:outline-none"
			>
				<p>As a consulting lawyer using {brand.name}, I acknowledge and agree that:</p>
				<ul className="list-disc space-y-3 pl-5">
					<li>
						<span className="font-semibold">Independent Professional Practice:</span> I provide
						legal advice and services in my independent professional capacity, exercising my own
						professional judgment and complying with applicable laws, the Code of Professional
						Responsibility and Accountability, and other relevant rules governing the legal
						profession.
					</li>
					<li>
						<span className="font-semibold">Attorney-Client Relationship:</span> Any attorney-client
						relationship arising from a consultation is between me and the client, subject to
						applicable law and professional rules. I am responsible for clarifying the scope and
						terms of any professional engagement.
					</li>
					<li>
						<span className="font-semibold">Professional Responsibility:</span> I am solely
						responsible for the legal advice, opinions, recommendations, and representations I
						provide during the consultation. My participation in the platform does not make{" "}
						{brand.shortName} or Quanby Solutions, Inc. the provider of my legal advice or a
						guarantor of my professional judgment.
					</li>
					<li>
						<span className="font-semibold">Confidentiality and Data Privacy:</span> I shall protect
						the confidentiality of client communications and personal information and comply with
						applicable legal, ethical, and data privacy obligations. I shall use client information
						only for authorized and legitimate purposes.
					</li>
					<li>
						<span className="font-semibold">No Unauthorized Recording or Disclosure:</span> I shall
						not record, capture, reproduce, distribute, or disclose the consultation, including its
						audio, video, screenshots, or related communications, except with the required prior
						consent of the affected participants and where permitted by applicable law and
						professional rules. I shall respect the privacy and confidentiality rights of all
						participants.
					</li>
					<li>
						<span className="font-semibold">Recording and Platform Security:</span> I shall use the
						platform responsibly and shall not circumvent its security features or make unauthorized
						copies of consultation recordings, documents, or other platform materials.
					</li>
					<li>
						<span className="font-semibold">Independent Relationship with the Platform:</span> My
						participation in {brand.shortName} does not, by itself, create an employer-employee,
						partnership, joint venture, or agency relationship between me and {brand.shortName} or
						Quanby Solutions, Inc.
					</li>
					<li>
						<span className="font-semibold">Legal Consequences:</span> I understand that violations
						of applicable laws, professional obligations, confidentiality requirements, or the
						platform’s lawful terms may result in appropriate platform measures and, where
						warranted, civil, administrative, or other legal consequences.
					</li>
				</ul>
				<p>
					By checking this box, I confirm that I have read, understood, and agreed to these terms
					and undertake to observe my professional and legal obligations when conducting
					consultations through {brand.name}.
				</p>
			</div>
			<div className="flex items-start gap-3">
				<Checkbox
					id="lawyer-consultation-disclaimer-accepted"
					className="mt-0.5 border-yellow-600 bg-white focus-visible:border-yellow-600 focus-visible:ring-yellow-600/50 data-checked:border-yellow-700 data-checked:bg-yellow-700 data-checked:text-white dark:bg-white dark:data-checked:border-yellow-700 dark:data-checked:bg-yellow-700 dark:data-checked:text-white"
					checked={accepted}
					disabled={disabled}
					onCheckedChange={onAcceptedChange}
					required
					// The primitive renders a button, which `htmlFor` cannot name — so it carries its
					// own label, worded exactly like the one beside it.
					aria-label="I have read, understood, and agree to the Online Consultation Disclaimer and Professional Acknowledgment."
				/>
				<label
					htmlFor="lawyer-consultation-disclaimer-accepted"
					className="cursor-pointer text-sm leading-5"
				>
					I have read, understood, and agree to the Online Consultation Disclaimer and Professional
					Acknowledgment.
				</label>
			</div>
		</section>
	)
}
