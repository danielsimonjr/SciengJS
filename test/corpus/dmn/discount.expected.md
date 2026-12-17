# Discount

## Discount rate

Hit policy: COLLECT (SUM)

| # | in: Customer (order.customer.kind) | in: order.total | out: Rate in percent (rate) |
|---|---|---|---|
| 1 | "business" | - | 5 |
| 2 | - | > 1000 | 1 + 1 |
| 3 | not("private") | \[500..1000\] | 1 |

## Requirements

- decision Discount rate requires input data Order (information)
