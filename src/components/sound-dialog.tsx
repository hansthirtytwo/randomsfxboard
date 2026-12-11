"use client"

import * as React from "react"
import { PlayIcon, SquareIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import type { Board } from "@/hooks/use-board"
import { RESERVED_KEYS, keyLabel } from "@/lib/keys"
import type { Sound } from "@/lib/types"

const PREVIEW_ID = "__preview__"
const NEW_CATEGORY = "__new__"

function Field({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-2">{children}</div>
}

export function SoundForm({
  board,
  sound,
  defaultCategory,
  onDone,
}: {
  board: Board
  sound: Sound | null
  defaultCategory: string
  onDone: () => void
}) {
  const { engine, settings, sounds } = board
  const playing = board.playing.has(PREVIEW_ID)

  const [file, setFile] = React.useState<File | null>(null)
  const [buffer, setBuffer] = React.useState<AudioBuffer | null>(() =>
    sound ? board.getBuffer(sound.id) : null
  )
  const [fileError, setFileError] = React.useState<string | null>(null)
  const [name, setName] = React.useState(sound?.name ?? "")
  const [category, setCategory] = React.useState(sound?.category ?? defaultCategory)
  const [newCategory, setNewCategory] = React.useState("")
  const [volume, setVolume] = React.useState(sound?.volume ?? 100)
  const [loop, setLoop] = React.useState(sound?.loop ?? false)
  const [blend, setBlend] = React.useState(sound?.blend ?? false)
  const [fade, setFade] = React.useState(sound?.fade ?? 1)
  const [key, setKey] = React.useState<string | null>(sound?.key ?? null)
  const [capturing, setCapturing] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  // Stop the preview when the dialog closes.
  React.useEffect(() => () => engine.stop(PREVIEW_ID), [engine])

  const id = sound?.id
  const keyOwner = key ? sounds.find((s) => s.key === key && s.id !== id) : undefined
  const finalCategory = category === NEW_CATEGORY ? newCategory.trim() : category
  const maxFade = buffer ? Math.max(0.1, Math.floor(buffer.duration * 0.45 * 10) / 10) : 5
  const canSave = !!buffer && name.trim() !== "" && finalCategory !== "" && !saving

  async function pickFile(f: File | undefined) {
    engine.stop(PREVIEW_ID)
    setFileError(null)
    if (!f) return
    try {
      const decoded = await engine.decode(await f.arrayBuffer())
      setFile(f)
      setBuffer(decoded)
      if (!name.trim()) setName(f.name.replace(/\.[^.]+$/, ""))
    } catch {
      setFileError("This file couldn't be read as audio.")
    }
  }

  function togglePreview() {
    if (playing) return engine.stop(PREVIEW_ID)
    if (!buffer) return
    engine.play({ id: PREVIEW_ID, buffer, volume, loop, blend, fade: Math.min(fade, maxFade) })
  }

  // Restart a running preview when its shape changes so changes are audible.
  function restartPreview(next: Partial<{ loop: boolean; blend: boolean; fade: number }>) {
    if (!playing || !buffer) return
    engine.play({
      id: PREVIEW_ID,
      buffer,
      volume,
      loop,
      blend,
      fade: Math.min(fade, maxFade),
      ...next,
    })
  }

  async function save() {
    if (!canSave) return
    setSaving(true)
    engine.stop(PREVIEW_ID)
    await board.saveSound(
      {
        id: id ?? crypto.randomUUID(),
        name: name.trim(),
        category: finalCategory,
        volume,
        loop,
        blend: loop && blend,
        fade: Math.min(fade, maxFade),
        key,
        createdAt: sound?.createdAt ?? Date.now(),
      },
      file,
      file ? buffer : null
    )
    onDone()
  }

  function onKeyCapture(e: React.KeyboardEvent) {
    if (!capturing) return
    e.preventDefault()
    e.stopPropagation()
    if (e.code === "Escape") return setCapturing(false)
    if (RESERVED_KEYS.has(e.code) || ["Shift", "Control", "Alt"].includes(e.key)) return
    setKey(e.code)
    setCapturing(false)
  }

  return (
    <DialogContent
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      onEscapeKeyDown={(e) => {
        if (capturing) {
          e.preventDefault()
          setCapturing(false)
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>{sound ? "Edit sound" : "Add sound"}</DialogTitle>
        <DialogDescription>
          Sounds are saved in this browser, so they&apos;re here next time you open the board.
        </DialogDescription>
      </DialogHeader>

      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field>
          <Label htmlFor="sound-file">{sound ? "Replace audio file" : "Audio file"}</Label>
          <Input
            id="sound-file"
            type="file"
            accept="audio/*"
            onChange={(e) => void pickFile(e.target.files?.[0])}
          />
          {fileError && <p className="text-sm text-destructive">{fileError}</p>}
          {buffer && !fileError && (
            <p className="text-sm text-muted-foreground">Length {buffer.duration.toFixed(1)} s</p>
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field>
            <Label htmlFor="sound-name">Name</Label>
            <Input
              id="sound-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Applause"
            />
          </Field>
          <Field>
            <Label htmlFor="sound-category">Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="sound-category" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {settings.channels.map((c) => (
                  <SelectItem key={c.name} value={c.name}>
                    {c.name}
                  </SelectItem>
                ))}
                <SelectSeparator />
                <SelectItem value={NEW_CATEGORY}>New category…</SelectItem>
              </SelectContent>
            </Select>
            {category === NEW_CATEGORY && (
              <Input
                autoFocus
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category name"
                aria-label="New category name"
              />
            )}
          </Field>
        </div>

        <Field>
          <div className="flex items-center justify-between">
            <Label htmlFor="sound-volume">Volume</Label>
            <span className="text-sm text-muted-foreground tabular-nums">{volume}%</span>
          </div>
          <Slider
            id="sound-volume"
            min={0}
            max={100}
            step={1}
            value={[volume]}
            onValueChange={([v]) => {
              setVolume(v)
              engine.setVolume(PREVIEW_ID, v)
            }}
          />
        </Field>

        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Checkbox
              id="sound-loop"
              checked={loop}
              onCheckedChange={(v) => {
                setLoop(v === true)
                restartPreview({ loop: v === true })
              }}
            />
            <Label htmlFor="sound-loop">Loop</Label>
          </div>
          <div className="flex items-start gap-3">
            <Checkbox
              id="sound-blend"
              checked={loop && blend}
              disabled={!loop}
              onCheckedChange={(v) => {
                setBlend(v === true)
                restartPreview({ blend: v === true })
              }}
            />
            <div className="flex flex-col gap-1">
              <Label htmlFor="sound-blend">Blend loop</Label>
              <p className="text-sm text-muted-foreground">
                Fades the end into the start so the loop has no audible seam.
              </p>
            </div>
          </div>
          {loop && blend && (
            <Field>
              <div className="flex items-center justify-between">
                <Label htmlFor="sound-fade">Fade length</Label>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {Math.min(fade, maxFade).toFixed(1)} s
                </span>
              </div>
              <Slider
                id="sound-fade"
                min={0.1}
                max={Math.min(5, maxFade)}
                step={0.1}
                value={[Math.min(fade, maxFade)]}
                onValueChange={([v]) => setFade(v)}
                onValueCommit={([v]) => restartPreview({ fade: v })}
              />
            </Field>
          )}
        </div>

        <Field>
          <Label htmlFor="sound-key">Keyboard key</Label>
          <div className="flex items-center gap-2">
            <Button
              id="sound-key"
              type="button"
              variant="secondary"
              className="flex-1 justify-start"
              onClick={() => setCapturing(true)}
              onKeyDown={onKeyCapture}
              onBlur={() => setCapturing(false)}
            >
              {capturing ? (
                "Press any key…"
              ) : key ? (
                <>
                  <Kbd className="h-6 min-w-6 bg-background text-sm text-foreground">{keyLabel(key)}</Kbd>
                  <span className="text-muted-foreground">Click to change</span>
                </>
              ) : (
                <span className="text-muted-foreground">Click, then press a key</span>
              )}
            </Button>
            {key && (
              <Button type="button" variant="ghost" size="icon" onClick={() => setKey(null)}>
                <XIcon />
                <span className="sr-only">Remove key</span>
              </Button>
            )}
          </div>
          {keyOwner && (
            <p className="text-sm text-muted-foreground">
              {keyLabel(key!)} is used by &ldquo;{keyOwner.name}&rdquo;. Saving moves it here.
            </p>
          )}
        </Field>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="secondary" disabled={!buffer} onClick={togglePreview}>
            {playing ? <SquareIcon /> : <PlayIcon />}
            {playing ? "Stop preview" : "Preview"}
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              {sound ? "Save changes" : "Add sound"}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
