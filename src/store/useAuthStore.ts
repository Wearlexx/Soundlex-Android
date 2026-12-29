import { Capacitor } from '@capacitor/core'
import { create } from 'zustand'
import {
  SOCIAL_AUTH_FUNCTION_URL,
  SUPABASE_PUBLISHABLE_KEY,
  supabase,
  usernameToInternalEmail,
  validateUsername
} from '../services/supabase'
import { useMobileStore } from './useMobileStore'

export interface UserProfile {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  last_seen_at?: string | null
}

export interface FriendItem {
  id: string
  profile: UserProfile
}

interface AuthState {
  profile: UserProfile | null
  friends: FriendItem[]
  loading: boolean
  error: string | null
  pendingTelegram: boolean

  init: () => Promise<void>
  signIn: (username: string, password: string) => Promise<boolean>
  signUp: (username: string, displayName: string, password: string) => Promise<boolean>
  signInWithTelegram: () => Promise<void>
  signInWithOAuth: (provider: 'google' | 'discord' | 'yandex' | 'vk') => Promise<void>
  signOut: () => Promise<void>
  clearError: () => void
}

let tgPollTimer: ReturnType<typeof setInterval> | null = null

function clearTgPoll(): void {
  if (tgPollTimer) {
    clearInterval(tgPollTimer)
    tgPollTimer = null
  }
}

