import type { CalculatorSpec } from './calculator'

/** A calculator with several steps, for tests (the same as the astrodynamics pack's). */
export const HOHMANN: CalculatorSpec = {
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
