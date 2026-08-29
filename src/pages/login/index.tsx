import React, { useState } from 'react'
import Taro from '@tarojs/taro'
import { useAuth } from '@/contexts/AuthContext'
import { STORAGE_KEY_REDIRECT_PATH } from '@/components/RouteGuard'

type Mode = 'login' | 'register'

const LoginPage: React.FC = () => {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [loading, setLoading] = useState(false)
  const { signInWithUsername, signUpWithUsername } = useAuth()

  const handleSubmit = async () => {
    const trimEmail = email.trim()
    const trimPass = password.trim()
    if (!trimEmail) { Taro.showToast({ title: '请输入邮箱', icon: 'none' }); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimEmail)) {
      Taro.showToast({ title: '请输入正确的邮箱格式', icon: 'none' }); return
    }
    if (!trimPass) { Taro.showToast({ title: '请输入密码', icon: 'none' }); return }
    if (mode === 'register' && trimPass.length < 6) {
      Taro.showToast({ title: '密码至少6位', icon: 'none' }); return
    }
    if (mode === 'register' && !agreed) {
      Taro.showToast({ title: '请先阅读并同意用户协议', icon: 'none' }); return
    }

    setLoading(true)
    // 使用 @miaoda.com 模拟邮箱登录（email字段存真实邮箱，username=email）
    const username = trimEmail.replace('@', '_at_').replace(/\./g, '_dot_')

    let result: { error: Error | null }
    if (mode === 'login') {
      result = await signInWithUsername(username, trimPass)
    } else {
      result = await signUpWithUsername(username, trimPass)
    }
    setLoading(false)

    if (result.error) {
      const msg = result.error.message || ''
      if (msg.includes('Invalid login credentials')) {
        Taro.showToast({ title: '邮箱或密码错误', icon: 'none' })
      } else if (msg.includes('already registered') || msg.includes('already been registered')) {
        Taro.showToast({ title: '该邮箱已注册，请直接登录', icon: 'none' })
      } else {
        Taro.showToast({ title: msg || '操作失败', icon: 'none' })
      }
      return
    }

    // 登录成功，跳转
    const redirectPath = Taro.getStorageSync(STORAGE_KEY_REDIRECT_PATH) || ''
    Taro.removeStorageSync(STORAGE_KEY_REDIRECT_PATH)

    if (redirectPath && redirectPath !== '/pages/login/index') {
      const tabBarPaths = ['/pages/index/index', '/pages/wordbook/index']
      const normalized = redirectPath.startsWith('/') ? redirectPath : `/${redirectPath}`
      if (tabBarPaths.some(p => normalized.includes(p))) {
        Taro.switchTab({ url: normalized })
      } else {
        Taro.redirectTo({ url: normalized })
      }
    } else {
      Taro.switchTab({ url: '/pages/index/index' })
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* 顶部 Hero */}
      <div className="bg-gradient-primary px-6 pt-16 pb-14 flex flex-col items-center">
        <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center mb-4">
          <div className="i-mdi-book-open-variant text-5xl text-primary-foreground" />
        </div>
        <p className="text-primary-foreground text-3xl font-bold">雅思词汇</p>
        <p className="text-primary-foreground/70 text-xl mt-1">IELTS Vocabulary</p>
      </div>

      {/* 表单卡片 */}
      <div className="px-4 -mt-6 flex flex-col gap-4">
        <div className="bg-card rounded-xl shadow-elegant p-6">
          {/* 登录/注册切换 */}
          <div className="flex gap-1 p-1 bg-muted rounded-lg mb-6">
            {(['login', 'register'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 flex items-center justify-center leading-none py-3 rounded-md text-2xl font-semibold transition ${
                  mode === m ? 'bg-primary text-primary-foreground shadow-card' : 'text-muted-foreground'
                }`}
              >
                {m === 'login' ? '登录' : '注册'}
              </button>
            ))}
          </div>

          {/* 邮箱 */}
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-foreground text-xl font-semibold mb-2">邮箱</p>
              <div className="border-2 border-input rounded-xl px-4 py-3 bg-background overflow-hidden">
                <input
                  className="w-full text-2xl text-foreground bg-transparent outline-none"
                  placeholder="请输入邮箱地址"
                  value={email}
                  onInput={(e) => {
                    const ev = e as any
                    setEmail(ev.detail?.value ?? ev.target?.value ?? '')
                  }}
                />
              </div>
            </div>

            {/* 密码 */}
            <div>
              <p className="text-foreground text-xl font-semibold mb-2">密码</p>
              <div className="border-2 border-input rounded-xl px-4 py-3 bg-background overflow-hidden">
                <input
                  className="w-full text-2xl text-foreground bg-transparent outline-none"
                  placeholder={mode === 'register' ? '至少6位密码' : '请输入密码'}
                  value={password}
                  type="password"
                  onInput={(e) => {
                    const ev = e as any
                    setPassword(ev.detail?.value ?? ev.target?.value ?? '')
                  }}
                />
              </div>
            </div>

            {/* 用户协议（注册时显示） */}
            {mode === 'register' && (
              <div className="flex items-center gap-2" onClick={() => setAgreed(!agreed)}>
                <div className={`w-6 h-6 rounded border-2 flex items-center justify-center flex-shrink-0 transition ${agreed ? 'bg-primary border-primary' : 'border-border'}`}>
                  {agreed && <div className="i-mdi-check text-xl text-primary-foreground" />}
                </div>
                <div className="flex flex-wrap gap-0">
                  <span className="text-muted-foreground text-xl">我已阅读并同意</span>
                  <span className="text-primary text-xl">《用户协议》</span>
                  <span className="text-muted-foreground text-xl">和</span>
                  <span className="text-primary text-xl">《隐私政策》</span>
                </div>
              </div>
            )}

            {/* 提交按钮 */}
            <button
              type="button"
              onClick={handleSubmit}
              className={`flex items-center justify-center leading-none py-4 rounded-xl text-2xl font-semibold mt-2 transition ${
                loading ? 'bg-muted text-muted-foreground' : 'bg-gradient-primary text-primary-foreground shadow-elegant'
              }`}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="i-mdi-loading text-2xl animate-spin" />
                  <span>{mode === 'login' ? '登录中...' : '注册中...'}</span>
                </div>
              ) : (
                <span>{mode === 'login' ? '登录' : '注册账号'}</span>
              )}
            </button>

            {/* 切换提示 */}
            <div className="flex items-center justify-center gap-2 mt-1">
              <span className="text-muted-foreground text-xl">
                {mode === 'login' ? '还没有账号？' : '已有账号？'}
              </span>
              <span className="text-primary text-xl font-semibold" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
                {mode === 'login' ? '立即注册' : '去登录'}
              </span>
            </div>
          </div>
        </div>

        {/* 提示 */}
        <div className="bg-accent rounded-xl p-4">
          <div className="flex items-start gap-3">
            <div className="i-mdi-information-outline text-2xl text-primary flex-shrink-0 mt-0.5" />
            <p className="text-muted-foreground text-xl leading-relaxed">
              注册登录后，您的学习记录和生词本将与账号绑定，多设备数据同步保存
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default LoginPage
