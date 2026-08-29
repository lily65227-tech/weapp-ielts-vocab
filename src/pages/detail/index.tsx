import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Taro, { useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { Image } from '@tarojs/components'
import type { Vocabulary } from '@/db/types'
import { fetchVocabularyById, addToWordBook, removeFromWordBook, isWordInBook, getDeviceId } from '@/db/api'

const DetailPage: React.FC = () => {
  const [vocab, setVocab] = useState<Vocabulary | null>(null)
  const [loading, setLoading] = useState(true)
  const [inWordBook, setInWordBook] = useState(false)
  const deviceId = useRef(getDeviceId()).current
  const audioCtx = useRef<Taro.InnerAudioContext | null>(null)

  // 从路由参数获取词汇ID
  const vocabId = useMemo(() => {
    const params = Taro.getCurrentInstance().router?.params
    const id = params?.id
    return id ? parseInt(id, 10) : null
  }, [])

  useShareAppMessage(() => ({
    title: vocab ? `学习单词：${vocab.word}` : '雅思词汇',
  }))
  useShareTimeline(() => ({
    title: vocab ? `学习单词：${vocab.word}` : '雅思词汇',
  }))

  const loadDetail = useCallback(async () => {
    if (!vocabId) {
      setLoading(false)
      return
    }
    setLoading(true)
    const [data, inBook] = await Promise.all([
      fetchVocabularyById(vocabId),
      isWordInBook(deviceId, vocabId),
    ])
    setVocab(data)
    setInWordBook(inBook)
    setLoading(false)
  }, [vocabId, deviceId])

  useEffect(() => {
    loadDetail()
    return () => {
      audioCtx.current?.destroy()
    }
  }, [loadDetail])

  const playAudio = () => {
    if (!vocab?.audio_url) {
      Taro.showToast({ title: '暂无发音资源', icon: 'none' })
      return
    }
    try {
      audioCtx.current?.stop()
      audioCtx.current?.destroy()
      Taro.setInnerAudioOption({ speakerOn: true, obeyMuteSwitch: false })
      const ctx = Taro.createInnerAudioContext()
      ctx.src = vocab.audio_url
      ctx.autoplay = true
      ctx.onError(() => {
        Taro.showToast({ title: '发音加载失败', icon: 'none' })
      })
      audioCtx.current = ctx
    } catch {
      Taro.showToast({ title: '发音加载失败', icon: 'none' })
    }
  }

  const handleToggleWordBook = async () => {
    if (!vocab) return
    if (inWordBook) {
      const ok = await removeFromWordBook(deviceId, vocab.id)
      if (ok) {
        setInWordBook(false)
        Taro.showToast({ title: '已从生词本移除', icon: 'none' })
      }
    } else {
      const ok = await addToWordBook(deviceId, vocab.id)
      if (ok) {
        setInWordBook(true)
        Taro.showToast({ title: '已加入生词本', icon: 'success' })
      }
    }
  }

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
      <div className="min-h-screen bg-background flex items-center justify-center px-6">
        <div className="text-center">
          <div className="i-mdi-alert-circle-outline text-6xl text-muted-foreground mb-4" />
          <p className="text-foreground text-2xl font-semibold">词汇数据不存在</p>
          <button
            type="button"
            onClick={() => Taro.navigateBack()}
            className="mt-5 flex items-center justify-center leading-none px-6 py-3 bg-gradient-primary rounded-xl text-primary-foreground text-xl shadow-elegant"
          >
            返回上一页
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Hero：单词 + 图片 */}
      <div className="relative bg-gradient-primary">
        {vocab.image_url && (
          <Image
            src={vocab.image_url}
            mode="aspectFill"
            className="w-full opacity-20"
            style={{ height: '48vw' }}
          />
        )}
        <div className={`${vocab.image_url ? 'absolute inset-0' : ''} px-5 pt-8 pb-6 flex flex-col justify-end`}>
          <div className="flex items-end justify-between">
            <div>
              <p className="text-primary-foreground text-5xl font-bold tracking-wide">{vocab.word}</p>
              <div className="flex items-center gap-3 mt-2 flex-wrap">
                {vocab.phonetic && (
                  <span className="text-primary-foreground/80 text-2xl">{vocab.phonetic}</span>
                )}
                {vocab.pos && (
                  <span className="px-3 py-1 bg-white/20 rounded-full text-primary-foreground text-xl">
                    {vocab.pos}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* 发音按钮 */}
              <button
                type="button"
                onClick={playAudio}
                className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center"
              >
                <div className="i-mdi-volume-high text-3xl text-primary-foreground" />
              </button>
              {/* 收藏按钮 */}
              <button
                type="button"
                onClick={handleToggleWordBook}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
                  inWordBook ? 'bg-yellow-400/80' : 'bg-white/20'
                }`}
              >
                <div
                  className={`text-3xl ${
                    inWordBook ? 'i-mdi-bookmark text-white' : 'i-mdi-bookmark-outline text-primary-foreground'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 内容区 */}
      <div className="px-4 py-5 flex flex-col gap-4">
        {/* 英文释义 */}
        <div className="bg-card rounded-xl p-5 shadow-card">
          <div className="flex items-center gap-2 mb-3">
            <div className="i-mdi-alpha-e-box-outline text-3xl text-primary" />
            <span className="text-foreground text-2xl font-semibold">英文释义</span>
          </div>
          <p className="text-foreground text-2xl leading-relaxed">{vocab.english_def}</p>
        </div>

        {/* 中文释义 */}
        <div className="bg-card rounded-xl p-5 shadow-card">
          <div className="flex items-center gap-2 mb-3">
            <div className="i-mdi-alpha-c-box-outline text-3xl text-primary" />
            <span className="text-foreground text-2xl font-semibold">中文释义</span>
          </div>
          <p className="text-foreground text-2xl leading-relaxed">{vocab.chinese_def}</p>
        </div>

        {/* 例句解析 */}
        {vocab.example_sentence && (
          <div className="bg-accent rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-3">
              <div className="i-mdi-format-quote-open text-3xl text-primary" />
              <span className="text-foreground text-2xl font-semibold">例句解析</span>
            </div>
            {/* 高亮单词 */}
            <p className="text-foreground text-2xl italic leading-relaxed">
              {vocab.example_sentence.split(new RegExp(`(${vocab.word})`, 'gi')).map((part, i) =>
                part.toLowerCase() === vocab.word.toLowerCase() ? (
                  <span key={i} className="text-primary font-bold not-italic underline">
                    {part}
                  </span>
                ) : (
                  part
                )
              )}
            </p>
            {vocab.example_translation && (
              <p className="text-muted-foreground text-xl mt-3 leading-relaxed">
                {vocab.example_translation}
              </p>
            )}
          </div>
        )}

        {/* 常用搭配 */}
        {vocab.common_collocations && vocab.common_collocations.length > 0 && (
          <div className="bg-card rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-3">
              <div className="i-mdi-link-variant text-3xl text-primary" />
              <span className="text-foreground text-2xl font-semibold">常用搭配</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {vocab.common_collocations.map((col, i) => (
                <span
                  key={i}
                  className="px-4 py-2 bg-accent rounded-lg text-foreground text-xl border border-border"
                >
                  {col}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 同根词拓展 */}
        {vocab.root_words && vocab.root_words.length > 0 && (
          <div className="bg-card rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-3">
              <div className="i-mdi-family-tree text-3xl text-primary" />
              <span className="text-foreground text-2xl font-semibold">同根词拓展</span>
            </div>
            <div className="flex flex-col gap-0">
              {vocab.root_words.map((rw, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-between py-3 ${
                    i < vocab.root_words!.length - 1 ? 'border-b border-border' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                    <span className="text-primary text-2xl font-semibold">{rw.word}</span>
                  </div>
                  <span className="text-muted-foreground text-xl">{rw.meaning}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 底部操作 */}
        <div className="flex gap-3 mt-2 mb-6">
          <button
            type="button"
            onClick={() => Taro.navigateBack()}
            className="flex-1 flex items-center justify-center leading-none py-4 border-2 border-border rounded-xl text-foreground text-2xl font-semibold"
          >
            <div className="flex items-center gap-2">
              <div className="i-mdi-arrow-left text-2xl text-foreground" />
              <span>返回</span>
            </div>
          </button>
          <button
            type="button"
            onClick={handleToggleWordBook}
            className={`flex-1 flex items-center justify-center leading-none py-4 rounded-xl text-2xl font-semibold transition ${
              inWordBook
                ? 'bg-muted text-muted-foreground border-2 border-border'
                : 'bg-gradient-primary text-primary-foreground shadow-elegant'
            }`}
          >
            <div className="flex items-center gap-2">
              <div
                className={`text-2xl ${
                  inWordBook
                    ? 'i-mdi-bookmark-remove text-muted-foreground'
                    : 'i-mdi-bookmark-plus text-primary-foreground'
                }`}
              />
              <span>{inWordBook ? '取消收藏' : '加入生词本'}</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}

export default DetailPage
