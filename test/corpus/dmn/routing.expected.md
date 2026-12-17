# Routing

## Support queue \<v2>

Hit policy: PRIORITY

| # | in: Topic (ticket.topic) | in: Age in hours ((now() - ticket.created) / duration("PT1H")) | out: Queue (queue) | note: Reason | note |
|---|---|---|---|---|---|
| 1 | "billing", "refund" | > 24 | "finance-urgent" | An old ticket about money goes to the urgent queue of the finance team, because the service agreement gives a reply time of two days for such a ticket and each later reply costs a credit. | 2026 |
| 2 | "billing", "refund" | - | "finance" | first line second line |  |
| 3 | matches(ticket.topic,"^a\_very\_long\_pattern\_with\_no\_space\_in\_it\_at\_all$") | - | "\<script>alert(1)\</script>" |  |  |
