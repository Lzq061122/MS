export function buildGullLeg({module},name,upper,lower) {
  module(upper,name+'LoadFrame','frame');
  module(upper,name+'ThighPlate','armor');
  module(lower,name+'OutputFrame','frame');
  module(lower,name+'KneeAbutment','armor');
  module(lower,name+'KneeDampers','frame');
  module(lower,name+'ShinPlate','armor');
  module(lower,name+'ShinSideGuard','armor');
  module(lower,name+'CalfExchanger','equipment');
}

export function buildGullFoot({module},foot,name) {
  module(foot,name+'End','frame');
  module(foot,name+'Sole','armor');
  module(foot,name+'InstepShell','armor');
  module(foot,name+'HeelShell','armor');
}
