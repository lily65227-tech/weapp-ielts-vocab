import { useEffect } from 'react'
import Taro from '@tarojs/taro'

/**
 * Taro 自定义 TabBar 兼容 Hook：
 * 在开启自定义 tabBar 的页面挂载时，给 document.body 追加页面级 class，
 * 便于在 app.scss 中对 tabBar 容器做样式控制。
 */
export function useTabBarPageClass(className: string) {
  useEffect(() => {
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.add(className)
      return () => {
        document.body.classList.remove(className)
      }
    }
    // 非 H5 环境（微信小程序）无需处理
    return undefined
  }, [className])

  return null
}

export default useTabBarPageClass
