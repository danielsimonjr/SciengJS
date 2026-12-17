# Loan approval

## Risk category

Hit policy: UNIQUE

| # | in: Credit score (applicant.score) | out: risk |
|---|---|---|
| 1 | \< 580 | "high" |
| 2 | \[580..720) | "medium" |
| 3 | >= 720 | "low" |

## Approval

Hit policy: FIRST

| # | in: Risk (Risk category) | in: Amount (Requested amount) | out: Result (approval) |
|---|---|---|---|
| 1 | "high" | - | "refuse" |
| 2 | "low" | \<= 50000 | "approve" |
| 3 | - | - | "review" |

## Requirements

- knowledge source Risk officer requires input data Applicant data (authority)
- knowledge source Risk officer requires decision Risk category (authority)
- business knowledge model Score model requires knowledge source Credit policy (authority)
- business knowledge model Limit table requires business knowledge model Score model (knowledge)
- decision Risk category requires input data Applicant data (information)
- decision Risk category requires business knowledge model Score model (knowledge)
- decision Risk category requires knowledge source Credit policy (authority)
- decision Approval requires decision Risk category (information)
- decision Approval requires input data Requested amount (information)
