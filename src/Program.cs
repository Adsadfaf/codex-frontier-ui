using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Win32.SafeHandles;

namespace FrontierCodex
{
    internal static class Program
    {
        private const string ProductName = "Codex · 前沿工控";
        private const string Version = "1.9.11";
        private const string TaskName = "Frontier-Codex-AutoRestore";
        private const string UninstallKey = @"HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Frontier-Codex";
        private const string MutexName = @"Local\FrontierCodexWatcher_v1911";
        private const string HostMutexName = @"Local\FrontierCodexHost_v1911";

        [STAThread]
        private static int Main(string[] args)
        {
            try
            {
                if (args.Length == 0 || HasArg(args, "--install"))
                    return RunInstall(HasArg(args, "--quiet"));
                if (HasArg(args, "--uninstall"))
                    return RunUninstall(HasArg(args, "--quiet"));
                if (HasArg(args, "--watch"))
                    return RunWatchHost();
                if (HasArg(args, "--watch-in-package"))
                    return RunWatchInPackage(GetArgValue(args, "--watch-in-package"));
                if (HasArg(args, "--probe-in-package"))
                    return RunProbeInPackage(GetArgValue(args, "--probe-in-package"), GetArgValue(args, "--user-data-dir"));
                if (HasArg(args, "--self-test"))
                    return RunSelfTest();
                if (HasArg(args, "--dump-theme"))
                    return RunDumpTheme(GetArgValue(args, "--dump-theme"));

                ShowError("无法识别启动选项。");
                return 2;
            }
            catch (Exception ex)
            {
                if (!HasArg(args, "--watch") && !HasArg(args, "--watch-in-package") && !HasArg(args, "--quiet"))
                    ShowError("操作失败。\n\n" + ex.Message);
                return 1;
            }
        }

        private static bool HasArg(string[] args, string flag)
        {
            for (int i = 0; i < args.Length; i++)
                if (string.Equals(args[i], flag, StringComparison.OrdinalIgnoreCase))
                    return true;
            return false;
        }

        private static string GetArgValue(string[] args, string flag)
        {
            for (int i = 0; i < args.Length - 1; i++)
                if (string.Equals(args[i], flag, StringComparison.OrdinalIgnoreCase))
                    return args[i + 1];
            return "";
        }

        private static string LoadInjectScript()
        {
            var asm = Assembly.GetExecutingAssembly();
            using (var stream = asm.GetManifestResourceStream("frontier-inject.js"))
            {
                if (stream == null) throw new InvalidOperationException("缺少内嵌主题脚本资源。");
                using (var reader = new StreamReader(stream, Encoding.UTF8))
                    return reader.ReadToEnd();
            }
        }

        private static int RunSelfTest()
        {
            string script = LoadInjectScript();
            if (!script.Contains("data-frontier") || !script.Contains(Version) || !script.Contains("Frontier Saira"))
            {
                Console.Error.WriteLine("SELF-TEST FAIL: missing expected v" + Version + " theme markers");
                return 1;
            }
            var info = QueryCodexPackage();
            Console.WriteLine("SELF-TEST PASS");
            Console.WriteLine("Version: " + Version);
            Console.WriteLine("Payload bytes: " + Encoding.UTF8.GetByteCount(script));
            if (info != null)
                Console.WriteLine("Detected Codex: " + info.Version + " (" + info.Executable + ")");
            else
                Console.WriteLine("Detected Codex: not installed");
            return 0;
        }

        private static int RunDumpTheme(string outPath)
        {
            if (string.IsNullOrWhiteSpace(outPath)) return 2;
            File.WriteAllText(outPath, LoadInjectScript(), Encoding.UTF8);
            return 0;
        }

        /* ==================== 安装 / 卸载 ==================== */

        private sealed class CodexPackageInfo
        {
            public string Executable;
            public string Family;
            public string AppID;
            public string Version;
            public bool Running;
        }

        private static CodexPackageInfo QueryCodexPackage()
        {
            string ps = @"
$pkg = Get-AppxPackage -Name 'OpenAI.Codex' | Where-Object PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0' | Select-Object -First 1
if (-not $pkg) { exit 0 }
$app = (Get-AppxPackageManifest -Package $pkg.PackageFullName).Package.Applications.Application |
  Where-Object { $_.EntryPoint -eq 'Windows.FullTrustApplication' -and [IO.Path]::GetFileName($_.Executable) -eq 'ChatGPT.exe' } |
  Select-Object -First 1
if (-not $app) { exit 0 }
$path = Join-Path $pkg.InstallLocation $app.Executable
$sid = [System.Diagnostics.Process]::GetCurrentProcess().SessionId
$running = Get-Process -Name 'ChatGPT' -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $sid -and $_.Path -eq $path } | Select-Object -First 1
[pscustomobject]@{Executable=$path; Family=$pkg.PackageFamilyName; AppID=$app.Id; Version=$pkg.Version.ToString(); Running=[bool]$running} | ConvertTo-Json -Compress
";
            string json = RunPowerShell(ps).Trim();
            if (string.IsNullOrEmpty(json)) return null;
            var ser = new JavaScriptSerializer();
            var d = ser.Deserialize<Dictionary<string, object>>(json);
            if (d == null) return null;
            return new CodexPackageInfo
            {
                Executable = Convert.ToString(d["Executable"]),
                Family = Convert.ToString(d["Family"]),
                AppID = Convert.ToString(d["AppID"]),
                Version = Convert.ToString(d["Version"]),
                Running = Convert.ToBoolean(d["Running"])
            };
        }

