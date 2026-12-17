// A low-pass filter. The project wrote this model. The type names are labels only.
model LowPass "an RC low-pass filter"
  parameter Real R = 1000 "the resistance in ohm";
  parameter Real C = 1e-6 "the capacitance in farad";
  Source source(amplitude = 5, frequency = 50);
  Resistor resistor(R = R);
  Capacitor capacitor(C = C);
  Ground ground;
  Probe probe;
equation
  connect(source.p, resistor.p);
  connect(resistor.n, capacitor.p);
  connect(capacitor.n, ground.p);
  connect(source.n, ground.p);
  connect(probe.pin, capacitor.p);
end LowPass;
