import { type OrbitalElements, bodyByKey } from '@nc/orbit'
import type { SubjectPack } from '../pack'

function describeOrbit(attrs: Record<string, unknown>): string {
  const el = attrs.elements as OrbitalElements | undefined
  if (!el) return 'Orbit diagram'
  return `Orbit diagram around ${bodyByKey(attrs.body as string).name}: semi-major axis a = ${el.a} km, eccentricity e = ${el.e}, inclination i = ${el.i}°, right ascension of the ascending node Ω = ${el.raan}°, argument of periapsis ω = ${el.argp}°, true anomaly ν = ${el.nu}°`
}

function describeTransfer(attrs: Record<string, unknown>): string {
  const { r1, r2 } = attrs as { r1?: number; r2?: number }
  if (!r1 || !r2) return 'Hohmann transfer diagram'
  const body = bodyByKey(attrs.body as string)
  return `Hohmann transfer diagram around ${body.name}: from a circular orbit of radius r1 = ${r1} km (altitude ${Math.round(r1 - body.radius)} km) to one of r2 = ${r2} km (altitude ${Math.round(r2 - body.radius)} km), with both burns and the phase angle for meeting a target`
}

/** Astrodynamics: orbits, Hohmann transfers and their diagrams. The first subject pack. */
export const astrodynamics = {
  id: 'astrodynamics',
  constants: [
    {
      key: 'AU',
      name: 'Astronomical unit',
      symbol: 'au',
      value: 149_597_870_700,
      unit: 'm',
      description: 'Exact definition of the astronomical unit.',
      source: 'IAU definition',
    },
  ],
  constantRules: [
    {
      // Gravitational parameters (μ = GM) by key or label.
      key: /^(mu|μ|gm)(_[a-z0-9]+)?$/i,
      label: /gravitational parameter|\bGM\b/i,
      symbol: (key) => (/^mu/i.test(key) ? `μ${key.slice(2)}` : key),
    },
  ],
  widgets: [
    { kind: 'orbit', describe: describeOrbit },
    { kind: 'transfer', describe: describeTransfer },
  ],
  links: [
    { key: 'eyes', title: "NASA's Eyes", url: 'https://science.nasa.gov/eyes/' },
    {
      key: 'copernicus',
      title: 'Copernicus Browser',
      url: 'https://browser.dataspace.copernicus.eu/?zoom=5&lat=50.16282&lng=20.78613&demSource3D=%22MAPZEN%22&cloudCoverage=30&dateMode=SINGLE&panel=layers',
    },
    { key: 'horizons', title: 'JPL Horizons', url: 'https://ssd.jpl.nasa.gov/horizons/' },
    { key: 'celestrak', title: 'CelesTrak', url: 'https://celestrak.org/' },
  ],
  prompts: {
    chat: 'When seeing an orbit would help the user, show it with the show_orbit tool instead of describing it in words alone; for a transfer between two circular orbits (orbit raising, rendezvous phasing, a Hohmann problem), use show_transfer and quote the Δv, transfer time and phase angle it returns.',
    constants: 'the gravitational parameter μ (for example mu = 398600.4418 km^3/s^2 for the Earth)',
    wellKnown: "μ, Earth's radius",
  },
} satisfies SubjectPack
