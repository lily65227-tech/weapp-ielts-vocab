import React, { useCallback, useEffect, useRef, useState } from 'react'
import Taro, { useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { Image } from '@tarojs/components'
import type { WordBookEntry } from '@/db/types'
import { fetchWordBook, removeFromWordBook, getDeviceId } from '@/db/api'

const WordBookPage: React.FC = () => {
  const [entries, setEntries] = useState<WordBookEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [searchText, setSearchText] = useState('')
  const deviceId = useRef(getDeviceId()).current

  useShareAppMessage(() => ({ title: '雅思生词本 - 查漏补缺' }))
  useShareTimeline(() => ({ title: '雅思生词本 - 查漏补缺' }))

  const loadWordBook = useCallback(async () => {
    setLoading(true)
    const data = await fetchWordBook(deviceId, 200, 0)
    setEntries(data)
    setLoading(false)
  }, [deviceId])

  useEffect(() => {
    loadWordBook()
  }, [loadWordBook])

  Taro.useDidShow(() => {
    loadWordBook()
  })

  const handleRemove = (entry: WordBookEntry) => {
    Taro.showModal({
      title: '移除生词',
      content: `确定要从生词本移除「${entry.vocabulary?.word || ''}」吗？`,
      confirmText: '移除',
      cancelText: '取消',
      success: async (res) => {
        if (res.confirm) {
          const ok = await removeFromWordBook(deviceId, entry.vocabulary_id)
          if (ok) {
            setEntries((prev) => prev.filter((e) => e.id !== entry.id))
            Taro.showToast({ title: '已移除', icon: 'success' })
          }
        }
      },
    })
  }

  const handleGoDetail = (entry: WordBookEntry) => {
    Taro.navigateTo({
      url: `/pages/detail/index?id=${entry.vocabulary_id}`,
    })
  }

  const handleGoLearn = () => {
    Taro.switchTab({ url: '/pages/index/index' })
  }

  // 搜索过滤
  const filtered = searchText.trim()
    ? entries.filter(
        (e) =>
          e.vocabulary?.word.toLowerCase().includes(searchText.toLowerCase()) ||
          e.vocabulary?.chinese_def.includes(searchText)
      )
    : entries

  return (
    <div className="min-h-screen bg-background">
      {/* 顶部统计区 */}
      <div className="bg-gradient-primary px-5 pt-6 pb-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="i-mdi-book-bookmark text-4xl text-primary-foreground" />
          <div>
            <p className="text-primary-foreground text-2xl font-bold">生词本</p>
            <p className="text-primary-foreground/70 text-xl">共 {entries.length} 个生词</p>
          </div>
        </div>
        {/* 搜索框 */}
        <div className="bg-white/15 rounded-xl px-4 py-3 flex items-center gap-3 overflow-hidden">
          <div className="i-mdi-magnify text-2xl text-primary-foreground/70" />
          <input
            className="flex-1 text-xl text-primary-foreground bg-transparent outline-none"
            placeholder="搜索单词或中文释义..."
            value={searchText}
            onInput={(e) => {
              const ev = e as any
              setSearchText(ev.detail?.value ?? ev.target?.value ?? '')
            }}
          />
          {searchText ? (
            <div
              className="i-mdi-close-circle text-2xl text-primary-foreground/70"
              onClick={() => setSearchText('')}
            />
          ) : null}
        </div>
      </div>

      {/* 列表区 */}
      <div className="px-4 -mt-4">
        {loading ? (
          <div className="bg-card rounded-xl shadow-elegant p-8 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="i-mdi-loading text-5xl text-primary animate-spin" />
              <p className="text-muted-foreground text-2xl">加载中...</p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-card rounded-xl shadow-elegant p-10 flex flex-col items-center justify-center">
            <Image
              src="https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=300"
              mode="aspectFit"
              className="w-40 mb-5 opacity-50"
              style={{ height: '100px' }}
            />
            {searchText ? (
              <>
                <p className="text-foreground text-2xl font-semibold">未找到匹配单词</p>
                <p className="text-muted-foreground text-xl mt-2">换个关键词试试</p>
              </>
            ) : (
              <>
                <p className="text-foreground text-2xl font-semibold">生词本为空</p>
                <p className="text-muted-foreground text-xl mt-2">继续加油，遇到生词会自动收藏</p>
                <button
                  type="button"
                  onClick={handleGoLearn}
                  className="mt-5 flex items-center justify-center leading-none px-6 py-3 bg-gradient-primary rounded-xl text-primary-foreground text-xl shadow-elegant"
                >
                  <div className="flex items-center gap-2">
                    <div className="i-mdi-play-circle-outline text-2xl text-primary-foreground" />
                    <span>开始学习</span>
                  </div>
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="bg-card rounded-xl shadow-elegant overflow-hidden mb-6">
            {filtered.map((entry, index) => (
              <div
                key={entry.id}
                className={`flex items-center justify-between px-4 py-4 ${
                  index < filtered.length - 1 ? 'border-b border-border' : ''
                }`}
                onClick={() => handleGoDetail(entry)}
              >
                {/* 左侧：序号 + 单词信息 */}
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center flex-shrink-0">
                    <span className="text-primary text-xl font-bold">{index + 1}</span>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-primary text-2xl font-bold">
                        {entry.vocabulary?.word || '-'}
                      </span>
                      {entry.vocabulary?.pos && (
                        <span className="px-2 py-0.5 bg-accent rounded text-primary text-xl">
                          {entry.vocabulary.pos}
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground text-xl mt-1 leading-snug">
                      {entry.vocabulary?.chinese_def || ''}
                    </p>
                    {entry.vocabulary?.phonetic && (
                      <p className="text-muted-foreground text-xl">{entry.vocabulary.phonetic}</p>
                    )}
                  </div>
                </div>

                {/* 右侧操作 */}
                <div className="flex items-center gap-2 ml-2">
                  <div className="i-mdi-chevron-right text-2xl text-muted-foreground" />
                  <div
                    className="w-8 h-8 flex items-center justify-center"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleRemove(entry)
                    }}
                  >
                    <div className="i-mdi-delete-outline text-2xl text-destructive" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default WordBookPage
