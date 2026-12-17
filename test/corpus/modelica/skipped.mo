// Each construct of the skip list. The engine reads the structure and runs nothing.
package Skipped
  import Modelica.Units.SI;
  import Modelica.Math.{sin, cos};
  function table "an external function that the engine never calls"
    input Real u;
    output Real y;
    external "C" y = lookup(u) annotation(Library = "lookup", Include = "#include \"lookup.h\"");
  end table;
  function clamp
    input Real u;
    output Real y;
  algorithm
    y := u;
    if u > 1 then
      y := 1;
    elseif u < 0 then
      y := 0;
    end if;
    while y > 2 loop
      y := y / 2;
    end while;
  end clamp;
  model Plant
    parameter String file = Modelica.Utilities.Files.loadResource("modelica://Skipped/data.txt");
    Real x(start = 1, fixed = true);
    Real v;
    Tank tank;
    Valve valve;
  initial equation
    v = 0;
  equation
    der(x) = v;
    der(v) = -x + (if x > 0 then table(x) else clamp(x));
    when x < 0 then
      reinit(v, -v);
    end when;
    connect(tank.outlet, valve.inlet);
    annotation(
      Documentation(info = "<html><script>alert(1)</script><img src=\"modelica://Skipped/evil.png\"></html>"),
      Icon(graphics = {Bitmap(extent = {{-100, -100}, {100, 100}}, fileName = "modelica://Skipped/icon.png")}));
  end Plant;
end Skipped;
