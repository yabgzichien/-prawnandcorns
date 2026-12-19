import { COURSE_BY_ID, type ClassSession } from "./data/academics.ts";
import { classesOn, upcomingClasses, TODAY_IDX } from "./schedule.ts";
import { atDay, dateShort, dayLong, timeOf } from "./time.ts";
import { parseRelativeDate } from "./relative-date.ts";
import { DEMO_NOW, WEEK_START } from "./time.ts";
import type { CampusData } from "./sync/view.ts";
import type { AgentCard } from "./agent.ts";

export const SUBMISSION_NOTE = "Compass cannot upload work or verify real submissions. Submit manually on your school's Moodle.";

export function assignmentFacts(data: CampusData, local: readonly string[]) {
  return data.assignments.map(({ id, title, due, weight, status }) => ({
    id, title, due, weight, status, markedDoneLocally: local.includes(id),
    submittedInDemo: status === "submitted", officialSubmission: "unknown" as const,
  }));
}

type Answer = { tool: "get_demo_assignments" | "get_demo_timetable"; text: string; card?: AgentCard };
type Turn = { role: string; text: string };
const dayLabel = (day: number) => {
  const date = atDay(day, "00:00");
  return dayLong(date) + " " + dateShort(date);
};
export const describe = (c: ClassSession) => c.courseId.toUpperCase() + " " + (COURSE_BY_ID[c.courseId]?.title ?? "") +
  (c.status === "makeup" ? " make-up " : " ") + c.kind + ", " + c.start + " to " + c.end + " in " + c.room;

const weekdays = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const numerals: Record<string, number> = { 一:1, 二:2, 两:2, 三:3, 四:4, 五:5, 六:6, 七:7, 八:8, 九:9, 十:10, 十一:11, 十二:12 };

export function dayOfQuery(text: string) {
  const normalized = text.replace(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})[日号]?/g,
    (_, y, m, d) => " " + d + "/" + m + (y ? "/" + y : "") + " ")
    .replace(/(下|上)?(?:星期|周|礼拜)([一二三四五六日天])/g, (_, offset, day) =>
      " " + (offset === "下" ? "next " : offset === "上" ? "last " : "") + weekdays["一二三四五六日".indexOf(day === "天" ? "日" : day)] + " ")
    .replace(/今天|今日/g," today ").replace(/明天|明日/g," tomorrow ").replace(/后天/g," day after tomorrow ");
  const resolve = (s: string) => parseRelativeDate(s, DEMO_NOW, { includeLaterAsToday: false, nextWeekdayAlwaysNextWeek: true });
  const date = resolve(normalized);
  if (!date) return;
  const other = resolve(normalized.toLowerCase().replace(date.phrase, ""));
  if (other && other.date !== date.date) return -1;
  return (Date.parse(date.date + "T00:00:00+08:00") - WEEK_START.getTime()) / 86400000;
}

function clockOfQuery(text: string) {
  const t = text.toLowerCase().replace(/：/g, ":")
    .replace(/(十一|十二|[一二两三四五六七八九十])(?=[点时])/g, n => String(numerals[n]))
    .replace(/(\d{1,2})[点时](半|\d{1,2}分?)?/g, (_, h, m) => h + ":" + (m === "半" ? "30" : (m ?? "00").replace("分","").padStart(2,"0")));
  const match = t.match(/(?:^|[^\d])(\d{1,2})(?:[:.](\d{2})\s*([ap]\.?m\.?)?|\s*([ap]\.?m\.?))(?!\d)/);
  if (!match) return;
  let hour = Number(match[1]);
  const period = match[3] || match[4];
  if (hour > 23 || Number(match[2]) > 59 || (period && (hour === 0 || hour > 12))) return "invalid";
  if (period) hour = hour % 12 + (period.startsWith("p") ? 12 : 0);
  else if (/下午|晚上|中午|afternoon|evening/.test(t) && hour < 12) hour += 12;
  return String(hour).padStart(2,"0") + ":" + (match[2] ?? "00");
}

