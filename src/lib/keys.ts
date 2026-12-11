const NAMED: Record<string, string> = {
  Space: "Space",
  Enter: "Enter",
  Backspace: "Bksp",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backquote: "`",
}

/** Keys that can't be bound to a sound. */
export const RESERVED_KEYS = new Set(["Escape", "Tab", "MetaLeft", "MetaRight"])

export function keyLabel(code: string): string {
  if (code.startsWith("Key")) return code.slice(3)
  if (code.startsWith("Digit")) return code.slice(5)
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`
  return NAMED[code] ?? code
}
