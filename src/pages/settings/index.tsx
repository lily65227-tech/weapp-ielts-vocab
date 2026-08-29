import React, { useCallback, useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { EBBINGHAUS_INTERVALS } from '@/db/types'
import { getUserSettings, upsertUserSettings, getDeviceId } from '@/db/api'

const SettingsPage: React.FC = () => {
  const [dailyNew, setDailyNew] = useState('10')
  const [dailyReview, setDailyReview] = useState('20')
  const [saving, setSaving] = useState(false)
  const deviceId = useRef(getDeviceId()).current

  const loadSettings = useCallback(async () => {
    const s = await getUserSettings(deviceId)
    setDailyNew(String(s.daily_new_words))
    setDailyReview(String(s.daily_review_words))
  }, [deviceId])

  useEffect(() => { loadSettings() }, [loadSettings])

  const handleSave = async () => {
    const newCount = parseInt(dailyNew, 10)
    const reviewCount = parseInt(dailyReview, 10)
    if (!newCount || newCount < 1 || newCount > 100) {
      Taro.showToast({ title: '每日新词数量请设置 1~100', icon: 'none' })
      return
    }
    if (!reviewCount || reviewCount < 1 || reviewCount > 200) {
      Taro.showToast({ title: '每日复习数量请设置 1~200', icon: 'none' })
      return
    }
    setSaving(true)
    await upsertUserSettings(deviceId, newCount, reviewCount)
    setSaving(false)
    Taro.showToast({ title: '设置已保存', icon: 'success' })
    setTimeout(() => Taro.navigateBack(), 1000)
  }

  const intervals = EBBINGHAUS_INTERVALS
  const stageLabels = ['第1次', '第2次', '第3次', '第4次', '第5次', '第6次']

  return (
    <div className="min-h-screen bg-background">
      {/* 顶部说明区 */}
      <div className="bg-gradient-primary px-5 pt-6 pb-10">
        <div className="flex items-center gap-3 mb-2">
          <div className="i-mdi-cog-outline text-4xl text-primary-foreground" />
          <p className="text-primary-foreground text-2xl font-bold">学习计划设置</p>
        </div>
        <p className="text-primary-foreground/80 text-xl leading-relaxed">
          合理设置每日学习量，配合艾宾浩斯复习曲线，科学巩固词汇记忆
        </p>
      </div>

      <div className="px-4 -mt-5 flex flex-col gap-4">
        {/* 每日新词设置 */}
        <div className="bg-card rounded-xl shadow-elegant p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="i-mdi-book-plus-outline text-3xl text-primary" />
            <span className="text-foreground text-2xl font-semibold">每日新词数量</span>
          </div>
          <div className="border-2 border-input rounded-xl px-4 py-3 bg-background overflow-hidden">
            <input
              className="w-full text-2xl text-foreground bg-transparent outline-none"
              value={dailyNew}
              onInput={(e) => {
                const ev = e as any
                setDailyNew(ev.detail?.value ?? ev.target?.value ?? '')
              }}
              placeholder="建议 5~20"
            />
          </div>
          <div className="flex items-center gap-3 mt-3 flex-wrap">
            {[5, 10, 15, 20].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setDailyNew(String(n))}
                className={`px-4 py-2 rounded-lg text-xl font-semibold transition ${
                  dailyNew === String(n)
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-accent text-foreground'
                }`}
              >
                {n}词
              </button>
            ))}
          </div>
          <p className="text-muted-foreground text-xl mt-3">建议初学者每天学习 10 个新词</p>
        </div>

        {/* 每日复习数量设置 */}
        <div className="bg-card rounded-xl shadow-elegant p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="i-mdi-refresh text-3xl text-primary" />
            <span className="text-foreground text-2xl font-semibold">每日复习数量</span>
          </div>
          <div className="border-2 border-input rounded-xl px-4 py-3 bg-background overflow-hidden">
            <input
              className="w-full text-2xl text-foreground bg-transparent outline-none"
              value={dailyReview}
              onInput={(e) => {
                const ev = e as any
                setDailyReview(ev.detail?.value ?? ev.target?.value ?? '')
              }}
              placeholder="建议 20~50"
            />
          </div>
          <div className="flex items-center gap-3 mt-3 flex-wrap">
            {[10, 20, 30, 50].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setDailyReview(String(n))}
                className={`px-4 py-2 rounded-lg text-xl font-semibold transition ${
                  dailyReview === String(n)
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-accent text-foreground'
                }`}
              >
                {n}词
              </button>
            ))}
          </div>
          <p className="text-muted-foreground text-xl mt-3">每日复习量建议为新词量的 2 倍</p>
        </div>

        {/* 艾宾浩斯曲线说明 */}
        <div className="bg-card rounded-xl shadow-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="i-mdi-chart-bell-curve text-3xl text-primary" />
            <span className="text-foreground text-2xl font-semibold">艾宾浩斯复习计划</span>
          </div>
          <p className="text-muted-foreground text-xl mb-4 leading-relaxed">
            加入生词本的单词将自动按照科学的遗忘曲线安排 6 次复习，30 天内彻底掌握
          </p>
          <div className="flex flex-col gap-2">
            {stageLabels.map((label, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                  i === 0 ? 'bg-destructive' :
                  i === 1 ? 'bg-primary' :
                  i < 4 ? 'bg-primary/70' : 'bg-success'
                }`}>
                  <span className="text-primary-foreground text-xl font-bold">{i + 1}</span>
                </div>
                <div className="flex items-center gap-2 flex-1">
                  <span className="text-foreground text-xl font-semibold">{label}</span>
                  <div className="flex-1 h-px bg-border" />
                  <span className="text-muted-foreground text-xl">第 {intervals[i]} 天后</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 p-3 bg-accent rounded-lg">
            <div className="flex items-start gap-2">
              <div className="i-mdi-information-outline text-2xl text-primary flex-shrink-0 mt-0.5" />
              <p className="text-muted-foreground text-xl leading-relaxed">
                记住则进入下一阶段，忘记则从第 1 天重新开始，直至完成 6 次后标记为「已掌握」
              </p>
            </div>
          </div>
        </div>

        {/* 保存按钮 */}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={`flex items-center justify-center leading-none py-4 rounded-xl text-2xl font-semibold mb-6 transition ${
            saving ? 'bg-muted text-muted-foreground' : 'bg-gradient-primary text-primary-foreground shadow-elegant'
          }`}
        >
          {saving ? (
            <div className="flex items-center gap-2">
              <div className="i-mdi-loading text-2xl animate-spin" />
              <span>保存中...</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="i-mdi-content-save-outline text-2xl text-primary-foreground" />
              <span>保存设置</span>
            </div>
          )}
        </button>
      </div>
    </div>
  )
}

export default SettingsPage
