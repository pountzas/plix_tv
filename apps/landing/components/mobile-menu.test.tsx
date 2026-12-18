import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MobileMenu } from "./mobile-menu";

describe("MobileMenu", () => {
  it('uses "Open menu" when closed and "Close menu" when open', () => {
    render(<MobileMenu />);

    const toggle = screen.getByRole("button", { name: "Open menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getAllByRole("button", { name: "Close menu" }).length,
    ).toBeGreaterThan(0);
  });
});