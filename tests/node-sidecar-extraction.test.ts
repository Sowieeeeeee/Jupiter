import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const moduleUrl = pathToFileURL(resolve("desktop/scripts/extract-node-archive.mjs")).href;
const nodeDirectory = "node-v22.13.0-win-x64";
const payload = "synthetic node executable\n";
// A ZIP containing one synthetic node.exe in the same directory layout as the Node download.
const zipFixture = Buffer.from(
  "UEsDBBQAAAAIAJxWgV0i2LdnHAAAABoAAAAeAAAAbm9kZS12MjIuMTMuMC13aW4teDY0L25vZGUuZXhlK67MK8lILclMVsjLT0lVSK1ITS4tSUzKSeUCAFBLAQIUABQAAAAIAJxWgV0i2LdnHAAAABoAAAAeAAAAAAAAAAAAAACAAQAAAABub2RlLXYyMi4xMy4wLXdpbi14NjQvbm9kZS5leGVQSwUGAAAAAAEAAQBMAAAAWAAAAAAA",
  "base64",
);

describe("Node sidecar archive extraction", () => {
  let root: string;
  let archive: string;
  let destination: string;
  let modules: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "jupiter's sidecar 中文-"));
    archive = join(root, process.platform === "win32" ? "node.zip" : "node.tar.gz");
    destination = join(root, "output's 目录");
    modules = join(root, "modules");
    const archiveModule = join(modules, "Microsoft.PowerShell.Archive");
    mkdirSync(archiveModule, { recursive: true });
    writeFileSync(
      join(archiveModule, "Microsoft.PowerShell.Archive.psm1"),
      "function Expand-Archive { throw 'Incompatible Archive module loaded' }; Export-ModuleMember -Function Expand-Archive",
    );
    mkdirSync(destination);
    if (process.platform === "win32") writeFileSync(archive, zipFixture);
    else {
      const source = join(root, "source");
      mkdirSync(join(source, nodeDirectory), { recursive: true });
      writeFileSync(join(source, nodeDirectory, "node.exe"), payload);
      execFileSync("tar", ["-czf", archive, "-C", source, nodeDirectory]);
    }
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  function extract(path = archive) {
    return spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import { extractNodeArchive } from ${JSON.stringify(moduleUrl)}; extractNodeArchive(process.argv[1], process.argv[2]);`,
        path,
        destination,
      ],
      { encoding: "utf8", env: { ...process.env, PSModulePath: modules }, timeout: 15_000 },
    );
  }

  it("extracts through native tools despite a broken Archive module and special path characters", () => {
    const run = extract();
    expect(run.error).toBeUndefined();
    expect(run.status, run.stderr).toBe(0);
    expect(readFileSync(join(destination, nodeDirectory, "node.exe"), "utf8")).toBe(payload);
  });

  it("returns a failing process status for a corrupt archive", () => {
    writeFileSync(archive, "not an archive");
    const run = extract();
    expect(run.error).toBeUndefined();
    expect(run.status).not.toBe(0);
    expect(existsSync(join(destination, nodeDirectory, "node.exe"))).toBe(false);
  });

  it("returns a failing process status for a missing archive", () => {
    const run = extract(join(root, "missing.zip"));
    expect(run.error).toBeUndefined();
    expect(run.status).not.toBe(0);
  });
});
