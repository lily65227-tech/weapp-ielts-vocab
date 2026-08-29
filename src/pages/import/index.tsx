import React, { useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { supabase } from '@/client/supabase'
import { addToWordBook, getDeviceId } from '@/db/api'
import { useAuth } from '@/contexts/AuthContext'

interface ImportResult {
  word: string
  status: 'success' | 'notfound' | 'duplicate'
}

const ImportPage: React.FC = () => {
  const [inputText, setInputText] = useState('')
  const [importing, setImporting] = useState(false)
  const [results, setResults] = useState<ImportResult[]>([])
  const deviceId = useRef(getDeviceId()).current
  const { user } = useAuth()

  // 用于查询的 identifier（优先使用 user.id，否则 deviceId）
  const userId = user?.id || deviceId

  const handleImport = async () => {
    const raw = inputText.trim()
    if (!raw) {
      Taro.showToast({ title: '请输入要导入的单词', icon: 'none' })
      return
    }

    // 按换行拆分，去重、去空
    const words = Array.from(
      new Set(
        raw.split(/[\n,，\s]+/)
          .map(w => w.trim().toLowerCase())
          .filter(w => w.length > 0)
      )
    )

    if (words.length === 0) {
      Taro.showToast({ title: '未识别到有效单词', icon: 'none' })
      return
    }

    if (words.length > 50) {
      Taro.showToast({ title: '单次最多导入50个单词', icon: 'none' })
      return
    }

    setImporting(true)
    setResults([])

    const importResults: ImportResult[] = []

    for (const word of words) {
      // 在词汇库中查找
      const { data: vocab } = await supabase
        .from('vocabulary')
        .select('id, word')
        .ilike('word', word)
        .maybeSingle()

      if (!vocab) {
        importResults.push({ word, status: 'notfound' })
        continue
      }

      // 检查是否已在生词本
      const { data: existing } = await supabase
        .from('word_book')
        .select('id')
        .eq('device_id', userId)
        .eq('vocabulary_id', vocab.id)
        .maybeSingle()

      if (existing) {
        importResults.push({ word: vocab.word, status: 'duplicate' })
        continue
      }

      // 加入生词本（同时加入艾宾浩斯计划）
      await addToWordBook(userId, vocab.id)
      importResults.push({ word: vocab.word, status: 'success' })
    }

    setImporting(false)
    setResults(importResults)

    const successCount = importResults.filter(r => r.status === 'success').length
    if (successCount > 0) {
      Taro.showToast({ title: `成功导入 ${successCount} 个单词`, icon: 'success', duration: 2000 })
    } else {
      Taro.showToast({ title: '没有新单词被导入', icon: 'none' })
    }
  }

  const successList = results.filter(r => r.status === 'success')
  const notFoundList = results.filter(r => r.status === 'notfound')
  const duplicateList = results.filter(r => r.status === 'duplicate')

  return (
    <div className="min-h-screen bg-background">
      <div className="px-4 py-5 flex flex-col gap-4">
        {/* 说明卡片 */}
        <div className="bg-accent rounded-xl p-4">
          <div className="flex items-start gap-3">
            <div className="i-mdi-import text-3xl text-primary flex-shrink-0" />
            <div>
              <p className="text-foreground text-2xl font-semibold">批量导入生词</p>
              <p className="text-muted-foreground text-xl mt-1 leading-relaxed">
                输入英文单词，每行一个（或用逗号/空格分隔），系统将从词库匹配并加入生词本和复习计划
              </p>
            </div>
          </div>
        </div>

        {/* 输入区 */}
        <div className="bg-card rounded-xl shadow-card p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-foreground text-2xl font-semibold">输入单词</p>
            <span className="text-muted-foreground text-xl">每次最多50个</span>
          </div>
          <div className="border-2 border-input rounded-xl px-4 py-3 bg-background overflow-hidden">
            <textarea
              className="w-full text-2xl text-foreground bg-transparent outline-none"
              placeholder={'例如：\nabsolute\nacademic\naccomplish'}
              value={inputText}
              onInput={(e) => {
                const ev = e as any
                setInputText(ev.detail?.value ?? ev.target?.value ?? '')
              }}
              style={{ height: '30vw', minHeight: 120 }}
            />
          </div>

          <div className="flex gap-3 mt-3">
            <button
              type="button"
              onClick={() => { setInputText(''); setResults([]) }}
              className="flex items-center justify-center leading-none px-5 py-3 border-2 border-input rounded-xl text-muted-foreground text-xl"
            >
              清空
            </button>
            <button
              type="button"
              onClick={handleImport}
              className={`flex-1 flex items-center justify-center leading-none py-3 rounded-xl text-2xl font-semibold transition ${
                importing ? 'bg-muted text-muted-foreground' : 'bg-gradient-primary text-primary-foreground shadow-elegant'
              }`}
            >
              {importing ? (
                <div className="flex items-center gap-2">
                  <div className="i-mdi-loading text-2xl animate-spin" />
                  <span>导入中...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="i-mdi-import text-2xl text-primary-foreground" />
                  <span>开始导入</span>
                </div>
              )}
            </button>
          </div>
        </div>

        {/* 导入结果 */}
        {results.length > 0 && (
          <div className="bg-card rounded-xl shadow-card p-4">
            <p className="text-foreground text-2xl font-semibold mb-4">导入结果</p>

            {/* 统计 */}
            <div className="flex gap-3 mb-4">
              <div className="flex-1 bg-success/10 rounded-lg p-3 text-center">
                <p className="text-success text-3xl font-bold">{successList.length}</p>
                <p className="text-success text-xl">导入成功</p>
              </div>
              <div className="flex-1 bg-muted rounded-lg p-3 text-center">
                <p className="text-muted-foreground text-3xl font-bold">{duplicateList.length}</p>
                <p className="text-muted-foreground text-xl">已在生词本</p>
              </div>
              <div className="flex-1 bg-destructive/10 rounded-lg p-3 text-center">
                <p className="text-destructive text-3xl font-bold">{notFoundList.length}</p>
                <p className="text-destructive text-xl">词库未收录</p>
              </div>
            </div>

            {/* 成功列表 */}
            {successList.length > 0 && (
              <div className="mb-3">
                <div className="flex items-center gap-2 mb-2">
                  <div className="i-mdi-check-circle text-2xl text-success" />
                  <span className="text-success text-xl font-semibold">成功导入</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {successList.map((r, i) => (
                    <span key={i} className="px-3 py-1 bg-success/10 rounded-lg text-success text-xl">{r.word}</span>
                  ))}
                </div>
              </div>
            )}

            {/* 未找到 */}
            {notFoundList.length > 0 && (
              <div className="mb-3">
                <div className="flex items-center gap-2 mb-2">
                  <div className="i-mdi-close-circle text-2xl text-destructive" />
                  <span className="text-destructive text-xl font-semibold">词库中暂无</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {notFoundList.map((r, i) => (
                    <span key={i} className="px-3 py-1 bg-destructive/10 rounded-lg text-destructive text-xl">{r.word}</span>
                  ))}
                </div>
              </div>
            )}

            {/* 重复 */}
            {duplicateList.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="i-mdi-bookmark-check text-2xl text-muted-foreground" />
                  <span className="text-muted-foreground text-xl font-semibold">已在生词本</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {duplicateList.map((r, i) => (
                    <span key={i} className="px-3 py-1 bg-muted rounded-lg text-muted-foreground text-xl">{r.word}</span>
                  ))}
                </div>
              </div>
            )}

            {/* 去生词本 */}
            {successList.length > 0 && (
              <button
                type="button"
                onClick={() => Taro.switchTab({ url: '/pages/wordbook/index' })}
                className="flex items-center justify-center leading-none w-full py-4 mt-4 border-2 border-primary rounded-xl text-primary text-2xl font-semibold"
              >
                <div className="flex items-center gap-2">
                  <div className="i-mdi-book-bookmark text-2xl text-primary" />
                  <span>前往生词本查看</span>
                </div>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default ImportPage
