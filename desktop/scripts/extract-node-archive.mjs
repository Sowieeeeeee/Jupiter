import { execFileSync } from "node:child_process";

export function extractNodeArchive(archivePath, extractDir) {
  if (process.platform !== "win32") {
    execFileSync("tar", ["-xf", archivePath, "-C", extractDir], { stdio: "inherit" });
    return;
  }

  const literal = (value) => `'${value.replaceAll("'", "''")}'`;
  // Inherited PSModulePath can load PowerShell 7's Archive module in Windows PowerShell 5.1.
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -AssemblyName System.IO.Compression.FileSystem",
    `[System.IO.Compression.ZipFile]::ExtractToDirectory(${literal(archivePath)}, ${literal(extractDir)})`,
  ].join("; ");
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")],
    { stdio: "inherit" },
  );
}
