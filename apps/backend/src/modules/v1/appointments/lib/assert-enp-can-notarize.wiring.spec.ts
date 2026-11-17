import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(__dirname, "..", "..")
const appointments = readFileSync(join(root, "appointments", "appointments.service.ts"), "utf8")
const reviews = readFileSync(
	join(root, "document-review-requests", "document-review-requests.service.ts"),
	"utf8"
)

/**
 * The only server-side block T-005 adds: a notarization booking aimed at a lawyer (or any
 * non-ENP) is refused on every path that creates one. Consultation bookings are never gated.
 */
describe("notarization bookings are refused for a non-ENP target (wiring)", () => {
	it("appointments.create gates only the notarization branch", () => {
		const create = appointments.slice(
			appointments.indexOf(
				"async create(ctx: QlegalSessionContext | null, input: CreateAppointment)"
			)
		)
		expect(create).toContain("if (!isConsultation) await assertEnpCanNotarize(input.enpId)")
		// It runs before the slots are checked or anything is written.
		expect(create.indexOf("assertEnpCanNotarize")).toBeLessThan(
			create.indexOf("assertNotarizationSlotsOpen")
		)
	})

	it("document review create (client upload to a chosen ENP) gates notarization only", () => {
		const matches = reviews.match(
			/if \(targetEnpId && appointmentPurpose === "notarization"\) \{\s*await assertEnpCanNotarize\(targetEnpId\)/g
		)
		expect(matches).toHaveLength(1)
	})

	it("document review create on behalf of a firm client gates notarization only", () => {
		expect(reviews).toContain(
			'if (appointmentPurpose === "notarization") await assertEnpCanNotarize(enpId)'
		)
	})

	it("is imported from the shared helper, once per service", () => {
		expect(appointments.match(/import \{ assertEnpCanNotarize \}/g)).toHaveLength(1)
		expect(reviews.match(/import \{ assertEnpCanNotarize \}/g)).toHaveLength(1)
	})
})
