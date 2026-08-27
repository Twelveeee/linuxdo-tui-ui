function profile(id, label, type, tokens) {
  return Object.freeze({ id, label, type, tokens: Object.freeze({ ...tokens }) });
}

export const CODEX_MONO = profile("codex-mono", "Codex Mono", "dark", {
  canvas: "#0d0f0e", surface: "#151817", surfaceRaised: "#1b1f1d", text: "#e8ebe8",
  muted: "#a3ada8", faint: "#9ca6a1", border: "#3a413d", borderStrong: "#59625d",
  accent: "#69c3c9", accentText: "#081010", selection: "#303a31", hover: "#202522",
  success: "#77b47b", warning: "#d8a24a", danger: "#dc7878", shadow: "#00000070"
});

export const OPERATOR_AMBER = profile("operator-amber", "Operator Amber", "dark", {
  canvas: "#100e0a", surface: "#19150d", surfaceRaised: "#211b10", text: "#f1d8a4",
  muted: "#c0aa7e", faint: "#b9a276", border: "#534526", borderStrong: "#796330",
  accent: "#d8a24a", accentText: "#171005", selection: "#3c321d", hover: "#251f13",
  success: "#a9b86e", warning: "#e4ab50", danger: "#db7969", shadow: "#00000070"
});

export const PAPER_TTY = profile("paper-tty", "Paper TTY", "light", {
  canvas: "#edf1f2", surface: "#f8fafa", surfaceRaised: "#ffffff", text: "#182024",
  muted: "#566169", faint: "#566169", border: "#c5ced2", borderStrong: "#919da3",
  accent: "#006f78", accentText: "#ffffff", selection: "#d7e7e8", hover: "#e4ebed",
  success: "#347f55", warning: "#8f5909", danger: "#b24343", shadow: "#14212824"
});

export class ProfileRegistry {
  constructor(profiles = []) {
    this.profiles = new Map(profiles.map((item) => [item.id, item]));
  }
  get(id) { return this.profiles.get(id) || null; }
  list() { return [...this.profiles.values()]; }
}

export function createProfileRegistry() {
  return new ProfileRegistry([CODEX_MONO, OPERATOR_AMBER, PAPER_TTY]);
}

export const PROFILE_OPTIONS = Object.freeze([
  { id: "codex-mono", label: "Codex Mono", detail: "restrained dark terminal" },
  { id: "operator-amber", label: "Operator Amber", detail: "warm serial console" },
  { id: "paper-tty", label: "Paper TTY", detail: "daylight terminal paper" },
  { id: "follow-site", label: "Follow linux.do", detail: "match site appearance" }
]);
