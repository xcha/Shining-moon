"use client";

import { useState, useRef } from "react";
import { MonitorPlay, Square, Upload, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SystemAudioRecorderProps {
  onTextResult: (text: string) => void;
}

export function SystemAudioRecorder({ onTextResult }: SystemAudioRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState<string>("");
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const startSystemAudioRecording = async () => {
    try {
      setStatus("正在获取系统音频...");
      
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          }
        });
      } catch {
        throw new Error("需要选择标签页或窗口来录制音频");
      }

      const audioTracks = stream.getAudioTracks();
      const videoTracks = stream.getVideoTracks();
      
      videoTracks.forEach(track => track.stop());
      
      if (audioTracks.length === 0) {
        throw new Error("未获取到音频，请勾选'分享音频'选项");
      }

      const audioOnlyStream = new MediaStream(audioTracks);
      streamRef.current = audioOnlyStream;

      const mediaRecorder = new MediaRecorder(audioOnlyStream, {
        mimeType: "audio/webm;codecs=opus"
      });
      
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.start(100);
      setIsRecording(true);
      setStatus("正在录制...请播放要识别的音频");

    } catch (err) {
      setStatus((err as Error).message);
    }
  };

  const stopSystemAudioRecording = async () => {
    if (!mediaRecorderRef.current || !streamRef.current) return;

    mediaRecorderRef.current.stop();
    streamRef.current.getTracks().forEach(track => track.stop());

    mediaRecorderRef.current.onstop = async () => {
      setIsRecording(false);
      setIsProcessing(true);
      setStatus("正在处理音频...");

      const audioBlob = new Blob(chunksRef.current, { type: "audio/webm" });
      
      try {
        const formData = new FormData();
        formData.append("audio", audioBlob, "system_audio.webm");

        const response = await fetch("/api/transcribe", {
          method: "POST",
          body: formData
        });

        if (response.ok) {
          const result = await response.json();
          if (result.text) {
            onTextResult(result.text);
            setStatus("识别完成！");
          }
        } else {
          throw new Error("识别失败");
        }
      } catch {
        setStatus("无法识别，请手动输入文字");
      }

      setIsProcessing(false);
    };
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative">
        {isRecording && (
          <span className="absolute inset-0 -m-3 rounded-full border border-bronze halo-pulse" />
        )}
        <button
          onClick={isRecording ? stopSystemAudioRecording : startSystemAudioRecording}
          disabled={isProcessing}
          className={cn(
            "relative h-24 w-24 rounded-full border transition-all flex items-center justify-center",
            isRecording
              ? "bg-bronze border-bronze text-ink-deep shadow-[0_0_40px_-8px_var(--bronze-glow)]"
              : "bg-transparent border-bronze/70 text-bronze hover:bg-bronze hover:text-ink-deep",
            isProcessing && "opacity-40 cursor-not-allowed"
          )}
        >
          {isRecording ? (
            <Square className="w-6 h-6 fill-current" />
          ) : (
            <MonitorPlay className="w-7 h-7" />
          )}
        </button>
      </div>

      <div className="font-mono text-[12px] uppercase tracking-[0.28em] text-parchment-faint text-center">
        {status || "录制系统音频"}
      </div>

      <div className="text-[11px] text-parchment-faint leading-relaxed max-w-[200px] text-center">
        选择"标签页"并勾选"分享音频"
      </div>
    </div>
  );
}
