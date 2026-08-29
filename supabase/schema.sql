-- ============================================================================
-- 雅思背单词小程序 · Supabase 数据库 schema
-- 在 Supabase 控制台的 SQL Editor 中执行本文件即可建表。
-- 注意：vocabulary 表需自行导入词库数据（雅思/托福/四六级/高考/中考等）。
-- ============================================================================

-- 1) 词汇表（核心词库，source 区分词库来源）
create table if not exists public.vocabulary (
  id                bigint generated always as identity primary key,
  word              text not null,
  phonetic          text,
  pos               text,
  english_def       text,
  chinese_def       text,
  image_url         text,
  audio_url         text,
  example_sentence  text,
  example_translation text,
  common_collocations text[],
  root_words        jsonb,           -- [{word, meaning}]
  source            text default 'ielts',  -- ielts/toefl/cet4/cet6/gaokao/zhongkao
  created_at        timestamptz default now()
);
create index if not exists idx_vocab_source on public.vocabulary (source);
create index if not exists idx_vocab_word on public.vocabulary (word);

-- 2) 生词本（用户收藏的生词，绑定设备 ID）
create table if not exists public.word_book (
  id            bigint generated always as identity primary key,
  device_id     text not null,
  vocabulary_id bigint not null references public.vocabulary (id) on delete cascade,
  added_at      timestamptz default now(),
  unique (device_id, vocabulary_id)
);
create index if not exists idx_wordbook_device on public.word_book (device_id);

-- 3) 用户学习进度（当前学到第几个词）
create table if not exists public.user_progress (
  id                   bigint generated always as identity primary key,
  device_id            text not null unique,
  current_word_index   integer default 0,
  updated_at          timestamptz default now()
);

-- 4) 艾宾浩斯复习计划
create table if not exists public.review_schedule (
  id              bigint generated always as identity primary key,
  device_id       text not null,
  vocabulary_id   bigint not null references public.vocabulary (id) on delete cascade,
  review_stage    integer default 0,         -- 0~5，完成 6 次后 is_mastered=true
  next_review_at  date not null default current_date,
  last_reviewed_at timestamptz,
  is_mastered     boolean default false,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now(),
  unique (device_id, vocabulary_id)
);
create index if not exists idx_review_due on public.review_schedule (device_id, is_mastered, next_review_at);

-- 5) 用户学习设置（每日新词/复习数量、词库来源）
create table if not exists public.user_settings (
  id                 bigint generated always as identity primary key,
  device_id          text not null unique,
  daily_new_words    integer default 10,
  daily_review_words integer default 20,
  vocab_source       text default 'ielts',
  updated_at         timestamptz default now()
);

-- 6) 笔记本（情景造句练习结果）
create table if not exists public.notebooks (
  id              bigint generated always as identity primary key,
  user_id         text not null,
  vocab_id        bigint references public.vocabulary (id) on delete set null,
  word            text,
  scene           text,            -- 口语化情景描述
  scene_lead      text,            -- 引导问句
  user_sentence   text,            -- 用户造句
  ai_feedback     text,            -- AI 点评说明
  ai_corrected    text,            -- 修正后句子
  ai_score        integer,         -- 1~5 星
  created_at      timestamptz default now()
);
create index if not exists idx_notebooks_user on public.notebooks (user_id);

-- ============================================================================
-- 行级安全（RLS）：示例策略——按 device_id / user_id 隔离。
-- 生产环境请按需收紧，并配合 Supabase Auth 的 auth.uid()。
-- ============================================================================
alter table public.word_book enable row level security;
alter table public.user_progress enable row level security;
alter table public.review_schedule enable row level security;
alter table public.user_settings enable row level security;
alter table public.notebooks enable row level security;
