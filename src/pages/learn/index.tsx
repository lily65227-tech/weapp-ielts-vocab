import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Taro, { useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { Image } from '@tarojs/components'
import type { Vocabulary, ReviewSchedule } from '@/db/types'
import {
  fetchVocabularyByIndex,
  fetchVocabularyCount,
  getUserProgress,
  upsertUserProgress,
  addToWordBook,
  getDeviceId,
  getWordAudioUrl,
  fetchTodayReviews,
  updateReviewResult,
  getUserSettings,
} from '@/db/api'
import { useAuth } from '@/contexts/AuthContext'
import { withRouteGuard } from '@/components/RouteGuard'

// 学习步骤：step1=看图识词, step1_hint=例句提示, step2=拼写测试, step3=词汇详解
type Step = 'step1' | 'step1_hint' | 'step2' | 'step3'

const LearnPage: React.FC = () => {
  const mode = useMemo(() => {
    const p = Taro.getCurrentInstance().router?.params?.mode
    return p === 'review' ? 'review' : 'new'
  }, [])

  const [vocab, setVocab] = useState<Vocabulary | null>(null)
  const [wordIndex, setWordIndex] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [step, setStep] = useState<Step>('step1')
  const [loading, setLoading] = useState(true)
  const [spellInput, setSpellInput] = useState('')
  const [spellResult, setSpellResult] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [shakeInput, setShakeInput] = useState(false)
  const [fadeKey, setFadeKey] = useState(0)
  const [reviewList, setReviewList] = useState<ReviewSchedule[]>([])
  const [reviewIndex, setReviewIndex] = useState(0)
  const [currentRemembered, setCurrentRemembered] = useState(true)
  const deviceId = useRef(getDeviceId()).current
  const { user } = useAuth()
  const userId = user?.id || deviceId
  const audioCtx = useRef<Taro.InnerAudioContext | null>(null)

  useShareAppMessage(() => ({
    title: `我在用雅思词汇小程序背单词，今天已学 ${wordIndex + 1} 个单词！`,
    path: '/pages/index/index',
  }))
  useShareTimeline(() => ({ title: '雅思词汇 - 高效背单词' }))

  // ── 发音（用户手动触发）──────────────────────────────────
  const playAudio = useCallback((word: string) => {
    try {
      audioCtx.current?.stop()
      audioCtx.current?.destroy()
      Taro.setInnerAudioOption({ speakerOn: true, obeyMuteSwitch: false } as any)
      const ctx = Taro.createInnerAudioContext()
      ctx.src = getWordAudioUrl(word)
      ctx.autoplay = true
      ctx.onError(() => Taro.showToast({ title: '发音加载失败', icon: 'none' }))
      audioCtx.current = ctx
    } catch {
      Taro.showToast({ title: '发音加载失败', icon: 'none' })
    }
  }, [])

  // ── 加载单词（不自动播放）────────────────────────────────
  const loadWord = useCallback(async (w: Vocabulary) => {
    setVocab(w)
    setStep('step1')
    setSpellInput('')
    setSpellResult('idle')
    setCurrentRemembered(true)
    setFadeKey(k => k + 1)
    setLoading(false)
    // 不自动发音
  }, [])

  const loadInitial = useCallback(async () => {
    setLoading(true)
    if (mode === 'review') {
      const [settings, reviews] = await Promise.all([
        getUserSettings(userId),
        fetchTodayReviews(userId, 200),
      ])
      const limit = Math.min(reviews.length, settings.daily_review_words)
      const list = reviews.slice(0, limit)
      setReviewList(list)
      setTotalCount(list.length)
      setReviewIndex(0)
      if (list.length === 0) { setLoading(false); return }
      await loadWord(list[0].vocabulary!)
    } else {
      const [count, progress, settings] = await Promise.all([
        fetchVocabularyCount(),
        getUserProgress(userId),
        getUserSettings(userId),
      ])
      const startIdx = progress?.current_word_index || 0
      setTotalCount(settings.daily_new_words)
      setWordIndex(startIdx)
      const word = await fetchVocabularyByIndex(startIdx)
      if (word) await loadWord(word)
      else setLoading(false)
    }
  }, [userId, mode, loadWord])

  useEffect(() => {
    loadInitial()
    return () => { audioCtx.current?.destroy() }
  }, [loadInitial])

  // ── 步骤1：看图识词 ──────────────────────────────────────
  const handleKnow = () => { setStep('step1_hint'); setFadeKey(k => k + 1) }
  const handleDontKnow = () => { setStep('step1_hint'); setFadeKey(k => k + 1) }

  // ── 步骤1_hint：例句提示 ──────────────────────────────────
  const handleHintKnow = () => { setStep('step2'); setFadeKey(k => k + 1) }
  const handleHintDontKnow = async () => {
    setCurrentRemembered(false)
    if (vocab) {
      await addToWordBook(userId, vocab.id)
      Taro.showToast({ title: '已加入生词本', icon: 'success', duration: 1200 })
    }
    setStep('step3'); setFadeKey(k => k + 1)
  }

  // ── 步骤2：拼写测试 ──────────────────────────────────────
  const handleSpellSubmit = async () => {
    if (!spellInput.trim()) {
      Taro.showToast({ title: '请输入单词拼写', icon: 'none' }); return
    }
    const correct = spellInput.trim().toLowerCase() === vocab?.word.toLowerCase()
    setSpellResult(correct ? 'correct' : 'wrong')
    if (!correct) {
      setCurrentRemembered(false)
      setShakeInput(true)
      setTimeout(() => setShakeInput(false), 500)
      if (vocab) await addToWordBook(userId, vocab.id)
      setTimeout(() => { setStep('step3'); setFadeKey(k => k + 1) }, 1000)
    } else {
      setTimeout(() => { setStep('step3'); setFadeKey(k => k + 1) }, 800)
    }
  }

  // ── 步骤3：下一个单词 ────────────────────────────────────
  const handleNextWord = async () => {
    if (mode === 'review') {
      if (vocab) await updateReviewResult(userId, vocab.id, currentRemembered)
      const nextIdx = reviewIndex + 1
      if (nextIdx >= reviewList.length) {
        Taro.showModal({
          title: '复习完成',
          content: '今日复习任务已全部完成！',
          confirmText: '返回首页',
          showCancel: false,
          success: () => Taro.switchTab({ url: '/pages/index/index' }),
        })
        return
      }
      setReviewIndex(nextIdx)
      await loadWord(reviewList[nextIdx].vocabulary!)
    } else {
      const nextIndex = wordIndex + 1
      await upsertUserProgress(userId, nextIndex)
      const totalVocab = await fetchVocabularyCount()
      if (nextIndex >= totalVocab) {
        Taro.showModal({
          title: '全部完成',
          content: '已学完所有词汇！',
          confirmText: '去生词本',
          cancelText: '返回首页',
          success: (res) => {
            if (res.confirm) Taro.switchTab({ url: '/pages/wordbook/index' })
            else Taro.switchTab({ url: '/pages/index/index' })
          },
        })
        return
      }
      setWordIndex(nextIndex)
      const word = await fetchVocabularyByIndex(nextIndex)
      if (word) await loadWord(word)
      else Taro.switchTab({ url: '/pages/index/index' })
    }
  }

  // ── 渲染：加载中 ─────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="i-mdi-loading text-5xl text-primary animate-spin" />
          <p className="text-muted-foreground text-2xl">加载中...</p>
        </div>
      </div>
    )
  }

  if (!vocab) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 gap-5">
        <div className="i-mdi-check-circle-outline text-7xl text-primary" />
        <p className="text-foreground text-2xl font-semibold text-center">
          {mode === 'review' ? '今日暂无复习任务' : '今日新词已完成'}
        </p>
        <button
          type="button"
          onClick={() => Taro.switchTab({ url: '/pages/index/index' })}
          className="flex items-center justify-center leading-none px-8 py-4 bg-gradient-primary rounded-xl text-primary-foreground text-2xl font-semibold shadow-elegant"
        >
          返回首页
        </button>
      </div>
    )
  }

  const reviewStageLabel = mode === 'review' && reviewList[reviewIndex]
    ? `第${reviewList[reviewIndex].review_stage + 1}次复习`
    : null

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* 顶部进度条 */}
      <div className="bg-card px-5 pt-4 pb-3 shadow-card sticky top-0 z-10">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded text-xl font-semibold ${mode === 'review' ? 'bg-destructive/15 text-destructive' : 'bg-accent text-primary'}`}>
              {mode === 'review' ? '复习模式' : '新词学习'}
            </span>
            {reviewStageLabel && <span className="text-muted-foreground text-xl">{reviewStageLabel}</span>}
          </div>
          <span className="text-primary text-xl font-semibold">
            {mode === 'review' ? reviewIndex + 1 : wordIndex + 1} / {totalCount || '?'}
          </span>
        </div>
        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-primary rounded-full transition"
            style={{ width: totalCount > 0 ? `${Math.round(((mode === 'review' ? reviewIndex + 1 : 1) / totalCount) * 100)}%` : '5%' }}
          />
        </div>
        {/* 步骤指示 */}
        <div className="flex items-center justify-center gap-2 mt-3">
          {(['step1', 'step2', 'step3'] as const).map((s, i) => {
            const labels = ['看图识词', '拼写测试', '词义详解']
            const isActive = step === s || (step === 'step1_hint' && i === 0)
            const isDone = (i === 0 && (step === 'step2' || step === 'step3')) || (i === 1 && step === 'step3')
            return (
              <div key={s} className="flex items-center gap-1">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center transition ${isDone ? 'bg-success' : isActive ? 'bg-primary' : 'bg-muted'}`}>
                  {isDone
                    ? <div className="i-mdi-check text-xl text-primary-foreground" />
                    : <span className={`text-xl font-bold ${isActive ? 'text-primary-foreground' : 'text-muted-foreground'}`}>{i + 1}</span>}
                </div>
                <span className={`text-xl transition ${isActive ? 'text-primary font-semibold' : isDone ? 'text-success' : 'text-muted-foreground'}`}>{labels[i]}</span>
                {i < 2 && <div className="i-mdi-chevron-right text-xl text-muted-foreground" />}
              </div>
            )
          })}
        </div>
      </div>

      {/* 内容区 */}
      <div className="flex-1 px-4 py-4 fade-in" key={fadeKey}>

        {/* ── 步骤1：看图识词（不显示音标，手动点击发音）── */}
        {step === 'step1' && (
          <div className="flex flex-col gap-4">
            {/* 配图 */}
            <div className="bg-card rounded-xl overflow-hidden shadow-card">
              {vocab.image_url ? (
                <Image src={vocab.image_url} mode="aspectFill" className="w-full" style={{ height: '56vw' }} />
              ) : (
                <div className="w-full bg-gradient-subtle flex items-center justify-center" style={{ height: '56vw' }}>
                  <div className="i-mdi-image-off-outline text-6xl text-muted-foreground" />
                </div>
              )}
            </div>

            {/* 发音按钮（手动触发）*/}
            <div className="bg-card rounded-xl p-4 shadow-card flex items-center justify-between">
              <div>
                <p className="text-foreground text-2xl font-semibold">点击播放发音</p>
                <p className="text-muted-foreground text-xl mt-1">根据发音和图片判断是否认识</p>
              </div>
              <button
                type="button"
                onClick={() => playAudio(vocab.word)}
                className="w-14 h-14 rounded-full bg-gradient-primary flex items-center justify-center shadow-elegant"
              >
                <div className="i-mdi-volume-high text-4xl text-primary-foreground" />
              </button>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleDontKnow}
                className="flex-1 flex items-center justify-center leading-none py-4 border-2 border-destructive rounded-xl"
              >
                <div className="flex items-center gap-2">
                  <div className="i-mdi-close-circle-outline text-3xl text-destructive" />
                  <span className="text-destructive text-2xl font-semibold">不认识</span>
                </div>
              </button>
              <button
                type="button"
                onClick={handleKnow}
                className="flex-1 flex items-center justify-center leading-none py-4 bg-gradient-primary rounded-xl shadow-elegant"
              >
                <div className="flex items-center gap-2">
                  <div className="i-mdi-check-circle-outline text-3xl text-primary-foreground" />
                  <span className="text-primary-foreground text-2xl font-semibold">认识</span>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ── 步骤1_hint：例句提示（只显示英文，无中文无音标）── */}
        {step === 'step1_hint' && (
          <div className="flex flex-col gap-4 fade-in">
            <div className="bg-card rounded-xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-3">
                <div className="i-mdi-lightbulb-on-outline text-3xl text-primary" />
                <span className="text-foreground text-2xl font-semibold">例句提示</span>
              </div>
              {vocab.example_sentence ? (
                <p className="text-foreground text-2xl leading-relaxed italic">
                  {vocab.example_sentence.replace(new RegExp(vocab.word, 'gi'), '________')}
                </p>
              ) : (
                <p className="text-muted-foreground text-xl">暂无例句</p>
              )}
              {/* 不显示中文翻译，不显示音标 */}
            </div>

            <div className="bg-card rounded-xl p-4 shadow-card flex items-center justify-between">
              <p className="text-muted-foreground text-xl">结合例句，重新判断</p>
              <button
                type="button"
                onClick={() => playAudio(vocab.word)}
                className="w-12 h-12 rounded-full bg-accent flex items-center justify-center"
              >
                <div className="i-mdi-volume-high text-3xl text-primary" />
              </button>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleHintDontKnow}
                className="flex-1 flex flex-col items-center justify-center leading-none py-4 border-2 border-destructive rounded-xl"
              >
                <div className="flex items-center gap-2">
                  <div className="i-mdi-close-circle-outline text-3xl text-destructive" />
                  <span className="text-destructive text-2xl font-semibold">不认识</span>
                </div>
                <p className="text-destructive/60 text-xl mt-1">加入生词本</p>
              </button>
              <button
                type="button"
                onClick={handleHintKnow}
                className="flex-1 flex items-center justify-center leading-none py-4 bg-gradient-primary rounded-xl shadow-elegant"
              >
                <div className="flex items-center gap-2">
                  <div className="i-mdi-check-circle-outline text-3xl text-primary-foreground" />
                  <span className="text-primary-foreground text-2xl font-semibold">认识</span>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ── 步骤2：拼写测试（无任何提示）── */}
        {step === 'step2' && (
          <div className="flex flex-col gap-5 fade-in">
            <div className="bg-card rounded-xl p-5 shadow-card">
              <div className="flex items-center gap-3 mb-2">
                <div className="i-mdi-pencil-box-outline text-3xl text-primary" />
                <span className="text-foreground text-2xl font-semibold">拼写测试</span>
              </div>
              <p className="text-muted-foreground text-xl">请拼写出刚才听到的单词</p>
            </div>

            <div className={shakeInput ? 'shake' : ''}>
              <div className={`border-2 rounded-xl px-4 py-4 bg-card overflow-hidden transition ${
                spellResult === 'correct' ? 'border-success' : spellResult === 'wrong' ? 'border-destructive' : 'border-input'
              }`}>
                <input
                  className="w-full text-2xl text-foreground bg-transparent outline-none tracking-widest"
                  placeholder="输入英文单词..."
                  value={spellInput}
                  onInput={(e) => {
                    const ev = e as any
                    setSpellInput(ev.detail?.value ?? ev.target?.value ?? '')
                  }}
                  disabled={spellResult !== 'idle'}
                />
              </div>
              {spellResult === 'correct' && (
                <div className="flex items-center gap-2 mt-2 fade-in">
                  <div className="i-mdi-check-circle text-2xl text-success" />
                  <span className="text-success text-xl font-semibold">拼写正确！</span>
                </div>
              )}
              {spellResult === 'wrong' && (
                <div className="mt-2 fade-in">
                  <div className="flex items-center gap-2">
                    <div className="i-mdi-close-circle text-2xl text-destructive" />
                    <span className="text-destructive text-xl font-semibold">正确答案：{vocab.word}</span>
                  </div>
                  <p className="text-muted-foreground text-xl mt-1">已自动加入生词本</p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSpellSubmit}
              disabled={spellResult !== 'idle'}
              className={`flex items-center justify-center leading-none py-4 rounded-xl text-2xl font-semibold transition ${
                spellResult !== 'idle' ? 'bg-muted text-muted-foreground' : 'bg-gradient-primary text-primary-foreground shadow-elegant'
              }`}
            >
              {spellResult !== 'idle' ? (
                <div className="flex items-center gap-2">
                  <div className="i-mdi-loading text-2xl animate-spin" />
                  <span>即将进入详解...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="i-mdi-send text-2xl text-primary-foreground" />
                  <span>提交答案</span>
                </div>
              )}
            </button>
          </div>
        )}

        {/* ── 步骤3：词汇详解（顶部配图→英文释义→词性→例句→搭配→同根词→底部中文）── */}
        {step === 'step3' && (
          <div className="flex flex-col gap-4 fade-in">
            {/* 1. 配图（顶部） */}
            <div className="bg-card rounded-xl overflow-hidden shadow-card">
              {vocab.image_url ? (
                <Image src={vocab.image_url} mode="aspectFill" className="w-full" style={{ height: '52vw' }} />
              ) : (
                <div className="w-full bg-gradient-subtle flex items-center justify-center" style={{ height: '52vw' }}>
                  <div className="i-mdi-image-off-outline text-6xl text-muted-foreground" />
                </div>
              )}
            </div>

            {/* 2. 单词 + 发音按钮（不显示音标） */}
            <div className="bg-card rounded-xl p-5 shadow-card">
              <div className="flex items-end justify-between">
                <p className="text-primary text-4xl font-bold tracking-wide">{vocab.word}</p>
                <button type="button" onClick={() => playAudio(vocab.word)}
                  className="flex items-center gap-1 px-3 py-2 bg-accent rounded-lg">
                  <div className="i-mdi-volume-high text-2xl text-primary" />
                  <span className="text-primary text-xl">播放</span>
                </button>
              </div>
              {vocab.pos && (
                <span className="mt-2 inline-block px-3 py-1 bg-primary/10 rounded-full text-primary text-xl">{vocab.pos}</span>
              )}
            </div>

            {/* 3. 英文释义（优先展示，字体显眼） */}
            <div className="bg-card rounded-xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-2">
                <div className="i-mdi-alpha-e-box text-3xl text-primary" />
                <span className="text-foreground text-2xl font-semibold">英文释义</span>
              </div>
              <p className="text-foreground text-2xl font-medium leading-relaxed">{vocab.english_def}</p>
            </div>

            {/* 4. 例句（只显示英文） */}
            {vocab.example_sentence && (
              <div className="bg-accent rounded-xl p-5 shadow-card">
                <div className="flex items-center gap-2 mb-2">
                  <div className="i-mdi-format-quote-open text-3xl text-primary" />
                  <span className="text-foreground text-2xl font-semibold">例句</span>
                </div>
                <p className="text-foreground text-2xl italic leading-relaxed">{vocab.example_sentence}</p>
                {/* 不显示中文翻译 */}
              </div>
            )}

            {/* 5. 常用搭配 */}
            {vocab.common_collocations && vocab.common_collocations.length > 0 && (
              <div className="bg-card rounded-xl p-5 shadow-card">
                <div className="flex items-center gap-2 mb-3">
                  <div className="i-mdi-link-variant text-3xl text-primary" />
                  <span className="text-foreground text-2xl font-semibold">常用搭配</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {vocab.common_collocations.map((col, i) => (
                    <span key={i} className="px-3 py-2 bg-accent rounded-lg text-foreground text-xl">{col}</span>
                  ))}
                </div>
              </div>
            )}

            {/* 6. 同根词 */}
            {vocab.root_words && vocab.root_words.length > 0 && (
              <div className="bg-card rounded-xl p-5 shadow-card">
                <div className="flex items-center gap-2 mb-3">
                  <div className="i-mdi-family-tree text-3xl text-primary" />
                  <span className="text-foreground text-2xl font-semibold">同根词</span>
                </div>
                <div className="flex flex-col gap-0">
                  {vocab.root_words.map((rw, i) => (
                    <div key={i} className={`flex items-center justify-between py-2 ${i < vocab.root_words!.length - 1 ? 'border-b border-border' : ''}`}>
                      <span className="text-primary text-2xl font-semibold">{rw.word}</span>
                      <span className="text-muted-foreground text-xl">{rw.meaning}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. 中文释义（页面最底部，字体置灰，培养英文思维） */}
            <div className="bg-muted/50 rounded-xl p-5 border border-border">
              <div className="flex items-center gap-2 mb-2">
                <div className="i-mdi-alpha-c-box text-3xl text-muted-foreground" />
                <span className="text-muted-foreground text-xl font-semibold">中文释义</span>
              </div>
              <p className="text-muted-foreground text-2xl leading-relaxed">{vocab.chinese_def}</p>
            </div>

            <button
              type="button"
              onClick={handleNextWord}
              className="flex items-center justify-center leading-none py-4 bg-gradient-primary rounded-xl text-primary-foreground text-2xl font-semibold shadow-elegant mb-4"
            >
              <div className="flex items-center gap-2">
                <span>{mode === 'review' ? '下一个复习' : '下一个单词'}</span>
                <div className="i-mdi-arrow-right text-2xl text-primary-foreground" />
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default withRouteGuard(LearnPage)