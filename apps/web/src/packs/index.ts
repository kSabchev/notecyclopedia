import { astrodynamicsWeb } from './astrodynamics'
import type { PackBlock, WebPack } from './pack'

/** The web side of the subject packs in `@nc/shared` (`SUBJECT_PACKS`). */
export const WEB_PACKS: readonly WebPack[] = [astrodynamicsWeb]

export const PACK_BLOCKS: readonly PackBlock[] = WEB_PACKS.flatMap((pack) => pack.blocks)

/** The pack block of a widget kind; undefined for the general ones (calculator, plot). */
export const packBlock = (kind: unknown) => PACK_BLOCKS.find((b) => b.kind === kind)
