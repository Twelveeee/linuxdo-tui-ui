import { describe, expect, it, vi } from "vitest";
import { createDefaultCommands } from "../../src/shell/command-registry.js";

function context() {
  return {
    navigator: {
      go: vi.fn((name) => ({ status: "success", message: name })), tag: vi.fn(), back: vi.fn(), forward: vi.fn()
    },
    open: vi.fn(), search: vi.fn(), refresh: vi.fn(() => ({ status: "pending", message: "merging" })),
    reply: vi.fn(), theme: vi.fn(), preference: vi.fn(), help: vi.fn()
  };
}

describe("CommandRegistry", () => {
  it("executes allowlisted commands and preserves search spaces", () => {
    const ctx = context();
    const registry = createDefaultCommands(() => ctx);
    expect(registry.execute("/latest")).toMatchObject({ status: "success", message: "latest" });
    expect(registry.execute(":latest")).toMatchObject({ status: "success", message: "latest" });
    registry.execute("/search tampermonkey tui");
    expect(ctx.search).toHaveBeenCalledWith("tampermonkey tui");
    expect(registry.suggestions("/lat").map((item) => item.name)).toEqual(["latest"]);
    expect(registry.execute("/refresh")).toMatchObject({ status: "pending", message: "merging" });
    expect(ctx.refresh).toHaveBeenCalledOnce();
    expect(registry.suggestions("/re").map((item) => item.name)).toEqual(["refresh", "reply"]);
  });

  it("rejects unknown or executable-looking input", () => {
    const registry = createDefaultCommands(() => context());
    expect(registry.execute("/rm -rf /").status).toBe("error");
    expect(registry.execute("/foo | alert(1)").message).toContain("Unknown command");
    expect(registry.execute("latest").message).toContain("start with /");
    expect(registry.execute(`/search ${"x".repeat(520)}`).message).toContain("too long");
    expect(registry.execute("/latest extra").message).toBe("Usage: /latest");
  });
});
