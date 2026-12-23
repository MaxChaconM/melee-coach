// Melee Coach memory reader (read-only). Finds a running Dolphin, finds Melee's RAM inside it (the 32 MB
// mapped block that starts with the game ID "GALE"), and prints one JSON line per game frame with what the
// coach needs for each player. It never writes to Dolphin. Compiled on the user's PC by Windows' own C#
// compiler (csc.exe from .NET Framework 4), so it ships as source.
// Addresses (NTSC 1.02), from Slippi's recording code and older memory-watcher projects:
//   0x80479D60 frame counter, 0x80479D30 scene, 0x80453080 + port*0xE90 player block
//   player block: +0x04 external char, +0x08 slot type (0 human, 1 cpu, 3 none), +0x8E stocks, +0xB0 player object
//   player object +0x2C -> fighter data: +0x10 action state, +0xB0/+0xB4 x/y, +0x2C facing, +0x1830 percent,
//   +0x894 action frame, +0x620/+0x624 stick, +0x638/+0x63C c-stick, +0x650 trigger, +0x65C buttons,
//   +0xE0 airborne, +0x1968 jumps used, +0x195C hitlag, +0x2340 hitstun left, +0x221C flags (0x02 hitstun),
//   +0x25FF L-cancel status written by Slippi's code (0 none, 1 hit, 2 miss)
//   raw controller: 0x804C1FAC + port*0x44: +0x02 held buttons, +0x30 / +0x34 L / R analog
using System;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class MeleeMem {
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr h, IntPtr addr, byte[] buf, IntPtr size, out IntPtr read);
  [DllImport("kernel32.dll")] static extern IntPtr VirtualQueryEx(IntPtr h, IntPtr addr, out MBI info, IntPtr len);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  [StructLayout(LayoutKind.Sequential)]
  struct MBI { public IntPtr BaseAddress; public IntPtr AllocationBase; public uint AllocationProtect; public ushort PartitionId;
    public IntPtr RegionSize; public uint State; public uint Protect; public uint Type; }
  const int PROCESS_VM_READ = 0x10, PROCESS_QUERY_INFORMATION = 0x400;
  const uint MEM_COMMIT = 0x1000, MEM_MAPPED = 0x40000;

  static IntPtr proc = IntPtr.Zero, mem1 = IntPtr.Zero; static Process dolphin;
  static readonly CultureInfo IC = CultureInfo.InvariantCulture;

  static void Status(string s, string extra) { Console.Out.WriteLine("{\"status\":\"" + s + "\"" + (extra ?? "") + "}"); Console.Out.Flush(); }

  static bool Read(uint gcAddr, byte[] buf, int len) {
    uint off = gcAddr & 0x01FFFFFF; if (off + len > 0x2000000) return false;
    IntPtr got; return ReadProcessMemory(proc, new IntPtr(mem1.ToInt64() + off), buf, new IntPtr(len), out got) && got.ToInt64() == len;
  }
  static uint U32(byte[] b, int o) { return (uint)(b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]); }
  static float F32(byte[] b, int o) { byte[] t = { b[o + 3], b[o + 2], b[o + 1], b[o] }; return BitConverter.ToSingle(t, 0); }
  static string F(float v) { return float.IsNaN(v) || float.IsInfinity(v) ? "0" : v.ToString("0.###", IC); }
  static bool IsPtr(uint p) { return p >= 0x80000000 && p < 0x81800000; }

  static void Detach() { if (proc != IntPtr.Zero) CloseHandle(proc); proc = IntPtr.Zero; mem1 = IntPtr.Zero; dolphin = null; }

  // find a Dolphin process whose RAM holds Melee
  static bool Attach() {
    foreach (var p in Process.GetProcesses()) {
      string n; try { n = p.ProcessName.ToLowerInvariant(); } catch { continue; }
      if (!n.Contains("dolphin")) continue;
      IntPtr h = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, false, p.Id); if (h == IntPtr.Zero) continue;
      long addr = 0; MBI mi; int sz = Marshal.SizeOf(typeof(MBI)); byte[] id = new byte[6];
      while (VirtualQueryEx(h, new IntPtr(addr), out mi, new IntPtr(sz)) != IntPtr.Zero) {
        long size = mi.RegionSize.ToInt64();
        if (size == 0x2000000 && mi.Type == MEM_MAPPED && mi.State == MEM_COMMIT) {
          IntPtr got;
          if (ReadProcessMemory(h, mi.BaseAddress, id, new IntPtr(6), out got) && id[0] == 'G' && id[1] == 'A' && id[2] == 'L' && id[3] == 'E') {
            proc = h; mem1 = mi.BaseAddress; dolphin = p;
            Status("attached", ",\"process\":\"" + p.ProcessName.Replace("\"", "") + "\",\"game\":\"" + Encoding.ASCII.GetString(id) + "\"");
            return true;
          }
        }
        long next = mi.BaseAddress.ToInt64() + Math.Max(size, 0x1000); if (next <= addr) break; addr = next;
      }
      CloseHandle(h);
    }
    return false;
  }

  static void Main(string[] args) {
    timeBeginPeriod(1);
    // quit when Melee Coach closes our input (or says "quit"): reading stdin on the main loop could block
    var watch = new Thread(() => { try { string l; while ((l = Console.In.ReadLine()) != null) if (l == "quit") break; } catch { } Environment.Exit(0); });
    watch.IsBackground = true; watch.Start();
    Console.OutputEncoding = Encoding.UTF8;
    byte[] g = new byte[8], blocks = new byte[0xE90 * 4], fd = new byte[0x2600], raw = new byte[0x44 * 4], w = new byte[4];
    uint lastFrame = 0xFFFFFFFF; int idle = 0; string lastStatus = "";
    var sb = new StringBuilder(1024);
    while (true) {
      if (proc == IntPtr.Zero) {
        if (!Attach()) { if (lastStatus != "searching") { Status("searching", null); lastStatus = "searching"; } Thread.Sleep(1000); continue; }
        lastStatus = "attached"; lastFrame = 0xFFFFFFFF;
      }
      try { if (dolphin.HasExited) { Detach(); Status("lost", null); lastStatus = "lost"; continue; } } catch { }
      if (!Read(0x80479D60, w, 4)) { Detach(); Status("lost", null); continue; }
      uint frame = U32(w, 0);
      if (frame == lastFrame) { if (++idle > 2000) { idle = 0; Status("idle", null); } Thread.Sleep(1); continue; }
      idle = 0; lastFrame = frame;
      Read(0x80479D30, g, 4); uint scene = U32(g, 0);
      if (!Read(0x80453080, blocks, blocks.Length)) continue;
      Read(0x804C1FAC, raw, raw.Length);
      sb.Clear(); sb.Append("{\"f\":").Append(frame).Append(",\"scene\":").Append(scene).Append(",\"p\":[");
      bool first = true;
      for (int port = 0; port < 4; port++) {
        int b = port * 0xE90; uint type = U32(blocks, b + 0x08); if (type == 3) continue;
        uint gobj = U32(blocks, b + 0xB0); if (!IsPtr(gobj)) continue;
        if (!Read(gobj + 0x2C, w, 4)) continue; uint fdp = U32(w, 0); if (!IsPtr(fdp)) continue;
        if (!Read(fdp, fd, fd.Length)) continue;
        int r = port * 0x44;
        if (!first) sb.Append(','); first = false;
        sb.Append("{\"port\":").Append(port + 1)
          .Append(",\"type\":").Append(type)
          .Append(",\"char\":").Append(U32(blocks, b + 0x04))
          .Append(",\"stocks\":").Append(blocks[b + 0x8E])
          .Append(",\"action\":").Append(U32(fd, 0x10))
          .Append(",\"aframe\":").Append(F(F32(fd, 0x894)))
          .Append(",\"x\":").Append(F(F32(fd, 0xB0))).Append(",\"y\":").Append(F(F32(fd, 0xB4)))
          .Append(",\"facing\":").Append(F(F32(fd, 0x2C)))
          .Append(",\"percent\":").Append(F(F32(fd, 0x1830)))
          .Append(",\"air\":").Append(U32(fd, 0xE0))
          .Append(",\"hitlag\":").Append(F(F32(fd, 0x195C)))
          .Append(",\"hitstun\":").Append((fd[0x221C] & 0x02) != 0 ? F(F32(fd, 0x2340)) : "0")
          .Append(",\"lc\":").Append(fd[0x25FF])
          .Append(",\"jx\":").Append(F(F32(fd, 0x620))).Append(",\"jy\":").Append(F(F32(fd, 0x624)))
          .Append(",\"cx\":").Append(F(F32(fd, 0x638))).Append(",\"cy\":").Append(F(F32(fd, 0x63C)))
          .Append(",\"trig\":").Append(F(F32(fd, 0x650)))
          .Append(",\"btn\":").Append(U32(fd, 0x65C))
          .Append(",\"held\":").Append(raw[r + 2] << 8 | raw[r + 3])
          .Append(",\"l\":").Append(F(F32(raw, r + 0x30))).Append(",\"r\":").Append(F(F32(raw, r + 0x34)))
          .Append('}');
      }
      sb.Append("]}");
      Console.Out.WriteLine(sb.ToString()); Console.Out.Flush();
    }
  }
}
