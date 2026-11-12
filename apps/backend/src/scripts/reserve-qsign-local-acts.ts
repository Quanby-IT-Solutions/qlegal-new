/**
 * Reserve ENB drafts for the local qsign demo appointments.
 *
 * This is the same function a paid quote uses. The seed script calls it after
 * the appointment documents exist. It does not print keys or passphrases.
 */
import { reserveEnbEntriesForPaidQuote } from "../modules/v1/registry/lib/reserve-enb-on-quote-paid"

const APPOINTMENTS = [
	"a1111111-1111-4111-8111-111111111111",
	"a2222222-2222-4222-8222-222222222222",
]

async function main(): Promise<void> {
	for (const appointmentId of APPOINTMENTS) {
		const reserved = await reserveEnbEntriesForPaidQuote(appointmentId)
		console.log(`Reserved ${reserved} registry act slot(s) for appointment ${appointmentId}`)
	}
}

main().catch(error => {
	console.error(error instanceof Error ? error.message : "registry act reservation failed")
	process.exit(1)
})
