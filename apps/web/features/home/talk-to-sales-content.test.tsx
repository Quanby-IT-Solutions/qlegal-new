import { describe, expect, it } from "vitest"

import { TalkToSalesContent } from "./talk-to-sales-content"

describe("TalkToSalesContent", () => {
	it("exports the talk-to-sales page content", () => {
		expect(TalkToSalesContent).toBeTypeOf("function")
	})
})
