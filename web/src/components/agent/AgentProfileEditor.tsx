"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { AVATARS, VOICES, STYLES, sanitizeAgentProfile, sanitizeAvatarData, saveAgentProfile, type AgentProfile } from "@/lib/agent-profile";
import { prepareAvatar } from "@/lib/avatar-upload";

export function AgentProfileEditor({ profile, onChange, onUploadBusy }: { profile: AgentProfile; onChange: (profile: AgentProfile) => void; onUploadBusy: (busy: boolean) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; onUploadBusy(false); };
  }, [onUploadBusy]);
  async function upload(file: File) {
    setUploading(true);
    onUploadBusy(true);
    setUploadError("");
    try {
      const customAvatar = sanitizeAvatarData(await prepareAvatar(file));
      if (!customAvatar) throw new Error("This image could not be processed. Try another.");
      if (active.current) onChange({ ...profile, avatar: "custom", customAvatar });
    } catch (error) {
      if (active.current) setUploadError(error instanceof Error ? error.message : "Could not open this image.");
    } finally {
      if (active.current) { setUploading(false); onUploadBusy(false); }
    }
  }
  return <div className="live-profile-editor">
    <fieldset disabled={uploading}>
      <legend>Agent avatar</legend>
      <div className="live-profile-avatars">
        {Object.entries(AVATARS).map(([key, src]) => <button key={key} type="button" aria-label={key === "corn" ? "Corn mascot" : "Prawn mascot"} aria-pressed={profile.avatar === key} onClick={() => onChange({ ...profile, avatar: key as AgentProfile["avatar"] })}>
          <Image src={src} alt="" width={48} height={48} />
        </button>)}
        {profile.customAvatar && <button type="button" aria-label="Custom avatar" aria-pressed={profile.avatar === "custom"} onClick={() => onChange({ ...profile, avatar: "custom" })}><Image src={profile.customAvatar} alt="" width={48} height={48} unoptimized/></button>}
        <button type="button" aria-label="Upload avatar" title="Upload avatar" className="agent-avatar-upload" onClick={() => fileInput.current?.click()}><Upload size={24} aria-hidden="true"/></button>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose avatar image" hidden tabIndex={-1} onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (file) void upload(file); }}/>
      </div>
      <p>{uploading ? "Preparing image..." : "JPG, PNG or WebP. Your avatar stays in this browser."}</p>
      {uploadError && <p role="alert">{uploadError}</p>}
      {profile.customAvatar && <button type="button" className="agent-avatar-remove" onClick={() => onChange({ ...profile, customAvatar: undefined, avatar: profile.avatar === "custom" ? "corn" : profile.avatar })}>Remove uploaded avatar</button>}
    </fieldset>
    <label>Agent name<input disabled={uploading} value={profile.name} maxLength={32} onChange={e => onChange({ ...profile, name: e.target.value })} /></label>
    <label>Voice<select disabled={uploading} aria-label="Voice" value={profile.voice} onChange={e => onChange({ ...profile, voice: e.target.value as AgentProfile["voice"] })}>{VOICES.map(v => <option key={v}>{v}</option>)}</select></label>
    <label>Conversation style<select disabled={uploading} aria-label="Conversation style" value={profile.style} onChange={e => onChange({ ...profile, style: e.target.value as AgentProfile["style"] })}>{STYLES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></label>
  </div>;
}

export function AgentProfileDialog({ profile, onClose }: { profile: AgentProfile; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(profile);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  return <dialog
    ref={dialog}
    className="agent-profile-dialog"
    aria-label="Customize agent"
    onCancel={e => { e.preventDefault(); e.stopPropagation(); onClose(); }}
    onClick={e => {
      if (e.target !== e.currentTarget) return;
      // The native backdrop and the dialog padding both target the dialog.
      const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
      if (e.clientX < left || e.clientX >= right || e.clientY < top || e.clientY >= bottom) {
        e.stopPropagation();
        onClose();
      }
    }}
  >
    <header><div><h2>Your agent</h2><p>Make Compass feel like yours.</p></div><button type="button" className="press live-call-iconButton" aria-label="Close agent settings" onClick={onClose}><X size={19}/></button></header>
    <form onSubmit={e => { e.preventDefault(); if (uploading) return; if (saveAgentProfile(sanitizeAgentProfile(draft))) onClose(); else setError("Could not save preferences in this browser."); }}>
      <AgentProfileEditor profile={draft} onChange={setDraft} onUploadBusy={setUploading}/>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={uploading}>Save changes</button>
    </form>
  </dialog>;
}
