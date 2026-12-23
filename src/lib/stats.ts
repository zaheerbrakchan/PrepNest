import { db } from "@/lib/db";
import { attemptExamSql } from "@/lib/exam";
import type { ExamKey } from "@/lib/mock-plan";

// Activity days are counted in Indian Standard Time, the exam's audience.
const TZ = "Asia/Kolkata";

function dayKey(d: Date) {
  return d.toLocaleDateString("en-CA", { timeZone: TZ });
}

export function streakFrom(days: string[]) {
  const set = new Set(days);
  const cursor = new Date();
  // A streak is still alive if the learner practised yesterday but not yet today.
  if (!set.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (set.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

async function activityDays(userIds: string[]) {
  const { rows } = await db.query(
    `select user_id, to_char(d,'YYYY-MM-DD') as day from (
       select user_id,(submitted_at at time zone '${TZ}')::date as d from prepnest.quiz_attempts where submitted_at is not null and user_id=any($1::uuid[])
       union
       select user_id,(completed_at at time zone '${TZ}')::date from prepnest.chapter_progress where completed_at is not null and user_id=any($1::uuid[])
     ) x group by user_id, d`,
    [userIds],
  );
  const map = new Map<string, string[]>();
  for (const r of rows) map.set(r.user_id, [...(map.get(r.user_id) ?? []), r.day]);
  return map;
}

export type Badge = { id: string; label: string; detail: string; earned: boolean; icon: string };

/** One learner's home page numbers, for one exam stage (prelims or mains) only. The streak counts all study. */
export async function userOverview(userId: string, exam: ExamKey = "prelims") {
  const EX = attemptExamSql("a");
  const [{ rows: subjects }, { rows: totals }, { rows: recent }, { rows: best }, days] = await Promise.all([
    db.query(
      `select s.id,s.name,s.slug,s.color,s.icon,count(c.id)::int topics,
         count(p.chapter_id) filter(where p.status='completed')::int completed
       from prepnest.subjects s
       left join prepnest.chapters c on c.subject_id=s.id and c.published
       left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$1
       where s.published and s.track=$2 group by s.id order by s.position`,
      [userId, exam],
    ),
    db.query(
      `select count(*)::int attempts, coalesce(sum(correct_count),0)::int correct, coalesce(sum(incorrect_count),0)::int incorrect,
         coalesce(sum(correct_count+incorrect_count+unanswered_count),0)::int questions, coalesce(max(accuracy),0)::float best_accuracy,
         count(*) filter(where accuracy=100 and correct_count>=5)::int perfect
       from prepnest.quiz_attempts a where a.user_id=$1 and a.status in ('submitted','expired') and ${EX}=$2`,
      [userId, exam],
    ),
    db.query(
      `select id,title,status,started_at,score,accuracy,correct_count,incorrect_count,unanswered_count,settings from prepnest.quiz_attempts a where a.user_id=$1 and ${EX}=$2 order by started_at desc limit 5`,
      [userId, exam],
    ),
    db.query(
      `select c.id,c.title,s.slug subject_slug,s.name subject_name,c.position,c.estimated_minutes minutes,p.status
       from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id
       left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$1
       where c.published and s.published and s.track=$2 and coalesce(p.status,'')<>'completed'
       order by (p.status='in_progress') desc nulls last, s.position, c.position limit 3`,
      [userId, exam],
    ),
    activityDays([userId]),
  ]);
  const t = totals[0];
  const myDays = days.get(userId) ?? [];
  const streak = streakFrom(myDays);
  const completedTopics = subjects.reduce((n, s) => n + s.completed, 0);
  const totalTopics = subjects.reduce((n, s) => n + s.topics, 0);
  const attempted = t.correct + t.incorrect;
  const accuracy = attempted ? Math.round((100 * t.correct) / attempted) : 0;
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const key = dayKey(d);
    return { key, active: myDays.includes(key), label: d.toLocaleDateString("en-IN", { weekday: "narrow", timeZone: TZ }) };
  });
  const badges: Badge[] = [
    { id: "first", icon: "🌱", label: "First step", detail: "Finish your first practice set", earned: t.attempts >= 1 },
    { id: "topic", icon: "📘", label: "Topic tamer", detail: "Complete a topic lesson", earned: completedTopics >= 1 },
    { id: "streak3", icon: "🔥", label: "On a roll", detail: "Practise 3 days in a row", earned: streak >= 3 },
    { id: "hundred", icon: "💯", label: "Century", detail: "Answer 100 questions", earned: t.questions >= 100 },
    { id: "perfect", icon: "🎯", label: "Bullseye", detail: "Score 100% on a set of 5+", earned: t.perfect >= 1 },
    { id: "five", icon: "🏅", label: "Halfway hero", detail: "Complete 5 topics", earned: completedTopics >= 5 },
    { id: "streak7", icon: "⚡", label: "Unstoppable", detail: "7-day streak", earned: streak >= 7 },
    { id: "all", icon: "🏆", label: "Syllabus master", detail: "Complete every topic", earned: totalTopics > 0 && completedTopics === totalTopics },
  ];
  const { rows: focusAreas } = await db.query(
    `select c.id,c.title,s.name subject_name,count(*)::int attempted,
       round(100.0*count(*) filter(where i.is_correct)/count(*))::int accuracy
     from prepnest.quiz_attempt_items i
     join prepnest.quiz_attempts a on a.id=i.attempt_id and a.user_id=$1 and a.status in ('submitted','expired')
     left join prepnest.questions q on q.id=i.question_id
     join prepnest.chapters c on c.id=q.chapter_id or (q.id is null and c.slug=i.topic)
     join prepnest.subjects s on s.id=c.subject_id
     where i.user_answer is not null and s.track=$2
     group by c.id,c.title,s.name
     having count(*)>=4 and 100.0*count(*) filter(where i.is_correct)/count(*) < 70
     order by 5, 4 desc limit 3`,
    [userId, exam],
  );
  return { focusAreas: focusAreas as { id: string; title: string; subject_name: string; attempted: number; accuracy: number }[], subjects, totals: t, recent, nextTopics: best, streak, completedTopics, totalTopics, accuracy, last14, badges };
}

export type LeaderRow = {
  id: string;
  display_name: string;
  points: number;
  correct: number;
  attempted: number;
  accuracy: number;
  topics: number;
  sets: number;
  streak: number;
};

/** Points: 10 per correct answer, 25 per completed topic, a small bonus per day of streak. */
export async function leaderboard(period: "week" | "all"): Promise<LeaderRow[]> {
  const since = period === "week" ? "now() - interval '7 days'" : "'-infinity'::timestamptz";
  const { rows } = await db.query(
    `select p.id,p.display_name,
       coalesce(q.correct,0)::int correct, coalesce(q.attempted,0)::int attempted, coalesce(q.sets,0)::int sets, coalesce(c.topics,0)::int topics
     from prepnest.profiles p
     left join (select user_id,sum(correct_count) correct,sum(correct_count+incorrect_count) attempted,count(*) sets
                from prepnest.quiz_attempts where status in ('submitted','expired') and submitted_at>=${since} group by user_id) q on q.user_id=p.id
     left join (select user_id,count(*) topics from prepnest.chapter_progress where status='completed' and completed_at>=${since} group by user_id) c on c.user_id=p.id`,
  );
  const days = await activityDays(rows.map((r) => r.id));
  return rows
    .map((r) => {
      const streak = streakFrom(days.get(r.id) ?? []);
      return {
        ...r,
        streak,
        accuracy: r.attempted ? Math.round((100 * r.correct) / r.attempted) : 0,
        points: r.correct * 10 + r.topics * 25 + streak * 5,
      };
    })
    .sort((a, b) => b.points - a.points || b.accuracy - a.accuracy);
}

export function cheer(accuracy: number, attempted: number) {
  if (!attempted) return { title: "Thanks for showing up! 🌱", body: "No worries about the score this time. Open the solutions below, learn the method, and give it another go. Every expert was once a beginner." };
  if (accuracy >= 90) return { title: "Outstanding! 🎉", body: "Brilliant, that's exam-ready accuracy. Keep practising to stay sharp, and try a shorter timer to build even more speed." };
  if (accuracy >= 75) return { title: "Good going! 🌟", body: "You're clearly getting it. Keep up the practice: review the few you missed and you'll be unstoppable." };
  if (accuracy >= 50) return { title: "Nice effort, you're getting there 💪", body: "More than half right! Read the solutions below, especially the shortcuts, and keep practising. The next one will be better." };
  return { title: "No worries, we'll get there together 🌱", body: "Every set you finish makes you stronger. Go through each solution slowly, and tap 'Explain simpler' wherever it feels confusing. You've got this!" };
}

/** Stars for a finished set: one just for finishing, more for accuracy. */
export function starsFor(accuracy: number, attempted: number) {
  if (!attempted) return 1;
  return accuracy >= 75 ? 3 : accuracy >= 50 ? 2 : 1;
}
