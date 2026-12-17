within Demo;
/* Each class kind of the subset, with classes in classes
   and with short classes. */
package Kinds "one class of each kind"
  type Voltage = Real(unit = "V", min = 0) "a voltage";
  type Mode = enumeration(off "stopped", on "running");
  connector Pin "an electrical pin"
    Voltage v;
    flow Real i;
  end Pin;
  expandable connector Bus
  end Bus;
  connector RealInput = input Real;
  record Data
    parameter Real gain = 1;
    String name = "none";
  end Data;
  partial block Controller
    RealInput u;
    output Real y;
  end Controller;
  pure function square
    input Real x;
    output Real y;
  algorithm
    y := x * x;
  end square;
  package Units
    type Length = Real(unit = "m");
    class Empty
    end Empty;
    encapsulated package Deep
      model Leaf
        Pin p;
      end Leaf;
    end Deep;
  end Units;
  model Plant
    replaceable model Part = Units.Deep.Leaf constrainedby Units.Deep.Leaf;
    inner Data data(gain = 2);
  protected
    final Controller controller;
  end Plant;
end Kinds;
