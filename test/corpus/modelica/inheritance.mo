// The extends relations of a small library. One base is not in this file.
package Library
  partial model OnePort "a component with two pins"
    extends Icons.Component;
    Pin p;
    Pin n;
  end OnePort;
  model Resistor
    extends OnePort;
    parameter Real R = 1;
  end Resistor;
  model Capacitor
    extends OnePort;
    parameter Real C = 1;
  end Capacitor;
  model HeatedResistor
    extends Resistor(R = 10);
    extends Thermal.HeatPort;
  end HeatedResistor;
  package Thermal
    partial model HeatPort
      Real T;
    end HeatPort;
    model Sink
      extends HeatPort;
      extends .Library.Icons.Component;
    end Sink;
  end Thermal;
  package Icons
    partial class Component
      extends Modelica.Icons.Package;
    end Component;
  end Icons;
  connector Pin
    Real v;
    flow Real i;
  end Pin;
end Library;
