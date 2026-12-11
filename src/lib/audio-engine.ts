import type { Channel } from "./types"

export type PlayOptions = {
  id: string
  buffer: AudioBuffer
  /** Mixer channel name. Omit to route straight to master (used for previews). */
  channel?: string
  volume: number
  loop: boolean
  blend: boolean
  fade: number
}

const STOP_FADE = 0.04
// How early the next blended loop pass is scheduled. Generous so that
// throttled timers in background tabs don't leave a gap.
const LOOKAHEAD = 1.5

function equalPowerCurve(direction: "in" | "out", steps = 64) {
  const curve = new Float32Array(steps)
  for (let i = 0; i < steps; i++) {
    const x = (i / (steps - 1)) * (Math.PI / 2)
    curve[i] = direction === "in" ? Math.sin(x) : Math.cos(x)
  }
  return curve
}
const FADE_IN = equalPowerCurve("in")
const FADE_OUT = equalPowerCurve("out")

const toGain = (channel: Pick<Channel, "volume" | "muted">) =>
  channel.muted ? 0 : channel.volume / 100

class Voice {
  readonly gain: GainNode
  private sources = new Set<AudioBufferSourceNode>()
  private timer: ReturnType<typeof setTimeout> | null = null
  private stopped = false

  constructor(
    private ctx: AudioContext,
    private opts: PlayOptions,
    destination: AudioNode,
    private onEnd: () => void
  ) {
    this.gain = ctx.createGain()
    this.gain.gain.value = opts.volume / 100
    this.gain.connect(destination)

    const start = ctx.currentTime + 0.01
    const fade = this.fadeLength()

    if (opts.loop && opts.blend && fade > 0) {
      this.scheduleBlended(start, fade)
    } else {
      const src = this.source()
      src.loop = opts.loop
      src.connect(this.gain)
      src.start(start)
    }
  }

  private fadeLength() {
    // A crossfade can't be longer than half the clip.
    return Math.max(0, Math.min(this.opts.fade, this.opts.buffer.duration * 0.45))
  }

  private source() {
    const src = this.ctx.createBufferSource()
    src.buffer = this.opts.buffer
    this.sources.add(src)
    src.onended = () => {
      this.sources.delete(src)
      src.disconnect()
      if (this.sources.size === 0 && (this.stopped || !this.opts.loop)) this.finish()
    }
    return src
  }

  /**
   * Each pass fades in over `fade` seconds at its start and out over `fade`
   * seconds at its end. The next pass starts `fade` seconds before the
   * current one ends, so the two overlap with an equal-power crossfade.
   */
  private scheduleBlended(at: number, fade: number) {
    if (this.stopped) return
    const duration = this.opts.buffer.duration
    const src = this.source()
    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.setValueCurveAtTime(FADE_IN, at, fade)
    env.gain.setValueCurveAtTime(FADE_OUT, at + duration - fade, fade)
    src.connect(env).connect(this.gain)
    src.start(at)
    src.stop(at + duration)

    const next = at + duration - fade
    const delay = Math.max(0, (next - this.ctx.currentTime - LOOKAHEAD) * 1000)
    this.timer = setTimeout(() => this.scheduleBlended(next, fade), delay)
  }

  setVolume(volume: number) {
    this.gain.gain.setTargetAtTime(volume / 100, this.ctx.currentTime, 0.02)
  }

  stop() {
    if (this.stopped) return
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    const now = this.ctx.currentTime
    this.gain.gain.cancelScheduledValues(now)
    this.gain.gain.setValueAtTime(this.gain.gain.value, now)
    this.gain.gain.linearRampToValueAtTime(0, now + STOP_FADE)
    for (const src of this.sources) {
      try {
        src.stop(now + STOP_FADE + 0.01)
      } catch {
        // already stopped
      }
    }
    if (this.sources.size === 0) this.finish()
  }

  private finished = false
  private finish() {
    if (this.finished) return
    this.finished = true
    if (this.timer) clearTimeout(this.timer)
    this.gain.disconnect()
    this.onEnd()
  }
}

type Listener = () => void

export class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private channels = new Map<string, GainNode>()
  private channelLevels = new Map<string, Channel>()
  private masterLevel: Channel = { name: "Master", volume: 100, muted: false }
  private voices = new Map<string, Voice>()
  private listeners = new Set<Listener>()
  private playing: ReadonlySet<string> = new Set()
  private sinkId = ""

  get context() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: "interactive" })
      this.master = this.ctx.createGain()
      this.master.gain.value = toGain(this.masterLevel)
      this.master.connect(this.ctx.destination)
      if (this.sinkId) void this.applySink()
    }
    return this.ctx
  }

  private get masterNode() {
    void this.context
    return this.master!
  }

  async resume() {
    if (this.context.state !== "running") await this.context.resume()
  }

  decode(data: ArrayBuffer) {
    return this.context.decodeAudioData(data)
  }

  private channelNode(name: string) {
    let node = this.channels.get(name)
    if (!node) {
      node = this.context.createGain()
      node.gain.value = toGain(this.channelLevels.get(name) ?? { volume: 100, muted: false })
      node.connect(this.masterNode)
      this.channels.set(name, node)
    }
    return node
  }

  setMaster(level: Channel) {
    this.masterLevel = level
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(toGain(level), this.ctx.currentTime, 0.02)
  }

  setChannel(level: Channel) {
    this.channelLevels.set(level.name, level)
    const node = this.channels.get(level.name)
    if (node && this.ctx) node.gain.setTargetAtTime(toGain(level), this.ctx.currentTime, 0.02)
  }

  play(opts: PlayOptions) {
    void this.resume()
    this.voices.get(opts.id)?.stop()
    const dest = opts.channel ? this.channelNode(opts.channel) : this.masterNode
    const voice: Voice = new Voice(this.context, opts, dest, () => {
      if (this.voices.get(opts.id) === voice) {
        this.voices.delete(opts.id)
        this.emit()
      }
    })
    this.voices.set(opts.id, voice)
    this.emit()
  }

  stop(id: string) {
    const voice = this.voices.get(id)
    if (!voice) return
    this.voices.delete(id)
    voice.stop()
    this.emit()
  }

  stopAll() {
    for (const voice of this.voices.values()) voice.stop()
    this.voices.clear()
    this.emit()
  }

  setVolume(id: string, volume: number) {
    this.voices.get(id)?.setVolume(volume)
  }

  isPlaying(id: string) {
    return this.voices.has(id)
  }

  get canSelectOutput() {
    return typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype
  }

  async setOutput(deviceId: string) {
    this.sinkId = deviceId === "default" ? "" : deviceId
    if (this.ctx) await this.applySink()
  }

  private async applySink() {
    const ctx = this.ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> }
    if (ctx.setSinkId) await ctx.setSinkId(this.sinkId)
  }

  // useSyncExternalStore plumbing
  subscribe = (fn: Listener) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getPlaying = () => this.playing
  private emit() {
    this.playing = new Set(this.voices.keys())
    for (const fn of this.listeners) fn()
  }
}

let engine: AudioEngine | null = null
export function getEngine() {
  engine ??= new AudioEngine()
  return engine
}
