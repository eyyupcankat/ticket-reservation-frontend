import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../ErrorBoundary";

function FaultyComponent({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("Beklenmedik render hatası");
  }
  return <p>İçerik sağlıklı yüklendi</p>;
}

describe("ErrorBoundary", () => {
  it("hata yokken alt bileşeni normal şekilde render eder", () => {
    render(
      <ErrorBoundary>
        <FaultyComponent shouldThrow={false} />
      </ErrorBoundary>,
    );

    expect(screen.getByText("İçerik sağlıklı yüklendi")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("alt bileşen hata fırlattığında fallback UI gösterir ve Tekrar Dene ile toparlanır", async () => {
    const user = userEvent.setup();
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const handleReset = vi.fn();

    let shouldThrow = true;
    function RecoverableChild() {
      return <FaultyComponent shouldThrow={shouldThrow} />;
    }

    render(
      <ErrorBoundary
        fallbackTitle="Maç ekranı yüklenemedi"
        onReset={() => {
          shouldThrow = false;
          handleReset();
        }}
      >
        <RecoverableChild />
      </ErrorBoundary>,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Maç ekranı yüklenemedi");

    await user.click(screen.getByRole("button", { name: "Tekrar Dene" }));

    expect(handleReset).toHaveBeenCalledTimes(1);
    expect(screen.getByText("İçerik sağlıklı yüklendi")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});
