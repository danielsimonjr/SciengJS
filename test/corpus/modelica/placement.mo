// A tank loop with the positions of a diagram. The engine reads the Placement of each component.
model TankLoop
  Tank tank annotation(Placement(transformation(extent = {{-20, 40}, {20, 80}})));
  Pump pump annotation(Placement(transformation(extent = {{-80, -10}, {-60, 10}}, rotation = 90)));
  Valve valve annotation(Placement(transformation(origin = {70, 0}, extent = {{-10, -10}, {10, 10}})));
  Sensor level annotation(Placement(visible = true, transformation(extent = {{60, 50}, {80, 70}})));
  Controller pid(k = 2.5, Ti = 10) annotation(Placement(transformation(extent = {{-10, -70}, {10, -50}})), Dialog(group = "Control"));
  parameter Real setPoint = 1.5 "the level in m";
equation
  connect(pump.outlet, tank.inlet) annotation(Line(points = {{-70, 10}, {-70, 60}, {-20, 60}}));
  connect(tank.outlet, valve.inlet);
  connect(valve.outlet, pump.inlet);
  connect(level.port, tank.top);
  connect(level.y, pid.u);
  connect(pid.y, pump.speed);
  annotation(Diagram(coordinateSystem(extent = {{-100, -100}, {100, 100}})));
end TankLoop;
