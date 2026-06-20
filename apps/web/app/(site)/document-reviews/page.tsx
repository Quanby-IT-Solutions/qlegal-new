import { redirect } from "next/navigation"

/** Document reviews live under Appointments → Uploads tab. */
export default function DocumentReviewsPage() {
	redirect("/appointments?tab=uploads")
}
