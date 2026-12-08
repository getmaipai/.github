// RUN-GUARD-01 and RELIABILITY-PREVENT-09: `gate-lock.sh heavy`, the two machine-wide slots for heavy runs, the load and
// memory wait, the background priority, and the memory cap and cleanup on the run's own process group. Fake load, memory
// and resident-size readers come through the script's env overrides; the state lives in a scratch XDG_STATE_HOME.
import { describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const GATE_LOCK = join(import.meta.dir, "..", "..", "bin", "gate-lock.sh");
const scratch = () => mkdtempSync(join(tmpdir(), "heavy-run-test-"));
// wt.sh check runs this suite inside a heavy run, which sets GATE_HEAVY_HELD. A nested heavy run just runs
// (gate-lock.sh), so an inherited marker would turn every guard test into a pass-through: drop it from the child env.
const { GATE_HEAVY_HELD: _held, ...cleanEnv } = process.env;
const base = (state: string, extra: Record<string, string> = {}) => ({
  ...cleanEnv, XDG_STATE_HOME: state, GATE_HEAVY_POLL_SECONDS: "0.2", GATE_HEAVY_SAMPLE_SECONDS: "0.2", GATE_HEAVY_NOTE_SECONDS: "1",
  GATE_HEAVY_LOAD_CMD: "echo 1", GATE_HEAVY_FREE_CMD: "echo 80", GATE_HEAVY_TASKPOLICY: "-", ...extra,
}) as Record<string, string>;
const heavy = (state: string, label: string, cmd: string[], extra: Record<string, string> = {}, flags: string[] = []) =>
  Bun.spawn(["bash", GATE_LOCK, "heavy", label, ...flags, "--", ...cmd], { env: base(state, extra), stdout: "pipe", stderr: "pipe" });
async function done(proc: ReturnType<typeof heavy>) {
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { code: await proc.exited, out, err };
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

describe("waiting", () => {
  test("a busy computer holds the run back with a plain message, and gives up without starting it", async () => {
    const state = scratch(); const marker = join(state, "ran");
    const r = await done(heavy(state, "t-load", ["touch", marker], { GATE_HEAVY_LOAD_CMD: "echo 31", GATE_HEAVY_MAX_LOAD: "20", GATE_HEAVY_LOAD_WAIT_SECONDS: "100", GATE_HEAVY_MAX_WAIT_SECONDS: "2" }));
    expect(r.code).toBe(75);
    expect(r.err).toContain("the computer is busy (load 31, limit 20)");
    expect(r.err).toContain("Nothing was started");
    expect(existsSync(marker)).toBe(false);
  });

  test("low free memory holds it back the same way", async () => {
    const state = scratch();
    const r = await done(heavy(state, "t-mem", ["true"], { GATE_HEAVY_FREE_CMD: "echo 12", GATE_HEAVY_MAX_WAIT_SECONDS: "1" }));
    expect(r.code).toBe(75);
    expect(r.err).toContain("low on free memory (12% free, need 25%)");
  });

  test("it starts by itself once the load clears", async () => {
    const state = scratch(); const flag = join(state, "load");
    writeFileSync(flag, "40");
    const proc = heavy(state, "t-clear", ["echo", "ran"], { GATE_HEAVY_LOAD_CMD: `cat ${flag}`, GATE_HEAVY_MAX_LOAD: "20", GATE_HEAVY_LOAD_WAIT_SECONDS: "20", GATE_HEAVY_MAX_WAIT_SECONDS: "20" });
    await Bun.sleep(1300); writeFileSync(flag, "2");
    const r = await done(proc);
    expect(r.code).toBe(0); expect(r.out).toContain("ran"); expect(r.err).toContain("is waiting to start");
  });

  test("only three run at once machine-wide; a fourth waits for a slot", async () => {
    const state = scratch();
    const a = heavy(state, "t-a", ["sleep", "4"]); const b = heavy(state, "t-b", ["sleep", "4"]); const first = heavy(state, "t-first", ["sleep", "4"]);
    await Bun.sleep(800);
    const c = await done(heavy(state, "t-c", ["true"], { GATE_HEAVY_MAX_WAIT_SECONDS: "1" }));
    expect(c.code).toBe(75); expect(c.err).toContain("all heavy-run slots are in use");
    a.kill(); b.kill(); first.kill(); await a.exited; await b.exited; await first.exited;
    const d = await done(heavy(state, "t-d", ["echo", "after"]));
    expect(d.code).toBe(0);
  });

  test("starts after the bounded soft load delay", async () => {
    const state = scratch(); const marker = join(state, "ran"); const begin = Date.now();
    const r = await done(heavy(state, "t-soft-load", ["touch", marker], { GATE_HEAVY_LOAD_CMD: "echo 31", GATE_HEAVY_MAX_LOAD: "20", GATE_HEAVY_LOAD_WAIT_SECONDS: "1" }));
    expect(r.code).toBe(0); expect(existsSync(marker)).toBe(true); expect(Date.now() - begin).toBeGreaterThanOrEqual(500);
    expect(r.err).toContain("starting although the computer is busy");
  });

  test("waiters start in FIFO order and report their position", async () => {
    const state = scratch(); const order = join(state, "order");
    const one = { GATE_HEAVY_SLOTS: "1" };
    const holder = heavy(state, "t-holder", ["sleep", "30"], one);
    await Bun.sleep(500);
    const first = heavy(state, "t-wait-1", ["sh", "-c", `echo first >> ${order}`], one);
    await Bun.sleep(500);
    const second = heavy(state, "t-wait-2", ["sh", "-c", `echo second >> ${order}`], one);
    await Bun.sleep(500);
    expect(existsSync(join(state, "maipai", "heavy-waiters"))).toBe(true);
    holder.kill(); await holder.exited;
    const [r1, r2] = await Promise.all([done(first), done(second)]);
    expect(r1.code).toBe(0); expect(r2.code).toBe(0);
    expect(readFileSync(order, "utf8").trim().split("\n")).toEqual(["first", "second"]);
    expect(r2.err).toContain("1 ahead of it");
  }, 20000);
});

describe("priority and exit codes", () => {
  test("the command starts through taskpolicy -b", async () => {
    const state = scratch(); const fake = join(state, "taskpolicy"); const log = join(state, "args");
    writeFileSync(fake, `#!/bin/sh\necho "$@" > ${log}\nshift\nexec "$@"\n`); chmodSync(fake, 0o755);
    const r = await done(heavy(state, "t-prio", ["echo", "hi"], { GATE_HEAVY_TASKPOLICY: fake }));
    expect(r.code).toBe(0); expect(readFileSync(log, "utf8").trim()).toBe("-b echo hi");
  });

  test("the command's own exit code comes back, and the slot is freed", async () => {
    const state = scratch();
    expect((await done(heavy(state, "t-rc", ["sh", "-c", "exit 7"]))).code).toBe(7);
    expect((await done(heavy(state, "t-rc2", ["true"]))).code).toBe(0);
  });

  test("a heavy run inside a heavy run just runs", async () => {
    const state = scratch();
    const r = await done(heavy(state, "t-outer", ["bash", GATE_LOCK, "heavy", "t-inner", "--", "echo", "nested"], { GATE_HEAVY_SLOTS: "1" }));
    expect(r.code).toBe(0); expect(r.out).toContain("nested");
  });
});

describe("memory cap and cleanup on the run's own group", () => {
  test("a group over the cap is stopped by its group id and nothing outside it is touched", async () => {
    const state = scratch();
    const outside = Bun.spawn(["sleep", "30"]);
    // 5 GB per process in the group: the command's shell plus its two sleeps is over an 8 GB cap.
    const rss = `ps -ax -o pgid=,command= | awk -v g=$GATE_HEAVY_PGID '$1 == g {n++} END {print n * 5000000}'`;
    const r = await done(heavy(state, "t-cap", ["sh", "-c", "sleep 30 & sleep 30 & wait"], { GATE_HEAVY_RSS_CMD: rss }));
    expect(r.code).toBe(137);
    expect(r.err).toContain("over its 8 GB limit");
    expect(alive(outside.pid)).toBe(true);
    outside.kill();
  });

  test("--mem-gb sets the cap for one run", async () => {
    const state = scratch();
    const rss = `ps -ax -o pgid=,command= | awk -v g=$GATE_HEAVY_PGID '$1 == g {n++} END {print n * 5000000}'`;
    const r = await done(heavy(state, "t-cap2", ["sh", "-c", "sleep 3 & wait"], { GATE_HEAVY_RSS_CMD: rss }, ["--mem-gb", "40"]));
    expect(r.code).toBe(0); expect(r.err).toContain("limit 40 GB");
  });

  test("helpers a finished run left behind are gone when it ends", async () => {
    const state = scratch(); const pidFile = join(state, "helper.pid");
    const r = await done(heavy(state, "t-clean", ["sh", "-c", `sleep 60 & echo $! > ${pidFile}`]));
    expect(r.code).toBe(0);
    const pid = Number(readFileSync(pidFile, "utf8").trim());
    await Bun.sleep(300);
    expect(alive(pid)).toBe(false);
  });
});

describe("reap (RELIABILITY-PREVENT-09)", () => {
  const sleep = (cwd?: string) => Bun.spawn(["sleep", "300"], { cwd, stdout: "ignore", stderr: "ignore" });
  const leakedGroup = () => Bun.spawn(["perl", "-e", 'setpgrp(0, 0); exec("sleep", "300")'], { stdout: "ignore", stderr: "ignore" });
  async function reap(state: string, pids: number[], extra: Record<string, string> = {}) {
    const p = Bun.spawn(["bash", GATE_LOCK, "reap"], {
      env: base(state, { GATE_REAP_AGE_SECONDS: "0", GATE_REAP_MIN_KB: "1",
        GATE_REAP_PS_CMD: `ps -o pid=,pgid=,etime=,rss=,command= -p ${pids.join(",")}`, ...extra }), stdout: "pipe", stderr: "pipe" });
    const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
    await p.exited; return out + err;
  }
  const slot = (state: string, guardPid: number, pgid: number, at = Math.floor(Date.now() / 1000) - 7200) => {
    const dir = join(state, "maipai", "heavy-slots");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "slot-1"), `bench\t${guardPid}\t2026-10-30T00:00:00Z\t${pgid}\t/x\t${at}\n`);
    return join(dir, "slot-1");
  };
  const deadPid = async () => { const p = Bun.spawn(["true"]); await p.exited; return p.pid; };

  test("a group left behind by a dead guard is stopped by its recorded group id; an unrelated process in a worktree is listed and never signalled", async () => {
    const state = scratch(); const wt = join(realpathSync(scratch()), "wt", "demo-feature"); mkdirSync(wt, { recursive: true });
    const leaked = leakedGroup(); const bystander = sleep(wt);
    await Bun.sleep(300);
    const file = slot(state, await deadPid(), leaked.pid);
    const out = await reap(state, [leaked.pid, bystander.pid]);
    await Bun.sleep(300);
    expect(out).toContain(`stopping process group ${leaked.pid}`);
    expect(alive(leaked.pid)).toBe(false);
    expect(existsSync(file)).toBe(false);
    expect(out).toContain(`left alone, for a person to decide: pid ${bystander.pid}`);
    expect(out).toContain("in demo-feature");
    expect(alive(bystander.pid)).toBe(true);
    bystander.kill();
  });

  test("a record younger than the age limit, or whose guard is still running, is not touched", async () => {
    const state = scratch();
    const young = leakedGroup(); await Bun.sleep(300);
    slot(state, await deadPid(), young.pid, Math.floor(Date.now() / 1000));
    await reap(state, [young.pid], { GATE_REAP_AGE_SECONDS: "3600" });
    expect(alive(young.pid)).toBe(true);
    slot(state, process.pid, young.pid);
    await reap(state, [young.pid]);
    expect(alive(young.pid)).toBe(true);
    young.kill();
  });

  test("a record for a group that is already gone is just cleared", async () => {
    const state = scratch(); const file = slot(state, await deadPid(), await deadPid());
    await reap(state, [process.pid]);
    expect(existsSync(file)).toBe(false);
  });
});

describe("run inside another heavy run", () => {
  test("a held-run marker in the parent env does not turn the guard tests into pass-throughs", () => {
    const r = Bun.spawnSync(["bun", "test", import.meta.path, "-t", "a busy computer holds the run back"], {
      env: { ...process.env, GATE_HEAVY_HELD: "1" }, stdout: "pipe", stderr: "pipe",
    });
    // "1 pass" guards against the filter matching nothing (a renamed test), which bun reports as success.
    expect(r.stderr.toString() + r.stdout.toString()).toContain("1 pass");
    expect(r.exitCode).toBe(0);
  });
});
