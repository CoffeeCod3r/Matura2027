import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TaskRenderer } from "./task-renderer";
import type { RenderableTask, TaskResponse } from "@/lib/tasks/types";

vi.mock("@/lib/env", () => ({
  getPublicEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "x",
  }),
}));

afterEach(cleanup);

const opts = [
  { id: "a", text: "rosnąca" },
  { id: "b", text: "malejąca" },
];

function setup(task: RenderableTask, value: TaskResponse) {
  const onChange = vi.fn();
  const view = render(<TaskRenderer task={task} value={value} onChange={onChange} />);
  return { onChange, ...view };
}

describe("TaskRenderer", () => {
  it("jednokrotny wybór: renderuje KaTeX i zgłasza wybór", () => {
    const { onChange, container } = setup(
      {
        id: "1",
        type: "closed_single",
        maxPoints: 1,
        content: { prompt: "Funkcja $f(x)=-3x$ jest:", options: opts },
      },
      { selected: "" },
    );
    expect(container.querySelector(".katex")).not.toBeNull();
    fireEvent.click(screen.getByLabelText(/malejąca/));
    expect(onChange).toHaveBeenCalledWith({ selected: "b" });
  });

  it("wielokrotny wybór: dodaje i usuwa zaznaczenia", () => {
    const task: RenderableTask = {
      id: "1",
      type: "closed_multi",
      maxPoints: 2,
      content: { prompt: "p", options: opts },
    };
    const { onChange } = setup(task, { selected: ["a"] });
    fireEvent.click(screen.getByLabelText(/malejąca/));
    expect(onChange).toHaveBeenCalledWith({ selected: ["a", "b"] });
    fireEvent.click(screen.getByLabelText(/rosnąca/));
    expect(onChange).toHaveBeenLastCalledWith({ selected: [] });
  });

  it("prawda/fałsz: zapisuje werdykt dla stwierdzenia", () => {
    const { onChange } = setup(
      {
        id: "1",
        type: "true_false",
        maxPoints: 2,
        content: {
          prompt: "p",
          statements: [
            { id: "1", text: "S1" },
            { id: "2", text: "S2" },
          ],
        },
      },
      { verdicts: [{ id: "1", value: true }] },
    );
    fireEvent.click(screen.getAllByLabelText("Fałsz")[1]!);
    expect(onChange).toHaveBeenCalledWith({
      verdicts: [
        { id: "1", value: true },
        { id: "2", value: false },
      ],
    });
  });

  it("dopasowanie: wybór litery tworzy parę, '—' ją usuwa", () => {
    const task: RenderableTask = {
      id: "1",
      type: "matching",
      maxPoints: 2,
      content: {
        prompt: "p",
        left: [
          { id: "1", text: "L1" },
          { id: "2", text: "L2" },
        ],
        right: [
          { id: "a", text: "R1" },
          { id: "b", text: "R2" },
        ],
      },
    };
    const { onChange } = setup(task, { pairs: [{ left: "1", right: "a" }] });
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[1]!, { target: { value: "b" } });
    expect(onChange).toHaveBeenCalledWith({
      pairs: [
        { left: "1", right: "a" },
        { left: "2", right: "b" },
      ],
    });
    fireEvent.change(selects[0]!, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ pairs: [] });
  });

  it("wypracowanie: licznik słów i ostrzeżenie poniżej minimum", () => {
    setup(
      {
        id: "1",
        type: "essay",
        maxPoints: 6,
        content: { prompt: "p", form: "rozprawka", minWords: 200 },
      },
      { text: "jeden dwa trzy" },
    );
    const status = screen.getByText(/poniżej wymaganego minimum/);
    expect(status.textContent).toContain("3");
    expect(status.textContent).toContain("min. 200");
  });

  it("obrazki: adres z Supabase Storage, odrzuca niebezpieczne ścieżki", () => {
    const { container } = setup(
      {
        id: "1",
        type: "open_short",
        maxPoints: 1,
        content: {
          prompt: "p",
          answerFormat: "number",
          assets: [
            { url: "matematyka-pp/w.svg", alt: "wykres" },
            { url: "../sekret.png", alt: "zły" },
          ],
        },
      },
      { text: "" },
    );
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.getAttribute("src")).toBe(
      "http://127.0.0.1:54321/storage/v1/object/public/task-assets/matematyka-pp/w.svg",
    );
    expect(imgs[0]!.getAttribute("alt")).toBe("wykres");
  });

  it("kod, SQL i rozwiązanie długie: pola tekstowe", () => {
    const code = setup(
      {
        id: "1",
        type: "code",
        maxPoints: 3,
        content: { prompt: "p", language: "python", starterCode: "x=1" },
      },
      { code: "x=1", language: "python" },
    );
    fireEvent.change(screen.getByLabelText(/Twój kod/), { target: { value: "x=2" } });
    expect(code.onChange).toHaveBeenCalledWith({ code: "x=2", language: "python" });
    cleanup();

    const sql = setup(
      {
        id: "1",
        type: "sql",
        maxPoints: 2,
        content: { prompt: "p", dialect: "sqlite", setupSql: "CREATE TABLE t(a);" },
      },
      { query: "" },
    );
    fireEvent.change(screen.getByLabelText(/Twoje zapytanie/), {
      target: { value: "select 1" },
    });
    expect(sql.onChange).toHaveBeenCalledWith({ query: "select 1" });
  });

  it("tryb tylko do odczytu blokuje pola i pokazuje oznaczenia", () => {
    render(
      <TaskRenderer
        task={{
          id: "1",
          type: "closed_single",
          maxPoints: 1,
          content: { prompt: "p", options: opts },
        }}
        value={{ selected: "a" }}
        onChange={() => {}}
        disabled
        marks={{ a: "incorrect", b: "missed" }}
      />,
    );
    expect(screen.getByLabelText(/rosnąca/)).toBeDisabled();
    expect(screen.getByText("błędna")).toBeInTheDocument();
    expect(screen.getByText("poprawna (nie zaznaczono)")).toBeInTheDocument();
  });
});
