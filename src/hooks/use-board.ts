"use client"

import * as React from "react"
import { getEngine } from "@/lib/audio-engine"
import { db } from "@/lib/db"
import type { Channel, Settings, Sound } from "@/lib/types"

const SETTINGS_KEY = "sfx-board:settings"

const DEFAULT_SETTINGS: Settings = {
  master: { name: "Master", volume: 80, muted: false },
  channels: [
    { name: "SFX", volume: 100, muted: false },
    { name: "Background", volume: 70, muted: false },
  ],
  outputDeviceId: "default",
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    // ignore corrupt settings
  }
  return DEFAULT_SETTINGS
}

export function useBoard() {
  const engine = getEngine()
  const [sounds, setSounds] = React.useState<Sound[]>([])
  const [settings, setSettings] = React.useState<Settings>(loadSettings)
  const [ready, setReady] = React.useState(false)
  const buffers = React.useRef(new Map<string, AudioBuffer>())

  const playing = React.useSyncExternalStore(
    engine.subscribe,
    engine.getPlaying,
    engine.getPlaying
  )

  // Load everything once.
  React.useEffect(() => {
    let cancelled = false
    const s = settings
    engine.setMaster(s.master)
    s.channels.forEach((c) => engine.setChannel(c))
    void engine.setOutput(s.outputDeviceId).catch(() => {})

    db.all()
      .then(async (stored) => {
        stored.sort((a, b) => a.createdAt - b.createdAt)
        await Promise.all(
          stored.map(async ({ blob, ...sound }) => {
            try {
              buffers.current.set(sound.id, await engine.decode(await blob.arrayBuffer()))
            } catch {
              // undecodable file: keep the entry so it can be removed
            }
          })
        )
        if (!cancelled) {
          setSounds(stored.map(({ blob, ...sound }) => (void blob, sound)))
          setReady(true)
        }
      })
      .catch(() => setReady(true))
    return () => {
      cancelled = true
    }
    // Runs once: later settings changes go through the setters below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine])

  // Persist settings.
  React.useEffect(() => {
    if (ready) localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  }, [settings, ready])

  const trigger = React.useCallback(
    (sound: Sound) => {
      const buffer = buffers.current.get(sound.id)
      if (!buffer) return
      if (sound.loop && engine.isPlaying(sound.id)) {
        engine.stop(sound.id)
        return
      }
      engine.play({ ...sound, buffer, channel: sound.category })
    },
    [engine]
  )

  const ensureChannel = React.useCallback(
    (name: string) => {
      setSettings((s) => {
        if (s.channels.some((c) => c.name === name)) return s
        const channel = { name, volume: 100, muted: false }
        engine.setChannel(channel)
        return { ...s, channels: [...s.channels, channel] }
      })
    },
    [engine]
  )

  const soundsRef = React.useRef(sounds)
  React.useEffect(() => {
    soundsRef.current = sounds
  }, [sounds])

  const saveSound = React.useCallback(
    async (sound: Sound, blob: Blob | null, buffer: AudioBuffer | null) => {
      ensureChannel(sound.category)
      const list = soundsRef.current
      const previous = list.find((s) => s.id === sound.id)

      if (blob && buffer) {
        buffers.current.set(sound.id, buffer)
        await db.put({ ...sound, blob })
      } else {
        await saveMeta(sound)
      }

      // A key can only trigger one sound: unbind it from any other.
      const displaced = sound.key
        ? list.filter((s) => s.id !== sound.id && s.key === sound.key)
        : []
      await Promise.all(displaced.map((s) => saveMeta({ ...s, key: null })))

      const next = list.map((s) =>
        s.id === sound.id ? sound : displaced.includes(s) ? { ...s, key: null } : s
      )
      soundsRef.current = previous ? next : [...next, sound]
      setSounds(soundsRef.current)

      // Settings that shape playback changed: stop the old voice.
      if (previous && engine.isPlaying(sound.id)) {
        const shapeChanged =
          previous.category !== sound.category ||
          previous.loop !== sound.loop ||
          previous.blend !== sound.blend ||
          previous.fade !== sound.fade ||
          !!blob
        if (shapeChanged) engine.stop(sound.id)
        else engine.setVolume(sound.id, sound.volume)
      }
    },
    [engine, ensureChannel]
  )

  const removeSound = React.useCallback(
    async (id: string) => {
      engine.stop(id)
      buffers.current.delete(id)
      await db.remove(id)
      setSounds((list) => list.filter((s) => s.id !== id))
    },
    [engine]
  )

  const setMaster = React.useCallback(
    (master: Channel) => {
      engine.setMaster(master)
      setSettings((s) => ({ ...s, master }))
    },
    [engine]
  )

  const setChannel = React.useCallback(
    (channel: Channel) => {
      engine.setChannel(channel)
      setSettings((s) => ({
        ...s,
        channels: s.channels.map((c) => (c.name === channel.name ? channel : c)),
      }))
    },
    [engine]
  )

  const removeChannel = React.useCallback((name: string) => {
    setSettings((s) => ({ ...s, channels: s.channels.filter((c) => c.name !== name) }))
  }, [])

  const setOutput = React.useCallback(
    async (deviceId: string) => {
      await engine.setOutput(deviceId)
      setSettings((s) => ({ ...s, outputDeviceId: deviceId }))
    },
    [engine]
  )

  const getBuffer = React.useCallback((id: string) => buffers.current.get(id) ?? null, [])

  return {
    engine,
    getBuffer,
    ready,
    sounds,
    settings,
    playing,
    trigger,
    saveSound,
    removeSound,
    ensureChannel,
    setMaster,
    setChannel,
    removeChannel,
    setOutput,
  }
}

/** Update a sound's settings, keeping its stored audio. */
async function saveMeta(sound: Sound) {
  const existing = await db.get(sound.id)
  if (existing) await db.put({ ...sound, blob: existing.blob })
}

export type Board = ReturnType<typeof useBoard>
