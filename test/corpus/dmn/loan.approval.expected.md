# Loan approval

## Approval

Hit policy: FIRST

| # | in: Risk (Risk category) | in: Amount (Requested amount) | out: Result (approval) |
|---|---|---|---|
| 1 | "high" | - | "refuse" |
| 2 | "low" | \<= 50000 | "approve" |
| 3 | - | - | "review" |

## Requirements

- decision Approval requires decision Risk category (information)
- decision Approval requires input data Requested amount (information)
