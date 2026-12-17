# Loan approval

## Risk category

Hit policy: UNIQUE

| # | in: Credit score (applicant.score) | out: risk |
|---|---|---|
| 1 | \< 580 | "high" |
| 2 | \[580..720) | "medium" |
| 3 | >= 720 | "low" |

## Requirements

- decision Risk category requires input data Applicant data (information)
- decision Risk category requires business knowledge model Score model (knowledge)
- decision Risk category requires knowledge source Credit policy (authority)
