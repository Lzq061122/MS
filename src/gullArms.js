// Service groups are also the rigid parents of the Blender armour and bearings.
export function buildGullArm({module}, name, upper, lower) {
  module(upper,name+'LoadFrame','frame');
  module(upper,name+'ShoulderGuard','armor');
  module(upper,name+'UpperGuard','armor');
  module(lower,name+'OutputFrame','frame');
  module(lower,name+'ForearmShield','armor');
}
