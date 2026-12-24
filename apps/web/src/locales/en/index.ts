import { orbitViewEn } from '@nc/orbit-view'
import { account } from './account'
import { ai } from './ai'
import { calculators } from './calculators'
import { notes } from './notes'
import { shell } from './shell'
import { study } from './study'

/** The app's English text, one file per area; `t('area.key')` names stay the same whatever file they are in. */
export const en = {
  ...shell,
  ...notes,
  ...study,
  ...calculators,
  ...ai,
  ...account,
  ...orbitViewEn,
}

export type Dict = typeof en
