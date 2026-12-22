create extension if not exists pgcrypto;

create type public.app_role as enum ('admin', 'learner');
create type public.progress_status as enum ('not_started', 'in_progress', 'completed');
create type public.attempt_status as enum ('in_progress', 'submitted', 'expired');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Learner',
  role public.app_role not null default 'learner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.create_profile_for_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;
create trigger auth_user_profile after insert on auth.users for each row execute function public.create_profile_for_user();

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

create function public.guard_profile_role() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null and old.role is distinct from new.role and not public.is_admin() then
    raise exception 'Only an administrator can change account roles';
  end if;
  return new;
end;
$$;
create trigger protect_profile_role before update on public.profiles for each row execute function public.guard_profile_role();

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  icon text,
  color text not null default 'peach' check (color in ('peach','lavender','mint')),
  position integer not null default 0,
  published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  slug text not null,
  description text,
  day_number integer,
  estimated_minutes integer not null default 20 check (estimated_minutes > 0),
  position integer not null default 0,
  lesson jsonb not null default '{}'::jsonb,
  published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(subject_id, slug)
);
create index chapters_subject_published_position on public.chapters(subject_id, published, position);

create table public.solved_examples (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  prompt text not null,
  steps jsonb not null default '[]'::jsonb,
  answer text not null,
  shortcut text,
  position integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array'),
  correct_answer text not null,
  explanation text not null default '',
  solution_steps jsonb not null default '[]'::jsonb,
  shortcut text,
  difficulty text not null default 'medium' check (difficulty in ('easy','medium','hard')),
  source_type text not null default 'practice' check (source_type in ('practice','official','memory_based','reconstructed','generated')),
  exam text,
  exam_year integer,
  shift text,
  source text,
  published boolean not null default false,
  generation_metadata jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index questions_chapter_bank on public.questions(chapter_id, published, difficulty, source_type);

create table public.chapter_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  status public.progress_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(user_id, chapter_id)
);
create index chapter_progress_user_status on public.chapter_progress(user_id, status);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Practice set',
  chapter_ids uuid[] not null,
  settings jsonb not null default '{}'::jsonb,
  status public.attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  deadline_at timestamptz,
  submitted_at timestamptz,
  score numeric(8,2),
  correct_count integer,
  incorrect_count integer,
  unanswered_count integer,
  accuracy numeric(5,2),
  duration_seconds integer
);
create index quiz_attempts_user_date on public.quiz_attempts(user_id, started_at desc);
create index quiz_attempts_chapters on public.quiz_attempts using gin(chapter_ids);

create table public.quiz_attempt_items (
  attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  question_id uuid references public.questions(id) on delete set null,
  position integer not null,
  prompt text not null,
  options jsonb not null,
  correct_answer text not null,
  explanation text not null,
  solution_steps jsonb not null,
  shortcut text,
  difficulty text not null,
  source_type text not null,
  user_answer text,
  marked_for_review boolean not null default false,
  is_correct boolean,
  primary key(attempt_id, position),
  unique(attempt_id, question_id)
);

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.solved_examples enable row level security;
alter table public.questions enable row level security;
alter table public.chapter_progress enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.quiz_attempt_items enable row level security;

create policy "Profiles are visible to their owner and admins" on public.profiles for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "Users update their own profile" on public.profiles for update to authenticated using (id = (select auth.uid()) or public.is_admin()) with check (id = (select auth.uid()) or public.is_admin());
create policy "Published subjects are visible" on public.subjects for select to authenticated using (published or public.is_admin());
create policy "Admins manage subjects" on public.subjects for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Published chapters are visible" on public.chapters for select to authenticated using ((published and exists(select 1 from public.subjects s where s.id=subject_id and s.published)) or public.is_admin());
create policy "Admins manage chapters" on public.chapters for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Published examples are visible" on public.solved_examples for select to authenticated using ((published and exists(select 1 from public.chapters c join public.subjects s on s.id=c.subject_id where c.id=chapter_id and c.published and s.published)) or public.is_admin());
create policy "Admins manage examples" on public.solved_examples for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage question bank" on public.questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Users manage their own progress" on public.chapter_progress for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Users view their own attempts" on public.quiz_attempts for select to authenticated using (user_id=(select auth.uid()));
create policy "Users view their own attempt items" on public.quiz_attempt_items for select to authenticated using (exists(select 1 from public.quiz_attempts a where a.id=attempt_id and a.user_id=(select auth.uid()) and a.status <> 'in_progress'));
create policy "Admins manage attempt items" on public.quiz_attempt_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

