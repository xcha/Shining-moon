# Workspace Store - 模块化架构

## 📦 架构说明

本项目采用**双轨制状态管理架构**，同时支持原有的单体 store 和新的模块化子 store。

### 🔙 原有 API（保持不变）

```typescript
import { useWorkspace } from "@/lib/workspace-store"

function MyComponent() {
  const { 
    recState, 
    finalText, 
    startRecording, 
    stopRecording,
    outputs,
    activeTab,
    // ... 所有原有属性
  } = useWorkspace()
  
  return <div>{finalText}</div>
}
```

**特点：**
- ✅ 完全向后兼容，无需修改现有代码
- ✅ 单一入口，简单易用
- ⚠️ 947 行大文件，耦合度较高

---

### 🆕 新模块化 API（推荐使用）

```typescript
import { 
  useRecordingStore,
  useGenerationStore,
  useEditingStore,
  useCorrectionStore,
  useArchiveStore
} from "@/lib/workspace-store"

function MyComponent() {
  // 按需订阅，只关注需要的状态
  const { finalText, startRecording } = useRecordingStore()
  const { outputs, activeTab } = useGenerationStore()
  
  return <div>{finalText}</div>
}
```

**特点：**
- ✅ 单一职责，每个 store 只管理一个领域
- ✅ 按需订阅，减少不必要的重渲染
- ✅ 易于测试和维护
- ✅ 全局 ref 封装在 store 内部

---

## 🗂️ 模块划分

### 1. `recording-store.ts` - 录音管理

**职责：** 主录音功能（讯飞 + 浏览器降级）

```typescript
const {
  recState,        // idle | recording | error
  finalText,       // 已确认文本
  interimText,     // 临时识别文本
  supported,       // 浏览器支持性
  engine,          // xunfei | browser
  termLocks,       // 术语锁列表
  
  initSupport,     // 初始化检测
  startRecording,  // 开始录音
  stopRecording,   // 停止录音
  resetRecording,  // 重置状态
} = useRecordingStore()
```

**关键改进：**
- 全局 ref (`recRef`, `asrRef`) 封装在 store 内部
- 支持回调函数 `onTranscriptChange` 实时通知外部
- 返回完整转录文本而非直接触发副作用

---

### 2. `generation-store.ts` - 文档生成

**职责：** 五体并行生成、SSE 流式处理、候选条

```typescript
const {
  activeTab,       // 当前选中的模板
  outputs,         // 各模板生成结果
  generating,      // 正在生成的模板 ID 列表
  source,          // deepseek | local
  cited,           // RAG 引用来源
  copied,          // 复制状态
  
  metricsCost,     // 累计成本
  metricsLatency,  // 首 token 延迟
  metricsRagChunks,// RAG 检索块数
  
  candidatesOpen,  // 候选条显示
  candidateGuess,  // 智能推荐模板
  detectedInstruction, // 检测到的指令
  
  stream,          // 流式生成
  selectTab,       // 选择模板
  regenerate,      // 重新生成
  copyOutput,      // 复制到剪贴板
} = useGenerationStore()
```

**关键改进：**
- SSE 解析逻辑独立
- AbortController 管理在 store 内部
- 成本计量与生成解耦

---

### 3. `editing-store.ts` - 口述改稿

**职责：** 编辑流、撤销栈、编辑录音

```typescript
const {
  editingFor,      // 正在编辑的模板 ID
  editDraft,       // 编辑草稿
  editInterim,     // 编辑临时文本
  outputHistory,   // 撤销栈
  
  runEdit,         // 执行改稿
  cancelEdit,      // 取消编辑
  undoEdit,        // 撤销上次编辑
  startEditDictation,  // 开始编辑录音
  stopEditDictation,   // 停止编辑录音
} = useEditingStore()
```

**关键改进：**
- 独立的录音 ref (`editRecRef`, `editAsrRef`)
- 撤销栈管理清晰
- 与主录音完全隔离

