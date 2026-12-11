let ctx: AudioContext | null = null

export function bipe(ok = true) {
  try {
    ctx ??= new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = ok ? 1200 : 300
    g.gain.value = 0.15
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + (ok ? 0.12 : 0.35))
  } catch {
    /* sem som disponível */
  }
  navigator.vibrate?.(ok ? 60 : [100, 60, 100])
}
