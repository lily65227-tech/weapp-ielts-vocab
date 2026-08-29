import { createClient } from '@supabase/supabase-js'

/**
 * Supabase 客户端单例。
 * 凭证通过构建期环境变量注入（见 .env.example 与 project.config.json 的 defineConstants）。
 * 本地未配置时会得到一个空客户端，页面在调用 supabase 时给出友好提示。
 */
const supabaseUrl = process.env.SUPABASE_URL ?? ''
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY ?? ''

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
})

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)