async function fetchProfileAndFriends(userId: string): Promise<{ profile: UserProfile | null; friends: FriendItem[] }> {
  const { data: prof } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, last_seen_at')
    .eq('id', userId)
    .maybeSingle()

  if (!prof) return { profile: null, friends: [] }

  const { data: fRows } = await supabase
    .from('friendships')
    .select('id, requester_id, addressee_id, status')
    .eq('status', 'accepted')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)

  const friendIds = Array.from(
    new Set(
      (fRows ?? []).map((r: { requester_id: string; addressee_id: string }) =>
        r.requester_id === userId ? r.addressee_id : r.requester_id
      )
    )
  )

  let friends: FriendItem[] = []
  if (friendIds.length > 0) {
    const { data: fProfs } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, last_seen_at')
      .in('id', friendIds)
    const map = new Map<string, UserProfile>((fProfs ?? []).map((p: UserProfile) => [p.id, p]))
    friends = (fRows ?? [])
      .map((r: { id: string; requester_id: string; addressee_id: string }) => {
        const fid = r.requester_id === userId ? r.addressee_id : r.requester_id
        const fp = map.get(fid)
        return fp ? { id: r.id, profile: fp } : null
      })
      .filter((x): x is FriendItem => x !== null)
  }

  return { profile: prof as UserProfile, friends }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  profile: null,
  friends: [],
  loading: false,
  error: null,
  pendingTelegram: false,

  clearError: () => set({ error: null }),

  init: async () => {
    try {
      // Handle OAuth PKCE callback (?code=...) on web / Telegram Mini App
      if (!Capacitor.isNativePlatform()) {
        const params = new URLSearchParams(window.location.search)
        const code = params.get('code')
        if (code) {
          await supabase.auth.exchangeCodeForSession(code).catch(() => {})
          window.history.replaceState({}, '', window.location.pathname + window.location.hash)
        }
      }
      const { data } = await supabase.auth.getSession()
      const uid = data.session?.user?.id
      if (!uid) {
        set({ profile: null, friends: [] })
        return
      }
      const loaded = await fetchProfileAndFriends(uid)
      set(loaded)
      void useMobileStore.getState().syncWithCloud('merge').then((ok) => {
        if (ok) {
          void useMobileStore.getState().loadWave(undefined, false)
          void useMobileStore.getState().loadMixes(false)
        }
      })
    } catch {
      // Ignore offline startup
    }
  },

  signIn: async (username, password) => {
    const clean = validateUsername(username)
    if (!clean) {
      set({ error: 'Юзернейм: 3–24 символа (a-z, 0-9, _)' })
      return false
    }
    if (!password || password.length < 6) {
      set({ error: 'Пароль минимум 6 символов' })
      return false
    }
    set({ loading: true, error: null })
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: usernameToInternalEmail(clean),
        password
      })
      if (error || !data.user) {
        set({ loading: false, error: error?.message || 'Неверный логин или пароль' })
        return false
      }
      const loaded = await fetchProfileAndFriends(data.user.id)
      set({ ...loaded, loading: false })
      void useMobileStore.getState().syncWithCloud('merge').then((ok) => {
        if (ok) {
          void useMobileStore.getState().loadWave(undefined, true)
          void useMobileStore.getState().loadMixes(true)
        }
      })
      return true
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Ошибка входа' })
      return false
    }
  },

  signUp: async (username, displayName, password) => {
    const clean = validateUsername(username)
    if (!clean) {
      set({ error: 'Юзернейм: 3–24 символа (a-z, 0-9, _)' })
      return false
    }
    if (!password || password.length < 6) {
      set({ error: 'Пароль минимум 6 символов' })
      return false
    }
    set({ loading: true, error: null })
    try {
      const { data, error } = await supabase.auth.signUp({
        email: usernameToInternalEmail(clean),
        password,
        options: {
          data: {
            username: clean,
            display_name: (displayName || clean).trim().slice(0, 32)
          }
        }
      })
      if (error || !data.user) {
        set({ loading: false, error: error?.message || 'Ошибка регистрации' })
        return false
      }
      const loaded = await fetchProfileAndFriends(data.user.id)
      set({ ...loaded, loading: false })
      void useMobileStore.getState().syncWithCloud('merge').then((ok) => {
        if (ok) {
          void useMobileStore.getState().loadWave(undefined, true)
          void useMobileStore.getState().loadMixes(true)
        }
      })
      return true
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Ошибка регистрации' })
      return false
    }
  },

  signInWithTelegram: async () => {
    if (get().loading) return
    clearTgPoll()
    set({ loading: true, error: null, pendingTelegram: true })
    try {
      const initRes = await fetch(`${SOCIAL_AUTH_FUNCTION_URL}/telegram/init`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY
        },
        body: JSON.stringify({ mode: 'login' })
      })
      const initData = (await initRes.json()) as {
        token?: string
        poll_secret?: string
        bot_url?: string
        error?: string
      }
      if (!initRes.ok || !initData.token || !initData.poll_secret || !initData.bot_url) {
        throw new Error(initData.error || 'Не удалось начать вход через Telegram')
      }

      // Open native Telegram app ONCE; only fall back to https://t.me/ if the app did not leave foreground
      const nativeTgUrl = `tg://resolve?domain=Soundlex_bot&start=auth_${encodeURIComponent(initData.token)}`
      let appSwitched = false
      const onVis = (): void => {
        if (document.hidden) appSwitched = true
      }
      const onBlur = (): void => {
        appSwitched = true
      }
      document.addEventListener('visibilitychange', onVis)
      window.addEventListener('blur', onBlur)

      try {
        window.location.href = nativeTgUrl
      } catch {
        window.open(initData.bot_url, '_system')
      }
      setTimeout(() => {
        document.removeEventListener('visibilitychange', onVis)
        window.removeEventListener('blur', onBlur)
        if (!appSwitched && !document.hidden && get().pendingTelegram) {
          window.open(initData.bot_url, '_system')
        }
      }, 1800)

      set({ loading: false })

      const started = Date.now()
      tgPollTimer = setInterval(async () => {
        if (Date.now() - started > 180_000) {
          clearTgPoll()
          set({ pendingTelegram: false, error: 'Время ожидания входа через Telegram истекло' })
          return
        }
        try {
          const pollRes = await fetch(`${SOCIAL_AUTH_FUNCTION_URL}/telegram/poll`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: SUPABASE_PUBLISHABLE_KEY
            },
            body: JSON.stringify({ token: initData.token, poll_secret: initData.poll_secret })
          })
          const pollData = (await pollRes.json()) as {
            status?: string
            token_hash?: string
            error?: string
          }
          if (pollData.status === 'completed' && pollData.token_hash) {
            clearTgPoll()
            const { data: otpData, error: otpErr } = await supabase.auth.verifyOtp({
              token_hash: pollData.token_hash,
              type: 'magiclink'
            })
            if (otpErr || !otpData.user) {
              set({ pendingTelegram: false, error: otpErr?.message || 'Ошибка подтверждения Telegram' })
              return
            }
            const loaded = await fetchProfileAndFriends(otpData.user.id)
            set({ ...loaded, pendingTelegram: false, error: null })
            void useMobileStore.getState().syncWithCloud('merge').then((ok) => {
              if (ok) {
                void useMobileStore.getState().loadWave(undefined, true)
                void useMobileStore.getState().loadMixes(true)
              }
            })
          } else if (pollData.status === 'failed' || pollData.status === 'expired') {
            clearTgPoll()
            set({ pendingTelegram: false, error: pollData.error || 'Вход через Telegram отменён' })
          }
        } catch {
          // Transient poll failure
        }
      }, 2200)
    } catch (err) {
      clearTgPoll()
      set({
        loading: false,
        pendingTelegram: false,
        error: err instanceof Error ? err.message : 'Ошибка входа через Telegram'
      })
    }
  },

  signInWithOAuth: async (provider) => {
    set({ error: null })
    try {
      const isNative = Capacitor.isNativePlatform()
      const redirectTo = isNative
        ? 'soundlex://auth/callback'
        : `${window.location.origin}${window.location.pathname}`

      if (provider === 'google' || provider === 'discord') {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo,
            skipBrowserRedirect: true
          }
        })
        if (error || !data?.url) {
          set({ error: error?.message || `Не удалось открыть вход через ${provider}` })
          return
        }
        if (isNative) {
          window.open(data.url, '_system')
        } else {
          window.location.href = data.url
        }
        return
      }

      // Yandex / VK via Soundlex social-auth edge function
      const initRes = await fetch(`${SOCIAL_AUTH_FUNCTION_URL}/${provider}/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY
        },
        body: JSON.stringify({ mode: 'login', redirect_to: redirectTo })
      })
      const initData = (await initRes.json().catch(() => ({}))) as { url?: string; error?: string }
      if (initData.url) {
        if (isNative) {
          window.open(initData.url, '_system')
        } else {
          window.location.href = initData.url
        }
      } else {
        set({ error: initData.error || `Для ${provider.toUpperCase()} используйте вход по @username или Telegram` })
      }
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Ошибка внешнего входа' })
    }
  },

  signOut: async () => {
    clearTgPoll()
    await supabase.auth.signOut().catch(() => {})
    set({ profile: null, friends: [], pendingTelegram: false, error: null })
  }
}))
