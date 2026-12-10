import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Input } from "../Input";

describe("Input", () => {
  it("id verilmese bile label ile erişilebilir olur ve kullanıcı girdisini kabul eder", async () => {
    const user = userEvent.setup();

    render(
      <Input
        label="E-posta Adresi"
        type="email"
        hint="Bilet PDF'i bu adrese gönderilir."
      />,
    );

    const input = screen.getByLabelText("E-posta Adresi");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(
      screen.getByText("Bilet PDF'i bu adrese gönderilir."),
    ).toBeInTheDocument();

    await user.type(input, "taraftar@superlig.test");
    expect(input).toHaveValue("taraftar@superlig.test");
  });

  it("error prop'u verildiğinde aria-invalid='true' ve role='alert' hata mesajı gösterir", () => {
    render(
      <Input
        label="Şifre"
        type="password"
        hint="En az 8 karakter olmalıdır."
        error="Şifre en az 8 karakter olmalıdır."
      />,
    );

    const input = screen.getByLabelText("Şifre");
    const alert = screen.getByRole("alert");

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(alert).toHaveTextContent("Şifre en az 8 karakter olmalıdır.");
    expect(input).toHaveAttribute("aria-describedby", alert.id);
    expect(
      screen.queryByText("En az 8 karakter olmalıdır."),
    ).not.toBeInTheDocument();
  });
});
