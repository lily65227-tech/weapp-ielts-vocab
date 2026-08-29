import { supabase } from '@/client/supabase'
import type {
  Vocabulary,
  WordBookEntry,
  UserProgress,
  Notebook,
  UserSettings,
} from './types'
import { EBBINGHAUS_INTERVALS } from './types'

// ── 设备ID工具 ────────────────────────────────────────────────
let _deviceId: string | null = null

export function getDeviceId(): string {
  if (_deviceId) return _deviceId
  try {
    const info = require('@tarojs/taro').getSystemInfoSync()
    _deviceId = info.deviceId || info.brand + '_' + info.system + '_' + Date.now()
  } catch {
    _deviceId = 'device_' + Date.now()
  }
  return _deviceId!
}

// ── 词汇 API ─────────────────────────────────────────────────

/** 获取全部词汇（分页） */
export async function fetchVocabularyList(limit = 50, offset = 0): Promise<Vocabulary[]> {
  const { data, error } = await supabase
    .from('vocabulary')
    .select('*')
    .order('id', { ascending: true })
    .range(offset, offset + limit - 1)

  if (error) {
    console.error('获取词汇列表失败:', error)
    return []
  }
  return Array.isArray(data) ? data : []
}

/** 获取词汇总数 */
export async function fetchVocabularyCount(): Promise<number> {
  const { count, error } = await supabase
    .from('vocabulary')
    .select('*', { count: 'exact', head: true })

  if (error) return 0
  return count || 0
}

/** 获取单个词汇 */
export async function fetchVocabularyById(id: number): Promise<Vocabulary | null> {
  const { data, error } = await supabase
    .from('vocabulary')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) {
    console.error('获取词汇详情失败:', error)
    return null
  }
  return data
}

/** 根据 index（偏移量）获取词汇 */
export async function fetchVocabularyByIndex(index: number): Promise<Vocabulary | null> {
  const { data, error } = await supabase
    .from('vocabulary')
    .select('*')
    .order('id', { ascending: true })
    .range(index, index)
    .maybeSingle()

  if (error) {
    console.error('获取词汇失败:', error)
    return null
  }
  return data
}

// ── 学习进度 API ──────────────────────────────────────────────

/** 获取用户学习进度 */
export async function getUserProgress(deviceId: string): Promise<UserProgress | null> {
  const { data, error } = await supabase
    .from('user_progress')
    .select('*')
    .eq('device_id', deviceId)
    .maybeSingle()

  if (error) {
    console.error('获取学习进度失败:', error)
    return null
  }
  return data
}

/** 更新/创建用户学习进度 */
export async function upsertUserProgress(deviceId: string, index: number): Promise<void> {
  const { error } = await supabase
    .from('user_progress')
    .upsert(
      { device_id: deviceId, current_word_index: index, updated_at: new Date().toISOString() },
      { onConflict: 'device_id' }
    )

  if (error) {
    console.error('更新学习进度失败:', error)
  }
}

// ── 生词本 API ────────────────────────────────────────────────

/** 获取生词本列表 */
export async function fetchWordBook(deviceId: string, limit = 100, offset = 0): Promise<WordBookEntry[]> {
  const { data, error } = await supabase
    .from('word_book')
    .select('id, vocabulary_id, device_id, added_at, vocabulary(*)')
    .eq('device_id', deviceId)
    .order('added_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    console.error('获取生词本失败:', error)
    return []
  }
  return Array.isArray(data) ? data : []
}

/** 收藏单词到生词本 */
export async function addToWordBook(deviceId: string, vocabularyId: number): Promise<boolean> {
  const { error } = await supabase
    .from('word_book')
    .upsert(
      { device_id: deviceId, vocabulary_id: vocabularyId, added_at: new Date().toISOString() },
      { onConflict: 'vocabulary_id,device_id' }
    )

  if (error) {
    console.error('收藏单词失败:', error)
    return false
  }
  return true
}

