import { AppController } from "./core/controller.js";

const STYLE_ID = "linuxdo-tui-styles";
let bootstrapped = false;

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = __TUI_CSS__;
  (document.head || document.documentElement).appendChild(style);
}

function bootstrap() {
  if (bootstrapped || window.top !== window.self) return;
  if (!document.documentElement) {
    document.addEventListener("readystatechange", bootstrap, { once: true });
    return;
  }
  try {
    bootstrapped = true;
    document.documentElement.classList.add("linuxdo-tui-booting");
    injectStyles();
    const controller = new AppController();
    controller.start();
    window.__linuxdoTui = Object.freeze({
      version: "0.1.0",
      destroy: () => {
        controller.destroy();
        document.getElementById(STYLE_ID)?.remove();
        document.documentElement.classList.remove("linuxdo-tui-booting");
        try { delete window.__linuxdoTui; } catch { window.__linuxdoTui = undefined; }
        bootstrapped = false;
      }
    });
  } catch (error) {
    bootstrapped = false;
    document.documentElement.classList.remove("linuxdo-tui-booting");
    console.error("[linuxdo-tui] failed to start; native linux.do remains available", error);
  }
}

bootstrap();
