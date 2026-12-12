# Codex Frontier UI (v2.5.0)

给 Windows 商店 / MSIX 版 Codex 桌面端做的《明日方舟：终末地》四号谷地扁平工业主题（无黑框微材质分层 + 实机四角准星锁紧与斜向扫光按压特效），支持浅色和深色模式。

## 安装

1. 到 [Releases](../../releases/latest) 下载 `Frontier-Codex-Setup.exe`（或下载 `Codex-前沿工控-v2.5.0.zip` 解压）。
2. 双击 `Frontier-Codex-Setup.exe` 安装（安装目录在 `%LOCALAPPDATA%\Frontier-Codex`，不改 Codex 原文件）。
3. 如果 Codex 正在运行，从系统托盘完全退出一次，再重新打开即可。

## 卸载

先完全退出 Codex，然后在 **Windows 设置 → 应用 → 已安装的应用** 里找到 **Codex · 前沿工控** 卸载即可。

## 本地打包

Windows 自带 `.NET Framework 4.x` + Node.js 环境直接运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\build.ps1
```
