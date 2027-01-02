import { Capacitor, registerPlugin } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'
import type { TrackItem } from '../types'

interface MediaNotificationPluginApi {
  update: (opts: {
    title: string
    artist: string
    coverUrl?: string
    isPlaying: boolean
    durationSec?: number
    positionSec?: number
  }) => Promise<void>
  loadAndPlay: (opts: {
    url: string
    title: string
    artist: string
    coverUrl?: string
    speed: number
    reverb: number
  }) => Promise<void>
  play: () => Promise<void>
  pause: () => Promise<void>
  seek: (opts: { positionSec: number }) => Promise<void>
  setEffect: (opts: { speed: number; reverb: number }) => Promise<void>
  setEqBand: (opts: { index: number; db: number }) => Promise<void>
  stop: () => Promise<void>
  minimizeApp: () => Promise<void>
  addListener(
    eventName: 'mediaAction',
    cb: (data: { action: string }) => void
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'playbackEvent',
    cb: (data: {
      type: string
      currentTime?: number
      duration?: number
      playing?: boolean
      buffering?: boolean
      message?: string
    }) => void
  ): Promise<PluginListenerHandle>
}

const MediaNotification = registerPlugin<MediaNotificationPluginApi>('MediaNotification')

const EQ_FREQS = [60, 230, 910, 3600, 14000]

export interface EngineCallbacks {
  onTimeUpdate: (time: number) => void
  onDurationChange: (duration: number) => void
  onPlayStateChange: (playing: boolean) => void
  onBufferingChange?: (buffering: boolean) => void
  onEnded: () => void
  onError: (msg: string) => void
  onNext?: () => void
  onPrev?: () => void
}

class MobileAudioEngine {
  private audio: HTMLAudioElement
  private ctx: AudioContext | null = null
  private eqFilters: BiquadFilterNode[] = []
  private lastFilterNode: AudioNode | null = null
  private vocalOutNode: GainNode | null = null
  private vocalNormalGain: GainNode | null = null
  private vocalMinusGain: GainNode | null = null
  private convolverNode: ConvolverNode | null = null
  private convolverConnected = false
  private dryGain: GainNode | null = null
  private wetGain: GainNode | null = null
  private speed = 1.0
  private reverb = 0
  private vocalRemoval = 0
  private eqBands = [0, 0, 0, 0, 0]
  private callbacks: EngineCallbacks | null = null
  private currentTrack: TrackItem | null = null
  private nativeBound = false
  private usingNativePlayer = false
  private lastTimeEmit = 0

