import { useEffect, useState, type FC, type ComponentType } from 'react'
import Taro from '@tarojs/taro'
import { supabase } from '@/client/supabase'

/** 登录后回跳地址的存储 key */
export const STORAGE_KEY_REDIRECT_PATH = 'redirect_path_after_login'

/**
 * 路由守卫 HOC：包裹需要登录的页面。
 * 未登录时跳转登录页，并把当前页面路径存入 Storage，登录成功后回跳。
 */
export function withRouteGuard<P extends object>(Component: ComponentType<P>): FC<P> {
  const Guard: FC<P> = (props) => {
    const [ready, setReady] = useState(false)

    useEffect(() => {
      let mounted = true
      supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return
        if (!data.session) {
          const current = Taro.getCurrentInstance().router?.path ?? ''
          if (current) Taro.setStorageSync(STORAGE_KEY_REDIRECT_PATH, current)
          Taro.redirectTo({ url: '/pages/login/index' })
        } else {
          setReady(true)
        }
      })
      return () => {
        mounted = false
      }
    }, [])

    if (!ready) return <></>
    return <Component {...(props as P)} />
  }

  Guard.displayName = `withRouteGuard(${Component.displayName || Component.name || 'Component'})`
  return Guard
}
