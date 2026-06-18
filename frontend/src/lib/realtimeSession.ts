import { createRealtimeSession } from "./api";
import { createSpeechMeter, type SpeechMeter } from "./audioMeter";
import type { RealtimeServerEvent, SessionSettings } from "../types";

type RealtimeSessionCallbacks = {
  onEvent: (event: RealtimeServerEvent) => void;
  onError: (message: string) => void;
};

export class RealtimeSessionManager {
  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  private localMeter: SpeechMeter | null = null;
  private remoteMeter: SpeechMeter | null = null;

  constructor(private callbacks: RealtimeSessionCallbacks) {}

  private async startRealtimeHandshake(offerSdp: string, clientSecret: string) {
    const attemptHandshake = async () => {
      const response = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        body: offerSdp,
        headers: {
          Authorization: `Bearer ${clientSecret}`,
          "Content-Type": "application/sdp",
        },
      });

      return response;
    };

    let response = await attemptHandshake();

    if (response.status === 429) {
      const retryAfterHeader = response.headers.get("retry-after");
      const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN;
      const retryAfterMs =
        Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : 1500;

      await new Promise((resolve) => window.setTimeout(resolve, retryAfterMs));
      response = await attemptHandshake();
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Realtime WebRTC handshake failed (${response.status})${
          errorText ? `: ${errorText}` : "."
        }`,
      );
    }

    return response.text();
  }

  async start(settings: SessionSettings) {
    if (settings.turnDetectionMode === "disabled") {
      throw new Error("Automatic turn detection disabled mode is not implemented in this version.");
    }

    const token = await createRealtimeSession(settings);
    const peerConnection = new RTCPeerConnection();
    const remoteAudio = document.createElement("audio");
    remoteAudio.autoplay = true;

    this.peerConnection = peerConnection;
    this.remoteAudio = remoteAudio;

    peerConnection.ontrack = async (event) => {
      const [stream] = event.streams;
      this.remoteStream = stream;
      remoteAudio.srcObject = stream;

      if (!this.remoteMeter) {
        this.remoteMeter = await createSpeechMeter(stream, { threshold: 0.03 });
      }
    };

    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: settings.noiseReduction !== "null",
      },
    });

    this.localMeter = await createSpeechMeter(this.localStream);
    this.localStream.getTracks().forEach((track) => {
      peerConnection.addTrack(track, this.localStream as MediaStream);
    });

    const dataChannel = peerConnection.createDataChannel("oai-events");
    this.dataChannel = dataChannel;
    dataChannel.addEventListener("message", (event) => {
      try {
        this.callbacks.onEvent(JSON.parse(event.data) as RealtimeServerEvent);
      } catch {
        this.callbacks.onError("Failed to parse a Realtime server event.");
      }
    });

    const dataChannelOpen = new Promise<void>((resolve, reject) => {
      const onOpen = () => {
        dataChannel.removeEventListener("open", onOpen);
        dataChannel.removeEventListener("error", onError);
        resolve();
      };

      const onError = () => {
        dataChannel.removeEventListener("open", onOpen);
        dataChannel.removeEventListener("error", onError);
        reject(new Error("Realtime data channel could not be opened."));
      };

      dataChannel.addEventListener("open", onOpen);
      dataChannel.addEventListener("error", onError);
    });

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    const answer = {
      type: "answer" as const,
      sdp: await this.startRealtimeHandshake(offer.sdp || "", token.clientSecret),
    };

    await peerConnection.setRemoteDescription(answer);
    await dataChannelOpen;
    this.sendEvent({
      type: "session.update",
      session: {
        instructions: settings.instructions,
        model: settings.model,
        audio: {
          output: {
            voice: settings.voice,
          },
        },
      },
    });
  }

  sendEvent(event: unknown) {
    if (!this.dataChannel || this.dataChannel.readyState !== "open") {
      return;
    }

    this.dataChannel.send(JSON.stringify(event));
  }

  stop() {
    const userSpeechSeconds = this.localMeter?.stop() ?? 0;
    const assistantSpeechSeconds = this.remoteMeter?.stop() ?? 0;

    this.dataChannel?.close();
    this.peerConnection?.close();
    this.localStream?.getTracks().forEach((track) => track.stop());
    this.remoteStream?.getTracks().forEach((track) => track.stop());
    this.remoteAudio?.pause();
    this.remoteAudio?.remove();

    this.dataChannel = null;
    this.peerConnection = null;
    this.localStream = null;
    this.remoteStream = null;
    this.remoteAudio = null;
    this.localMeter = null;
    this.remoteMeter = null;

    return {
      userSpeechSeconds,
      assistantSpeechSeconds,
    };
  }
}
