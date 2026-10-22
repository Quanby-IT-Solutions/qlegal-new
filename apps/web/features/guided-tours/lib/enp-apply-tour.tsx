import type { Tour } from "nextstepjs"

import { brand } from "@/core/brand/brand"
import { ENP_APPLY_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const stepOptions = {
	pointerPadding: 6,
	pointerRadius: 10,
} as const

/** Client → ENP application walkthrough: apply, practice profile, then QLearn certification. */
export const enpApplyTour: Tour = {
	tour: ENP_APPLY_TOUR,
	steps: [
		{
			...stepOptions,
			icon: tourIcon.graduation,
			title: "Apply as ENP",
			content: `Ready to notarize on ${brand.shortName}? Click Apply as ENP to start certification. We'll bootstrap your notary profile and open the setup wizard.`,
			selector: `#${tourAnchors.enpApplyBtn}`,
			side: "bottom",
		},
		{
			...stepOptions,
			icon: tourIcon.idCard,
			title: "Practice profile",
			content:
				"First, add your full name, an optional prefix (e.g. Atty.), and phone number so we can reach you during ENP setup. Save and continue to the course.",
			selector: `#${tourAnchors.enpApplyPracticeProfile}`,
			side: "bottom",
		},
		{
			...stepOptions,
			icon: tourIcon.books,
			title: "Certification on QLearn",
			content: `Next is certification. The ${brand.shortName} Enp Certification course lives on QLearn — finish every module and the Final Quiz, then sync your progress back here.`,
			selector: `#${tourAnchors.enpApplyCourseCard}`,
			side: "top",
		},
		{
			...stepOptions,
			icon: tourIcon.rocket,
			title: "Open course on QLearn",
			content:
				"Click here to open the course in a new tab. Your QLearn account is synced, so you'll be signed in automatically. Complete every module and the Final Quiz.",
			selector: `#${tourAnchors.enpApplyOpenCourseBtn}`,
			side: "bottom",
		},
		{
			...stepOptions,
			icon: tourIcon.verified,
			title: "Sync your progress",
			content: `Finished the course and Final Quiz on QLearn? Press this to sync your progress. Once ${brand.shortName} confirms a passing result, you're certified as an ENP.`,
			selector: `#${tourAnchors.enpApplySyncBtn}`,
			side: "bottom",
		},
	],
}
