import type { CalculatorSpec } from '@nc/calc'

/**
 * The orbit's derived quantities as an ordinary calculator, so the orbit diagram shows the same formulas
 * readers find in calculators, and they can be saved to the library and exported.
 */
export const ORBIT_CALCULATOR: CalculatorSpec = {
  version: 1,
  name: 'Elliptical orbit',
  description:
    'Two-body orbit quantities around the Earth from the semi-major axis, eccentricity and true anomaly.',
  inputs: [
    { key: 'a', label: 'Semi-major axis', unit: 'km', default: 7000, min: 1 },
    { key: 'ecc', label: 'Eccentricity', default: 0.1, min: 0, max: 0.99, step: 0.01 },
    { key: 'nu', label: 'True anomaly', unit: 'deg', default: 0, min: 0, max: 360 },
    { key: 'inc', label: 'Inclination', unit: 'deg', default: 0, min: 0, max: 180 },
    { key: 'J2', label: 'Oblateness J2', default: 1.08262668e-3 },
    { key: 'Re', label: 'Equatorial radius', unit: 'km', default: 6378.137 },
  ],
  // μ is a physical constant of the central body (the orbit diagram uses its own body's), not an input.
  constants: { mu: 398600.4418 },
  constantMetadata: { mu: { name: 'Gravitational parameter of the Earth', symbol: 'μ', unit: 'km³/s²' } },
  outputs: [
    { key: 'rp', label: 'Periapsis radius', unit: 'km', expr: 'a * (1 - ecc)', precision: 1 },
    { key: 'ra', label: 'Apoapsis radius', unit: 'km', expr: 'a * (1 + ecc)', precision: 1 },
    { key: 'p', label: 'Semi-latus rectum', unit: 'km', expr: 'a * (1 - ecc^2)', precision: 1 },
    { key: 'T', label: 'Period', unit: 's', expr: '2 * pi * sqrt(a^3 / mu)', precision: 0 },
    { key: 'h', label: 'Specific angular momentum', unit: 'km²/s', expr: 'sqrt(mu * p)', precision: 0 },
    { key: 'eps', label: 'Specific orbital energy', unit: 'km²/s²', expr: '-mu / (2 * a)', precision: 3 },
    { key: 'r', label: 'Radius', unit: 'km', expr: 'p / (1 + ecc * cos(nu deg))', precision: 1 },
    { key: 'v', label: 'Speed (vis-viva)', unit: 'km/s', expr: 'sqrt(mu * (2 / r - 1 / a))', precision: 3 },
    {
      key: 'vp',
      label: 'Speed at periapsis',
      unit: 'km/s',
      expr: 'sqrt(mu * (2 / rp - 1 / a))',
      precision: 3,
      explanation: 'Vis-viva at the closest point: the fastest the satellite moves.',
    },
    {
      key: 'va',
      label: 'Speed at apoapsis',
      unit: 'km/s',
      expr: 'sqrt(mu * (2 / ra - 1 / a))',
      precision: 3,
      explanation: 'Vis-viva at the farthest point: the slowest the satellite moves.',
    },
    {
      key: 'vcirc',
      label: 'Circular speed at r',
      unit: 'km/s',
      expr: 'sqrt(mu / r)',
      precision: 3,
      explanation: 'The speed of a circular orbit at the current radius.',
    },
    {
      key: 'vesc',
      label: 'Escape speed at r',
      unit: 'km/s',
      expr: 'sqrt(2 * mu / r)',
      precision: 3,
      explanation: 'The speed needed to leave the body from the current radius (zero orbital energy).',
    },
    {
      key: 'n',
      label: 'Mean motion',
      unit: 'rad/s',
      expr: 'sqrt(mu / a^3)',
      precision: 8,
    },
    {
      key: 'dOmega',
      label: 'Node drift (J2)',
      unit: 'deg/day',
      expr: '-1.5 * n * J2 * (Re / p)^2 * cos(inc deg) * 180 / pi * 86400',
      precision: 4,
      explanation:
        'The equatorial bulge turns the orbit plane about the polar axis: westward for prograde orbits, eastward for retrograde ones.',
    },
    {
      key: 'domega',
      label: 'Periapsis drift (J2)',
      unit: 'deg/day',
      expr: '0.75 * n * J2 * (Re / p)^2 * (5 * cos(inc deg)^2 - 1) * 180 / pi * 86400',
      precision: 4,
      explanation:
        'The bulge also turns the orbit within its plane; it stops at the critical inclination 63.4°.',
    },
    {
      key: 'gamma',
      label: 'Flight-path angle',
      unit: 'deg',
      expr: 'atan2(ecc * sin(nu deg), 1 + ecc * cos(nu deg)) * 180 / pi',
      precision: 2,
    },
  ],
}

/**
 * A Hohmann transfer between two circular orbits around the same body, as an ordinary calculator: the transfer
 * ellipse touches the inner orbit at periapsis and the outer at apoapsis, with one burn at each.
 */
export const HOHMANN_CALCULATOR: CalculatorSpec = {
  version: 1,
  name: 'Hohmann transfer',
  description: 'Two-burn transfer between circular, coplanar orbits.',
  theory:
    'A Hohmann transfer uses half of an ellipse whose periapsis is on one circular orbit and apoapsis on the other. One burn at the start puts the spacecraft on the ellipse; a second burn half an orbit later circularises it. Between circular coplanar orbits it is the two-burn transfer with the least Δv (for radius ratios above about 11.9 a three-burn bi-elliptic transfer can cost less).',
  inputs: [
    { key: 'r1', label: 'Initial orbit radius', unit: 'km', default: 6678, min: 1 },
    { key: 'r2', label: 'Target orbit radius', unit: 'km', default: 42164, min: 1 },
  ],
  // μ is a physical constant of the central body, not a value to change per problem.
  constants: { mu: 398600.4418 },
  constantMetadata: { mu: { name: 'Gravitational parameter of the Earth', symbol: 'μ', unit: 'km³/s²' } },
  outputs: [
    { key: 'at', label: 'Transfer semi-major axis', unit: 'km', expr: '(r1 + r2) / 2', precision: 1 },
    { key: 'v1', label: 'Initial circular speed', unit: 'km/s', expr: 'sqrt(mu / r1)', precision: 3 },
    {
      key: 'vt1',
      label: 'Transfer speed at r1',
      unit: 'km/s',
      expr: 'sqrt(mu * (2 / r1 - 1 / at))',
      precision: 3,
    },
    { key: 'v2', label: 'Target circular speed', unit: 'km/s', expr: 'sqrt(mu / r2)', precision: 3 },
    {
      key: 'vt2',
      label: 'Transfer speed at r2',
      unit: 'km/s',
      expr: 'sqrt(mu * (2 / r2 - 1 / at))',
      precision: 3,
    },
    {
      key: 'dv1',
      label: 'First burn Δv',
      unit: 'km/s',
      expr: 'abs(vt1 - v1)',
      precision: 3,
      explanation: 'From the initial circular orbit onto the transfer ellipse.',
    },
    {
      key: 'dv2',
      label: 'Second burn Δv',
      unit: 'km/s',
      expr: 'abs(v2 - vt2)',
      precision: 3,
      explanation: 'From the transfer ellipse onto the target circular orbit, half an orbit later.',
    },
    { key: 'dv', label: 'Total Δv', unit: 'km/s', expr: 'dv1 + dv2', precision: 3 },
    {
      key: 'tt',
      label: 'Transfer time',
      unit: 's',
      expr: 'pi * sqrt(at^3 / mu)',
      precision: 0,
      explanation: 'Half the period of the transfer ellipse.',
    },
  ],
}
