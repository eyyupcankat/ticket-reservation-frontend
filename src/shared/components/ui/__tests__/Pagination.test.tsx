import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "../Pagination";

describe("Pagination", () => {
  it("totalPages <= 1 iken bileşeni hiç render etmez", () => {
    const { container: singleContainer } = render(
      <Pagination
        pageNumber={0}
        totalPages={1}
        totalElements={4}
        pageSize={10}
        first
        last
        onPageChange={vi.fn()}
      />,
    );
    expect(singleContainer).toBeEmptyDOMElement();

    const { container: zeroContainer } = render(
      <Pagination
        pageNumber={0}
        totalPages={0}
        totalElements={0}
        pageSize={10}
        first
        last
        onPageChange={vi.fn()}
      />,
    );
    expect(zeroContainer).toBeEmptyDOMElement();
  });

  it("semantik nav landmark, sonuç aralığı ve ilk sayfada aktif sayfa / Önceki kilidi render eder", () => {
    render(
      <Pagination
        pageNumber={0}
        totalPages={3}
        totalElements={24}
        pageSize={10}
        first
        last={false}
        onPageChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("navigation", { name: "Sayfalama" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1–10 / 24 sonuç")).toBeInTheDocument();

    const prevButton = screen.getByRole("button", { name: "Önceki sayfa" });
    const nextButton = screen.getByRole("button", { name: "Sonraki sayfa" });
    expect(prevButton).toBeDisabled();
    expect(nextButton).toBeEnabled();

    const activePageButton = screen.getByRole("button", { name: "Sayfa 1" });
    expect(activePageButton).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Sayfa 2" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("son sayfada Sonraki butonunu kilitler ve doğru aralığı gösterir", () => {
    render(
      <Pagination
        pageNumber={2}
        totalPages={3}
        totalElements={24}
        pageSize={10}
        first={false}
        last
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText("21–24 / 24 sonuç")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Önceki sayfa" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Sonraki sayfa" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Sayfa 3" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("sayfa numarası, Önceki ve Sonraki tıklamalarında doğru 0-tabanlı indeksi iletir; aktif sayfada tekrar çağırmaz", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    render(
      <Pagination
        pageNumber={1}
        totalPages={4}
        totalElements={35}
        pageSize={10}
        first={false}
        last={false}
        onPageChange={onPageChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Sayfa 2" }));
    expect(onPageChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Sayfa 4" }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);

    await user.click(screen.getByRole("button", { name: "Önceki sayfa" }));
    expect(onPageChange).toHaveBeenLastCalledWith(0);

    await user.click(screen.getByRole("button", { name: "Sonraki sayfa" }));
    expect(onPageChange).toHaveBeenLastCalledWith(2);
  });

  it("çok sayfalı listelerde elipsis (…) ile kompakt pencere üretir", () => {
    render(
      <Pagination
        pageNumber={5}
        totalPages={12}
        totalElements={120}
        pageSize={10}
        first={false}
        last={false}
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Sayfa 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sayfa 5" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sayfa 6" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("button", { name: "Sayfa 7" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sayfa 12" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sayfa 3" })).toBeNull();
    expect(screen.getAllByText("…")).toHaveLength(2);
  });

  it("isLoading=true iken tüm sayfalama butonlarını kilitler", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    render(
      <Pagination
        pageNumber={1}
        totalPages={3}
        totalElements={30}
        pageSize={10}
        first={false}
        last={false}
        isLoading
        onPageChange={onPageChange}
      />,
    );

    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }

    await user.click(screen.getByRole("button", { name: "Sonraki sayfa" }));
    expect(onPageChange).not.toHaveBeenCalled();
  });
});
