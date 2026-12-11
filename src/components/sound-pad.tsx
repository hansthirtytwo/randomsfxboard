"use client"

import { MoreVerticalIcon, PencilIcon, RepeatIcon, Trash2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { keyLabel } from "@/lib/keys"
import type { Sound } from "@/lib/types"
import { cn } from "@/lib/utils"

export function SoundPad({
  sound,
  playing,
  missing,
  onTrigger,
  onEdit,
  onDelete,
}: {
  sound: Sound
  playing: boolean
  missing: boolean
  onTrigger: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onTrigger}
        disabled={missing}
        aria-pressed={sound.loop ? playing : undefined}
        className={cn(
          "flex h-28 w-full flex-col justify-between gap-2 rounded-lg p-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50",
          playing
            ? "bg-primary text-primary-foreground"
            : "bg-secondary text-secondary-foreground hover:bg-accent"
        )}
      >
        <span className="line-clamp-2 pr-7 text-sm leading-snug font-medium break-words">
          {sound.name}
        </span>
        <span className="flex items-center gap-2 text-xs whitespace-nowrap">
          {sound.key ? (
            <Kbd
              className={cn(
                "h-6 min-w-6 bg-background text-sm text-foreground",
                playing && "bg-primary-foreground/10 text-primary-foreground"
              )}
            >
              {keyLabel(sound.key)}
            </Kbd>
          ) : (
            <span className={playing ? "opacity-70" : "text-muted-foreground"}>No key</span>
          )}
          {sound.loop && (
            <span
              className={cn(
                "flex items-center gap-1",
                playing ? "opacity-80" : "text-muted-foreground"
              )}
            >
              <RepeatIcon className="size-3.5" />
              {sound.blend ? "Blend loop" : "Loop"}
            </span>
          )}
          <span
            className={cn("ml-auto tabular-nums", playing ? "opacity-80" : "text-muted-foreground")}
          >
            {missing ? "Can't decode" : `${sound.volume}%`}
          </span>
        </span>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn(
              "absolute top-2 right-2",
              playing && "text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
            )}
          >
            <MoreVerticalIcon />
            <span className="sr-only">Options for {sound.name}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <PencilIcon />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2Icon />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
