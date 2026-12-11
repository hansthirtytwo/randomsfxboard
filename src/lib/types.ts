export type Sound = {
  id: string
  name: string
  category: string
  /** 0–100 */
  volume: number
  loop: boolean
  /** Crossfade the end of the loop into its start. */
  blend: boolean
  /** Crossfade length in seconds, used when `blend` is on. */
  fade: number
  /** KeyboardEvent.code, e.g. "KeyA". */
  key: string | null
  createdAt: number
}

export type StoredSound = Sound & { blob: Blob }

export type Channel = {
  name: string
  /** 0–100 */
  volume: number
  muted: boolean
}

export type Settings = {
  master: Channel
  channels: Channel[]
  outputDeviceId: string
}
