# Expenses & Fund Utilization Module (Planned)

Per `AGENTS.md` Section 11, expenses and fund utilization are a planned future module:

- Donation records (`donations`) and receipt records (`receipts`) remain strictly distinct from future `expenses` records.
- Future expense tables will optionally reference `campaigns(id)`, enforce the global `is_deleted` soft-delete policy, and record full audit history (`created_by`, `reviewed_by`, `approved_by`, `audit_logs`).
- Do not compute cash/bank balance by subtracting expense totals from donation totals without an approved accounting model.
- Confirm the expense approval matrix, accounting treatment, and public disclosure policy with the product owner before implementing this module.
