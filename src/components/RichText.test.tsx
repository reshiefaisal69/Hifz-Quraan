import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { RichText } from "./RichText";

describe("RichText", () => {
  it("renders allowed markup as elements and never injects scripts", () => {
    const { container } = render(<RichText html={'<p>Hello <b>world</b></p><script>window.hacked=1</script><img src=x onerror="window.hacked=1">'} />);
    expect(container.querySelector("b")?.textContent).toBe("world");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.innerHTML).not.toContain("onerror");
  });

  it("turns footnote markers into buttons", () => {
    const onFootnote = vi.fn();
    render(<RichText html={"Text<sup foot_note=77>1</sup>"} onFootnote={onFootnote} />);
    fireEvent.click(screen.getByRole("button", { name: "Footnote 1" }));
    expect(onFootnote).toHaveBeenCalledWith("77");
  });
});
