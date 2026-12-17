// Arrays of components, a connect in a for equation and in an if equation, and a base outside the file.
model Ladder
  extends Interfaces.TwoPort;
  parameter Integer n = 4;
  parameter Boolean grounded = true;
  Resistor[n] r(each R = 100);
  Capacitor c[n](C = {1, 2, 3, 4} * 1e-6);
  Ground ground if grounded "an optional ground";
equation
  connect(p1, r[1].p);
  for i in 1:n - 1 loop
    connect(r[i].n, r[i + 1].p);
    connect(r[i].n, c[i].p);
  end for;
  connect(r[n].n, p2);
  if grounded then
    connect(c[1].n, ground.p);
  else
    connect(c[1].n, n1);
  end if;
end Ladder;
