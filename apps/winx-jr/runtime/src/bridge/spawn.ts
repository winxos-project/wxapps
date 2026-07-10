// SPDX-License-Identifier: MIT
// spawn.run — launch a child process detached from winx-jr.

export async function run(params: Record<string, unknown>): Promise<{ pid: number }> {
  const exec = String(params.exec ?? "");
  if (!exec) throw new Error("spawn.run: exec is required");

  const args = Array.isArray(params.args)
    ? (params.args as unknown[]).map(String)
    : [];
  const cwd = params.cwd ? String(params.cwd) : undefined;
  const extraEnv =
    typeof params.env === "object" && params.env !== null
      ? Object.fromEntries(
          Object.entries(params.env as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
        )
      : {};

  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    ...extraEnv,
  };
  // The shell panel runs with WINX_JR_FULLSCREEN=1; child apps must NOT inherit
  // it — apps are maximized windows on the desktop, not fullscreen surfaces (a
  // fullscreen app with no compositor-sent size renders blank). The dock launch
  // env must not leak the panel's chrome flags either.
  delete env.WINX_JR_FULLSCREEN;
  delete env.WINX_JR_HEADLESS;
  // The shell panel/wallpaper run with WINX_JR_APP_ID forced (org.winx.panel /
  // org.winx.wallpaper). Children MUST NOT inherit it: cog is single-instance per
  // GApplication id, so a child reusing the panel's id forwards to the panel's cog
  // and exits immediately -> the app never opens. Let each child derive its own id.
  delete env.WINX_JR_APP_ID;

  const proc = Bun.spawn([exec, ...args], {
    cwd,
    env,
    stdout: "ignore",
    stderr: "ignore",
    // detach so the child outlives winx-jr
  });

  return { pid: proc.pid };
}
