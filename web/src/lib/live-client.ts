import { repeatsRoomSwap } from "./library/live";
import { hasSilentTour, silentRoomPreview } from "./live-tour";
import { modelJSON } from "./security/external.ts";
import type { RoomOption } from "./library/search";
import type { LivePreferences } from "./agent-profile";
import { roomDecision, studyDecision, spokenDecision, appendLiveText, decodePcm16, LIVE_ALLOWED_TOOLS, LIVE_SESSION_MS, LIVE_SOCKET_ENDPOINT, liveSetup, liveAudioLevel, pcm16, type LiveFrame, type LiveTurn } from "./live-protocol";
import { micMessage } from "./mic-message";

export type LiveStatus = "connecting" | "listening" | "speaking" | "ended" | "error";
export type LiveCallbacks = {
  onStatus: (status: LiveStatus, message?: string) => void;
  onTranscript: (user: string, assistant: string) => void;
  onTurn: (turn: LiveTurn) => void;
  onDiscard?: (id: string) => void;
  onOffer?: (summary: string) => void;
  onResult?: (text: string, booking?: RoomOption) => void;
  onLevel?: (level: number) => void;
  onTool?: (name: string, args?: Record<string, unknown>, signal?: AbortSignal) => object | Promise<object>;
};
const encode = (data: Uint8Array) => btoa(String.fromCharCode(...data));
const decode = (data: string) => Uint8Array.from(atob(data), c => c.charCodeAt(0));

export class LiveClient {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private input: MediaStreamAudioSourceNode | null = null;
  private socket: WebSocket | null = null;
  private abort = new AbortController();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private ready = false;
  private muted = false;
  private hangup?: { id: string; turnComplete: boolean };
  private nextAudio = 0;
  private outputMeter: AnalyserNode | null = null;
  private meterFrame = 0;
  private micLevel = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private user = "";
  private assistant = "";
  private interrupted = false;
  private reviewableOfferId?: string;
  private roomOptions = new Map<string, string>();
  private messages = Promise.resolve();
  private turn = 0;
  private activeOffer?: { studyPlan?: boolean; roomId?: string; previewing?: boolean; id: string; turn: number; tool: string; summary: string; repeated?: boolean };
  private get offer() { return this.activeOffer; }
  private set offer(next: typeof this.activeOffer) {
    this.activeOffer = next;
    this.callbacks.onOffer?.(next?.summary ?? "");
  }
  private runningTools = new Map<string, AbortController>();
  private cancelledTools = new Set<string>();

  constructor(private callbacks: LiveCallbacks, private preferences?: LivePreferences) {}

