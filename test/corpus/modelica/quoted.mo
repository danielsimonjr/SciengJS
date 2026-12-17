within ;
// Quoted identifiers, a string with a line end and escapes, and a comment in a clause.
model 'Mixer 2' "a model with \"quoted\" names
on two lines"
  'Tank A' /* the first tank */ 'tank 1';
  'Tank A' 'tank <2>';
  .Lib.'Valve & Pipe' 'valve\'s';
equation
  connect('tank 1'.'out|let', 'valve\'s'.'in{1}');
  connect('tank <2>'.outlet, 'valve\'s'.'in{2}') "the second line";
end 'Mixer 2';
