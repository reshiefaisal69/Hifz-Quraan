import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

// jsdom doesn't implement media playback or scrolling.
Object.defineProperty(window.HTMLMediaElement.prototype, "play", { configurable: true, writable: true, value: function play() { return Promise.resolve(); } });
Object.defineProperty(window.HTMLMediaElement.prototype, "pause", { configurable: true, writable: true, value: function pause() {} });
Element.prototype.scrollIntoView = function scrollIntoView() {};
