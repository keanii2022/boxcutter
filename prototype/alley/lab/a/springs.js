// Springs described by response (seconds per oscillation) and damping ratio, as in
// Apple's fluid-interface model: easier to tune by feel than raw stiffness/damping.
export function createSpring(response, dampingRatio) {
  const spring = { x: 0, v: 0, stiffness: 0, damping: 0 };
  tuneSpring(spring, response, dampingRatio);
  return spring;
}

export function tuneSpring(spring, response, dampingRatio) {
  const angular = (2 * Math.PI) / response;
  spring.stiffness = angular * angular;
  spring.damping = 2 * dampingRatio * angular;
}

export function stepSpring(spring, target, dt) {
  spring.v += ((target - spring.x) * spring.stiffness - spring.v * spring.damping) * dt;
  spring.x += spring.v * dt;
}
