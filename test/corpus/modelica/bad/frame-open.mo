model M
  Resistor r[3];
equation
  for i in 1:2 loop
    connect(r[i].n, r[i + 1].p);
end M;
