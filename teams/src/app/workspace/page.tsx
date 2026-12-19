import { Suspense } from "react";
import { TaskWorkspace } from "@/components/workspace/TaskWorkspace";
export const metadata = { title: "Task workspace | XMUM Compass" };
export default function Page() { return <Suspense><TaskWorkspace /></Suspense>; }
