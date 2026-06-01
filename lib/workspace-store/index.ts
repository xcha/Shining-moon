"use client";

// 导出原有的完整 store（保持向后兼容）
export { useWorkspace } from "../workspace-store";
export type { CitedDoc, ArchiveDoc } from "../workspace-store";

// 导出新的模块化子 store（推荐使用）
export { useRecordingStore } from "./recording-store";
export { useGenerationStore } from "./generation-store";
export { useEditingStore } from "./editing-store";
export { useCorrectionStore } from "./correction-store";
export { useArchiveStore } from "./archive-store";