/** 词汇表 */
export interface Vocabulary {
  id: number
  word: string
  phonetic: string | null
  pos: string | null
  english_def: string
  chinese_def: string
  image_url: string | null
  audio_url: string | null
  example_sentence: string | null
  example_translation: string | null
  common_collocations: string[] | null
  root_words: RootWord[] | null
  created_at: string
}

/** 同根词 */
export interface RootWord {
  word: string
  meaning: string
}

/** 生词本条目 */
export interface WordBookEntry {
  id: number
  vocabulary_id: number
  device_id: string
  added_at: string
  vocabulary?: Vocabulary
}

/** 用户学习进度 */
export interface UserProgress {
  id: number
  device_id: string
  current_word_index: number
  updated_at: string
}

/** 词库来源（source 字段区分：ielts / toefl / cet4 / cet6 / gaokao / zhongkao） */
export type VocabSource = 'ielts' | 'toefl' | 'cet4' | 'cet6' | 'gaokao' | 'zhongkao'

export const VOCAB_SOURCE_LABELS: Record<VocabSource, string> = {
  ielts: '雅思词汇',
  toefl: '托福词汇',
  cet4: '四级词汇',
  cet6: '六级词汇',
  gaokao: '高考词汇',
  zhongkao: '中考词汇',
}

/** 笔记本（造句练习结果） */
export interface Notebook {
  id: number
  user_id: string
  vocab_id: number
  word: string
  scene: string
  scene_lead: string
  user_sentence: string
  ai_feedback: string
  ai_corrected: string
  ai_score: number
  created_at: string
}

/** 用户学习设置 */
export interface UserSettings {
  id: number
  device_id: string
  daily_new_words: number
  daily_review_words: number
  updated_at: string
}

/** 艾宾浩斯复习计划 */
export interface ReviewSchedule {
  id: number
  device_id: string
  vocabulary_id: number
  review_stage: number // 0~5，完成 6 次后 is_mastered=true
  next_review_at: string // YYYY-MM-DD
  last_reviewed_at: string | null
  is_mastered: boolean
  created_at: string
  updated_at: string
  vocabulary?: Vocabulary
}

/** 艾宾浩斯各阶段间隔天数 */
export const EBBINGHAUS_INTERVALS = [1, 2, 3, 7, 15, 30]
