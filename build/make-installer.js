// Builds dist/Melee Coach Setup <version>.exe without Wine:
//   1. electron-builder makes dist/win-unpacked (exe resource editing off; it needs Wine)
//   2. resedit sets the icon and version info on "Melee Coach.exe"
//   3. makensis (Linux build that ships with electron-builder) packs build/installer.nsi
const { execFileSync } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os");
const root = path.join(__dirname, ".."), dist = path.join(root, "dist"), unpacked = path.join(dist, "win-unpacked");
const pkg = require(path.join(root, "package.json")); const ver = pkg.version;

if (!process.argv.includes("--skip-pack")) {
  fs.rmSync(unpacked, { recursive: true, force: true });
  execFileSync("npx", ["electron-builder", "--win", "dir", "--x64", "-c.win.signAndEditExecutable=false"], { cwd: root, stdio: "inherit" });
}

const ResEdit = require("resedit");
const exePath = path.join(unpacked, "Melee Coach.exe");
const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);
const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, "icon.ico")));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups[0]?.id ?? 1, groups[0]?.lang ?? 1033, ico.icons.map((i) => i.data));
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: "Melee Coach", FileDescription: "Melee Coach", CompanyName: "Max Chacon", OriginalFilename: "Melee Coach.exe", InternalName: "Melee Coach" });
const [a, b, c] = ver.split(".").map(Number); vi.setFileVersion(a, b, c, 0); vi.setProductVersion(a, b, c, 0); vi.outputToResourceEntries(res.entries);
res.outputResource(exe); fs.writeFileSync(exePath, Buffer.from(exe.generate()));

const cache = path.join(os.homedir(), ".cache", "electron-builder");
const nsisDir = fs.readdirSync(cache).filter((d) => /^nsis-3/.test(d)).map((d) => path.join(cache, d)).flatMap((d) => fs.readdirSync(d).map((x) => path.join(d, x))).find((x) => fs.existsSync(path.join(x, "linux", "makensis")));
if (!nsisDir) throw new Error("NSIS not found: run `npx electron-builder --win nsis` once so it downloads.");
const out = path.join(dist, `Melee Coach Setup ${ver}.exe`);
fs.chmodSync(path.join(nsisDir, "linux", "makensis"), 0o755);
execFileSync(path.join(nsisDir, "linux", "makensis"), ["-V2", `-DVERSION=${ver}`, `-DSRC=${unpacked}`, `-DOUT=${out}`, path.join(__dirname, "installer.nsi")],
  { cwd: __dirname, stdio: "inherit", env: { ...process.env, NSISDIR: nsisDir } });
console.log(out, (fs.statSync(out).size / 1048576).toFixed(1) + " MB");
