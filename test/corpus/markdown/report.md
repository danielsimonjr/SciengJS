# Report of the pump unit

This report has *one* diagram of **each** block type. See the [results](#results).

## Structure

```dot
digraph unit { rankdir=LR; pump -> valve -> tank; }
```

```mermaid
classDiagram
class Pump
class Valve
Pump --> Valve
```

```sysml
package Unit {
  part def Pump;
  part def Tank;
}
```

## Results

The flow follows this rule:

```math
Q = A \cdot v
```

| Speed | Flow |
|------:|:-----|
| 1 | 2.0 |
| 2 | 4.1 |

```plot
{"data": [{"type": "scatter", "mode": "lines", "x": [1, 2, 3], "y": [2.0, 4.1, 5.9]}], "layout": {"title": {"text": "Flow"}}}
```

> A quote with `code` and a list:

1. first
2. second
   - nested

---

```js
const raw = "<script>alert(1)</script>";
```