        private static int RunInstall(bool quiet)
        {
            var pkg = QueryCodexPackage();
            if (pkg == null)
            {
                ShowError("找不到 Microsoft Store 或官方 MSIX 安装的 Codex。");
                return 1;
            }

            if (!quiet)
            {
                string prompt = string.Format(
                    "为当前 Windows 用户安装「{0}」v{1}，并开启主题自动恢复？\n\n已检测到 Codex {2}。\n安装后像平常一样用原来的 Codex 图标打开即可。",
                    ProductName, Version, pkg.Version);
                if (MessageBoxW(IntPtr.Zero, prompt, ProductName, MB_OKCANCEL | MB_ICONINFORMATION) != IDOK)
                    return 0;
            }

            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (string.IsNullOrEmpty(localAppData))
                throw new InvalidOperationException("无法定位当前 Windows 用户的程序目录。");

            string installDir = Path.Combine(localAppData, "Frontier-Codex");
            Directory.CreateDirectory(installDir);
            string targetExe = Path.Combine(installDir, "Frontier-Codex-" + Version + ".exe");
            string selfExe = Assembly.GetExecutingAssembly().Location;

            if (!string.Equals(Path.GetFullPath(selfExe), Path.GetFullPath(targetExe), StringComparison.OrdinalIgnoreCase))
            {
                StopPreviousWatchers(installDir, targetExe);
                File.Copy(selfExe, targetExe, true);
            }

            string ps = @"
$installed = " + PsQuote(targetExe) + @"
$taskName = " + PsQuote(TaskName) + @"
$product = " + PsQuote(ProductName) + @"
$version = " + PsQuote(Version) + @"
$key = " + PsQuote(UninstallKey) + @"
$uninstall = '""' + $installed + '"" --uninstall'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $installed -Argument '--watch'
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $taskName -TaskPath '\'

New-Item -Path $key -Force | Out-Null
$metadata = @{
  DisplayName = $product
  DisplayVersion = $version
  DisplayIcon = $installed
  InstallLocation = Split-Path -Parent $installed
  UninstallString = $uninstall
  NoModify = 1
  NoRepair = 1
}
foreach ($item in $metadata.GetEnumerator()) {
  $kind = if ($item.Value -is [int]) { 'DWord' } else { 'String' }
  New-ItemProperty -LiteralPath $key -Name $item.Key -Value $item.Value -PropertyType $kind -Force | Out-Null
}
";
            RunPowerShell(ps);

            if (!quiet)
            {
                string doneMsg = pkg.Running
                    ? "安装完成。当前正在运行的 Codex 会话已保留；从系统托盘完全退出 Codex 后重新打开，v" + Version + " 终末地精修主题将自动加载。"
                    : "安装完成。直接点击原来的 Codex 图标打开，v" + Version + " 终末地精修主题将在窗口显示前自动加载。";
                MessageBoxW(IntPtr.Zero, doneMsg, ProductName, MB_OK | MB_ICONINFORMATION);
            }
            return 0;
        }

        private static void StopPreviousWatchers(string folder, string keepExe)
        {
            string ps = @"
$selfPid = " + Process.GetCurrentProcess().Id + @"
foreach ($tn in @('Frontier Codex Theme', 'Frontier Codex Theme Ready', 'Frontier-Codex-AutoRestore')) {
  $t = Get-ScheduledTask -TaskName $tn -TaskPath '\' -ErrorAction SilentlyContinue
  if ($t) {
    Stop-ScheduledTask -InputObject $t -ErrorAction SilentlyContinue
    if ($tn -ne " + PsQuote(TaskName) + @") {
      Unregister-ScheduledTask -InputObject $t -Confirm:$false -ErrorAction SilentlyContinue
    }
  }
}
Get-CimInstance Win32_Process -Filter ""Name LIKE 'Frontier-Codex%.exe'"" |
  Where-Object { $_.ProcessId -ne $selfPid -and $_.CommandLine -match '\s--watch(\s|$)' } |
  ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $_.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
  }
Get-CimInstance Win32_Process -Filter ""Name LIKE 'Frontier-Codex%.exe'"" |
  Where-Object { $_.ProcessId -ne $selfPid -and $_.CommandLine -match '\s--watch-in-package(\s|$)' } |
  ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $_.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
  }