create function public.start_quiz(p_chapter_ids uuid[], p_settings jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_attempt uuid; v_count integer; v_minutes integer; v_item_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if coalesce(array_length(p_chapter_ids,1),0)=0 then raise exception 'Select at least one chapter'; end if;
  if exists(select 1 from unnest(p_chapter_ids) id left join public.chapters c on c.id=id where c.id is null or not c.published) then raise exception 'Chapter unavailable'; end if;
  v_count := least(greatest(coalesce((p_settings->>'question_count')::integer,10),1),100);
  v_minutes := least(greatest(coalesce((p_settings->>'time_limit_minutes')::integer,15),1),240);
  insert into public.quiz_attempts(user_id,title,chapter_ids,settings,deadline_at)
  values(v_user,coalesce(p_settings->>'title','Practice set'),p_chapter_ids,p_settings,now()+make_interval(mins=>v_minutes)) returning id into v_attempt;
  insert into public.quiz_attempt_items(attempt_id,question_id,position,prompt,options,correct_answer,explanation,solution_steps,shortcut,difficulty,source_type)
  select v_attempt,q.id,row_number() over(order by random()),q.prompt,q.options,q.correct_answer,q.explanation,q.solution_steps,q.shortcut,q.difficulty,q.source_type
  from public.questions q where q.chapter_id=any(p_chapter_ids) and q.published
    and (coalesce(p_settings->>'difficulty','mixed')='mixed' or q.difficulty=p_settings->>'difficulty')
    and (coalesce(p_settings->>'source_type','mixed')='mixed' or q.source_type=p_settings->>'source_type')
  order by (case when coalesce((p_settings->>'randomize')::boolean,true) then random() end), q.created_at limit v_count;
  get diagnostics v_item_count = row_count;
  if v_item_count=0 then delete from public.quiz_attempts where id=v_attempt; raise exception 'No questions match these settings'; end if;
  return jsonb_build_object('id',v_attempt,'started_at',now(),'deadline_at',now()+make_interval(mins=>v_minutes),'settings',p_settings,'items',(select jsonb_agg(jsonb_build_object('position',i.position,'prompt',i.prompt,'options',i.options,'difficulty',i.difficulty,'source_type',i.source_type) order by i.position) from public.quiz_attempt_items i where i.attempt_id=v_attempt));
end;
$$;
revoke all on function public.start_quiz(uuid[],jsonb) from public;
grant execute on function public.start_quiz(uuid[],jsonb) to authenticated;

create function public.save_quiz_answer(p_attempt_id uuid,p_position integer,p_answer text,p_marked boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_attempt public.quiz_attempts%rowtype;
begin
  select * into v_attempt from public.quiz_attempts where id=p_attempt_id and user_id=(select auth.uid()) for update;
  if not found or v_attempt.status <> 'in_progress' or (v_attempt.deadline_at is not null and now() > v_attempt.deadline_at) then raise exception 'Attempt is unavailable'; end if;
  update public.quiz_attempt_items set user_answer=p_answer,marked_for_review=p_marked where attempt_id=p_attempt_id and position=p_position;
  if not found then raise exception 'Question is unavailable'; end if;
end;
$$;
revoke all on function public.save_quiz_answer(uuid,integer,text,boolean) from public;
grant execute on function public.save_quiz_answer(uuid,integer,text,boolean) to authenticated;

create function public.submit_quiz(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_attempt public.quiz_attempts%rowtype; v_total integer; v_correct integer; v_incorrect integer; v_unanswered integer;
begin
  select * into v_attempt from public.quiz_attempts where id=p_attempt_id and user_id=(select auth.uid()) for update;
  if not found then raise exception 'Attempt unavailable'; end if;
  if v_attempt.status <> 'in_progress' then return jsonb_build_object('id',v_attempt.id,'status',v_attempt.status,'score',v_attempt.score,'accuracy',v_attempt.accuracy); end if;
  update public.quiz_attempt_items set is_correct=(user_answer=correct_answer) where attempt_id=p_attempt_id;
  select count(*),count(*) filter(where is_correct),count(*) filter(where user_answer is not null and not is_correct),count(*) filter(where user_answer is null)
  into v_total,v_correct,v_incorrect,v_unanswered from public.quiz_attempt_items where attempt_id=p_attempt_id;
  update public.quiz_attempts set status=case when now()>deadline_at then 'expired'::public.attempt_status else 'submitted'::public.attempt_status end,
    submitted_at=now(),correct_count=v_correct,incorrect_count=v_incorrect,unanswered_count=v_unanswered,
    score=v_correct-coalesce((settings->>'negative_marking')::numeric,0)*v_incorrect,
    accuracy=case when v_total=0 then 0 else round(100.0*v_correct/v_total,2) end,
    duration_seconds=greatest(0,extract(epoch from (least(now(),deadline_at)-started_at))::integer)
  where id=p_attempt_id returning * into v_attempt;
  return jsonb_build_object('id',v_attempt.id,'status',v_attempt.status,'total',v_total,'correct',v_correct,'incorrect',v_incorrect,'unanswered',v_unanswered,'score',v_attempt.score,'accuracy',v_attempt.accuracy,'started_at',v_attempt.started_at,'submitted_at',v_attempt.submitted_at,'duration_seconds',v_attempt.duration_seconds);
end;
$$;
revoke all on function public.submit_quiz(uuid) from public;
grant execute on function public.submit_quiz(uuid) to authenticated;

create function public.get_quiz_session(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_attempt public.quiz_attempts%rowtype;
begin
  select * into v_attempt from public.quiz_attempts where id=p_attempt_id and user_id=(select auth.uid());
  if not found or v_attempt.status <> 'in_progress' then raise exception 'Attempt unavailable'; end if;
  if now()>v_attempt.deadline_at then
    perform public.submit_quiz(p_attempt_id);
    return jsonb_build_object('expired',true);
  end if;
  return jsonb_build_object('id',v_attempt.id,'title',v_attempt.title,'started_at',v_attempt.started_at,'deadline_at',v_attempt.deadline_at,'settings',v_attempt.settings,
    'items',(select jsonb_agg(jsonb_build_object('position',i.position,'prompt',i.prompt,'options',i.options,'user_answer',i.user_answer,'marked_for_review',i.marked_for_review) order by i.position) from public.quiz_attempt_items i where i.attempt_id=v_attempt.id));
end;
$$;
revoke all on function public.get_quiz_session(uuid) from public;
grant execute on function public.get_quiz_session(uuid) to authenticated;

insert into public.subjects(name,slug,description,icon,color,position,published) values
('Quantitative Aptitude','quantitative-aptitude','Build confidence with numbers, patterns and practical problem solving.','01','peach',1,true),
('Reasoning Ability','reasoning-ability','Sharpen your logic, spot relationships and think through each clue.','02','lavender',2,true),
('English Language','english-language','Strengthen your reading, grammar and command of language.','03','mint',3,true)
on conflict(slug) do nothing;
insert into public.chapters(subject_id,title,slug,description,day_number,position,published)
select s.id,x.title,x.slug,x.description,x.day_number,x.position,true from (values
('quantitative-aptitude','Simplification and Approximation','simplification-approximation','Build accuracy with order of operations and estimation.',1,1),
('quantitative-aptitude','Number Series','number-series','Recognise patterns and find the missing term.',2,2),
('quantitative-aptitude','Quadratic Equations','quadratic-equations','Solve and compare roots with confidence.',3,3),
('reasoning-ability','Inequality','inequality','Read symbol relationships and draw valid conclusions.',1,1),
('reasoning-ability','Syllogism','syllogism','Use logical statements to test what must be true.',2,2),
('reasoning-ability','Coding-Decoding','coding-decoding','Find the rule behind coded words and sequences.',3,3),
('english-language','Error Spotting','error-spotting','Notice grammar, usage and sentence structure issues.',1,1),
('english-language','Cloze Test','cloze-test','Use context and grammar to complete a passage.',2,2)
) as x(subject_slug,title,slug,description,day_number,position) join public.subjects s on s.slug=x.subject_slug
on conflict(subject_id,slug) do nothing;

update public.chapters set lesson=jsonb_build_object(
  'intro','Simplification questions test whether you can combine arithmetic operations quickly and accurately. Use the order of operations, keep fractions and percentages manageable, and estimate when the answer choices allow it.',
  'sections',jsonb_build_array(
    jsonb_build_object('heading','Use the order of operations','body','Evaluate brackets first, then exponents and roots, then multiplication and division from left to right, and finally addition and subtraction from left to right.','items',jsonb_build_array('Work inside grouping symbols first.','Do multiplication and division in the order they appear.','Do addition and subtraction last.')),
    jsonb_build_object('heading','Turn percentages into friendly numbers','body','A percent is a fraction out of one hundred. For example, 25% is one quarter and 10% is one tenth. Reduce before multiplying when possible.','items',jsonb_build_array('10% of a number is the number divided by 10.','25% is one quarter; 50% is one half.','Estimate first to catch misplaced decimal points.'))
  )
) where slug='simplification-approximation';

insert into public.questions(chapter_id,prompt,options,correct_answer,explanation,solution_steps,difficulty,source_type,published)
select c.id,x.prompt,x.options::jsonb,x.answer,x.explanation,x.steps::jsonb,x.difficulty,'practice',true
from public.chapters c join (values
('Which value does 6 + 4 × 3 simplify to?','[{"id":"A","text":"30"},{"id":"B","text":"18"},{"id":"C","text":"24"},{"id":"D","text":"10"}]','B','Multiplication comes before addition.', '["Multiply 4 by 3 to get 12.","Add 6 to get 18."]','easy'),
('Evaluate (48 ÷ 6) + 7 × 2.','[{"id":"A","text":"30"},{"id":"B","text":"22"},{"id":"C","text":"23"},{"id":"D","text":"18"}]','B','Evaluate division and multiplication before adding.', '["48 ÷ 6 = 8.","7 × 2 = 14.","8 + 14 = 22."]','easy'),
('What is 25% of 240 plus 16?','[{"id":"A","text":"60"},{"id":"B","text":"76"},{"id":"C","text":"84"},{"id":"D","text":"64"}]','B','One quarter of 240 is 60.', '["25% of 240 = 240 ÷ 4 = 60.","60 + 16 = 76."]','easy'),
('Find √144 + 3².','[{"id":"A","text":"21"},{"id":"B","text":"25"},{"id":"C","text":"18"},{"id":"D","text":"27"}]','A','The root and exponent are evaluated before addition.', '["√144 = 12.","3² = 9.","12 + 9 = 21."]','easy'),
('Calculate 75% of 80 + 2/5 of 50.','[{"id":"A","text":"70"},{"id":"B","text":"80"},{"id":"C","text":"90"},{"id":"D","text":"65"}]','B','Convert the percentage to a fraction and evaluate each part.', '["75% of 80 = 60.","2/5 of 50 = 20.","60 + 20 = 80."]','medium'),
('Simplify (18² − 12²) ÷ (18 − 12).','[{"id":"A","text":"24"},{"id":"B","text":"30"},{"id":"C","text":"36"},{"id":"D","text":"6"}]','B','Use the difference of squares: a²−b²=(a−b)(a+b).', '["(18²−12²) ÷ (18−12) = (18+12).","The value is 30."]','medium'),
('What is 36% of 250?','[{"id":"A","text":"80"},{"id":"B","text":"90"},{"id":"C","text":"96"},{"id":"D","text":"75"}]','B','36% is 0.36.', '["250 × 36/100 = 25 × 36/10.","The value is 90."]','medium'),
('Evaluate 17 × 19.','[{"id":"A","text":"313"},{"id":"B","text":"323"},{"id":"C","text":"333"},{"id":"D","text":"343"}]','B','Use 17 × (20 − 1).', '["17 × 20 = 340.","340 − 17 = 323."]','medium'),
('Find 1/3 of 90 + 20% of 150.','[{"id":"A","text":"50"},{"id":"B","text":"60"},{"id":"C","text":"65"},{"id":"D","text":"75"}]','B','Evaluate each part before addition.', '["1/3 of 90 = 30.","20% of 150 = 30.","30 + 30 = 60."]','medium'),
('Calculate (5/8 + 3/4) × 16.','[{"id":"A","text":"20"},{"id":"B","text":"22"},{"id":"C","text":"24"},{"id":"D","text":"26"}]','B','Write the fractions with a common denominator.', '["3/4 = 6/8, so 5/8 + 6/8 = 11/8.","11/8 × 16 = 22."]','hard')
) as x(prompt,options,answer,explanation,steps,difficulty) on true
where c.slug='simplification-approximation' and not exists(select 1 from public.questions q where q.chapter_id=c.id);

grant usage on schema public to authenticated;
grant select,update on public.profiles to authenticated;
grant select,insert,update,delete on public.subjects,public.chapters,public.solved_examples,public.questions to authenticated;
grant select,insert,update,delete on public.chapter_progress to authenticated;
grant select on public.quiz_attempts to authenticated;
grant select on public.quiz_attempt_items to authenticated;
