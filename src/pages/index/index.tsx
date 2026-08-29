import React, { useCallback, useEffect, useRef, useState } from 'react'
import Taro, { useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import {
  fetchVocabularyCount,
  getUserProgress,
  fetchWordBook,
  getDeviceId,
  fetchTodayReviewCount,
  getUserSettings,
} from '@/db/api'
import { useAuth } from '@/contexts/AuthContext'
import { withRouteGuard } from '@/components/RouteGuard'

const HomePage: React.FC = () => {
  const [totalWords, setTotalWords] = useState(0)
  const [learnedCount, setLearnedCount] = useState(0)
  const [wordbookCount, setWordbookCount] = useState(0)
  const [todayReviewCount, setTodayReviewCount] = useState(0)
  const [dailyNew, setDailyNew] = useState(10)
  const [dailyReview, setDailyReview] = useState(20)
  const [loading, setLoading] = useState(true)
  const deviceId = useRef(getDeviceId()).current
  const { user, profile, signOut } = useAuth()
  const userId = user?.id || deviceId

  useShareAppMessage(() => ({
    title: `我今日学了 ${learnedCount} 个雅思单词，一起来背单词吧！`,
    path: '/pages/index/index',
  }))
  useShareTimeline(() => ({ title: '雅思词汇 - 高效背单词' }))

  const loadStats = useCallback(async () => {
    setLoading(true)
    const [total, progress, wordbook, reviewCount, settings] = await Promise.all([
      fetchVocabularyCount(),
      getUserProgress(userId),
      fetchWordBook(userId, 1000, 0),
      fetchTodayReviewCount(userId),
      getUserSettings(userId),
    ])
    setTotalWords(total)
    setLearnedCount(progress?.current_word_index || 0)
    setWordbookCount(wordbook.length)
    setTodayReviewCount(reviewCount)
    setDailyNew(settings.daily_new_words)
    setDailyReview(settings.daily_review_words)
    setLoading(false)
  }, [userId])

  useEffect(() => { loadStats() }, [loadStats])
  Taro.useDidShow(() => { loadStats() })

  const goLearnNew = () => Taro.navigateTo({ url: '/pages/learn/index?mode=new' })
  const goReview = () => {
    if (todayReviewCount === 0) { Taro.showToast({ title: '今日暂无复习任务', icon: 'none' }); return }
    Taro.navigateTo({ url: '/pages/learn/index?mode=review' })
  }
  const goWordBook = () => Taro.switchTab({ url: '/pages/wordbook/index' })
  const goSettings = () => Taro.navigateTo({ url: '/pages/settings/index' })
  const handleSignOut = async () => {
    Taro.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      confirmText: '退出',
      success: async (res) => {
        if (res.confirm) {
          await signOut()
          Taro.reLaunch({ url: '/pages/login/index' })
        }
      },
    })
  }

  const percent = totalWords > 0 ? Math.round((learnedCount / totalWords) * 100) : 0
  const displayName = profile?.username || user?.email?.split('@')[0] || '学习者'

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="bg-gradient-primary px-6 pt-8 pb-14">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <div className="i-mdi-account text-2xl text-primary-foreground" />
            </div>
            <div>
              <p className="text-primary-foreground text-xl font-semibold">{displayName}</p>
              <p className="text-primary-foreground/60 text-xl">已学 {learnedCount} 词</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* 分享按钮 */}
            <button
              type="button"
              {...(Taro.getEnv() === 'WEAPP' ? { openType: 'share' } : {
                onClick: () => Taro.showToast({ title: '分享功能仅在微信小程序中可用', icon: 'none' })
              })}
              className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center"
            >
              <div className="i-mdi-share-variant text-2xl text-primary-foreground" />
            </button>
            <button type="button" onClick={handleSignOut}
              className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <div className="i-mdi-logout text-2xl text-primary-foreground" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="i-mdi-book-open-variant text-3xl text-primary-foreground" />
          <div>
            <p className="text-primary-foreground text-2xl font-bold leading-tight">雅思词汇</p>
            <p className="text-primary-foreground/70 text-xl">IELTS Vocabulary</p>
          </div>
        </div>
      </div>

      {/* 今日任务卡片 */}
      <div className="px-4 -mt-6">
        <div className="bg-card rounded-xl shadow-elegant p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="i-mdi-calendar-today text-3xl text-primary" />
            <span className="text-foreground text-2xl font-semibold">今日学习任务</span>
            <button type="button" onClick={goSettings}
              className="ml-auto w-8 h-8 rounded-full bg-muted flex items-center justify-center">
              <div className="i-mdi-cog-outline text-xl text-muted-foreground" />
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-4">
              <div className="i-mdi-loading text-3xl text-primary animate-spin" />
            </div>
          ) : (
            <div className="flex gap-3 mb-4">
              <div className="flex-1 rounded-lg bg-gradient-primary p-4 text-center shadow-card">
                <p className="text-primary-foreground text-4xl font-bold">{dailyNew}</p>
                <p className="text-primary-foreground/80 text-xl mt-1">今日新词</p>
              </div>
              <div className={`flex-1 rounded-lg p-4 text-center shadow-card ${todayReviewCount > 0 ? 'bg-destructive' : 'bg-muted'}`}>
                <p className={`text-4xl font-bold ${todayReviewCount > 0 ? 'text-destructive-foreground' : 'text-muted-foreground'}`}>
                  {todayReviewCount}
                </p>
                <p className={`text-xl mt-1 ${todayReviewCount > 0 ? 'text-destructive-foreground/80' : 'text-muted-foreground'}`}>
                  待复习
                </p>
              </div>
            </div>
          )}

          {/* 总进度条 */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-muted-foreground text-xl">总学习进度</span>
              <span className="text-primary text-xl font-semibold">{learnedCount} / {totalWords}</span>
            </div>
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-gradient-primary rounded-full transition" style={{ width: `${percent}%` }} />
            </div>
            <p className="text-right text-muted-foreground text-xl mt-1">{percent}%</p>
          </div>
        </div>
      </div>

      {/* 操作入口 */}
      <div className="px-4 mt-4 flex flex-col gap-3">
        {/* 学习新词 */}
        <div className="bg-card rounded-xl shadow-card overflow-hidden" onClick={goLearnNew}>
          <div className="bg-gradient-primary p-5 flex items-center justify-between">
            <div>
              <p className="text-primary-foreground text-2xl font-bold">学习新词</p>
              <p className="text-primary-foreground/75 text-xl mt-1">今日目标 {dailyNew} 个</p>
            </div>
            <div className="i-mdi-play-circle-outline text-5xl text-primary-foreground/80" />
          </div>
          <div className="px-5 py-3 flex items-center justify-between">
            <span className="text-muted-foreground text-xl">看图识词 · 拼写测试 · 词义解析</span>
            <div className="i-mdi-chevron-right text-2xl text-muted-foreground" />
          </div>
        </div>

        {/* 艾宾浩斯复习 */}
        <div className={`bg-card rounded-xl shadow-card overflow-hidden ${todayReviewCount === 0 ? 'opacity-60' : ''}`} onClick={goReview}>
          <div className={`p-5 flex items-center justify-between ${todayReviewCount > 0 ? 'border-l-4 border-destructive' : ''}`}>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg bg-destructive/15 flex items-center justify-center">
                <div className="i-mdi-chart-bell-curve text-3xl text-destructive" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-foreground text-2xl font-semibold">艾宾浩斯复习</p>
                  {todayReviewCount > 0 && (
                    <span className="px-2 py-0.5 bg-destructive rounded-full text-destructive-foreground text-xl font-bold">{todayReviewCount}</span>
                  )}
                </div>
                <p className="text-muted-foreground text-xl">
                  {todayReviewCount > 0 ? `今日 ${todayReviewCount} 个待复习` : '今日暂无复习任务'}
                </p>
              </div>
            </div>
            <div className="i-mdi-chevron-right text-2xl text-muted-foreground" />
          </div>
        </div>

        {/* 生词本 + 学习计划 并排 */}
        <div className="flex gap-3">
          <div className="flex-1 bg-card rounded-xl shadow-card p-4 flex items-center gap-3" onClick={goWordBook}>
            <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center">
              <div className="i-mdi-book-bookmark text-2xl text-primary" />
            </div>
            <div>
              <p className="text-foreground text-xl font-semibold">生词本</p>
              <p className="text-muted-foreground text-xl">{wordbookCount} 个</p>
            </div>
          </div>
          <div className="flex-1 bg-card rounded-xl shadow-card p-4 flex items-center gap-3" onClick={goSettings}>
            <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center">
              <div className="i-mdi-cog-outline text-2xl text-primary" />
            </div>
            <div>
              <p className="text-foreground text-xl font-semibold">学习计划</p>
              <p className="text-muted-foreground text-xl">{dailyNew}/{dailyReview}</p>
            </div>
          </div>
        </div>

        {/* 分享成果按钮 */}
        <div className="bg-card rounded-xl shadow-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center">
                <div className="i-mdi-share-variant text-2xl text-primary" />
              </div>
              <div>
                <p className="text-foreground text-xl font-semibold">分享给好友</p>
                <p className="text-muted-foreground text-xl">晒出今日学习成果</p>
              </div>
            </div>
            <button
              type="button"
              {...(Taro.getEnv() === 'WEAPP' ? { openType: 'share' } : {
                onClick: () => Taro.showToast({ title: '分享功能仅在微信小程序中可用', icon: 'none' })
              })}
              className="flex items-center justify-center leading-none px-5 py-3 bg-gradient-primary rounded-xl text-primary-foreground text-xl font-semibold shadow-card"
            >
              立即分享
            </button>
          </div>
        </div>
      </div>

      {/* 复习规则 */}
      <div className="px-4 mt-4 mb-8">
        <div className="bg-card rounded-xl shadow-card p-4">
          <p className="text-foreground text-xl font-semibold mb-3">艾宾浩斯复习规则</p>
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="i-mdi-check-circle text-2xl text-success flex-shrink-0 mt-0.5" />
              <p className="text-foreground text-xl leading-relaxed">认识并拼写正确 → 进入下一复习阶段</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="i-mdi-close-circle text-2xl text-destructive flex-shrink-0 mt-0.5" />
              <p className="text-foreground text-xl leading-relaxed">不认识或拼写错误 → 重置，明天再复习</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="i-mdi-star-circle text-2xl text-primary flex-shrink-0 mt-0.5" />
              <p className="text-foreground text-xl leading-relaxed">6 次节点全部通过 → 标记为已掌握</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default withRouteGuard(HomePage)