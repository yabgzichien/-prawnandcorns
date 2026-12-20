"use client";
import { useRouter } from "next/navigation";
import TeamChat from "@/components/teams/TeamChat";
export default function TeamsPage(){
  const router = useRouter();
  return <div style={{height:"100dvh"}}><TeamChat onBack={()=>router.push("/")} /></div>
}