  constructor() {
    this.audio = new Audio()
    this.audio.crossOrigin = 'anonymous'
    this.audio.preload = 'auto'
    ;(this.audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false

    this.audio.addEventListener('timeupdate', () => {
      const now = performance.now()
      if (now - this.lastTimeEmit < 250) return
      this.lastTimeEmit = now
      this.callbacks?.onTimeUpdate(this.audio.currentTime || 0)
    })
    this.audio.addEventListener('durationchange', () => {
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.callbacks?.onDurationChange(this.audio.duration)
      }
    })
    this.audio.addEventListener('play', () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
      this.callbacks?.onPlayStateChange(true)
      this.syncNativeNotification(true)
    })
    this.audio.addEventListener('playing', () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
    })
    this.audio.addEventListener('pause', () => {
      this.callbacks?.onPlayStateChange(false)
      this.syncNativeNotification(false)
    })
    this.audio.addEventListener('ended', () => this.callbacks?.onEnded())
    this.audio.addEventListener('error', () => {
      this.callbacks?.onError('Не удалось воспроизвести трек')
    })
  }

  public bind(cb: EngineCallbacks): void {
    this.callbacks = cb
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => void this.play())
        navigator.mediaSession.setActionHandler('pause', () => this.pause())
        navigator.mediaSession.setActionHandler('previoustrack', () => this.callbacks?.onPrev?.())
        navigator.mediaSession.setActionHandler('nexttrack', () => this.callbacks?.onNext?.())
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (typeof details.seekTime === 'number') this.seek(details.seekTime)
        })
      } catch {
        // Ignore unsupported handlers
      }
    }
    if (!this.nativeBound && Capacitor.isNativePlatform()) {
      this.nativeBound = true
      void MediaNotification.addListener('mediaAction', ({ action }) => {
        if (action === 'play') void this.play()
        else if (action === 'pause') this.pause()
        else if (action === 'toggle') {
          if (this.audio.paused) void this.play()
          else this.pause()
        } else if (action === 'next') this.callbacks?.onNext?.()
        else if (action === 'prev') this.callbacks?.onPrev?.()
      }).catch(() => {})
      void MediaNotification.addListener('playbackEvent', (ev) => {
        if (!this.usingNativePlayer) return
        if (ev.type === 'timeUpdate') {
          if (typeof ev.currentTime === 'number') this.callbacks?.onTimeUpdate(ev.currentTime)
          if (typeof ev.duration === 'number' && ev.duration > 0) this.callbacks?.onDurationChange(ev.duration)
        } else if (ev.type === 'durationChange') {
          if (typeof ev.duration === 'number' && ev.duration > 0) this.callbacks?.onDurationChange(ev.duration)
        } else if (ev.type === 'playStateChange') {
          this.callbacks?.onPlayStateChange(Boolean(ev.playing))
        } else if (ev.type === 'buffering') {
          this.callbacks?.onBufferingChange?.(Boolean(ev.buffering))
        } else if (ev.type === 'ended') {
          this.callbacks?.onEnded()
        } else if (ev.type === 'error') {
          this.callbacks?.onError(ev.message || 'Не удалось воспроизвести трек')
        }
      }).catch(() => {})
    }
  }

  private syncNativeNotification(playing: boolean): void {
    if (!Capacitor.isNativePlatform() || !this.currentTrack) return
    void MediaNotification.update({
      title: this.currentTrack.title,
      artist: this.currentTrack.artist,
      coverUrl: this.currentTrack.cover_url || '',
      isPlaying: playing,
      durationSec: Number.isFinite(this.audio.duration) ? this.audio.duration : this.currentTrack.duration || 0,
      positionSec: this.audio.currentTime || 0
    }).catch(() => {})
  }

  private ensureDsp(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
      return
    }
    try {
      const AC =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ctx = new AC({ latencyHint: 'playback' })
      const src = ctx.createMediaElementSource(this.audio)

      const filters = EQ_FREQS.map((freq, idx) => {
        const f = ctx.createBiquadFilter()
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking'
        f.frequency.value = freq
        f.Q.value = idx === 0 || idx === EQ_FREQS.length - 1 ? 0.8 : 1.1
        f.gain.value = this.eqBands[idx] ?? 0
        return f
      })

      let node: AudioNode = src
      for (const f of filters) {
        node.connect(f)
        node = f
      }

      const convolver = ctx.createConvolver()
      const len = Math.floor(ctx.sampleRate * 1.8)
      const buf = ctx.createBuffer(2, len, ctx.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch)
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.7)
        }
      }
      convolver.buffer = buf

      // Vocal minus stage (Mid-Side center cancellation + sub-bass preservation)
      const vocalOut = ctx.createGain()
      const vocalNormal = ctx.createGain()
      const vocalMinus = ctx.createGain()
      vocalNormal.gain.value = 1 - this.vocalRemoval
      vocalMinus.gain.value = this.vocalRemoval

      node.connect(vocalNormal)
      vocalNormal.connect(vocalOut)

      const splitter = ctx.createChannelSplitter(2)
      const sideSum = ctx.createGain()
      const invertR = ctx.createGain()
      invertR.gain.value = -1
      const sideHighpass = ctx.createBiquadFilter()
      sideHighpass.type = 'highpass'
      sideHighpass.frequency.value = 150
      sideHighpass.Q.value = 0.7
      const sideVocalNotch = ctx.createBiquadFilter()
      sideVocalNotch.type = 'peaking'
      sideVocalNotch.frequency.value = 1100
      sideVocalNotch.Q.value = 0.7
      sideVocalNotch.gain.value = -5
      const sideBoost = ctx.createGain()
      sideBoost.gain.value = 1.45
      const sideInvert = ctx.createGain()
      sideInvert.gain.value = -1
      const sideMerger = ctx.createChannelMerger(2)

      const bassLowpass = ctx.createBiquadFilter()
      bassLowpass.type = 'lowpass'
      bassLowpass.frequency.value = 140
      bassLowpass.Q.value = 0.7
      const bassGain = ctx.createGain()
      bassGain.gain.value = 0.9

      node.connect(splitter)
      splitter.connect(sideSum, 0)
      splitter.connect(invertR, 1)
      invertR.connect(sideSum)
      sideSum.connect(sideHighpass)
      sideHighpass.connect(sideVocalNotch)
      sideVocalNotch.connect(sideBoost)
      sideBoost.connect(sideMerger, 0, 0)
      sideBoost.connect(sideInvert)
      sideInvert.connect(sideMerger, 0, 1)
      sideMerger.connect(vocalMinus)

      node.connect(bassLowpass)
      bassLowpass.connect(bassGain)
      bassGain.connect(vocalMinus)

      vocalMinus.connect(vocalOut)

      const dryGain = ctx.createGain()
      const wetGain = ctx.createGain()
      vocalOut.connect(dryGain)
      dryGain.connect(ctx.destination)
      convolver.connect(wetGain)
      wetGain.connect(ctx.destination)

      this.ctx = ctx
      this.eqFilters = filters
      this.lastFilterNode = node
      this.vocalOutNode = vocalOut
      this.vocalNormalGain = vocalNormal
      this.vocalMinusGain = vocalMinus
      this.convolverNode = convolver
      this.convolverConnected = false
      this.dryGain = dryGain
      this.wetGain = wetGain
      this.applyReverb()
    } catch {
      // Fallback to direct HTMLAudio output
    }
  }

  private applyReverb(): void {
    if (!this.ctx || !this.dryGain || !this.wetGain) return
    const clamped = Math.max(0, Math.min(80, this.reverb))
    // Bypass ConvolverNode completely when reverb is off to prevent glitches/CPU drain on low-end devices
    const reverbSource = this.vocalOutNode ?? this.lastFilterNode
    if (reverbSource && this.convolverNode) {
      if (clamped > 0 && !this.convolverConnected) {
        try {
          reverbSource.connect(this.convolverNode)
          this.convolverConnected = true
        } catch {
          // Ignore
        }
      } else if (clamped === 0 && this.convolverConnected) {
        try {
          reverbSource.disconnect(this.convolverNode)
          this.convolverConnected = false
        } catch {
          // Ignore
        }
      }
    }
    const wet = clamped === 0 ? 0 : Math.min(0.85, (clamped / 100) * 1.15)
    const dry = clamped === 0 ? 1 : 1 - wet * 0.35
    const now = this.ctx.currentTime
    try {
      this.dryGain.gain.setTargetAtTime(dry, now, 0.04)
      this.wetGain.gain.setTargetAtTime(wet, now, 0.04)
    } catch {
      this.dryGain.gain.value = dry
      this.wetGain.gain.value = wet
    }
  }

  public updateMetadata(track: TrackItem): void {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'Soundlex',
        artwork: track.cover_url
          ? [{ src: track.cover_url, sizes: '512x512', type: 'image/jpeg' }]
          : []
      })
    } catch {
      // Ignore
    }
  }

  public async loadAndPlay(url: string, track: TrackItem): Promise<void> {
    this.currentTrack = track
    this.updateMetadata(track)

    // Use native Android MediaPlayer foreground service for online streams so playback
    // stays glitch-free in background, with screen off, and while multitasking/gaming
    if (Capacitor.isNativePlatform() && /^https?:\/\//i.test(url)) {
      this.audio.pause()
      this.usingNativePlayer = true
      await MediaNotification.loadAndPlay({
        url,
        title: track.title,
        artist: track.artist,
        coverUrl: track.cover_url || '',
        speed: this.speed,
        reverb: this.reverb
      })
      return
    }

    if (this.usingNativePlayer && Capacitor.isNativePlatform()) {
      this.usingNativePlayer = false
      void MediaNotification.pause().catch(() => {})
    }

    this.ensureDsp()
    this.audio.src = url
    this.audio.load()
    ;(this.audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false
    this.audio.playbackRate = this.speed
    this.applyReverb()
    this.syncNativeNotification(true)
    await this.audio.play()
  }

  public async play(): Promise<void> {
    if (this.usingNativePlayer && Capacitor.isNativePlatform()) {
      await MediaNotification.play().catch(() => {})
      return
    }
    this.ensureDsp()
    await this.audio.play().catch(() => {})
  }

  public pause(): void {
    if (this.usingNativePlayer && Capacitor.isNativePlatform()) {
      void MediaNotification.pause().catch(() => {})
      return
    }
    this.audio.pause()
  }

  public seek(sec: number): void {
    if (!Number.isFinite(sec)) return
    if (this.usingNativePlayer && Capacitor.isNativePlatform()) {
      void MediaNotification.seek({ positionSec: Math.max(0, sec) }).catch(() => {})
      return
    }
    const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : sec
    this.audio.currentTime = Math.max(0, Math.min(dur, sec))
  }

  public setEffect(speed: number, reverb: number): void {
    this.speed = Math.max(0.7, Math.min(1.4, speed))
    this.reverb = Math.max(0, Math.min(80, reverb))
    if (this.usingNativePlayer && Capacitor.isNativePlatform()) {
      void MediaNotification.setEffect({ speed: this.speed, reverb: this.reverb }).catch(() => {})
      return
    }
    ;(this.audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false
    this.audio.playbackRate = this.speed
    this.applyReverb()
  }

  public setVocalRemoval(amount: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(amount) ? amount : 0))
    this.vocalRemoval = clamped
    this.ensureDsp()
    if (!this.ctx || !this.vocalNormalGain || !this.vocalMinusGain) return
    const now = this.ctx.currentTime
    try {
      this.vocalNormalGain.gain.setTargetAtTime(1 - clamped, now, 0.03)
      this.vocalMinusGain.gain.setTargetAtTime(clamped, now, 0.03)
    } catch {
      this.vocalNormalGain.gain.value = 1 - clamped
      this.vocalMinusGain.gain.value = clamped
    }
  }

  public getCurrentSrc(): string {
    return this.audio.src || ''
  }

  public async swapSourceUrl(url: string, startTime: number, autoplay: boolean): Promise<void> {
    if (!url) return
    this.ensureDsp()
    const targetTime = Math.max(0, Number.isFinite(startTime) ? startTime : 0)
    this.audio.src = url
    ;(this.audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false
    this.audio.playbackRate = this.speed
    await new Promise<void>((resolve) => {
      const done = (): void => {
        this.audio.removeEventListener('loadedmetadata', done)
        this.audio.removeEventListener('canplay', done)
        this.audio.removeEventListener('error', done)
        resolve()
      }
      this.audio.addEventListener('loadedmetadata', done, { once: true })
      this.audio.addEventListener('canplay', done, { once: true })
      this.audio.addEventListener('error', done, { once: true })
      this.audio.load()
      setTimeout(done, 5000)
    })
    try {
      if (targetTime > 0 && (!Number.isFinite(this.audio.duration) || targetTime < this.audio.duration)) {
        this.audio.currentTime = targetTime
      }
    } catch {
      // Ignore
    }
    if (autoplay) {
      await this.audio.play().catch(() => {})
    }
  }

  public setEqBand(index: number, gainDb: number): void {
    const clamped = Math.max(-10, Math.min(10, gainDb))
    this.eqBands[index] = clamped
    if (this.usingNativePlayer && Capacitor.isNativePlatform()) {
      void MediaNotification.setEqBand({ index, db: clamped }).catch(() => {})
      return
    }
    const f = this.eqFilters[index]
    if (f && this.ctx) {
      f.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03)
    }
  }

  public getSpeed(): number {
    return this.speed
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume))
    try {
      this.audio.volume = clamped
    } catch {
      // Ignore on restricted platforms
    }
  }

  public getVolume(): number {
    return this.audio.volume
  }

  public minimizeApp(): void {
    if (Capacitor.isNativePlatform()) {
      void MediaNotification.minimizeApp().catch(() => {})
    }
  }
}

export const mobileAudio = new MobileAudioEngine()