const clean = (text: string) => text.toLowerCase().replace(/([a-z])(\d)/g,"$1 $2").replace(/[^a-z0-9]+/g," ").trim();
export function namedTasks(text: string, data: CampusData) {
  const query = " " + clean(text) + " ";
  return data.assignments.filter(task => {
    const title = clean(task.title.split(":")[0]);
    const short = title.match(/\b(?:quiz|lab|problem set) \d+$/)?.[0];
    return [title, short].some(term => term && query.includes(" " + term + " "));
  }).map(a => a.id);
}

type Topic = { kind:"class"; day?:number; time?:string } | { kind:"assignment"; ids:string[]; unknown:boolean; deadline?:boolean };

// Only carry query parameters across adjacent turns. Never reuse an earlier answer as evidence.
function topic(text: string, data: CampusData, prior?: Topic): Topic | undefined {
  if (/\b(what if|plan|book|remind|email|free time|skip|reschedule|draft|study session|pretend)\b|假如|如果|安排|提醒|预约|写邮件/i.test(text)) return;
  const day = dayOfQuery(text);
  const time = clockOfQuery(text);
  const ids = namedTasks(text, data);
  const challenge = /\b(contradict\w*|wrong|sure|double.check|recheck|disagree\w*|inconsistent|but|card|which|really|again|actually|instead|verify|what about|how about|where|cancelled|canceled|still|that time|same time|room|now)\b|矛盾|确认|不对|真的吗|确定|再查|再看|现在|那|呢|取消|哪|地点|刚才/i.test(text);
  const coursework = /\b(moodle|assignments?|quiz|lab|homework|coursework)\b|作业|测验/i.test(text) || ids.length > 0;
  const status = /\b(submit(?:ted|ting)?|submissions?|turned in|handed in|uploaded|done|completed|marked (?:as )?done)\b|提交|交了|交过|交上|交了吗|完成|上传/i.test(text);
  const due = /\b(due|deadline)\b|截止|哪天交|什么时候交/i.test(text);
  if ((due && (ids.length || prior?.kind === "assignment")) ||
      (!status && prior?.kind === "assignment" && prior.deadline && ids.length)) {
    const selected = ids.length ? ids : prior?.kind === "assignment" && !coursework ? prior.ids : [];
    if (selected.length) return {kind:"assignment", ids:selected, unknown:false, deadline:true};
  }
  if ((status && (coursework || prior?.kind === "assignment")) || (prior?.kind === "assignment" && (ids.length || coursework && challenge))) {
    const unknown = /\b(?:quiz|lab|problem set)\s*\d+/i.test(text) && !ids.length;
    return { kind:"assignment", ids: !unknown && !ids.length && prior?.kind === "assignment" && !coursework ? prior.ids : ids, unknown };
  }
  const timetable = /\b(class(?:es)?|timetable|lecture|tutorial|attend|make[ -]?up|[a-z]{2,5}\d{4})\b|课|上哪|教室/i.test(text);
  if (timetable || (prior?.kind === "class" && !coursework && (day !== undefined || time || challenge) && !/\b(fees|finance|inbox|room booking|club)\b|学费|邮箱/i.test(text))) {
    const last = prior?.kind === "class" ? prior : undefined;
    return { kind:"class", day: day ?? last?.day, time: time ?? (challenge || !timetable ? last?.time : undefined) };
  }
  if (challenge && prior?.kind === "assignment" && !/\b(fees|finance|inbox|room|club)\b|学费|邮箱/i.test(text)) return prior;
}

