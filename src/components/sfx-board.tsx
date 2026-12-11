"use client"

import * as React from "react"
import { AudioLinesIcon, PlusIcon, SlidersHorizontalIcon, SquareIcon } from "lucide-react"
import { Mixer } from "@/components/mixer"
import { SoundForm } from "@/components/sound-dialog"
import { SoundPad } from "@/components/sound-pad"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Kbd } from "@/components/ui/kbd"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useBoard } from "@/hooks/use-board"
import type { Sound } from "@/lib/types"

const ALL = "__all__"

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el) return false
  return (
    el.isContentEditable ||
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT"
  )
}

export function SfxBoard() {
  const board = useBoard()
  const { sounds, settings, playing, trigger, engine, ready } = board

  const [tab, setTab] = React.useState(ALL)
  const [editor, setEditor] = React.useState<{ open: boolean; sound: Sound | null; n: number }>({
    open: false,
    sound: null,
    n: 0,
  })
  const [deleting, setDeleting] = React.useState<Sound | null>(null)
  const [mixerOpen, setMixerOpen] = React.useState(false)
  const anyDialog = editor.open || !!deleting || mixerOpen

  const openEditor = (sound: Sound | null) =>
    setEditor((e) => ({ open: true, sound, n: e.n + 1 }))

  // Keyboard triggers.
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (anyDialog || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (isTyping(e.target)) return
      if (e.code === "Escape") {
        engine.stopAll()
        return
      }
      const sound = sounds.find((s) => s.key === e.code)
      if (sound) {
        e.preventDefault()
        trigger(sound)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [anyDialog, sounds, trigger, engine])

  const activeTab = tab === ALL || settings.channels.some((c) => c.name === tab) ? tab : ALL
  const visible = activeTab === ALL ? sounds : sounds.filter((s) => s.category === activeTab)
  const defaultCategory =
    activeTab !== ALL ? activeTab : (settings.channels[0]?.name ?? "SFX")
  const somethingPlaying = [...playing].some((id) => id !== "__preview__")

  return (
    <div className="flex h-dvh w-full overflow-hidden">
      <aside className="hidden w-72 shrink-0 flex-col bg-card p-5 md:flex">
        <Mixer board={board} />
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold whitespace-nowrap">SFX Board</h1>
            <p className="hidden text-sm text-muted-foreground sm:block">
              Click a sound or press its key to play. Loops play until pressed again.{" "}
              <Kbd>Esc</Kbd> stops everything.
            </p>
          </div>
          <Button
            variant="secondary"
            className="md:hidden"
            onClick={() => setMixerOpen(true)}
          >
            <SlidersHorizontalIcon />
            <span className="sr-only sm:not-sr-only">Mixer</span>
          </Button>
          <Button variant="secondary" disabled={!somethingPlaying} onClick={() => engine.stopAll()}>
            <SquareIcon />
            <span className="sr-only sm:not-sr-only">Stop all</span>
          </Button>
          <Button onClick={() => openEditor(null)}>
            <PlusIcon />
            <span className="sr-only sm:not-sr-only">Add sound</span>
          </Button>
        </header>

        <div className="overflow-x-auto px-5 pb-3">
          <Tabs value={activeTab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value={ALL}>All · {sounds.length}</TabsTrigger>
              {settings.channels.map((c) => (
                <TabsTrigger key={c.name} value={c.name}>
                  {c.name} · {sounds.filter((s) => s.category === c.name).length}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          {ready && visible.length === 0 ? (
            <Empty className="h-full">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <AudioLinesIcon />
                </EmptyMedia>
                <EmptyTitle>{sounds.length === 0 ? "No sounds yet" : "Nothing here yet"}</EmptyTitle>
                <EmptyDescription>
                  Add an audio file, give it a key, and it&apos;s ready to play.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => openEditor(null)}>
                  <PlusIcon />
                  Add sound
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 px-5 pb-5">
              {visible.map((sound) => (
                <SoundPad
                  key={sound.id}
                  sound={sound}
                  playing={playing.has(sound.id)}
                  missing={ready && !board.getBuffer(sound.id)}
                  onTrigger={() => trigger(sound)}
                  onEdit={() => openEditor(sound)}
                  onDelete={() => setDeleting(sound)}
                />
              ))}
            </div>
          )}
        </ScrollArea>
      </main>

      <Dialog open={editor.open} onOpenChange={(open) => setEditor((e) => ({ ...e, open }))}>
        {editor.open && (
          <SoundForm
            key={editor.n}
            board={board}
            sound={editor.sound}
            defaultCategory={defaultCategory}
            onDone={() => setEditor((e) => ({ ...e, open: false }))}
          />
        )}
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{deleting?.name}&rdquo;?</DialogTitle>
            <DialogDescription>The sound is removed from this browser.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleting) void board.removeSound(deleting.id)
                setDeleting(null)
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={mixerOpen} onOpenChange={setMixerOpen}>
        <DialogContent className="flex h-[min(36rem,calc(100dvh-2rem))] flex-col">
          <DialogHeader>
            <DialogTitle>Mixer</DialogTitle>
            <DialogDescription>Master, category levels and output device.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1">
            <Mixer board={board} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
