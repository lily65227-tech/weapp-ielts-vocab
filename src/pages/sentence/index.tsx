import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { supabase } from '@/client/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { withRouteGuard } from '@/components/RouteGuard'
import { saveNotebook } from '@/db/api'

// 录音状态
type RecordState = 'idle' | 'recording' | 'transcribing'
// 点评状态
type ReviewState = 'idle' | 'loading' | 'done'
// 输入模式
type InputMode = 'voice' | 'text'

interface AiResult {
  corrected: string
  feedback: string
  score: number
}

const SentencePage: React.FC = () => {
  const { user } = useAuth()

  const vocabId = useMemo(() => {
    const p = Taro.getCurrentInstance().router?.params
    return p?.vocabId ? parseInt(p.vocabId, 10) : 0
  }, [])
  const word = useMemo(() => {
    const p = Taro.getCurrentInstance().router?.params
    return p?.word ? decodeURIComponent(p.word) : ''
  }, [])

  // 情景数据
  const [scene, setScene] = useState('')
  const [sceneLead, setSceneLead] = useState('')
  const [sceneLoading, setSceneLoading] = useState(true)

  // 输入
  const [inputMode, setInputMode] = useState<InputMode>('voice')
  const [userSentence, setUserSentence] = useState('')
  const [recordState, setRecordState] = useState<RecordState>('idle')

  // AI 点评
  const [reviewState, setReviewState] = useState<ReviewState>('idle')
  const [aiResult, setAiResult] = useState<AiResult | null>(null)
  const [attemptCount, setAttemptCount] = useState(0)

  // 保存状态
  const [saved, setSaved] = useState(false)

  const recorderRef = useRef<Taro.RecorderManager | null>(null)
  const recordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── 加载情景 ────────────────────────────────────────────
  const loadScene = useCallback(async () => {
    if (!word) { setSceneLoading(false); return }
    setSceneLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('wenxin-text-generation', {
        body: { mode: 'scene', word },
      })
      if (error) throw error
      setScene(data?.scene ?? '')
      setSceneLead(data?.scene_lead ?? '')
    } catch {
      Taro.showToast({ title: '情景加载失败，请重试', icon: 'none' })
    } finally {
      setSceneLoading(false)
    }
  }, [word])

  useEffect(() => { loadScene() }, [loadScene])

  // ── 语音录音 ────────────────────────────────────────────
  const startRecording = () => {
    try {
      Taro.setInnerAudioOption({ speakerOn: true, obeyMuteSwitch: false } as any)
      const rm = Taro.getRecorderManager()
      recorderRef.current = rm
      rm.onStop((res) => {
        if (recordTimerRef.current) clearTimeout(recordTimerRef.current)
        transcribeSpeech(res.tempFilePath)
      })
      rm.onError(() => {
        setRecordState('idle')
        Taro.showToast({ title: '录音失败，请重试', icon: 'none' })
      })
      rm.start({ format: 'm4a', sampleRate: 16000, numberOfChannels: 1, duration: 60000 })
      setRecordState('recording')
      // 最长60秒自动停止
      recordTimerRef.current = setTimeout(() => stopRecording(), 59000)
    } catch {
      Taro.showToast({ title: '录音启动失败，请切换文字输入', icon: 'none' })
    }
  }

  const stopRecording = () => {
    if (recordTimerRef.current) clearTimeout(recordTimerRef.current)
    recorderRef.current?.stop()
    setRecordState('transcribing')
  }

  const transcribeSpeech = async (filePath: string) => {
    setRecordState('transcribing')
    try {
      // 读取文件为 base64
      const speechBase64: string = await new Promise((resolve, reject) => {
        Taro.getFileSystemManager().readFile({
          filePath,
          encoding: 'base64',
          success: (res) => resolve(res.data as string),
          fail: (err) => reject(new Error(JSON.stringify(err))),
        })
      })
      const fileInfo: Taro.getFileInfo.SuccessCallbackResult = await new Promise((resolve, reject) => {
        Taro.getFileSystemManager().getFileInfo({
          filePath,
          success: resolve,
          fail: (err) => reject(new Error(JSON.stringify(err))),
        })
      })
      const { data, error } = await supabase.functions.invoke('short-speech-recognition', {
        body: { speech: speechBase64, len: fileInfo.size, format: 'm4a', rate: 16000, cuid: user?.id ?? 'guest' },
      })
      if (error) throw error
      if (data?.err_no !== 0) throw new Error(data?.err_msg ?? '识别失败')
      const text: string = data?.result?.[0] ?? ''
      setUserSentence(text)
      setInputMode('text') // 转为文字模式方便用户修改
    } catch {
      Taro.showToast({ title: '语音识别失败，请重试或切换文字输入', icon: 'none' })
    } finally {
      setRecordState('idle')
    }
  }

  // ── AI 点评 ─────────────────────────────────────────────
  const submitSentence = async () => {
    const trimmed = userSentence.trim()
    if (!trimmed) {
      Taro.showToast({ title: '请输入或录制造句内容', icon: 'none' })
      return
    }
    setReviewState('loading')
    setAiResult(null)
    try {
      const { data, error } = await supabase.functions.invoke('wenxin-text-generation', {
        body: { mode: 'review', word, sentence: trimmed, scene, scene_lead: sceneLead },
      })
      if (error) {
        const msg = await error?.context?.text?.()
        throw new Error(msg || error.message)
      }
      setAiResult({ corrected: data.corrected, feedback: data.feedback, score: data.score ?? 3 })
      setAttemptCount(c => c + 1)
      setReviewState('done')
    } catch {
      Taro.showToast({ title: '点评服务暂时不可用，请稍后重试', icon: 'none' })
      setReviewState('idle')
    }
  }

  // 采纳建议：将修改后句子填入输入框
  const adoptSuggestion = () => {
    if (aiResult?.corrected) {
      setUserSentence(aiResult.corrected)
      setAiResult(null)
      setReviewState('idle')
    }
  }

  // ── 保存笔记 ────────────────────────────────────────────
  const handleSave = async () => {
    if (!user || !aiResult) return
    const ok = await saveNotebook({
      user_id: user.id,
      vocab_id: vocabId,
      word,
      scene,
      scene_lead: sceneLead,
      user_sentence: userSentence.trim(),
      ai_feedback: aiResult.feedback,
      ai_corrected: aiResult.corrected,
      ai_score: aiResult.score,
    })
    if (ok) {
      setSaved(true)
      Taro.showToast({ title: '已保存到笔记本', icon: 'success' })
    } else {
      Taro.showToast({ title: '保存失败，请重试', icon: 'none' })
    }
  }

  // ── 星级渲染 ────────────────────────────────────────────
  const renderStars = (score: number) => (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(n => (
        <div key={n} className={`text-3xl ${n <= score ? 'i-mdi-star text-amber-400' : 'i-mdi-star-outline text-muted-foreground'}`} />
      ))}
    </div>
  )

  // ── 加载中 ──────────────────────────────────────────────
  if (sceneLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
        <div className="i-mdi-loading text-6xl text-primary animate-spin" />
        <p className="text-muted-foreground text-2xl">正在生成情景...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      {/* 顶部：单词标题 */}
      <div className="bg-gradient-primary px-5 pt-6 pb-5">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <div className="i-mdi-pencil-box text-4xl text-primary-foreground" />
            <p className="text-primary-foreground text-3xl font-bold">造句练习</p>
          </div>
          {attemptCount > 0 && (
            <span className="text-primary-foreground/80 text-xl">第 {attemptCount} 次尝试</span>
          )}
        </div>
        <p className="text-primary-foreground text-4xl font-bold tracking-wide mt-1">{word}</p>
        <p className="text-primary-foreground/70 text-xl mt-1">用这个单词造出情景中的下一句话</p>
      </div>

      <div className="px-4 py-4 flex flex-col gap-4">
        {/* 情景描述 */}
        <div className="bg-card rounded-xl p-5 shadow-card">
          <div className="flex items-center gap-2 mb-3">
            <div className="i-mdi-scenery text-3xl text-primary" />
            <span className="text-foreground text-2xl font-semibold">情景</span>
          </div>
          <p className="text-foreground text-2xl leading-relaxed">{scene}</p>
          {/* 承接句 */}
          <div className="mt-4 pt-4 border-t border-border">
            <div className="flex items-center gap-2 mb-2">
              <div className="i-mdi-format-quote-open text-2xl text-muted-foreground" />
              <span className="text-muted-foreground text-xl">承接句</span>
            </div>
            <p className="text-foreground text-2xl italic leading-relaxed">{sceneLead}</p>
          </div>
          {/* 任务提示 */}
          <div className="mt-4 pt-4 border-t border-border flex items-start gap-2">
            <div className="i-mdi-arrow-right-circle text-2xl text-primary mt-1 flex-shrink-0" />
            <p className="text-primary text-xl font-semibold leading-relaxed">
              请用单词 <span className="text-2xl font-bold underline">{word}</span> 写出下一句话
            </p>
          </div>
        </div>

        {/* 输入区 */}
        {reviewState !== 'done' && (
          <div className="bg-card rounded-xl p-5 shadow-card">
            {/* 输入模式切换 */}
            <div className="flex items-center justify-between mb-4">
              <span className="text-foreground text-2xl font-semibold">你的造句</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInputMode('voice')}
                  className={`flex items-center justify-center leading-none px-3 py-2 rounded-lg text-xl transition ${inputMode === 'voice' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}
                >
                  <div className="i-mdi-microphone text-2xl" />
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('text')}
                  className={`flex items-center justify-center leading-none px-3 py-2 rounded-lg text-xl transition ${inputMode === 'text' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}
                >
                  <div className="i-mdi-keyboard text-2xl" />
                </button>
              </div>
            </div>

            {/* 语音输入 */}
            {inputMode === 'voice' && (
              <div className="flex flex-col items-center gap-4 py-4">
                {recordState === 'idle' && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="w-24 h-24 rounded-full bg-gradient-primary flex items-center justify-center shadow-elegant"
                  >
                    <div className="i-mdi-microphone text-5xl text-primary-foreground" />
                  </button>
                )}
                {recordState === 'recording' && (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="w-24 h-24 rounded-full bg-destructive flex items-center justify-center"
                    style={{ opacity: 0.85 }}
                  >
                    <div className="i-mdi-stop text-5xl text-white" />
                  </button>
                )}
                {recordState === 'transcribing' && (
                  <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center">
                    <div className="i-mdi-loading text-5xl text-primary animate-spin" />
                  </div>
                )}
                <p className="text-muted-foreground text-xl text-center">
                  {recordState === 'idle' ? '点击麦克风开始录音' : recordState === 'recording' ? '录音中，点击停止' : '正在识别...'}
                </p>
                {userSentence.length > 0 && recordState === 'idle' && (
                  <div className="w-full bg-accent rounded-xl p-4 mt-2">
                    <p className="text-foreground text-2xl leading-relaxed">{userSentence}</p>
                  </div>
                )}
              </div>
            )}

            {/* 文字输入 */}
            {inputMode === 'text' && (
              <div className="border-2 border-input rounded-xl px-4 py-3 bg-background overflow-hidden" style={{ minHeight: '120px' }}>
                <textarea
                  className="w-full text-2xl text-foreground bg-transparent outline-none"
                  placeholder={`用 ${word} 造一句话...`}
                  value={userSentence}
                  style={{ minHeight: '100px', resize: 'none' }}
                  onInput={(e) => { const ev = e as any; setUserSentence(ev.detail?.value ?? ev.target?.value ?? '') }}
                />
              </div>
            )}

            {/* 提交按钮 */}
            <button
              type="button"
              onClick={submitSentence}
              className={`w-full flex items-center justify-center leading-none py-4 rounded-xl text-primary-foreground text-2xl font-semibold mt-4 transition ${reviewState === 'loading' ? 'bg-primary/50' : 'bg-gradient-primary shadow-elegant'}`}
            >
              {reviewState === 'loading' ? (
                <div className="flex items-center gap-2">
                  <div className="i-mdi-loading text-2xl animate-spin" />
                  <span>点评中...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="i-mdi-send text-2xl" />
                  <span>提交造句</span>
                </div>
              )}
            </button>
          </div>
        )}

        {/* AI 点评结果 */}
        {reviewState === 'done' && aiResult && (
          <div className="flex flex-col gap-4 fade-in">
            {/* 评分 */}
            <div className={`rounded-xl p-5 shadow-card ${aiResult.score >= 4 ? 'bg-success/10 border-2 border-success' : 'bg-card'}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-foreground text-2xl font-semibold">评分</span>
                {renderStars(aiResult.score)}
              </div>
              {aiResult.score >= 4 && (
                <div className="flex items-center gap-2 mt-2 py-2 px-3 bg-success/20 rounded-lg">
                  <div className="i-mdi-check-decagram text-3xl text-success" />
                  <span className="text-success text-2xl font-bold">非常地道！</span>
                </div>
              )}
            </div>

            {/* 你的句子 */}
            <div className="bg-card rounded-xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-3">
                <div className="i-mdi-account-voice text-3xl text-muted-foreground" />
                <span className="text-muted-foreground text-xl font-semibold">你的造句</span>
              </div>
              <p className="text-foreground text-2xl leading-relaxed">{userSentence}</p>
            </div>

            {/* AI 修改建议 */}
            <div className="bg-accent rounded-xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-3">
                <div className="i-mdi-robot text-3xl text-primary" />
                <span className="text-foreground text-2xl font-semibold">AI 建议</span>
              </div>
              <p className="text-primary text-2xl font-semibold leading-relaxed mb-3">{aiResult.corrected}</p>
              <div className="border-t border-border pt-3">
                <p className="text-muted-foreground text-xl leading-relaxed">{aiResult.feedback}</p>
              </div>
            </div>

            {/* 操作按钮 */}
            <div className="flex flex-col gap-3">
              {/* 达到4星以上才显示保存，未达到显示采纳继续练 */}
              {aiResult.score < 4 && (
                <button
                  type="button"
                  onClick={adoptSuggestion}
                  className="flex items-center justify-center leading-none py-4 bg-gradient-primary rounded-xl text-primary-foreground text-2xl font-semibold shadow-elegant"
                >
                  <div className="flex items-center gap-2">
                    <div className="i-mdi-refresh text-2xl" />
                    <span>采纳建议，再试一次</span>
                  </div>
                </button>
              )}

              {!saved ? (
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex items-center justify-center leading-none py-4 bg-card border-2 border-primary rounded-xl text-primary text-2xl font-semibold"
                >
                  <div className="flex items-center gap-2">
                    <div className="i-mdi-notebook-plus text-2xl" />
                    <span>保存到笔记本</span>
                  </div>
                </button>
              ) : (
                <div className="flex items-center justify-center gap-2 py-3">
                  <div className="i-mdi-check-circle text-3xl text-success" />
                  <span className="text-success text-2xl font-semibold">已保存到笔记本</span>
                </div>
              )}

              {aiResult.score < 4 && (
                <button
                  type="button"
                  onClick={() => {
                    setAiResult(null)
                    setReviewState('idle')
                  }}
                  className="flex items-center justify-center leading-none py-3 text-muted-foreground text-xl"
                >
                  <span>跳过，继续尝试自己写</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => Taro.navigateBack()}
                className="flex items-center justify-center leading-none py-4 bg-muted rounded-xl text-foreground text-2xl font-semibold"
              >
                <div className="flex items-center gap-2">
                  <div className="i-mdi-arrow-left text-2xl" />
                  <span>返回</span>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* 底部安全距离 */}
        <div style={{ height: '24px' }} />
      </div>
    </div>
  )
}

export default withRouteGuard(SentencePage)
