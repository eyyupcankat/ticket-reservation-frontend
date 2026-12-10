import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../Button";

describe("Button", () => {
  it("varsayılan olarak type='button' ile render edilir ve tıklamayı tetikler", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(<Button onClick={handleClick}>Bilet Al</Button>);

    const button = screen.getByRole("button", { name: "Bilet Al" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-busy");

    await user.click(button);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("isLoading=true iken butonu kilitler, aria-busy='true' ekler ve tıklamayı engeller", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <Button
        isLoading
        loadingText="Ödeme İşleniyor..."
        onClick={handleClick}
      >
        Ödemeyi Tamamla
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Ödeme İşleniyor..." });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    await user.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it("disabled=true iken kullanıcı tıklamasını tetiklemez", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <Button disabled onClick={handleClick}>
        Satın Al
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Satın Al" });
    expect(button).toBeDisabled();

    await user.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });
});
