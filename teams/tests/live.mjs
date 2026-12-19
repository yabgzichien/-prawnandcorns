import { dispatch, roster, limit } from "../src/lib/team.ts";
const history = [
  {
    id: 1,
    from: "You",
    text: "@everyone We have 90 seconds to pitch a campus study app. What should we demonstrate? Ask Ryan to check feasibility.",
  },
];
const counts = new Map();
let tasks = dispatch(history[0], roster, history, [], counts);
while (tasks.length && history.length <= limit) {
  const task = tasks.shift();
  const res = await fetch("http://127.0.0.1:3788/api/teams", {
    method: "POST",
    headers: {
      Origin: "http://127.0.0.1:3788",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      history,
      team: roster,
      task,
      last: history.length === limit,
    }),
  });
  if (!res.ok) throw Error(String(res.status));
  const m = { id: history.length + 1, from: task.name, ...(await res.json()) };
  console.log(m);
  history.push(m);
  counts.set(m.from, (counts.get(m.from) ?? 0) + 1);
  tasks = dispatch(m, roster, history, tasks, counts);
}
if (
  new Set(history.map((m) => m.from)).size < 3 ||
  !history.some((m) => m.reply > 1)
)
  throw Error("Missing handoff");