";
            try { RunPowerShell(ps); } catch { }
        }

        private static int RunUninstall(bool quiet)
        {
            if (!quiet)
            {
                if (MessageBoxW(IntPtr.Zero, "关闭主题自动恢复，并卸载「" + ProductName + "」？", ProductName, MB_OKCANCEL | MB_ICONQUESTION) != IDOK)
                    return 0;
            }

            string selfExe = Assembly.GetExecutingAssembly().Location;
            string folder = Path.GetDirectoryName(selfExe) ?? "";
            string ps = @"
$folder = " + PsQuote(folder) + @"
$product = " + PsQuote(ProductName) + @"
$key = " + PsQuote(UninstallKey) + @"
$selfPid = " + Process.GetCurrentProcess().Id + @"

foreach ($tn in @('Frontier Codex Theme', 'Frontier Codex Theme Ready', 'Frontier-Codex-AutoRestore')) {
  $task = Get-ScheduledTask -TaskName $tn -TaskPath '\' -ErrorAction SilentlyContinue
  if ($task) {
    Stop-ScheduledTask -InputObject $task -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -InputObject $task -Confirm:$false -ErrorAction SilentlyContinue
  }
}
Get-CimInstance Win32_Process -Filter ""Name LIKE 'Frontier-Codex%.exe'"" |
  Where-Object { $_.ProcessId -ne $selfPid -and $_.CommandLine -match '\s--watch(\s|$)' } |
  ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $_.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
  }
Get-CimInstance Win32_Process -Filter ""Name LIKE 'Frontier-Codex%.exe'"" |
  Where-Object { $_.ProcessId -ne $selfPid -and $_.CommandLine -match '\s--watch-in-package(\s|$)' } |
  ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $_.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
  }
