import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, LogOut, RefreshCw, Send, User, Users, X } from 'lucide-react'
import { useAuthStore } from '../store/useAuthStore'
import { isUserOnline } from '../services/supabase'
import { useMobileStore } from '../store/useMobileStore'
import { I18N } from '../i18n'

export function ProfileModal({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): React.JSX.Element {
  const lang = useMobileStore((s) => s.lang)
  const t = I18N[lang]
  const syncingCloud = useMobileStore((s) => s.syncingCloud)
  const lastSyncedAt = useMobileStore((s) => s.lastSyncedAt)
  const syncWithCloud = useMobileStore((s) => s.syncWithCloud)
  const loadWave = useMobileStore((s) => s.loadWave)
  const loadMixes = useMobileStore((s) => s.loadMixes)
  const profile = useAuthStore((s) => s.profile)
  const friends = useAuthStore((s) => s.friends)
  const loading = useAuthStore((s) => s.loading)
  const error = useAuthStore((s) => s.error)
  const pendingTelegram = useAuthStore((s) => s.pendingTelegram)
  const signIn = useAuthStore((s) => s.signIn)
  const signUp = useAuthStore((s) => s.signUp)
  const signInWithTelegram = useAuthStore((s) => s.signInWithTelegram)
  const signInWithOAuth = useAuthStore((s) => s.signInWithOAuth)
  const signOut = useAuthStore((s) => s.signOut)
  const clearError = useAuthStore((s) => s.clearError)

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const ok =
      mode === 'login'
        ? await signIn(username, password)
        : await signUp(username, displayName, password)
    if (ok) {
      setPassword('')
    }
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
            className="safe-bottom fixed right-0 bottom-0 left-0 z-[90] max-h-[88vh] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-[#0e1019] px-5 pt-3 pb-7 shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />

            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <User className="h-5 w-5 text-violet-300" />
                <span>{lang === 'ru' ? 'Профиль Soundlex' : 'Soundlex Profile'}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {profile ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-violet-500/40 to-emerald-500/30 flex items-center justify-center">
                    {profile.avatar_url ? (
                      <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-7 w-7 text-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-bold text-white">
                      {profile.display_name || profile.username}
                    </div>
                    <div className="truncate text-xs text-violet-300">@{profile.username}</div>
                    <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {lang === 'ru' ? 'Синхронизирован с ПК' : 'Synced with PC'}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-zinc-300">
                    <Users className="h-4 w-4 text-sky-300" />
                    <span>
                      {lang === 'ru' ? 'Друзья' : 'Friends'} ({friends.length})
                    </span>
                  </div>
                  {friends.length === 0 ? (
                    <div className="text-xs text-zinc-500">
                      {lang === 'ru'
                        ? 'Добавляй друзей в десктопном Soundlex — они сразу появятся здесь.'
                        : 'Add friends in desktop Soundlex — they appear here automatically.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {friends.map((f) => {
                        const online = isUserOnline(f.profile.last_seen_at)
                        return (
                          <div
                            key={f.id}
                            className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] p-2"
                          >
                            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-zinc-800 flex items-center justify-center">
                              {f.profile.avatar_url ? (
                                <img src={f.profile.avatar_url} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <User className="h-4 w-4 text-zinc-300" />
                              )}
                              <span
                                className={`absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full ring-2 ring-[#0e1019] ${
                                  online ? 'bg-emerald-400' : 'bg-zinc-500'
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-semibold text-white">
                                {f.profile.display_name || f.profile.username}
                              </div>
                              <div className="truncate text-[10px] text-zinc-400">
                                @{f.profile.username}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={syncingCloud}
                  onClick={() => {
                    void syncWithCloud('merge').then((ok) => {
                      if (ok) {
                        void loadWave(undefined, true)
                        void loadMixes(true)
                      }
                    })
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-violet-400/35 bg-violet-500/15 py-3 text-xs font-semibold text-violet-100 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${syncingCloud ? 'animate-spin' : ''}`} />
                  <span>
                    {syncingCloud ? t.syncing : t.syncNow}
                    {!syncingCloud && lastSyncedAt
                      ? ` • ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/12 py-3 text-xs font-semibold text-rose-200"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{lang === 'ru' ? 'Выйти из аккаунта' : 'Sign out'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-zinc-400">
                  {lang === 'ru'
                    ? 'Войди в свой аккаунт с ПК — синхронизируются профиль и друзья. Приложения Telegram, Discord, VK откроются напрямую, если установлены на телефоне.'
                    : 'Sign in to your PC account to sync profile and friends. Installed Telegram, Discord, or VK apps open directly.'}
                </p>

                <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/40 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login')
                      clearError()
                    }}
                    className={`rounded-xl py-2 ${mode === 'login' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {lang === 'ru' ? 'Вход' : 'Sign in'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register')
                      clearError()
                    }}
                    className={`rounded-xl py-2 ${mode === 'register' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {lang === 'ru' ? 'Регистрация' : 'Sign up'}
                  </button>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="@username"
                    autoCapitalize="none"
                    className="w-full rounded-2xl border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none"
                  />
                  {mode === 'register' && (
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={lang === 'ru' ? 'Отображаемое имя' : 'Display name'}
                      className="w-full rounded-2xl border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none"
                    />
                  )}
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={lang === 'ru' ? 'Пароль' : 'Password'}
                    className="w-full rounded-2xl border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none"
                  />

                  {error && (
                    <div className="rounded-xl border border-rose-500/35 bg-rose-950/60 px-3 py-2 text-xs text-rose-100">
                      {error}
                    </div>
                  )}

                  {pendingTelegram && (
                    <div className="flex items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-2 text-xs text-sky-100">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>
                        {lang === 'ru'
                          ? 'Подтверди вход в открывшемся Telegram…'
                          : 'Confirm login in the Telegram app…'}
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-2.5 text-xs font-bold text-black disabled:opacity-50"
                  >
                    {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      {mode === 'login'
                        ? lang === 'ru'
                          ? 'Войти'
                          : 'Sign in'
                        : lang === 'ru'
                          ? 'Создать аккаунт'
                          : 'Create account'}
                    </span>
                  </button>
                </form>

                <div className="relative py-1 text-center text-[10px] text-zinc-500 uppercase">
                  {lang === 'ru' ? 'или через приложение' : 'or via app'}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void signInWithTelegram()}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-sky-400/30 bg-sky-500/15 py-2.5 text-xs font-semibold text-sky-100"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Telegram</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithOAuth('discord')}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-indigo-400/30 bg-indigo-500/15 py-2.5 text-xs font-semibold text-indigo-100"
                  >
                    <span>Discord</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithOAuth('google')}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] py-2.5 text-xs font-semibold text-white"
                  >
                    <span>Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithOAuth('vk')}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-blue-400/30 bg-blue-500/15 py-2.5 text-xs font-semibold text-blue-100"
                  >
                    <span>VK ID</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithOAuth('yandex')}
                    className="col-span-2 flex items-center justify-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/12 py-2.5 text-xs font-semibold text-amber-100"
                  >
                    <span>Яндекс ID</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