/** 检查单词是否已收藏 */
export async function isWordInBook(deviceId: string, vocabularyId: number): Promise<boolean> {
  const { data, error } = await supabase
    .from('word_book')
    .select('id')
    .eq('device_id', deviceId)
    .eq('vocabulary_id', vocabularyId)
    .maybeSingle()

  if (error) return false
  return !!data
}

/** 从生词本移除 */
export async function removeFromWordBook(deviceId: string, vocabularyId: number): Promise<boolean> {
  const { error } = await supabase
    .from('word_book')
    .delete()
    .eq('device_id', deviceId)
    .eq('vocabulary_id', vocabularyId)

  if (error) {
    console.error('移除生词失败:', error)
    return false
  }
  return true
}

// ── 笔记本 API ────────────────────────────────────────────────

/** 保存造句笔记 */
export async function saveNotebook(entry: Omit<Notebook, 'id' | 'created_at'>): Promise<boolean> {
  const { error } = await supabase.from('notebooks').insert(entry)
  return !error
}

/** 获取用户所有笔记（分页，按时间倒序） */
export async function fetchNotebooks(userId: string, limit = 50, offset = 0): Promise<Notebook[]> {
  const { data, error } = await supabase
    .from('notebooks')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  if (error) return []
  return Array.isArray(data) ? data : []
}

/** 删除笔记 */
export async function deleteNotebook(id: number): Promise<boolean> {
  const { error } = await supabase.from('notebooks').delete().eq('id', id)
  return !error
}

// ── 艾宾浩斯复习 API ──────────────────────────────────────────

function todayStr(): string {
  return new Date().toISOString().split('T')[0]
}

function calcNextReviewDate(stage: number): string {
  const interval = EBBINGHAUS_INTERVALS[stage] ?? 30
  const d = new Date()
  d.setDate(d.getDate() + interval)
  return d.toISOString().split('T')[0]
}

/** 今日待复习数量 */
export async function fetchTodayReviewCount(deviceId: string): Promise<number> {
  const today = todayStr()
  const { count, error } = await supabase
    .from('review_schedule')
    .select('*', { count: 'exact', head: true })
    .eq('device_id', deviceId)
    .eq('is_mastered', false)
    .lte('next_review_at', today)
  if (error) return 0
  return count || 0
}

/** 更新复习结果（remembered=true 进阶，false 重置到阶段 0） */
export async function updateReviewResult(
  deviceId: string,
  vocabularyId: number,
  remembered: boolean
): Promise<void> {
  const { data: existing } = await supabase
    .from('review_schedule')
    .select('id, review_stage')
    .eq('device_id', deviceId)
    .eq('vocabulary_id', vocabularyId)
    .maybeSingle()

  if (!existing) return

  const today = todayStr()

  if (remembered) {
    const nextStage = existing.review_stage + 1
    if (nextStage >= EBBINGHAUS_INTERVALS.length) {
      await supabase
        .from('review_schedule')
        .update({
          review_stage: nextStage,
          is_mastered: true,
          last_reviewed_at: today,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
    } else {
      await supabase
        .from('review_schedule')
        .update({
          review_stage: nextStage,
          next_review_at: calcNextReviewDate(nextStage),
          last_reviewed_at: today,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
    }
  } else {
    await supabase
      .from('review_schedule')
      .update({
        review_stage: 0,
        next_review_at: calcNextReviewDate(0),
        last_reviewed_at: today,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  }
}

// ── 用户设置 API ──────────────────────────────────────────────

/** 获取用户学习设置（缺省返回默认值） */
export async function getUserSettings(deviceId: string): Promise<UserSettings> {
  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('device_id', deviceId)
    .maybeSingle()
  if (error || !data) {
    return { id: 0, device_id: deviceId, daily_new_words: 10, daily_review_words: 20, updated_at: '' }
  }
  return data
}

/** 保存用户学习设置 */
export async function upsertUserSettings(
  deviceId: string,
  dailyNew: number,
  dailyReview: number
): Promise<void> {
  const { error } = await supabase
    .from('user_settings')
    .upsert(
      {
        device_id: deviceId,
        daily_new_words: dailyNew,
        daily_review_words: dailyReview,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'device_id' }
    )
  if (error) console.error('保存学习设置失败:', error)
}