export function academicAnswer(prompt: string, data: CampusData, local: readonly string[], turns: readonly Turn[] = []): Answer | undefined {
  // Read the same snapshot as the timetable. Avoid intercepting travel feasibility or scheduling questions.
  const question = prompt.trim().replace(/[?.!？！。]+$/u, "").trim();
  if (/^(?:(?:please |can you |could you )?(?:tell me |show me )?|i forgot )?(?:where(?: is|'s|’s| do i go for)?|which (?:room|building) is|what room is) (?:my |the )?next (?:class|lecture|tutorial)(?: is| in| held| located| at)?$/i.test(question)
      || /^(?:请问|帮我查一下|告诉我)?(?:我的?)?下(?:一)?[堂节]课(?:是)?(?:要)?(?:在|去)?(?:哪(?:里|儿|个教室|间课室|栋楼)?|什么地方)(?:上课|上|啊|呢)?$/u.test(question)) {
    const session = upcomingClasses(DEMO_NOW, data.classes)[0];
    const zh = /课/.test(question);
    const tool = "get_demo_timetable";
    if (!session) return {tool, text: zh ? "本周课表没有更多课程。" : "No upcoming classes in this week's timetable."};
    const title = COURSE_BY_ID[session.courseId]?.title ?? session.courseId;
    return {tool, card:{kind:"class", session}, text: zh
      ? `下一堂课在 **${session.room}**。周${"一二三四五六日"[session.day % 7]} ${session.start} 上 ${title}。`
      : `Your next class is in **${session.room}**. ${title} starts at ${session.start} on ${dayLabel(session.day)}.`};
  }
  const prior = turns.filter(t => t.role === "user").reduce<Topic | undefined>((prev, t) => topic(t.text, data, prev), undefined);
  const request = topic(prompt, data, prior);
  if (!request) return;
  const zh = /[\u3400-\u9fff]/.test(prompt);
  if (request.kind === "assignment") {
    if (request.deadline) {
      const items = data.assignments.filter(a => request.ids.includes(a.id));
      if (!items.length) return;
      const lines = items.map(a => a.title + (zh ? " 截止于 " : " due ") + dateShort(new Date(a.due)) + " " + timeOf(new Date(a.due)));
      return {tool:"get_demo_assignments", text:lines.join("\n\n"), card:{kind:"deadlines",items}};
    }
    const rows = assignmentFacts(data, local).filter(a => !request.unknown && (request.ids.length ? request.ids.includes(a.id) : a.markedDoneLocally || a.submittedInDemo));
    const lines = rows.map(a => a.title + (zh
      ? a.submittedInDemo ? "：示例记录显示已交。" : a.markedDoneLocally ? "：仅在本机标记完成，没有上传。" : "：示例记录中没有提交。"
      : a.submittedInDemo ? ": submitted in sample records." : a.markedDoneLocally ? ": done here only. No upload was made by Compass." : ": no submission in sample records."));
    if (!lines.length) lines.push(zh ? "没有找到匹配的作业记录，请核对名称。" : "No matching records. Check the assignment title.");
    lines.push(zh ? "Compass 无法上传作业或核实学校的提交状态，请手动到学校 Moodle 提交。" : SUBMISSION_NOTE);
    return { tool: "get_demo_assignments", text: lines.join("\n\n") };
  }
  const {day, time} = request;
  if (!time) return;
  const tool = "get_demo_timetable";
  if (day === undefined) return {tool, text: zh ? "要查哪一天的课？" : "Which day should I check?"};
  if (day < 0 || day > Math.max(6, TODAY_IDX + 1) || time === "invalid") return {tool, text: zh ? "日期或时间不匹配，请核对本周课表范围。" : "Check the time and date against the current timetable week."};
  const items = classesOn(day, data.classes);
  const matches = items.filter(c => c.start <= time && time < c.end);
  const active = matches.filter(c => c.status !== "cancelled");
  const cancelled = matches.filter(c => c.status === "cancelled");
  const label = (d:number) => zh ? "周" + "一二三四五六日"[d % 7] + " " + dateShort(atDay(d,"00:00")) : dayLabel(d);
  const lines = [label(day) + " " + time];
  if (!active.length) lines.push(zh ? "这个时段没有要上的课。" : "No active class at this time.");
  for (const c of active) lines.push((zh ? active.length === 1 ? "应上：" : "有课：" : active.length === 1 ? "Attend " : "Scheduled: ") + describe(c) + ".");
  if (!cancelled.length) lines.push(zh ? "这个时段没有取消的课。" : "No cancelled classes at this time.");
  for (const c of cancelled) {
    lines.push((zh ? "已取消：" : "Cancelled: ") + describe(c) + ".");
    const related = data.classes.filter(r => r.status === "makeup" && r.courseId === c.courseId && c.noticeId && r.noticeId === c.noticeId);
    for (const r of related) lines.push(label(r.day) + (zh ? " 补课：" : ": ") + describe(r) + ".");
  }
  return { tool, text: lines.join("\n\n"), card: { kind: "schedule", label: label(day), items } };
}