---

### 4. `correction-store.ts` - 转录修正

**职责：** AI 纠错、口述修正

```typescript
const {
  correcting,          // 是否正在修正
  correctDraft,        // 修正草稿
  transcriptHistory,   // 历史版本栈
  
  correctTranscript,   // 执行 AI 纠错
  undoCorrection,      // 撤销修正
  startCorrectDictation,   // 开始修正录音
  stopCorrectDictation,    // 停止修正录音
} = useCorrectionStore()
```

**关键改进：**
- 独立的录音 ref (`correctRecRef`, `correctAsrRef`)
- 历史记录管理
- 成功回调模式

---

### 5. `archive-store.ts` - RAG 档案库

**职责：** 文档上传、检索、删除

```typescript
const {
  archiveEnabled,  // RAG 是否启用
  archiveOpen,     // 面板开关
  archiveDocs,     // 文档列表
  archiveLoading,  // 加载状态
  
  loadArchive,     // 加载档案列表
  uploadArchive,   // 上传文档
  deleteArchive,   // 删除文档
} = useArchiveStore()
```

**关键改进：**
- 纯数据管理，无副作用
- 错误处理清晰

---

## 🔄 迁移指南

### 场景 1：只读状态

**旧代码：**
```typescript
const { finalText } = useWorkspace()
```

**新代码：**
```typescript
const { finalText } = useRecordingStore()
```

---

### 场景 2：调用方法

**旧代码：**
```typescript
const { startRecording, stopRecording } = useWorkspace()
```

**新代码：**
```typescript
const { startRecording, stopRecording } = useRecordingStore()
```

---

### 场景 3：组合使用

**旧代码：**
```typescript
const workspace = useWorkspace()
workspace.startRecording()
// ...
const transcript = workspace.finalText
workspace.selectTab('meeting')
```

**新代码（推荐）：**
```typescript
const recording = useRecordingStore()
const generation = useGenerationStore()

recording.startRecording()
// ...
const transcript = recording.finalText
generation.selectTab('meeting', transcript)
```

---

## 🎯 最佳实践

### ✅ 推荐做法

1. **按需导入** - 只导入需要的子 store
   ```typescript
   import { useRecordingStore } from "@/lib/workspace-store/recording-store"
   ```

2. **细粒度订阅** - 使用 selector 避免不必要重渲染
   ```typescript
   const finalText = useRecordingStore(s => s.finalText)
   ```

3. **组合 Hook** - 在复杂组件中组合多个 store
   ```typescript
   function RecordPanel() {
     const recording = useRecordingStore()
     const generation = useGenerationStore()
     
     const handleStop = () => {
       const { finalText } = recording.stopRecording()
       generation.stream('meeting', finalText)
     }
   }
   ```

### ⚠️ 注意事项

1. **原有代码无需修改** - `useWorkspace()` 仍然可用且功能完整
2. **渐进式迁移** - 可以逐步将组件迁移到新 API
3. **类型安全** - 新旧 API 类型定义完全一致

---

## 📊 对比总结

| 特性 | 原有 API | 新模块化 API |
|------|---------|-------------|
| 文件大小 | 947 行单文件 | 5 个子文件（~200 行/个） |
| 职责划分 | 混合在一起 | 清晰分离 |
| 全局 ref | 6 个模块级变量 | 封装在各 store 内 |
| 重复代码 | 3 套录音逻辑 | 抽象复用 |
| 可测试性 | 困难 | 容易 |
| 按需订阅 | ❌ 全部重渲染 | ✅ 细粒度更新 |
| 向后兼容 | - | ✅ 完全兼容 |

---

## 🚀 未来优化方向

1. **提取通用录音 Hook** - 三个录音功能可进一步抽象
2. **添加中间件** - 日志、持久化、调试工具
3. **单元测试** - 每个子 store 独立测试
4. **性能监控** - 重渲染次数、状态变更追踪
