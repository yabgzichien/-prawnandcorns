import { academicAnswer, dayOfQuery, namedTasks, describe } from "./academic-answer.ts";
import { declinedServices } from "./campus-access.ts";
import { classesOn } from "./schedule.ts";
import { atDay, dateShort, dayLong, timeOf } from "./time.ts";
import type { CampusData } from "./sync/view.ts";
import type { Snapshot } from "./sync/types.ts";
import type { SystemId } from "./world/types.ts";
import type { AgentCard } from "./agent.ts";

// Keep cross-service questions on the agent path so both parts are answered.
function combinedRead(text: string) {
  return /\b(classes|lectures|timetable)\b|课表|课程|上课/i.test(text) &&
    /\b(assignments?|homework|deadlines?|due)\b|作业|截止/i.test(text);
}
export function lookupService(text: string) {
  if (combinedRead(text)) return;
  if (/\b(today|tomorrow)\b|今天|明天/.test(text.toLowerCase()) && /\b(classes|timetable|lectures)\b|有哪些课|什么课|课表/i.test(text)
      && !/\b(next|after|before|first|last|free|only)\b|下一|之后|之前|空闲/i.test(text)) return "ac";
  if (/\b(due|deadline)\b|截止|哪天交/i.test(text) && /\b(quiz|lab|problem set|assignment|moodle)\b|作业/i.test(text)) return "moodle";
}

type Read = { tool: string; text: string; card?: AgentCard };
type Turn = {role:string; text:string};

// Never replay a prompt through the agent or its action tools after a sync.
export function readAfterSync(system: SystemId, prompt: string, data: CampusData, snapshot: Snapshot | null,
  local: readonly string[], turns: Turn[]): Read | undefined {
  if (combinedRead(prompt) || declinedServices(prompt).length || /\b(send|pay|book|upload|delete|cancel my|remind|draft|plan|what if)\b|发送|付款|预约|上传|删除|提醒|计划|如果/i.test(prompt)) return;
  if (/^(?:connect|link|sync|连接|同步)/i.test(prompt.trim()) && !/class|timetable|assignment|deadline|fees|inbox|课|作业|学费|邮箱/i.test(prompt)) return;
  const zh = /[\u3400-\u9fff]/.test(prompt);
  const facts = academicAnswer(prompt, data, local, turns);
  if (facts) return (facts.tool === "get_demo_timetable" ? "ac" : "moodle") === system ? facts : undefined;
  if (system === "ac") {
    const day = dayOfQuery(prompt) ?? 0;
    if (day < 0 || day > 6) return;
    const date = atDay(day, "00:00");
    const label = dayLong(date) + " " + dateShort(date);
    const items = classesOn(day, data.classes);
    const lines = items.map(c => (c.status === "cancelled" ? (zh ? "已取消：" : "Cancelled: ") : "") + describe(c));
    return {tool:"get_demo_timetable", text:[label, ...lines].join("\n\n"), card:{kind:"schedule", label, items}};
  }
  if (system === "moodle") {
    const ids = namedTasks(prompt, data);
    if (!ids.length && /\b(?:quiz|lab|problem set)\s*\d+/i.test(prompt)) return;
    const items = data.assignments.filter(a => ids.length ? ids.includes(a.id) : a.status !== "submitted")
      .sort((a,b) => a.due.localeCompare(b.due)).slice(0,5);
    const lines = items.map(a => a.title + (zh ? " 截止于 " : " due ") + dateShort(new Date(a.due)) + " " + timeOf(new Date(a.due)));
    return {tool:"get_demo_assignments", text:lines.join("\n\n") || (zh ? "暂无作业记录。" : "No assignments found."), card:{kind:"deadlines",items}};
  }
  if (!snapshot) return;
  const rows = snapshot.items.flatMap(i => {
    if (i.source !== system) return [];
    if (i.kind === "notice") return [i.sender + ": " + i.subject];
    if (i.kind === "fee" && i.status !== "paid") return [i.description + ": " + i.currency + " " + i.amount + " (" + dateShort(new Date(i.due)) + ")"];
    return [];
  });
  return {tool:system === "finance" ? "get_demo_finance" : "read_notice", text:rows.slice(0,5).join("\n\n") || (zh ? "暂无匹配记录。" : "No matching records.")};
}