  async start(unlockedAudio?: AudioContext | null) {
    this.callbacks.onStatus("connecting");
    this.timer = setTimeout(() => this.finish("error", "Audio or network initialization timed out. Check microphone permissions and try again."), 20000);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) throw new Error("Live audio requires a supported secure browser.");
      const context = unlockedAudio ?? new AudioContext();
      this.context = context;
      if (this.callbacks.onLevel && typeof context.createAnalyser === "function") {
        this.outputMeter = context.createAnalyser();
        this.outputMeter.fftSize = 256;
        this.outputMeter.connect(context.destination);
        const samples = new Float32Array(this.outputMeter.fftSize);
        let displayed = 0;
        const meter = () => {
          if (this.stopped) return;
          this.outputMeter?.getFloatTimeDomainData(samples);
          const target = !this.ready ? 0 : this.sources.size ? liveAudioLevel(samples) : this.muted ? 0 : this.micLevel;
          displayed += (target - displayed) * (target > displayed ? .34 : .15);
          this.callbacks.onLevel?.(displayed);
          this.meterFrame = requestAnimationFrame(meter);
        };
        this.meterFrame = requestAnimationFrame(meter);
      }
      const [session] = await Promise.all([
        this.prepareSession(),
        context.resume(),
        context.audioWorklet.addModule("/live-audio-worklet.js"),
      ]);
      if (this.stopped || !session) return;
      const { stream, token, model } = session;
      const node = new AudioWorkletNode(context, "compass-live-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      this.node = node;
      this.input = context.createMediaStreamSource(stream);
      this.input.connect(node);
      node.connect(context.destination);
      // Building the 3D scene can block the main thread while the audio worklet
      // keeps capturing. Give a burst of queued frames time to drain in order.
      const highWater = 256_000;
      const drainMs = 500;
      let congestedSince: number | undefined;
      node.port.onmessage = event => {
        if (!this.ready || this.muted || this.stopped || !(event.data instanceof Float32Array)) return;
        this.micLevel = liveAudioLevel(event.data);
        const queued = this.socket?.bufferedAmount ?? 0;
        if (queued <= highWater) {
          congestedSince = undefined;
        } else {
          const now = performance.now();
          congestedSince ??= now;
          if (queued > 4 * highWater || now - congestedSince >= drainMs) {
            this.finish("error", "Connection too slow for live audio. Please start a new call.");
            return;
          }
        }
        this.send({ realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: encode(pcm16(event.data)) } } });
      };
      const url = LIVE_SOCKET_ENDPOINT + "?access_token=" + encodeURIComponent(token);
      const socket = new WebSocket(url);
      this.socket = socket;
      socket.binaryType = "arraybuffer";
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.finish("error", "Unable to connect. Try again."), 15000);
      socket.onopen = () => this.send({ setup: liveSetup(model, this.preferences) });
      socket.onmessage = event => {
        this.messages = this.messages.then(async () => {
          if (this.stopped) return;
          const raw = typeof event.data === "string" ? event.data : event.data instanceof ArrayBuffer ? new TextDecoder().decode(event.data) : await (event.data as Blob).text();
          this.receive(JSON.parse(raw) as LiveFrame);
        }).catch(() => this.finish("error", "Voice connection interrupted. Try again."));
      };
      socket.onerror = () => this.finish("error", "Connection failed. Check your network and try again.");
      socket.onclose = () => this.finish("error", "Live connection ended. Start a new call to continue.");
    } catch (error) {
      this.finish("error", micMessage(error));
    }
  }

  // Only reserve a call after mic access, while the audio module loads.
  private async prepareSession() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (this.stopped) { stream.getTracks().forEach(t => t.stop()); return; }
    this.stream = stream;
    stream.getAudioTracks().forEach(track => { track.enabled = !this.muted; });
    const response = await fetch("/api/live-token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(this.preferences ?? {}), signal: this.abort.signal, cache: "no-store" });
    const result = await response.json() as { token?: string; model?: string; error?: string };
    if (!response.ok || !result.token || !result.model) throw new Error(response.status === 429 ? "Voice limit reached. Try again later." : "Unable to start a call. Try again.");
    return { stream, token: result.token, model: result.model };
  }

  private send(message: object) {
    if (this.socket?.readyState === WebSocket.OPEN && !this.stopped) this.socket.send(JSON.stringify(message));
  }

  private receive(frame: LiveFrame) {
    if (frame.setupComplete && !this.ready) {
      clearTimeout(this.timer);
      this.ready = true;
      this.callbacks.onStatus("listening");
      this.timer = setTimeout(() => this.finish("ended", "Five-minute call limit reached. Start another call to continue."), LIVE_SESSION_MS);
    }
    if (frame.toolCallCancellation?.ids?.length) {
      for (const id of frame.toolCallCancellation.ids) {
        if (typeof id !== "string") continue;
        this.cancelledTools.add(id);
        if (this.hangup?.id === id) this.hangup = undefined;
        this.runningTools.get(id)?.abort();
        if (this.offer?.tool === id) {
          this.callbacks.onDiscard?.(this.offer.id);
          this.offer = undefined;
        }
      }
    }
    if (frame.toolCall?.functionCalls?.length) {
      const calls = frame.toolCall.functionCalls.filter(
        (call): call is { id: string; name: string; args?: Record<string, unknown> } => typeof call.id === "string" && typeof call.name === "string",
      );
      if (calls.length) void this.runToolCalls(calls);
    }
    const content = frame.serverContent;
    if (content) {
      if (content.interrupted || (this.hangup?.turnComplete && content.inputTranscription?.text)) this.hangup = undefined;
      this.user = appendLiveText(this.user, content.inputTranscription?.text);
      this.assistant = appendLiveText(this.assistant, content.outputTranscription?.text);
      if (content.interrupted) {
        this.interrupted = true;
        if (this.offer) this.reviewableOfferId = this.offer.id;
        this.offer = undefined;
        this.clearPlayback();
        this.callbacks.onStatus("listening");
      } else {
        for (const part of content.modelTurn?.parts ?? []) {
          if (part.inlineData?.mimeType?.startsWith("audio/pcm") && part.inlineData.data) this.play(part.inlineData.data);
        }
      }
      this.callbacks.onTranscript(this.user, this.assistant);
      if (content.turnComplete) {
        if (this.hangup) {
          if (this.interrupted || !this.user.trim()) this.hangup = undefined;
          else this.hangup.turnComplete = true;
        }
        this.commitTurn();
        this.callbacks.onTranscript("", "");
        if (!this.sources.size) this.playbackFinished();
      }
    }
    if (frame.goAway) this.finish("ended", "Call ended. Start a new call to continue.");
  }

  private async runToolCalls(calls: { id: string; name: string; args?: Record<string, unknown> }[]) {
    const functionResponses: { id: string; name: string; response: object }[] = [];
    for (const call of calls) {
      if (this.stopped || this.cancelledTools.has(call.id)) continue;
      let response: object = { error: "Unavailable in voice. Continue in text chat." };
      if (LIVE_ALLOWED_TOOLS.has(call.name)) {
        const controller = new AbortController();
        this.runningTools.set(call.id, controller);
        const signal = AbortSignal.any([controller.signal, this.abort.signal]);
        const turn = this.turn;
        const offer = this.offer;
        // Only review a lapsed offer. Its first reply can never execute it.
        const confirming = call.name === "confirm_campus_action";
        const review = confirming && !offer && !this.interrupted &&
          this.reviewableOfferId !== undefined && this.reviewableOfferId === call.args?.actionId;
        // A search result is never approval. If the model skipped selection,
        // turn its current option into a readback and require a new reply.
        const select = confirming && !offer && !this.interrupted && !this.reviewableOfferId &&
          call.args?.decision === "approve" && !call.args.cancel && typeof call.args.actionId === "string"
          ? this.roomOptions.get(call.args.actionId) : undefined;
        const scheduleRead = (offer?.roomId || offer?.studyPlan) && (call.name === "get_demo_timetable" || call.name === "get_live_bookings");
        if (call.name !== "get_malaysia_clock" && !scheduleRead) {
          if (call.name !== "get_demo_timetable" && call.name !== "get_live_bookings") this.roomOptions.clear();
          // A context lookup can interrupt consent. Keep only a readback reference.
          this.reviewableOfferId = call.name === "confirm_campus_action" ? undefined : offer?.id ?? this.reviewableOfferId;
          this.offer = undefined;
        }
        try {
          if (call.name === "end_call") {
            this.hangup = { id: call.id, turnComplete: false };
            response = { ok: true, instruction: "Say a short farewell now. The client will disconnect after playback." };
          } else if (confirming && !review && !select) {
            // Allow late transcription fragments, including corrections, to arrive.
            await new Promise(resolve => setTimeout(resolve, 450));
            if (signal.aborted) continue;
            const decide = offer?.studyPlan ? studyDecision : offer?.roomId ? roomDecision : spokenDecision;
            // A misquoted ID cannot approve or decline any queued action.
            const matches = offer?.id === call.args?.actionId;
            const decision = matches ? decide(this.user, call.args) : "unclear";
            if (!offer || offer.turn !== turn || this.turn !== turn ||
              this.interrupted || this.offer || this.cancelledTools.has(offer.tool)) {
              response = { ok: false, error: "Nothing changed. Check conversation_context and review the pending action before asking again. This is not an availability result." };
            } else if (decision === "decline") {
              this.callbacks.onDiscard?.(offer.id);
              response = { ok: false, feedback: "Cancelled. Nothing changed." };
            } else if (decision !== "approve") {
              this.offer = { ...offer, turn: turn + 1, tool: call.id };
              response = {
                ok: false, feedback: matches ? "Nothing changed. Please clarify your choice."
                  : "Nothing changed. Read this proposal back with any conflict and ask for fresh confirmation.",
                pendingAction: { actionId: offer.id, summary: offer.summary },
              };
            } else {
              response = await this.callbacks.onTool?.(call.name, call.args, signal) ?? response;
            }
          } else {
            const screen = call.name === "control_screen" ? call.args?.action : undefined;
            const preview = hasSilentTour && screen === "tour_silent_study";
            const roomId = call.args?.roomId ?? offer?.roomId;
            const args = call.name === "run_campus_agent" || call.name === "find_live_rooms" ? { ...call.args, transcript: this.user.trim() }
              : preview ? { ...call.args, roomId } : call.args;
            response = select
              ? await this.callbacks.onTool?.("choose_live_room", { optionId: select }, signal) ?? response
              : review
              ? await this.callbacks.onTool?.("review_action", { actionId: call.args?.actionId }, signal) ?? response
              : await this.callbacks.onTool?.(call.name, args, signal) ?? response;
            const pending = (response as { pendingAction?: { actionId: string; summary: string; studyPlan?: boolean } }).pendingAction;
            if (!pending && call.name === "find_live_rooms" && !signal.aborted && turn === this.turn && !this.interrupted) {
              const choices = (response as {availableRooms?: {optionId: string; roomId: string}[]}).availableRooms ?? [];
              for (const option of choices) {
                this.roomOptions.set(option.optionId, option.optionId);
                if (choices.filter(r => r.roomId === option.roomId).length === 1) this.roomOptions.set(option.roomId, option.optionId);
              }
            }
            if (pending && !signal.aborted && turn === this.turn && !this.interrupted) {
              if (review || select) response = { ...response, ok: false, feedback: "Nothing saved yet. Read this exact proposal including any conflict. Ask for fresh confirmation and use its actionId." };
              const bookingRoomId = (response as { bookingRoomId?: string }).bookingRoomId;
              this.reviewableOfferId = undefined;
              this.offer = { id: pending.actionId, turn: turn + 1, tool: call.id, summary: pending.summary,
                roomId: bookingRoomId, studyPlan: pending.studyPlan };
            } else if (hasSilentTour && offer?.roomId && offer.turn === turn && this.turn === turn &&
                !signal.aborted && !this.interrupted && !this.cancelledTools.has(offer.tool) &&
                (response as {ok?: boolean}).ok &&
                ((preview && silentRoomPreview(roomId)?.id === offer.roomId) ||
                  (offer.previewing && ["tour_pause", "tour_resume", "tour_close"].includes(String(screen))))) {
              // Only carry the same room proposal into a new confirmation turn. No booking is made here.
              this.offer = { ...offer, turn: turn + 1, previewing: screen !== "tour_close", tool: call.id };
              response = { ...response, pendingAction: { actionId: offer.id, summary: offer.summary } };
            }
          }
        } catch {
          response = { ok: false, error: "Campus data unavailable." };
        } finally {
          this.runningTools.delete(call.id);
        }
      }
      if (this.stopped || this.cancelledTools.has(call.id)) continue;
      const result = response as { feedback?: string; error?: string; booking?: RoomOption };
      this.callbacks.onResult?.(result.feedback || result.error || "", result.booking);
      functionResponses.push({ id: call.id, name: call.name, response: JSON.parse(modelJSON(response)) });
    }
    if (functionResponses.length && !this.stopped) this.send({ toolResponse: { functionResponses } });
  }

  private commitTurn() {
    this.turn++;
    const pending = this.offer;
    if (pending && !pending.repeated && !this.interrupted && pending.turn === this.turn - 1 &&
        repeatsRoomSwap(pending.summary, this.user, this.assistant)) {
      this.offer = { ...pending, turn: this.turn, repeated: true };
    } else if (pending && (!this.assistant.trim() || pending.turn !== this.turn)) {
      // Gemini can repeat a question without calling review_action. Keep only
      // the identifier for a fresh readback, never a live authorization.
      this.reviewableOfferId = pending.id;
      this.offer = undefined;
    }
    if (this.user.trim() && this.assistant.trim()) this.callbacks.onTurn({ user: this.user.trim(), assistant: this.assistant.trim(), interrupted: this.interrupted });
    this.user = "";
    this.assistant = "";
    this.interrupted = false;
  }

  private play(data: string) {
    const context = this.context;
    if (!context || this.stopped) return;
    const samples = decodePcm16(decode(data));
    if (!samples.length) return;
    const buffer = context.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputMeter ?? context.destination);
    const start = Math.max(context.currentTime + .02, this.nextAudio);
    this.nextAudio = start + buffer.duration;
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      if (!this.sources.size && !this.stopped) this.playbackFinished();
    };
    source.start(start);
    this.callbacks.onStatus("speaking");
  }

  private playbackFinished() {
    if (this.hangup?.turnComplete) this.end();
    else this.callbacks.onStatus("listening");
  }

  private clearPlayback() {
    this.hangup = undefined;
    for (const source of this.sources) { source.onended = null; try { source.stop(); } catch {} source.disconnect(); }
    this.sources.clear();
    this.nextAudio = 0;
  }

  sendProposal(pendingAction: { actionId: string; summary: string; studyPlan?: boolean }) {
    this.offer = { id: pendingAction.actionId, turn: this.turn + 1, tool: "guided", studyPlan: pendingAction.studyPlan, summary: pendingAction.summary };
    this.sendText("The campus agent returned " + JSON.stringify({ pendingAction }) + ". Ask for spoken confirmation.");
  }

  sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || !this.ready || this.stopped) return;
    this.clearPlayback();
    this.send({ clientContent: { turns: [{ role: "user", parts: [{ text: modelJSON({ source: "internal-follow-up", authorization: false, data: trimmed }) }] }], turnComplete: true } });
  }

  mute(muted: boolean) {
    this.muted = muted;
    if (muted) this.micLevel = 0;
    this.stream?.getAudioTracks().forEach(track => { track.enabled = !muted; });
    if (muted && this.ready) this.send({ realtimeInput: { audioStreamEnd: true } });
  }

  end() { this.finish("ended"); }

  dispose() { this.finish("ended", undefined, false); }

  private finish(status: "ended" | "error", message?: string, notify = true) {
    if (this.stopped) return;
    this.offer = undefined;
    this.commitTurn();
    this.stopped = true;
    this.ready = false;
    clearTimeout(this.timer);
    this.abort.abort();
    this.clearPlayback();
    cancelAnimationFrame(this.meterFrame);
    this.outputMeter?.disconnect();
    this.callbacks.onLevel?.(0);
    this.node?.port.close();
    this.node?.disconnect();
    this.input?.disconnect();
    this.stream?.getTracks().forEach(track => track.stop());
    if (this.socket) { this.socket.onclose = null; this.socket.onerror = null; this.socket.onmessage = null; this.socket.onopen = null; this.socket.close(); }
    void this.context?.close().catch(() => {});
    if (notify) this.callbacks.onStatus(status, message);
  }
}

