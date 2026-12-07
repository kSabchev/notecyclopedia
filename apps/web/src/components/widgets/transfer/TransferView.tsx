import {
  CENTRAL_BODIES,
  type HohmannTransfer,
  bodyByKey,
  formatValue,
  hohmannTransfer,
  spacecraftAt,
  targetAt,
  transferArc,
} from '@nc/shared'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, inputCls } from '../../ui'
import { MAX_FRAME, type Pt, TIME_WARPS, arc, formatDuration, pathOf } from '../orbit/geometry'

const SIZE = 400
const MARGIN = 46
/** The animation plays the whole manoeuvre in about this many real seconds at the warp chosen for it. */
const PLAY_SECONDS = 12

/**
 * The mission's time span: a quarter of the first orbit before the first burn, to a quarter of the second after. The
 * slider moves in about 600 steps of whole seconds, and both ends fall on a step.
 */
const spanOf = (tr: HohmannTransfer) => {
  const step = Math.max(1, Math.round((tr.tt + (tr.T1 + tr.T2) / 4) / 600))
  return {
    from: Math.floor(-tr.T1 / 4 / step) * step,
    to: Math.ceil((tr.tt + tr.T2 / 4) / step) * step,
    step,
  }
}
/** The smallest time warp that plays the whole mission in about PLAY_SECONDS. */
const warpFor = (seconds: number) =>
  TIME_WARPS.find((w) => seconds / w <= PLAY_SECONDS) ?? Math.max(...TIME_WARPS)

const kms = (v: number) => `${formatValue(v, 3)} km/s`
const deg = (rad: number) => `${formatValue((rad * 180) / Math.PI, 1)}°`

/**
 * A Hohmann transfer between two circular orbits, flown: the spacecraft coasts on the first orbit, burns onto the
 * transfer ellipse, burns again half an orbit later, and arrives on the second orbit together with a target that
 * started the phase angle ahead. Numbers come from `hohmannTransfer`, the Hohmann calculator in plain code.
 */
