import { orbitViewBg } from '@nc/orbit-view'
import type { Dict } from '../en'
import { account } from './account'
import { ai } from './ai'
import { calculators } from './calculators'
import { notes } from './notes'
import { shell } from './shell'
import { study } from './study'

/** The Bulgarian text; every file is typed against its English one, so no key can be missing. */
export const bg: Dict = {
  ...shell,
  ...notes,
  ...study,
  ...calculators,
  ...ai,
  ...account,
  ...orbitViewBg,
}
