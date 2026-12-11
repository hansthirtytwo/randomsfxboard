"use client"

import * as React from "react"
import { Volume2Icon, VolumeXIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Board } from "@/hooks/use-board"
import type { Channel } from "@/lib/types"

function ChannelStrip({
  channel,
  label,
  detail,
  onChange,
  onRemove,
}: {
  channel: Channel
  label: string
  detail?: string
  onChange: (channel: Channel) => void
  onRemove?: () => void
}) {
  const id = React.useId()
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <Label htmlFor={id} className="min-w-0 flex-1 truncate">
          {label}
          {detail && <span className="font-normal text-muted-foreground">{detail}</span>}
        </Label>
        <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">
          {channel.muted ? "Off" : `${channel.volume}%`}
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-pressed={channel.muted}
              onClick={() => onChange({ ...channel, muted: !channel.muted })}
            >
              {channel.muted ? <VolumeXIcon /> : <Volume2Icon />}
              <span className="sr-only">{channel.muted ? "Unmute" : "Mute"} {label}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{channel.muted ? "Unmute" : "Mute"}</TooltipContent>
        </Tooltip>
        {onRemove && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm" onClick={onRemove}>
                <XIcon />
                <span className="sr-only">Remove {label}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Remove empty category</TooltipContent>
          </Tooltip>
        )}
      </div>
      <Slider
        id={id}
        min={0}
        max={100}
        step={1}
        value={[channel.volume]}
        disabled={channel.muted}
        onValueChange={([volume]) => onChange({ ...channel, volume })}
        aria-label={`${label} volume`}
      />
    </div>
  )
}

function useOutputDevices() {
  const [devices, setDevices] = React.useState<MediaDeviceInfo[]>([])

  const refresh = React.useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const all = await navigator.mediaDevices.enumerateDevices()
    setDevices(all.filter((d) => d.kind === "audiooutput" && d.deviceId !== "default"))
  }, [])

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh()
    navigator.mediaDevices?.addEventListener("devicechange", refresh)
    return () => navigator.mediaDevices?.removeEventListener("devicechange", refresh)
  }, [refresh])

  // Browsers hide device names until the page has had microphone access once.
  const unlockNames = React.useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
    } catch {
      // permission denied: keep generic names
    }
    await refresh()
  }, [refresh])

  return { devices, unlockNames, hasNames: devices.every((d) => d.label) }
}

export function Mixer({ board }: { board: Board }) {
  const { settings, sounds, setMaster, setChannel, removeChannel, setOutput, engine } = board
  const { devices, unlockNames, hasNames } = useOutputDevices()
  const canSelect = engine.canSelectOutput
  const [outputError, setOutputError] = React.useState<string | null>(null)

  const counts = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const s of sounds) map.set(s.category, (map.get(s.category) ?? 0) + 1)
    return map
  }, [sounds])

  const selected =
    settings.outputDeviceId === "default" ||
    devices.some((d) => d.deviceId === settings.outputDeviceId)
      ? settings.outputDeviceId
      : "default"

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold">Master</h2>
        <ChannelStrip channel={settings.master} label="Master" onChange={setMaster} />
      </section>

      <section className="flex min-h-0 flex-1 flex-col gap-4">
        <h2 className="text-sm font-semibold">Categories</h2>
        <div className="-mr-2 flex min-h-0 flex-col gap-5 overflow-y-auto pr-2">
          {settings.channels.map((channel) => {
            const count = counts.get(channel.name) ?? 0
            return (
              <ChannelStrip
                key={channel.name}
                channel={channel}
                label={channel.name}
                detail={` · ${count}`}
                onChange={setChannel}
                onRemove={
                  count === 0 && settings.channels.length > 1
                    ? () => removeChannel(channel.name)
                    : undefined
                }
              />
            )
          })}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <Label htmlFor="output-device" className="text-sm font-semibold">
          Output device
        </Label>
        {canSelect ? (
          <>
            <Select
              value={selected}
              onValueChange={async (id) => {
                setOutputError(null)
                try {
                  await setOutput(id)
                } catch {
                  setOutputError("Couldn't switch to that device.")
                }
              }}
            >
              <SelectTrigger id="output-device" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">System default</SelectItem>
                {devices.map((d, i) => (
                  <SelectItem key={d.deviceId} value={d.deviceId}>
                    {d.label || `Output ${i + 1}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!hasNames && (
              <Button variant="link" size="sm" className="h-auto self-start p-0" onClick={unlockNames}>
                Show device names
              </Button>
            )}
            {outputError && <p className="text-sm text-destructive">{outputError}</p>}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            This browser can&apos;t pick an output device. Use Chrome or Edge to choose one.
          </p>
        )}
      </section>
    </div>
  )
}