$link = Join-Path ([Environment]::GetFolderPath('Programs')) ($product + '.lnk')
if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link -Force -ErrorAction SilentlyContinue }
if (Test-Path -LiteralPath $key) { Remove-Item -LiteralPath $key -Force -ErrorAction SilentlyContinue }
";
            RunPowerShell(ps);

            // Schedule self cleanup after exit
            string cleanup = "Start-Sleep -Milliseconds 700; Get-ChildItem -LiteralPath " + PsQuote(folder) +
                " -File -Filter 'Frontier-Codex*.exe' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue;" +
                " if ((Test-Path -LiteralPath " + PsQuote(folder) + ") -and -not (Get-ChildItem -LiteralPath " + PsQuote(folder) + " -Force)) { Remove-Item -LiteralPath " + PsQuote(folder) + " -ErrorAction SilentlyContinue }";
            Process.Start(new ProcessStartInfo
            {
                FileName = "powershell.exe",
                Arguments = "-NoProfile -WindowStyle Hidden -Command " + CmdQuote(cleanup),
                CreateNoWindow = true,
                UseShellExecute = false
            });

            if (!quiet)
                MessageBoxW(IntPtr.Zero, "已卸载「" + ProductName + "」并关闭自动恢复任务。", ProductName, MB_OK | MB_ICONINFORMATION);
            return 0;
        }

        /* ==================== MSIX 包内守护与接管 ==================== */

        private static int RunWatchHost()
        {
            bool createdNew;
            using (var hostMutex = new Mutex(true, HostMutexName, out createdNew))
            {
                if (!createdNew) return 0;

                string selfExe = Assembly.GetExecutingAssembly().Location;
                int myPid = Process.GetCurrentProcess().Id;
                int mySession = Process.GetCurrentProcess().SessionId;
                string activeCodexExe = null;

                while (true)
                {
                    try
                    {
                        bool workerAlive = IsPackageWorkerAlive(selfExe, myPid, mySession);
                        bool exeMissing = !string.IsNullOrEmpty(activeCodexExe) && !File.Exists(activeCodexExe);

                        if (!workerAlive || exeMissing)
                        {
                            var pkg = QueryCodexPackage();
                            if (pkg != null && !string.IsNullOrEmpty(pkg.Executable) && File.Exists(pkg.Executable))
                            {
                                string innerArgs = "--watch-in-package " + CmdQuote(pkg.Executable);
                                string ps = "Invoke-CommandInDesktopPackage -PackageFamilyName " + PsQuote(pkg.Family) +
                                            " -AppId " + PsQuote(pkg.AppID) +
                                            " -Command " + PsQuote(selfExe) +
                                            " -Args " + PsQuote(innerArgs) +
                                            " -PreventBreakaway";
                                RunPowerShell(ps);
                                activeCodexExe = pkg.Executable;
                                Thread.Sleep(2500);
                                continue;
                            }
                        }
                    }
                    catch { }
                    Thread.Sleep(3000);
                }
            }
        }

        private static bool IsPackageWorkerAlive(string selfExe, int myPid, int mySession)
        {
            string exeName = Path.GetFileNameWithoutExtension(selfExe);
            string selfNorm = Path.GetFullPath(selfExe);
            Process[] procs = Process.GetProcessesByName(exeName);
            bool alive = false;
            foreach (var p in procs)
            {
                try
                {
                    if (!alive && p.Id != myPid && p.SessionId == mySession)
                    {
                        string img = QueryProcessImagePath(p.Id);
                        if (!string.IsNullOrEmpty(img) &&
                            string.Equals(Path.GetFullPath(img), selfNorm, StringComparison.OrdinalIgnoreCase))
                        {
                            alive = true;
                        }
                    }
                }
                catch { }
                finally
                {
                    p.Dispose();
                }
            }
            return alive;
        }

        private static int RunWatchInPackage(string codexExe)
        {
            if (string.IsNullOrEmpty(codexExe) || !File.Exists(codexExe)) return 1;
            bool createdNew;
            using (var mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew) return 0;

                string injectJs = LoadInjectScript();
                int mySession = Process.GetCurrentProcess().SessionId;
                var managedPids = new HashSet<int>();
                var ignoredPids = new HashSet<int>();
                int tick = 0;

                // 记录启动时已存在的 Codex，保住现有会话
                foreach (int pid in FindRootCodexPids(codexExe, mySession, null))
                    ignoredPids.Add(pid);

                while (true)
                {
                    try
                    {
                        // 检测 MSIX 升级导致旧版可执行文件失效，主动退出让宿主监督器拉起新版守护
                        if ((++tick % 20) == 0 && !File.Exists(codexExe))
                            return 0;

                        var knownPids = new HashSet<int>(ignoredPids);
                        knownPids.UnionWith(managedPids);

                        var roots = FindRootCodexPids(codexExe, mySession, knownPids);
                        var alive = new HashSet<int>(roots);
                        ignoredPids.RemoveWhere(p => !alive.Contains(p));
                        managedPids.RemoveWhere(p => !alive.Contains(p));

                        foreach (int pid in roots)
                        {
                            if (ignoredPids.Contains(pid) || managedPids.Contains(pid)) continue;
                            if (HasVisibleWindow(pid))
                            {
                                ignoredPids.Add(pid);
                                continue;
                            }

                            // 捕获刚启动且尚未显示主窗口的新 Codex 根进程
                            if (TerminatePid(pid))
                            {
                                Thread.Sleep(120);
                                int launchedPid = LaunchAndInjectCodex(codexExe, null, injectJs, false);
                                if (launchedPid > 0) managedPids.Add(launchedPid);
                            }
                            else
                            {
                                ignoredPids.Add(pid);
                            }
                        }
                    }
                    catch { }
                    Thread.Sleep(220);
                }
            }
        }

        private static int RunProbeInPackage(string codexExe, string userDataDir)
        {
            if (string.IsNullOrEmpty(codexExe) || !File.Exists(codexExe)) return 1;
            string injectJs = LoadInjectScript();
            string probeLog = string.IsNullOrEmpty(userDataDir) ? null : Path.Combine(userDataDir, "probe-result.txt");
            bool ok = LaunchAndInjectCodex(codexExe, userDataDir, injectJs, true, probeLog) > 0;
            return ok ? 0 : 1;
        }

        private static List<int> FindRootCodexPids(string codexExe, int sessionId, HashSet<int> knownPids)
        {
            var result = new List<int>();
            string targetNorm = Path.GetFullPath(codexExe);
            string exeName = Path.GetFileNameWithoutExtension(codexExe);
            Process[] procs = Process.GetProcessesByName(exeName);
            if (procs.Length == 0) return result;

            var byPid = new HashSet<int>();
            var candidates = new List<int>();
            try
            {
                foreach (var p in procs)
                {
                    try { byPid.Add(p.Id); } catch { }
                }

                foreach (var p in procs)
                {
                    try
                    {
                        if (p.SessionId != sessionId) continue;
                        string img = QueryProcessImagePath(p.Id);
                        if (string.IsNullOrEmpty(img) || !string.Equals(Path.GetFullPath(img), targetNorm, StringComparison.OrdinalIgnoreCase))
                            continue;
                        int ppid = GetParentPid(p.Id);
                        if (byPid.Contains(ppid)) continue;
                        candidates.Add(p.Id);
                    }
                    catch { }
                }
            }
            finally
            {
                foreach (var p in procs) p.Dispose();
            }

            if (candidates.Count == 0) return result;

            // 仅当发现尚未登记的新根进程时，才查询命令行过滤已带 --remote-debugging-pipe / --type= 的进程
            bool hasUnknown = false;
            if (knownPids != null)
            {
                foreach (int pid in candidates)
                {
                    if (!knownPids.Contains(pid))
                    {
                        hasUnknown = true;
                        break;
                    }
                }
            }
            else
            {
                hasUnknown = true;
            }

            var skipPids = new HashSet<int>();
            if (hasUnknown)
            {
                try
                {
                    string ps = "Get-CimInstance Win32_Process -Filter \"Name = '" + Path.GetFileName(codexExe) + "'\" | ForEach-Object { \"$($_.ProcessId)|$($_.CommandLine)\" }";
                    string lines = RunPowerShell(ps);
                    foreach (string line in lines.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
                    {
                        int sep = line.IndexOf('|');
                        if (sep <= 0) continue;
                        int id;
                        if (!int.TryParse(line.Substring(0, sep), out id)) continue;
                        string cmd = line.Substring(sep + 1);
                        if (cmd.IndexOf("--remote-debugging-pipe", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            cmd.IndexOf("--remote-debugging-io-pipes", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            cmd.IndexOf("--type=", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            skipPids.Add(id);
                        }
                    }
                }
                catch { }
            }

            foreach (int pid in candidates)
            {
                if (knownPids != null && knownPids.Contains(pid))
                {
                    result.Add(pid);
                    continue;
                }
                if (skipPids.Contains(pid)) continue;
                result.Add(pid);
            }
            return result;
        }

        private static int LaunchAndInjectCodex(string codexExe, string userDataDir, string injectJs, bool probeOnly, string probeLog = null)
        {
            // 创建两对匿名管道（256KB 缓冲区，配合独立写线程彻底避免大脚本管道死锁）：
            //   toChild (parent writes -> child reads)
            //   fromChild (child writes -> parent reads)
            var sa = new SECURITY_ATTRIBUTES { nLength = Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES)), bInheritHandle = true };
            IntPtr childRead, parentWrite, parentRead, childWrite;
            if (!CreatePipe(out childRead, out parentWrite, ref sa, 262144)) return -1;
            if (!CreatePipe(out parentRead, out childWrite, ref sa, 262144))
            {
                CloseHandle(childRead); CloseHandle(parentWrite);
                return -1;
            }

            SetHandleInformation(parentWrite, HANDLE_FLAG_INHERIT, 0);
            SetHandleInformation(parentRead, HANDLE_FLAG_INHERIT, 0);

            // Chromium Windows 必须同时传 --remote-debugging-pipe 与 --remote-debugging-io-pipes=IN,OUT
            string extraArgs = string.Format("--remote-debugging-pipe --remote-debugging-io-pipes={0},{1}", childRead.ToInt64(), childWrite.ToInt64());
            if (!string.IsNullOrEmpty(userDataDir))
                extraArgs += " --user-data-dir=" + CmdQuote(userDataDir);

            string cmdLine = CmdQuote(codexExe) + " " + extraArgs;
            IntPtr[] inheritList = new[] { childRead, childWrite };
            PROCESS_INFORMATION pi;
            bool ok = StartProcessWithHandles(codexExe, cmdLine, inheritList, out pi);

            CloseHandle(childRead);
            CloseHandle(childWrite);

            if (!ok)
            {
                CloseHandle(parentRead);
                CloseHandle(parentWrite);
                return -1;
            }

            CloseHandle(pi.hThread);
            int childPid = (int)pi.dwProcessId;
            IntPtr hProc = pi.hProcess;
            bool probePassed = false;

            Thread worker = new Thread(() =>
            {
                try
                {
                    using (var readStream = new FileStream(new SafeFileHandle(parentRead, true), FileAccess.Read, 8192, false))
                    using (var writeStream = new FileStream(new SafeFileHandle(parentWrite, true), FileAccess.Write, 8192, false))
                    {
                        probePassed = RunCdpSession(readStream, writeStream, injectJs, probeOnly, hProc, probeLog);
                    }
                }
                catch (Exception ex)
                {
                    if (!string.IsNullOrEmpty(probeLog))
                        try { File.WriteAllText(probeLog, "ERROR: " + ex.ToString(), Encoding.UTF8); } catch { }
                }
                finally
                {
                    CloseHandle(hProc);
                }
            });
            worker.IsBackground = !probeOnly;
            worker.Start();
            if (probeOnly)
            {
                if (!worker.Join(25000))
                {
                    TerminateProcess(hProc, 0);
                    if (!string.IsNullOrEmpty(probeLog) && !File.Exists(probeLog))
                        try { File.WriteAllText(probeLog, "TIMEOUT", Encoding.UTF8); } catch { }
                    return -1;
                }
                return probePassed ? childPid : -1;
            }
            return childPid;
        }

        private static bool RunCdpSession(Stream readStream, Stream writeStream, string injectJs, bool probeOnly, IntPtr hProc, string probeLog)
        {
            var ser = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024 };
            int nextId = 1;
            var writeQueue = new Queue<byte[]>();
            var writeSignal = new AutoResetEvent(false);
            bool writerStop = false;

            // 独立异步写线程，彻底避免 800KB+ 注入载荷同步写入时阻塞读端造成管道死锁
            Thread writerThread = new Thread(() =>
            {
                try
                {
                    while (true)
                    {
                        byte[] next = null;
                        lock (writeQueue)
                        {
                            if (writeQueue.Count > 0) next = writeQueue.Dequeue();
                            else if (writerStop) return;
                        }
                        if (next != null)
                        {
                            writeStream.Write(next, 0, next.Length);
                            writeStream.WriteByte(0);
                            writeStream.Flush();
                        }
                        else
                        {
                            writeSignal.WaitOne(100);
                        }
                    }
                }
                catch { }
            });
            writerThread.IsBackground = true;
            writerThread.Start();

            Func<string, object, string, int> send = (method, parms, sessionId) =>
            {
                int id = Interlocked.Increment(ref nextId);
                var msg = new Dictionary<string, object>();
                msg["id"] = id;
                msg["method"] = method;
                if (parms != null) msg["params"] = parms;
                if (!string.IsNullOrEmpty(sessionId)) msg["sessionId"] = sessionId;
                byte[] payload = Encoding.UTF8.GetBytes(ser.Serialize(msg));
                lock (writeQueue) { writeQueue.Enqueue(payload); }
                writeSignal.Set();
                return id;
            };

            send("Target.setDiscoverTargets", new Dictionary<string, object> { { "discover", true } }, null);
            send("Target.setAutoAttach", new Dictionary<string, object>
            {
                { "autoAttach", true },
                { "waitForDebuggerOnStart", false },
                { "flatten", true }
            }, null);

            var attachedSessions = new HashSet<string>();
            var verifyIds = new HashSet<int>();
            var buf = new MemoryStream();
            byte[] chunk = new byte[8192];
            bool probeSuccess = false;

            try
            {
                while (true)
                {
                    int n = readStream.Read(chunk, 0, chunk.Length);
                    if (n <= 0) break;

                    for (int i = 0; i < n; i++)
                    {
                        if (chunk[i] == 0)
                        {
                            string raw = Encoding.UTF8.GetString(buf.ToArray());
                            buf.SetLength(0);
                            if (string.IsNullOrWhiteSpace(raw)) continue;

                            try
                            {
                                var obj = ser.Deserialize<Dictionary<string, object>>(raw);
                                if (obj == null) continue;

                                // 检查 probe 验证回调
                                if (probeOnly && obj.ContainsKey("id"))
                                {
                                    int rid = Convert.ToInt32(obj["id"]);
                                    if (verifyIds.Contains(rid) && obj.ContainsKey("result"))
                                    {
                                        var res = obj["result"] as Dictionary<string, object>;
                                        var r2 = res != null && res.ContainsKey("result") ? res["result"] as Dictionary<string, object> : null;
                                        string val = r2 != null && r2.ContainsKey("value") ? Convert.ToString(r2["value"]) : "";
                                        if (val == Version)
                                        {
                                            probeSuccess = true;
                                            if (!string.IsNullOrEmpty(probeLog))
                                                File.WriteAllText(probeLog, "PASS: data-frontier=" + val, Encoding.UTF8);
                                            TerminateProcess(hProc, 0);
                                            return true;
                                        }
                                    }
                                }

                                object mObj;
                                if (!obj.TryGetValue("method", out mObj)) continue;
                                string method = Convert.ToString(mObj);

                                if (method == "Target.targetCreated" || method == "Target.targetInfoChanged")
                                {
                                    var prm = obj.ContainsKey("params") ? obj["params"] as Dictionary<string, object> : null;
                                    var ti = prm != null && prm.ContainsKey("targetInfo") ? prm["targetInfo"] as Dictionary<string, object> : null;
                                    if (ti != null)
                                    {
                                        string ttype = ti.ContainsKey("type") ? Convert.ToString(ti["type"]) : "";
                                        string tid = ti.ContainsKey("targetId") ? Convert.ToString(ti["targetId"]) : "";
                                        if ((ttype == "page" || ttype == "webview" || ttype == "iframe") && !string.IsNullOrEmpty(tid))
                                        {
                                            send("Target.attachToTarget", new Dictionary<string, object> { { "targetId", tid }, { "flatten", true } }, null);
                                        }
                                    }
                                }
                                else if (method == "Target.attachedToTarget")
                                {
                                    var prm = obj.ContainsKey("params") ? obj["params"] as Dictionary<string, object> : null;
                                    string sid = prm != null && prm.ContainsKey("sessionId") ? Convert.ToString(prm["sessionId"]) : "";
                                    var ti = prm != null && prm.ContainsKey("targetInfo") ? prm["targetInfo"] as Dictionary<string, object> : null;
                                    string ttype = ti != null && ti.ContainsKey("type") ? Convert.ToString(ti["type"]) : "";
                                    string turl = ti != null && ti.ContainsKey("url") ? Convert.ToString(ti["url"]) : "";
                                    if (!string.IsNullOrEmpty(sid) && attachedSessions.Add(sid) &&
                                        (ttype == "page" || ttype == "webview" || ttype == "iframe" || string.IsNullOrEmpty(ttype)))
                                    {
                                        send("Page.enable", new Dictionary<string, object>(), sid);
                                        send("Page.addScriptToEvaluateOnNewDocument", new Dictionary<string, object> { { "source", injectJs } }, sid);
                                        send("Runtime.evaluate", new Dictionary<string, object> { { "expression", injectJs }, { "silent", true } }, sid);
                                        if (probeOnly && (turl.StartsWith("app://", StringComparison.OrdinalIgnoreCase) || ttype == "page"))
                                        {
                                            int vid = send("Runtime.evaluate", new Dictionary<string, object>
                                            {
                                                { "expression", "document.documentElement?.getAttribute('data-frontier') || ''" },
                                                { "returnByValue", true }
                                            }, sid);
                                            verifyIds.Add(vid);
                                        }
                                    }
                                }
                            }
                            catch { }
                        }
                        else
                        {
                            buf.WriteByte(chunk[i]);
                        }
                    }
                }
            }
            finally
            {
                lock (writeQueue) { writerStop = true; }
                writeSignal.Set();
                writerThread.Join(1000);
            }
            return probeSuccess;
        }

        /* ==================== PowerShell & Win32 P/Invoke 工具 ==================== */

        private static string RunPowerShell(string script)
        {
            string wrapped = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; " + script;
            string encoded = Convert.ToBase64String(Encoding.Unicode.GetBytes(wrapped));
            var psi = new ProcessStartInfo
            {
                FileName = "powershell.exe",
                Arguments = "-NoProfile -ExecutionPolicy Bypass -EncodedCommand " + encoded,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            using (var p = Process.Start(psi))
            {
                string stdout = p.StandardOutput.ReadToEnd();
                string stderr = p.StandardError.ReadToEnd();
                p.WaitForExit();
                if (p.ExitCode != 0 && !string.IsNullOrWhiteSpace(stderr))
                    throw new InvalidOperationException(stderr.Trim());
                return stdout;
            }
        }

        private static string PsQuote(string s)
        {
            return "'" + (s ?? "").Replace("'", "''") + "'";
        }

        private static string CmdQuote(string s)
        {
            return "\"" + (s ?? "").Replace("\"", "\\\"") + "\"";
        }

        private static void ShowError(string msg)
        {
            MessageBoxW(IntPtr.Zero, msg, ProductName, MB_OK | MB_ICONERROR);
        }

        private static bool TerminatePid(int pid)
        {
            IntPtr h = OpenProcess(PROCESS_TERMINATE, false, (uint)pid);
            if (h == IntPtr.Zero) return false;
            try { return TerminateProcess(h, 0); }
            finally { CloseHandle(h); }
        }

        private static string QueryProcessImagePath(int pid)
        {
            IntPtr h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, (uint)pid);
            if (h == IntPtr.Zero) return null;
            try
            {
                var sb = new StringBuilder(1024);
                int len = sb.Capacity;
                return QueryFullProcessImageNameW(h, 0, sb, ref len) ? sb.ToString(0, len) : null;
            }
            finally { CloseHandle(h); }
        }

        private static int GetParentPid(int pid)
        {
            IntPtr snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if (snap == INVALID_HANDLE_VALUE) return 0;
            try
            {
                var entry = new PROCESSENTRY32 { dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32)) };
                if (Process32First(snap, ref entry))
                {
                    do
                    {
                        if (entry.th32ProcessID == (uint)pid)
                            return (int)entry.th32ParentProcessID;
                    } while (Process32Next(snap, ref entry));
                }
            }
            finally { CloseHandle(snap); }
            return 0;
        }

        private static bool HasVisibleWindow(int pid)
        {
            bool found = false;
            EnumWindows((hWnd, lParam) =>
            {
                uint wpid;
                GetWindowThreadProcessId(hWnd, out wpid);
                if (wpid == (uint)pid && IsWindowVisible(hWnd))
                {
                    found = true;
                    return false;
                }
                return true;
            }, IntPtr.Zero);
            return found;
        }

        private static bool StartProcessWithHandles(string appPath, string cmdLine, IntPtr[] handles, out PROCESS_INFORMATION pi)
        {
            pi = new PROCESS_INFORMATION();
            IntPtr lpSize = IntPtr.Zero;
            InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref lpSize);
            IntPtr attrList = Marshal.AllocHGlobal(lpSize);
            GCHandle pin = GCHandle.Alloc(handles, GCHandleType.Pinned);
            try
            {
                if (!InitializeProcThreadAttributeList(attrList, 1, 0, ref lpSize)) return false;
                if (!UpdateProcThreadAttribute(
                    attrList, 0, (IntPtr)PROC_THREAD_ATTRIBUTE_HANDLE_LIST,
                    pin.AddrOfPinnedObject(), (IntPtr)(handles.Length * IntPtr.Size),
                    IntPtr.Zero, IntPtr.Zero))
                {
                    DeleteProcThreadAttributeList(attrList);
                    return false;
                }

                var si = new STARTUPINFOEX();
                si.StartupInfo.cb = Marshal.SizeOf(typeof(STARTUPINFOEX));
                si.lpAttributeList = attrList;

                var sb = new StringBuilder(cmdLine);
                bool ok = CreateProcessW(
                    appPath, sb, IntPtr.Zero, IntPtr.Zero, true,
                    EXTENDED_STARTUPINFO_PRESENT, IntPtr.Zero, Path.GetDirectoryName(appPath),
                    ref si, out pi);
                DeleteProcThreadAttributeList(attrList);
                return ok;
            }
            finally
            {
                pin.Free();
                Marshal.FreeHGlobal(attrList);
            }
        }

        private const uint MB_OK = 0x0;
        private const uint MB_OKCANCEL = 0x1;
        private const uint MB_ICONERROR = 0x10;
        private const uint MB_ICONQUESTION = 0x20;
        private const uint MB_ICONINFORMATION = 0x40;
        private const int IDOK = 1;
        private const uint HANDLE_FLAG_INHERIT = 0x00000001;
        private const uint PROCESS_TERMINATE = 0x0001;
        private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
        private const uint TH32CS_SNAPPROCESS = 0x00000002;
        private const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
        private const int PROC_THREAD_ATTRIBUTE_HANDLE_LIST = 0x00020002;
        private static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);

        [StructLayout(LayoutKind.Sequential)]
        private struct SECURITY_ATTRIBUTES { public int nLength; public IntPtr lpSecurityDescriptor; [MarshalAs(UnmanagedType.Bool)] public bool bInheritHandle; }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct STARTUPINFO
        {
            public int cb; public string lpReserved; public string lpDesktop; public string lpTitle;
            public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct STARTUPINFOEX { public STARTUPINFO StartupInfo; public IntPtr lpAttributeList; }

        [StructLayout(LayoutKind.Sequential)]
        private struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public uint dwProcessId, dwThreadId; }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        private struct PROCESSENTRY32
        {
            public uint dwSize, cntUsage, th32ProcessID; public IntPtr th32DefaultHeapID;
            public uint th32ModuleID, cntThreads, th32ParentProcessID; public int pcPriClassBase; public uint dwFlags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szExeFile;
        }

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int MessageBoxW(IntPtr hWnd, string text, string caption, uint type);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CreatePipe(out IntPtr hReadPipe, out IntPtr hWritePipe, ref SECURITY_ATTRIBUTES lpPipeAttributes, uint nSize);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool SetHandleInformation(IntPtr hObject, uint dwMask, uint dwFlags);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool TerminateProcess(IntPtr hProcess, uint uExitCode);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool QueryFullProcessImageNameW(IntPtr hProcess, uint dwFlags, StringBuilder lpExeName, ref int lpdwSize);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr CreateToolhelp32Snapshot(uint dwFlags, uint th32ProcessID);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern bool Process32First(IntPtr hSnapshot, ref PROCESSENTRY32 lppe);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern bool Process32Next(IntPtr hSnapshot, ref PROCESSENTRY32 lppe);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool InitializeProcThreadAttributeList(IntPtr lpAttributeList, int dwAttributeCount, int dwFlags, ref IntPtr lpSize);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool UpdateProcThreadAttribute(IntPtr lpAttributeList, uint dwFlags, IntPtr Attribute, IntPtr lpValue, IntPtr cbSize, IntPtr lpPreviousValue, IntPtr lpReturnSize);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern void DeleteProcThreadAttributeList(IntPtr lpAttributeList);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool CreateProcessW(
            string lpApplicationName, StringBuilder lpCommandLine, IntPtr lpProcessAttributes, IntPtr lpThreadAttributes,
            bool bInheritHandles, uint dwCreationFlags, IntPtr lpEnvironment, string lpCurrentDirectory,
            ref STARTUPINFOEX lpStartupInfo, out PROCESS_INFORMATION lpProcessInformation);
    }
}
