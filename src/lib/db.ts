import { Pool } from "pg";
import { seedContent, seedExtra, seedMocks, seedPyq } from "@/lib/content";
import { seedAdmin } from "@/lib/admin-seed";

const globalPool = globalThis as typeof globalThis & { prepnestPool?: Pool; prepnestSchemaReady?: Promise<void> };
// SSL follows the connection string (sslmode=require for hosted databases such as Neon, sslmode=disable locally).
export const db = globalPool.prepnestPool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL_MAX || 5) });
if (process.env.NODE_ENV !== "production") globalPool.prepnestPool = db;

// Everything lives in the isolated `prepnest` schema. Statements are idempotent, so this runs safely on every start.
const schemaSql = `
create extension if not exists pgcrypto;
create schema if not exists prepnest;
create table if not exists prepnest.profiles(id uuid primary key default gen_random_uuid(),email text not null unique,display_name text not null,role text not null default 'learner' check(role in ('admin','learner')),password_hash text not null,created_at timestamptz not null default now());
create table if not exists prepnest.subjects(id uuid primary key default gen_random_uuid(),name text not null,slug text not null unique,description text,color text not null default 'peach',icon text,position int not null default 0,published boolean not null default true,created_at timestamptz not null default now());
create table if not exists prepnest.chapters(id uuid primary key default gen_random_uuid(),subject_id uuid not null references prepnest.subjects(id) on delete cascade,title text not null,slug text not null,description text,day_number int,estimated_minutes int not null default 20,position int not null default 0,lesson jsonb not null default '{}'::jsonb,published boolean not null default true,unique(subject_id,slug));
alter table prepnest.chapters add column if not exists importance text;
create table if not exists prepnest.solved_examples(id uuid primary key default gen_random_uuid(),chapter_id uuid not null references prepnest.chapters(id) on delete cascade,prompt text not null,steps jsonb not null default '[]',answer text not null,shortcut text,position int not null default 0,published boolean not null default true);
alter table prepnest.solved_examples add column if not exists seed_key text unique;
alter table prepnest.solved_examples add column if not exists difficulty text;
alter table prepnest.solved_examples add column if not exists diagram jsonb;
alter table prepnest.solved_examples add column if not exists options jsonb;
alter table prepnest.solved_examples add column if not exists correct_answer text;
create table if not exists prepnest.questions(id uuid primary key default gen_random_uuid(),chapter_id uuid not null references prepnest.chapters(id) on delete cascade,prompt text not null,options jsonb not null,correct_answer text not null,explanation text not null default '',solution_steps jsonb not null default '[]',shortcut text,difficulty text not null default 'medium',source_type text not null default 'practice',exam text,exam_year int,shift text,source text,published boolean not null default true,created_at timestamptz not null default now());
alter table prepnest.questions add column if not exists seed_key text unique;
alter table prepnest.questions add column if not exists passage text;
alter table prepnest.questions add column if not exists diagram jsonb;
alter table prepnest.questions add column if not exists created_by uuid references prepnest.profiles(id) on delete set null;
create index if not exists questions_bank_idx on prepnest.questions(chapter_id,published,difficulty,source_type);
create table if not exists prepnest.chapter_progress(user_id uuid not null references prepnest.profiles(id) on delete cascade,chapter_id uuid not null references prepnest.chapters(id) on delete cascade,status text not null default 'in_progress',started_at timestamptz not null default now(),completed_at timestamptz,updated_at timestamptz not null default now(),primary key(user_id,chapter_id));
create table if not exists prepnest.quiz_attempts(id uuid primary key default gen_random_uuid(),user_id uuid not null references prepnest.profiles(id) on delete cascade,title text not null,chapter_ids uuid[] not null,settings jsonb not null default '{}',status text not null default 'in_progress',started_at timestamptz not null default now(),deadline_at timestamptz,submitted_at timestamptz,score numeric(8,2),correct_count int,incorrect_count int,unanswered_count int,accuracy numeric(5,2),duration_seconds int);
create index if not exists quiz_attempts_user_date_idx on prepnest.quiz_attempts(user_id,started_at desc);
create table if not exists prepnest.quiz_attempt_items(attempt_id uuid not null references prepnest.quiz_attempts(id) on delete cascade,question_id uuid references prepnest.questions(id) on delete set null,position int not null,prompt text not null,options jsonb not null,correct_answer text not null,explanation text not null,solution_steps jsonb not null,shortcut text,difficulty text not null,source_type text not null,user_answer text,marked_for_review boolean not null default false,is_correct boolean,primary key(attempt_id,position));
alter table prepnest.quiz_attempt_items add column if not exists passage text;
alter table prepnest.quiz_attempt_items add column if not exists diagram jsonb;
alter table prepnest.quiz_attempt_items add column if not exists time_spent_seconds int not null default 0;
create table if not exists prepnest.ai_explanations(id uuid primary key default gen_random_uuid(),user_id uuid not null references prepnest.profiles(id) on delete cascade,kind text not null,ref text not null,request text,response text not null,model text,created_at timestamptz not null default now());
alter table prepnest.ai_explanations add column if not exists diagram jsonb;
alter table prepnest.ai_explanations alter column response drop not null;
create index if not exists ai_explanations_ref_idx on prepnest.ai_explanations(user_id,kind,ref,created_at desc);
create table if not exists prepnest.mock_tests(id uuid primary key default gen_random_uuid(),seed_key text unique,title text not null,paper jsonb not null,position int not null default 0,published boolean not null default true,created_at timestamptz not null default now());
alter table prepnest.quiz_attempts add column if not exists kind text not null default 'practice';
alter table prepnest.quiz_attempts add column if not exists mock_id uuid references prepnest.mock_tests(id) on delete set null;
alter table prepnest.quiz_attempts add column if not exists current_section int not null default 0;
alter table prepnest.quiz_attempts add column if not exists section_scores jsonb;
alter table prepnest.quiz_attempt_items add column if not exists section text;
alter table prepnest.quiz_attempt_items add column if not exists marks numeric(8,4) not null default 1;
alter table prepnest.quiz_attempt_items add column if not exists topic text;
create index if not exists quiz_attempts_user_kind_idx on prepnest.quiz_attempts(user_id,kind,started_at desc);
alter table prepnest.subjects add column if not exists track text not null default 'prelims';
alter table prepnest.subjects add column if not exists kind text not null default 'mcq';
alter table prepnest.questions add column if not exists figure jsonb;
alter table prepnest.quiz_attempt_items add column if not exists figure jsonb;
alter table prepnest.mock_tests add column if not exists exam text not null default 'prelims';
create table if not exists prepnest.writing_tasks(id uuid primary key default gen_random_uuid(),seed_key text unique not null,chapter_id uuid references prepnest.chapters(id) on delete cascade,exam text not null default 'mains',mock_no int,position int not null default 0,kind text not null,prompt text not null,passage text,word_limit int not null,minutes int not null,marks int not null,model_answer text not null,points jsonb not null default '[]');
create table if not exists prepnest.writing_attempts(id uuid primary key default gen_random_uuid(),user_id uuid not null references prepnest.profiles(id) on delete cascade,task_id uuid not null references prepnest.writing_tasks(id) on delete cascade,answer text not null,words int not null,seconds int not null default 0,score numeric(5,2),max_score int,created_at timestamptz not null default now());
create index if not exists writing_attempts_user_idx on prepnest.writing_attempts(user_id,created_at desc);
alter table prepnest.chapter_progress add column if not exists sections text[] not null default '{}';
alter table prepnest.questions add column if not exists exam_stage text;
alter table prepnest.questions add column if not exists source_note text;
alter table prepnest.writing_tasks add column if not exists exam_label text;
create index if not exists questions_pyq_idx on prepnest.questions(chapter_id) where source_type='pyq';
alter table prepnest.profiles add column if not exists must_change_password boolean not null default false;
create table if not exists prepnest.app_meta(key text primary key,value text not null,updated_at timestamptz not null default now());
`;

export async function ensureSchema() {
  if (!globalPool.prepnestSchemaReady) {
    globalPool.prepnestSchemaReady = (async () => {
      await db.query(schemaSql);
      await seedAdmin(db);
      await seedContent(db);
      await seedMocks(db);
      await seedPyq(db);
      await seedExtra(db);
    })().catch((e) => {
      globalPool.prepnestSchemaReady = undefined;
      throw e;
    });
  }
  return globalPool.prepnestSchemaReady;
}
