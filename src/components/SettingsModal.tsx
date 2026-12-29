import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, Globe, Loader2, RefreshCw, Settings, Trash2, X, Zap } from 'lucide-react'
import { useState } from 'react'
import { fetchCloudHealth } from '../services/api'
import { useMobileStore } from '../store/useMobileStore'

export function SettingsModal({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): React.JSX.Element {
  const lang = useMobileStore((s) => s.lang)
  const setLang = useMobileStore((s) => s.setLang)
  const liteMode = useMobileStore((s) => s.liteMode)
  const setLiteMode = useMobileStore((s) => s.setLiteMode)
  const cloudOnline = useMobileStore((s) => s.cloudOnline)
  const cloudLatencyMs = useMobileStore((s) => s.cloudLatencyMs)
  const clearHistory = useMobileStore((s) => s.clearHistory)
  const setCloudStatus = useMobileStore((s) => s.setCloudStatus)
  const [checking, setChecking] = useState(false)
  const [updState, setUpdState] = useState<{
    status: 'idle' | 'checking' | 'latest' | 'available' | 'error'
    version?: string
    url?: string
  }>({ status: 'idle' })

  const handleCheckUpdates = async (): Promise<void> => {
    setUpdState({ status: 'checking' })
    try {
      const res = await fetch('https://api.github.com/repos/Wearlexx/Soundlex-Android/releases/latest')
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const data = (await res.json()) as {
        tag_name?: string
        html_url?: string
        assets?: Array<{ name?: string; browser_download_url?: string }>
      }
      const tag = String(data.tag_name || '').trim()
      const apkAsset = (data.assets || []).find((a) => String(a.name || '').endsWith('.apk'))
      if (tag && tag !== 'v1.0.6-android' && tag !== 'v1.0.6') {
        setUpdState({
          status: 'available',
          version: tag,
          url: apkAsset?.browser_download_url || data.html_url || 'https://github.com/Wearlexx/Soundlex-Android/releases/latest'
        })
      } else {
        setUpdState({ status: 'latest', version: tag || 'v1.0.6-android' })
      }
    } catch {
      setUpdState({ status: 'error' })
    }
  }

  const handleCheck = async (): Promise<void> => {
    setChecking(true)
    const res = await fetchCloudHealth()
    setCloudStatus(res.online, res.latencyMs)
    setChecking(false)
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="safe-bottom fixed right-0 bottom-0 left-0 z-[90] max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-[#0e1019] px-5 pt-3 pb-7 shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />

            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <Settings className="h-5 w-5 text-violet-300" />
                <span>{lang === 'ru' ? 'Настройки' : 'Settings'}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Language */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Globe className="h-4 w-4 text-sky-300" />
                  <span>{lang === 'ru' ? 'Язык интерфейса' : 'Interface Language'}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLang('ru')}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      lang === 'ru'
                        ? 'border-white/35 bg-white/[0.15] text-white'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400'
                    }`}
                  >
                    Русский (RU)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      lang === 'en'
                        ? 'border-white/35 bg-white/[0.15] text-white'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400'
                    }`}
                  >
                    English (EN)
                  </button>
                </div>
              </div>

              {/* Lite Mode */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                      <Zap className="h-4 w-4 text-amber-300" />
                      <span>{lang === 'ru' ? 'Режим быстродействия' : 'Performance mode'}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      {lang === 'ru'
                        ? 'Отключает размытие и лишние анимации для плавной работы.'
                        : 'Disables blur and extra animations for smoother performance.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLiteMode(!liteMode)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold ${
                      liteMode
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-white/[0.06] text-zinc-400'
                    }`}
                  >
                    {liteMode ? (lang === 'ru' ? 'ВКЛ' : 'ON') : lang === 'ru' ? 'ВЫКЛ' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* Cloud DE */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Cloud className="h-4 w-4 text-emerald-300" />
                    <span>Cloud DE</span>
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      cloudOnline ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {cloudOnline ? `${cloudLatencyMs ?? '—'} ms` : lang === 'ru' ? 'Офлайн' : 'Offline'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void handleCheck()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] py-2 text-xs font-semibold text-white"
                >
                  {checking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>{lang === 'ru' ? 'Проверить соединение' : 'Check connection'}</span>
                </button>
              </div>

              {/* Updates */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">
                    {lang === 'ru' ? 'Обновления приложения' : 'App updates'}
                  </span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                    v1.0.6
                  </span>
                </div>
                {updState.status === 'latest' && (
                  <div className="text-[11px] text-emerald-300">
                    {lang === 'ru' ? 'Установлена актуальная версия' : 'You are up to date'}
                  </div>
                )}
                {updState.status === 'error' && (
                  <div className="text-[11px] text-rose-300">
                    {lang === 'ru' ? 'Не удалось проверить обновления' : 'Could not check updates'}
                  </div>
                )}
                {updState.status === 'available' && updState.url ? (
                  <a
                    href={updState.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/25 border border-emerald-400/40 py-2 text-xs font-semibold text-emerald-100"
                  >
                    <span>
                      {lang === 'ru'
                        ? `Скачать ${updState.version || 'новую версию'}`
                        : `Download ${updState.version || 'update'}`}
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={updState.status === 'checking'}
                    onClick={() => void handleCheckUpdates()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {updState.status === 'checking' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {lang === 'ru' ? 'Проверить обновления' : 'Check for updates'}
                    </span>
                  </button>
                )}
              </div>

              {/* History */}
              <button
                type="button"
                onClick={() => clearHistory()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] py-3 text-xs font-semibold text-zinc-200"
              >
                <Trash2 className="h-4 w-4 text-rose-300" />
                <span>{lang === 'ru' ? 'Очистить историю прослушиваний' : 'Clear listening history'}</span>
              </button>

              <div className="pt-1 text-center text-[11px] text-zinc-500">
                Soundlex Android v1.0.6 • Сделано Wearlex • Cloud DE
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
