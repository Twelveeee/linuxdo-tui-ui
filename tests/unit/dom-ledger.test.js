import { describe, expect, it } from "vitest";
import { DomLedger } from "../../src/core/dom-ledger.js";

describe("DomLedger", () => {
  it("restores a moved node to its exact live placeholder", () => {
    document.body.innerHTML = `<main><span id="before"></span><button id="native">native</button><span id="after"></span></main><aside></aside>`;
    const ledger = new DomLedger();
    const node = document.querySelector("#native");
    ledger.move(node, document.querySelector("aside"));
    expect(ledger.restore(node)).toBe(true);
    expect([...document.querySelector("main").children].map((item) => item.id)).toEqual(["before", "native", "after"]);
  });

  it("does not resurrect stale native UI after its original route subtree is replaced", () => {
    document.body.innerHTML = `<main><div id="route"><nav id="topic-map">map</nav></div></main><aside></aside>`;
    const ledger = new DomLedger();
    const node = document.querySelector("#topic-map");
    ledger.move(node, document.querySelector("aside"));
    document.querySelector("#route").replaceChildren(document.createElement("section"));
    expect(ledger.restore(node)).toBe(false);
    expect(document.querySelector("#topic-map")).toBeNull();
  });

  it("can discard a superseded native control and its placeholder", () => {
    document.body.innerHTML = `<header><button id="old">old</button></header><aside></aside>`;
    const ledger = new DomLedger();
    const old = document.querySelector("#old");
    ledger.move(old, document.querySelector("aside"));
    expect(ledger.discard(old)).toBe(true);
    expect(document.querySelector("#old")).toBeNull();
    expect(document.querySelector("header").childNodes).toHaveLength(0);
  });
});
