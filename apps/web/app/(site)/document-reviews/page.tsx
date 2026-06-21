import { redirect } from "next/navigation"

/** ENP document reviews live under Appointments → Document reviews tab. */
export default function DocumentReviewsPage() {
	redirect("/appointments?tab=reviews")
}
