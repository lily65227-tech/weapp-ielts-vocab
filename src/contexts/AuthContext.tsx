import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/client/supabase'
import { getDeviceId } from '@/db/api'

export interface AuthContextValue {
  /** 已登录用户（邮箱注册）；匿名态下为 null */
  user: User | null
  /** 用户资料（来自 profiles 表或 user metadata）；匿名态下为 null */
  profile: { email: string } | null
  /** 是否仍在初始化（避免首屏闪烁） */
  loading: boolean
  /** 邮箱 + 密码登录 */
  signInWithUsername: (email: string, password: string) => Promise<{ error: string | null }>
  /** 邮箱 + 密码注册 */
  signUpWithUsername: (email: string, password: string) => Promise<{ error: string | null }>
  /** 退出登录 */
  signOut: () => Promise<void>
  /** 设备 ID（匿名态下用于数据绑定） */
  deviceId: string
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<{ email: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [deviceId, setDeviceId] = useState('')

  useEffect(() => {
    getDeviceId().then(setDeviceId).catch(() => setDeviceId(''))

    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setProfile(data.session?.user ? { email: data.session.user.email ?? '' } : null)
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setProfile(session?.user ? { email: session.user.email ?? '' } : null)
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  const signInWithUsername = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : null }
  }

  const signUpWithUsername = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password })
    return { error: error ? error.message : null }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithUsername,
        signUpWithUsername,
        signOut,
        deviceId,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