export function TransferView({
  body: initialBody,
  r1: initialR1,
  r2: initialR2,
  onSave,
}: {
  body: string
  r1: number
  r2: number
  onSave?: (attrs: { body: string; r1: number; r2: number }) => void
}) {
  const { t } = useTranslation()
  const ids = useId()
  const [bodyKey, setBodyKey] = useState(initialBody)
  const [r1, setR1] = useState(initialR1)
  const [r2, setR2] = useState(initialR2)
  // What is typed, kept apart so a half-typed number does not redraw the diagram.
  const [typed, setTyped] = useState({ r1: String(initialR1), r2: String(initialR2) })
  const body = bodyByKey(bodyKey)
  const valid = r1 > body.radius && r2 > body.radius && Math.abs(r1 - r2) >= 1
  const tr = useMemo(() => (valid ? hohmannTransfer(r1, r2, body.mu) : null), [valid, r1, r2, body.mu])
  const span = tr ? spanOf(tr) : { from: 0, to: 1, step: 1 }
  const [time, setTime] = useState(span.from)
  const [playing, setPlaying] = useState(false)
  const [warp, setWarp] = useState<number>(warpFor(span.to - span.from))
  const warpRef = useRef(warp)
  warpRef.current = warp
  const spanRef = useRef(span)
  spanRef.current = span

  useEffect(() => {
    setBodyKey(initialBody)
    setR1(initialR1)
    setR2(initialR2)
    setTyped({ r1: String(initialR1), r2: String(initialR2) })
  }, [initialBody, initialR1, initialR2])

  // A new transfer starts again from before the first burn, with a warp that suits its length.
  useEffect(() => {
    if (!tr) return
    const s = spanOf(tr)
    setTime(s.from)
    setWarp(warpFor(s.to - s.from))
  }, [tr])

  // Play on a simulated clock (real time × warp), stopping at the end of the mission.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, MAX_FRAME) * warpRef.current
      last = now
      let ended = false
      setTime((s) => {
        const next = s + dt
        if (next < spanRef.current.to) return next
        ended = true
        return spanRef.current.to
      })
      if (ended) setPlaying(false)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const setRadius = (key: 'r1' | 'r2', text: string) => {
    setTyped((v) => ({ ...v, [key]: text }))
    const n = Number(text)
    if (text.trim() && Number.isFinite(n) && n > 0) (key === 'r1' ? setR1 : setR2)(n)
    setPlaying(false)
  }
  const dirty = bodyKey !== initialBody || r1 !== initialR1 || r2 !== initialR2

  const field = (key: 'r1' | 'r2', label: string) => {
    const r = key === 'r1' ? r1 : r2
    return (
      <label className="flex min-w-0 flex-col gap-1 text-[13px] font-semibold text-muted">
        {label}
        <input
          type="number"
          inputMode="decimal"
          min={1}
          className={`${inputCls} w-36`}
          value={typed[key]}
          aria-invalid={r <= body.radius}
          aria-describedby={`${ids}-${key}`}
          onChange={(e) => setRadius(key, e.target.value)}
        />
        <span id={`${ids}-${key}`} className="font-normal">
          {r > body.radius
            ? t('transfer.altitude', { h: formatValue(r - body.radius, 0) })
            : t('transfer.belowSurface', { body: body.name })}
        </span>
      </label>
    )
  }

  return (
    <div className="@container flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-start gap-3">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted">
          {t('orbit.body')}
          <select
            className={`${inputCls} min-w-36`}
            value={bodyKey}
            onChange={(e) => setBodyKey(e.target.value)}
          >
            {CENTRAL_BODIES.map((b) => (
              <option key={b.key} value={b.key}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        {field('r1', t('transfer.r1'))}
        {field('r2', t('transfer.r2'))}
        <Button
          size="sm"
          className="mt-6"
          onClick={() => {
            setR1(r2)
            setR2(r1)
            setTyped({ r1: typed.r2, r2: typed.r1 })
          }}
        >
          {t('transfer.swap')}
        </Button>
      </div>

      {!tr ? (
        <p role="alert" className="m-0 rounded-[10px] bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {Math.abs(r1 - r2) < 1 ? t('transfer.same') : t('transfer.belowSurface', { body: body.name })}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Button
              size="sm"
              variant={playing ? 'primary' : 'secondary'}
              aria-pressed={playing}
              onClick={() => {
                if (!playing && time >= span.to) setTime(span.from)
                setPlaying((p) => !p)
              }}
            >
              {playing ? t('orbit.pause') : t('orbit.play')}
            </Button>
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted">
              {t('orbit.timeWarp')}
              <select className={inputCls} value={warp} onChange={(e) => setWarp(Number(e.target.value))}>
                {TIME_WARPS.map((w) => (
                  <option key={w} value={w}>
                    {w === 1 ? t('orbit.realTime') : `×${w.toLocaleString()}`}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-[13px] font-semibold text-muted">
              {t('transfer.missionTime')}
              <input
                type="range"
                min={span.from}
                max={span.to}
                step={span.step}
                value={Math.round(time)}
                onChange={(e) => {
                  setPlaying(false)
                  setTime(Number(e.target.value))
                }}
                className="h-10 accent-accent"
              />
            </label>
          </div>
          <Readout tr={tr} time={time} />
          <figure className="m-0 flex w-full max-w-[560px] flex-col gap-1.5 self-center rounded-[10px] border border-line-soft bg-surface p-2">
            <Diagram tr={tr} radius={body.radius} time={time} />
            <figcaption className="px-2 pb-1 text-[13px] text-muted">{t('transfer.caption')}</figcaption>
          </figure>
          <Values tr={tr} />
        </>
      )}

      {onSave && dirty && tr && (
        <div className="flex flex-wrap items-center gap-3 rounded-[10px] bg-accent-soft px-4 py-3">
          <span className="flex-1 text-sm">{t('transfer.unsaved')}</span>
          <Button
            size="sm"
            onClick={() => {
              setBodyKey(initialBody)
              setR1(initialR1)
              setR2(initialR2)
              setTyped({ r1: String(initialR1), r2: String(initialR2) })
            }}
          >
            {t('orbit.reset')}
          </Button>
          <Button size="sm" variant="primary" onClick={() => onSave({ body: bodyKey, r1, r2 })}>
            {t('transfer.save')}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Where the mission is now: its clock, the leg being flown and the speed. */
function Readout({ tr, time }: { tr: HohmannTransfer; time: number }) {
  const { t } = useTranslation()
  const now = spacecraftAt(tr, time)
  const speed =
    now.leg === 'before' ? tr.v1 : now.leg === 'after' ? tr.v2 : Math.sqrt(tr.mu * (2 / now.r - 1 / tr.at))
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-[10px] bg-surface-2 px-4 py-2 font-mono text-[14px]">
      <span>
        <span className="font-sans text-[13px] text-muted">{t('transfer.clock')} </span>
        <span data-testid="transfer-clock">
          {time < 0 ? `T−${formatDuration(-time)}` : `T+${formatDuration(time)}`}
        </span>
      </span>
      <span data-testid="transfer-leg" className="font-sans text-[14px]">
        {t(`transfer.leg.${now.leg}`)}
      </span>
      <span>
        <span className="font-sans text-[13px] text-muted">{t('orbit.speedNow')} </span>
        <span data-testid="transfer-speed">{kms(speed)}</span>
      </span>
    </div>
  )
}

/** The burns, the transfer and the phase angle, with what each one costs. */
function Values({ tr }: { tr: HohmannTransfer }) {
  const { t } = useTranslation()
  const rows: [string, string][] = [
    [t('transfer.dv1'), kms(tr.dv1)],
    [t('transfer.dv2'), kms(tr.dv2)],
    [t('transfer.dv'), kms(tr.dv)],
    [t('transfer.time'), formatDuration(tr.tt)],
    [t('transfer.phase'), deg(tr.phase)],
    [t('transfer.synodic'), formatDuration(tr.synodic)],
    [t('transfer.ellipse'), `a ${formatValue(tr.at, 1)} km · e ${formatValue(tr.et, 4)}`],
    [t('transfer.speeds'), `${kms(tr.v1)} → ${kms(tr.vt1)} … ${kms(tr.vt2)} → ${kms(tr.v2)}`],
  ]
  return (
    <dl className="m-0 grid gap-x-6 gap-y-2 @lg:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-col">
          <dt className="text-[13px] text-muted">{label}</dt>
          <dd className="m-0 font-mono text-[15px]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Pixels per kilometre, so the larger orbit fills the diagram. */
const scaleOf = (tr: HohmannTransfer) => (SIZE / 2 - MARGIN) / Math.max(tr.r1, tr.r2)
/** Counterclockwise on screen: y points up in the orbit plane, down on screen. */
const screenPoint = (tr: HohmannTransfer, x: number, y: number): Pt => [
  SIZE / 2 + x * scaleOf(tr),
  SIZE / 2 - y * scaleOf(tr),
]

/** The two orbits to scale around the body, the flown half of the transfer ellipse, both burns and the phase angle. */
function Diagram({ tr, radius, time }: { tr: HohmannTransfer; radius: number; time: number }) {
  const { t } = useTranslation()
  const scale = scaleOf(tr)
  const c = SIZE / 2
  const toScreen = (x: number, y: number): Pt => screenPoint(tr, x, y)
  const path = useMemo(() => pathOf(transferArc(tr).map((p) => screenPoint(tr, p.x, p.y))), [tr])
  const craft = spacecraftAt(tr, time)
  const target = targetAt(tr, time)
  const targetAtBurn = targetAt(tr, 0)
  const bodyPx = Math.max(radius * scale, 3)
  const inner = Math.min(tr.r1, tr.r2) * scale
  // The phase angle is drawn at the centre, inside the inner orbit when there is room.
  const phaseR = Math.max(bodyPx + 14, Math.min(inner * 0.6, 60))
  const burn1 = toScreen(tr.r1, 0)
  const burn2 = toScreen(-tr.r2, 0)
  /** A label beside a point, kept inside the drawing. */
  const label = (x: number) =>
    x > SIZE - 110
      ? ({ x: SIZE - 4, textAnchor: 'end' } as const)
      : x < 110
        ? ({ x: 4, textAnchor: 'start' } as const)
        : ({ x, textAnchor: 'middle' } as const)

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="block h-auto w-full"
      role="img"
      aria-label={t('transfer.diagramLabel', {
        dv1: kms(tr.dv1),
        dv2: kms(tr.dv2),
        time: formatDuration(tr.tt),
        phase: deg(tr.phase),
      })}
    >
      <line
        x1={c}
        y1={c}
        x2={c + Math.max(tr.r1, tr.r2) * scale}
        y2={c}
        stroke="var(--color-line-strong)"
        strokeDasharray="4 4"
      />
      <circle cx={c} cy={c} r={tr.r1 * scale} fill="none" stroke="var(--color-ink-2)" strokeWidth={1.5} />
      <circle
        cx={c}
        cy={c}
        r={tr.r2 * scale}
        fill="none"
        stroke="var(--color-ok)"
        strokeWidth={1.5}
        data-orbit="target"
      />
      <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth={2.5} strokeDasharray="7 4" />
      <circle cx={c} cy={c} r={bodyPx} fill="var(--color-line-strong)" />

      {/* The phase angle: where the target must be when the first burn starts. */}
      <line
        x1={c}
        y1={c}
        x2={toScreen(targetAtBurn.x, targetAtBurn.y)[0]}
        y2={toScreen(targetAtBurn.x, targetAtBurn.y)[1]}
        stroke="var(--color-ok)"
        strokeDasharray="3 3"
        strokeOpacity={0.7}
      />
      <circle
        cx={toScreen(targetAtBurn.x, targetAtBurn.y)[0]}
        cy={toScreen(targetAtBurn.x, targetAtBurn.y)[1]}
        r={5}
        fill="var(--color-surface)"
        stroke="var(--color-ok)"
        strokeWidth={1.5}
      />
      {Math.abs(tr.phase) > 0.02 && (
        <>
          <path d={pathOf(arc([c, c], phaseR, 0, -tr.phase))} fill="none" stroke="var(--color-ink-2)" />
          <text
            x={c + (phaseR + 14) * Math.cos(-tr.phase / 2)}
            y={c + (phaseR + 14) * Math.sin(-tr.phase / 2)}
            dy="0.32em"
            textAnchor="middle"
            className="fill-ink font-serif text-[14px] italic"
          >
            φ
          </text>
        </>
      )}

      {/* The burns, with their Δv. */}
      {(
        [
          [burn1, 'transfer-burn-1', '1', tr.dv1, 18],
          [burn2, 'transfer-burn-2', '2', tr.dv2, -12],
        ] as const
      ).map(([[x, y], id, n, dv, dy]) => (
        <g key={id} data-testid={id}>
          <circle
            cx={x}
            cy={y}
            r={6}
            fill="var(--color-accent)"
            stroke="var(--color-surface)"
            strokeWidth={2}
          />
          {/* A halo in the surface colour keeps the label readable where it crosses an orbit or the body. */}
          <text
            {...label(x)}
            y={y + dy}
            className="fill-ink text-[13px]"
            stroke="var(--color-surface)"
            strokeWidth={4}
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            Δv
            <tspan dy="3" fontSize="8">
              {n}
            </tspan>
            <tspan dy="-3"> {kms(dv)}</tspan>
          </text>
        </g>
      ))}

      <circle
        data-testid="transfer-target"
        cx={toScreen(target.x, target.y)[0]}
        cy={toScreen(target.x, target.y)[1]}
        r={6}
        fill="var(--color-ok)"
        stroke="var(--color-surface)"
        strokeWidth={2}
      />
      <circle
        data-testid="transfer-craft"
        data-leg={craft.leg}
        cx={toScreen(craft.x, craft.y)[0]}
        cy={toScreen(craft.x, craft.y)[1]}
        r={6}
        fill="var(--color-ai)"
        stroke="var(--color-surface)"
        strokeWidth={2}
      />
    </svg>
  )
}
