import { SYSTEM_IDS, SYSTEM_LABEL, type SystemId } from "./world/types.ts";

export const ACCESS_NOTICE = "Compass uses simulated campus records. Official university accounts cannot be linked yet.";

export const SERVICE_USE: Record<SystemId, string> = {
  ac: "Checking classes and cancellations requires read access to timetables and academic notices.",
  moodle: "Checking coursework requires read access to assignments, deadlines and submission records.",
  finance: "Checking fees requires read access to balances and instalment dates.",
  mail: "Checking the inbox requires read access to senders, subjects, dates and message text.",
};
const topics: Record<SystemId, RegExp> = {
  ac: /\b(ac|academic cent(?:re|er)|timetable|class schedule|lectures?|tutorials?|classes|class|make[ -]?up|[a-z]{2,5}\d{4})\b|什么课|哪些课|课表|上课|节课|有课|补课|教室|学术中心/i,
  moodle: /\b(moodle|assignments?|deadlines?|homework|coursework|quiz|lab \d+|submitted|submissions?)\b|作业|提交|交了|测验/i,
  finance: /\b(finance|fees?|tuition|balance|invoices?|receipts?|instalments?)\b|学费/i,
  mail: /\b(inbox|mailbox|emails|(?:my|check|university|campus|real|official) (?:mail|email)|read (?:my )?(?:mail|email))\b|邮箱|邮件/i,
};

export function requiredServices(prompt: string, tools: readonly string[] = [], cards: readonly string[] = []) {
  const signals = [...tools, ...cards].join(" ");
  const plan = /study.plan|propose_day_recovery|simulate_what_if|evaluate_smart_gap/.test(signals) || /study plan|plan my week/i.test(prompt);
  const known: Record<SystemId, boolean> = {
    ac: plan || /timetable|(?:^| )(schedule|class)(?: |$)/.test(signals),
    moodle: plan || /moodle|assignments|deadlines/.test(signals),
    finance: /finance|documents|fees/.test(signals),
    mail: /read_notice|extract_notice|inbox/.test(signals),
  };
  return SYSTEM_IDS.filter(s => known[s] || topics[s].test(prompt));
}

export function serviceStatus(system: SystemId, enabled: boolean, failed: boolean, declined: boolean) {
  const demo = failed ? "Refresh failed" : enabled ? "Sync active" : declined ? "Connect later" : "Not connected";
  return { system, official: "unavailable" as const, demo, label: SYSTEM_LABEL[system], purpose: SERVICE_USE[system] };
}

export function declinedServices(text: string) {
  return /\b(?:don['’]t|do not|never|decline to) (?:connect|link|sync|authori[sz]e)\b|(?:不要|暂不|拒绝|别|先不)(?:连接|同步|授权)/i.test(text)
    ? requiredServices(text) : [];
}

export function officialRequest(text: string) {
  const systems = requiredServices(text);
  if (declinedServices(text).length) return /[\u3400-\u9fff]/.test(text)
    ? "已保留当前设置，可以继续使用模拟数据。"
    : "Your settings are unchanged. You can keep using simulated data.";
  if (!systems.length || !/\b(real|official|actual|connected|connect|authori[sz]e|sign in|log in|live account|school account|link my)\b|真实|授权|连接/i.test(text) || /\bdemo\b/i.test(text)) return;
  const names = systems.map(s => SYSTEM_LABEL[s]).join(" and ");
  return /[\u3400-\u9fff]/.test(text) ? names + " 尚未开放学校账号接入。你可以使用模拟数据，或提供不含个人信息的内容。" : names + " is not connected to your school account. Official access is unavailable. You can continue with simulated data or share non-sensitive details here.";
}

export const cancelsQuestions = (text: string) => /^(?:please\s+)?(?:cancel(?: (?:it|this|that|the booking|the request|the questions))?|never mind|nevermind|stop|取消|不用了)[.!。！ ]*$/i.test(text.trim());
