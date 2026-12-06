# Codex · 前沿工控 v1.9.10

Windows 版 Codex 桌面端（Microsoft Store / MSIX）终末地风纸墨工业 UI 主题。

## 下载与安装

1. 前往 [Releases (v1.9.10)](../../releases/tag/v1.9.10) 下载 `Codex-前沿工控-v1.9.10.zip` 或 `Frontier-Codex-Setup.exe`。
2. 双击运行 `Frontier-Codex-Setup.exe` 确认安装（仅安装到当前用户 `%LOCALAPPDATA%\Frontier-Codex`，不修改 Codex 原程序文件）。
3. 从系统托盘完全退出 Codex 后重新打开即可生效。

## 卸载

完全退出 Codex，在 **Windows 设置 → 应用 → 已安装的应用** 卸载 **Codex · 前沿工控**，或运行：

```powershell
"$env:LOCALAPPDATA\Frontier-Codex\Frontier-Codex-1.9.10.exe" --uninstall
```

## 从源码构建

```powershell
powershell -ExecutionPolicy Bypass -File .\build.ps1
```
