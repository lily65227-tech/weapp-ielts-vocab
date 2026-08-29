import React, { useCallback, useEffect, useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { useAuth } from '@/contexts/AuthContext'
import { withRouteGuard } from '@/components/RouteGuard'
import { fetchNotebooks, deleteNotebook } from '@/db/api'
import type { Notebook } from '@/db/types'

const NotebookPage: React.FC = () => {
  const { user } = useAuth()
  const [notes, setNotes] = useState<Notebook[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const loadNotes = useCallback(async () => {
    if (!user) return
    setLoading(true)
    const data = await fetchNotebooks(user.id)
    setNotes(data)
    setLoading(false)
  }, [user])

  useEffect(() => { loadNotes() }, [loadNotes])
  useDidShow(() => { loadNotes() })

  const handleDelete = async (id: number) => {
    Taro.showModal({
      title: '删除笔记',
      content: '确定删除这条造句笔记吗？',
      confirmText: '删除',
      confirmColor: '#ef4444',
      success: async (res) => {
        if (!res.confirm) return
        const ok = await deleteNotebook(id)
        if (ok) {
          setNotes(prev => prev.filter(n => n.id !== id))
          Taro.showToast({ title: '已删除', icon: 'none' })
        }
      },
    })
  }

  const renderStars = (score: number) => (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(n => (
        <div key={n} className={`text-2xl ${n <= score ? 'i-mdi-star text-amber-400' : 'i-mdi-star-outline text-muted-foreground'}`} />
      ))}
    </div>
  )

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

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-gradient-primary px-5 pt-6 pb-5">
        <div className="flex items-center gap-3">
          <div className="i-mdi-notebook text-4xl text-primary-foreground" />
          <div>
            <p className="text-primary-foreground text-3xl font-bold">造句笔记本</p>
            <p className="text-primary-foreground/70 text-xl">共 {notes.length} 条笔记</p>
          </div>
        </div>
      </div>

      {/* 列表 */}
      <div className="px-4 py-4 flex flex-col gap-4">
        {notes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="i-mdi-notebook-outline text-8xl text-muted-foreground/40" />
            <p className="text-muted-foreground text-2xl">暂无笔记</p>
            <p className="text-muted-foreground text-xl text-center">完成造句练习后，点击「保存到笔记本」即可在这里查看</p>
          </div>
        ) : (
          notes.map((note) => {
            const isExpanded = expandedId === note.id
            const dateStr = new Date(note.created_at).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
            return (
              <div key={note.id} className="bg-card rounded-xl shadow-card overflow-hidden">
                {/* 卡片头部：单词 + 评分 + 日期 */}
                <div
                  className="px-5 py-4"
                  onClick={() => setExpandedId(isExpanded ? null : note.id)}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <span className="text-primary text-3xl font-bold">{note.word}</span>
                      {note.ai_score >= 4 && (
                        <div className="flex items-center gap-1 px-2 py-1 bg-success/10 rounded-lg">
                          <div className="i-mdi-check-decagram text-2xl text-success" />
                          <span className="text-success text-xl font-semibold">地道</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {renderStars(note.ai_score)}
                      <div className={`text-2xl text-muted-foreground ${isExpanded ? 'i-mdi-chevron-up' : 'i-mdi-chevron-down'}`} />
                    </div>
                  </div>
                  {/* 摘要：用户句子预览 */}
                  <p className="text-foreground text-xl leading-relaxed" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {note.user_sentence}
                  </p>
                  <p className="text-muted-foreground text-xl mt-2">{dateStr}</p>
                </div>

                {/* 展开详情 */}
                {isExpanded && (
                  <div className="px-5 pb-5 border-t border-border flex flex-col gap-4 pt-4 fade-in">
                    {/* 情景 */}
                    <div>
                      <p className="text-muted-foreground text-xl font-semibold mb-2">情景</p>
                      <p className="text-foreground text-2xl leading-relaxed">{note.scene}</p>
                      <p className="text-muted-foreground text-xl italic mt-2">{note.scene_lead}</p>
                    </div>
                    {/* 用户句子 */}
                    <div className="bg-accent rounded-xl p-4">
                      <p className="text-muted-foreground text-xl font-semibold mb-2">我的造句</p>
                      <p className="text-foreground text-2xl leading-relaxed">{note.user_sentence}</p>
                    </div>
                    {/* AI 建议 */}
                    <div>
                      <p className="text-muted-foreground text-xl font-semibold mb-2">AI 修改建议</p>
                      <p className="text-primary text-2xl font-semibold leading-relaxed">{note.ai_corrected}</p>
                      <p className="text-muted-foreground text-xl mt-2 leading-relaxed">{note.ai_feedback}</p>
                    </div>
                    {/* 删除按钮 */}
                    <button
                      type="button"
                      onClick={() => handleDelete(note.id)}
                      className="flex items-center justify-center leading-none py-3 border border-border rounded-xl text-muted-foreground text-xl"
                    >
                      <div className="flex items-center gap-2">
                        <div className="i-mdi-trash-can-outline text-2xl" />
                        <span>删除笔记</span>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            )
          })
        )}
        <div style={{ height: '24px' }} />
      </div>
    </div>
  )
}

export default withRouteGuard(NotebookPage)
