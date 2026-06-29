# Contract Copilot — Feature Overview

**What it is:** An AI-powered assistant inside QLegal that helps users draft, improve, and review contracts — without needing a lawyer for every step.

> All outputs carry a disclaimer: *"AI assist only, not legal advice."*

---

## Feature 1: Create a Contract Draft

**What it does:**
User fills in basic details and the AI generates a complete contract draft.

**What the user provides:**
- Type of contract (e.g. Service Agreement, NDA)
- Jurisdiction (e.g. Philippines)
- Names of the parties involved (at least 2)
- Key terms: payment terms, contract duration, termination notice period, liability cap
- Tone preference: **Strict**, **Balanced**, or **Friendly**

**What the user gets back:**
- A full contract draft
- A list of clauses included
- A list of missing information the AI flagged

---

## Feature 2: Suggest Clause Rewrites

**What it does:**
User highlights a clause they want to improve. AI gives 3 rewrite options based on their goal.

**What the user provides:**
- The clause they want rewritten
- Their intent:
  - **Safer** — adds more protection
  - **Mutual** — balances it for both sides
  - **Shorter** — trims it down
  - **Stronger** — makes it more enforceable
  - **Negotiation-Friendly** — leaves room to negotiate

**What the user gets back:**
- 3 alternative rewrites
- An explanation for each option
- 1 option marked as recommended

---

## Feature 3: Review a Contract for Risks

**What it does:**
User pastes or uploads a contract. AI scans it and flags risky clauses.

**What the user provides:**
- The full contract text

**What the user gets back:**
- Overall risk level: **High**, **Medium**, or **Low**
- Top 3 priority fixes
- A list of specific findings, each with:
  - Severity level
  - The problematic clause
  - A suggested rewrite

---

## Tone Options

| Option | Feel |
|---|---|
| Strict | Formal and protective |
| Balanced | Fair to both sides |
| Friendly | Collaborative and approachable |

## Risk Levels

| Level | Meaning |
|---|---|
| High | Needs immediate attention |
| Medium | Should be fixed before signing |
| Low | Minor, low urgency |
