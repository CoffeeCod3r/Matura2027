import { expect, test, type Page } from "@playwright/test";
import {
  admin,
  attemptById,
  attemptFor,
  createSheet,
  createUser,
  deleteSheet,
  deleteUser,
  login,
  setDeadline,
  type TestUser,
} from "./helpers";

// Egzamin korzysta z lokalnego Supabase (npm run db:start) i zaimportowanych treści (npm run db:import).
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let user: TestUser;
let sheetId: string;

test.beforeAll(async () => {
  user = await createUser();
  sheetId = await createSheet(30);
});

test.afterAll(async () => {
  await deleteSheet(sheetId);
  await deleteUser(user);
});

test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "scenariusze egzaminu sprawdzamy na desktopie",
  );
});

const remaining = async (page: Page) =>
  Number(await page.getByTestId("exam-timer").getAttribute("data-remaining"));

async function startExam(page: Page): Promise<string> {
  await page.goto(`/egzaminy/${sheetId}`);
  await page.getByRole("button", { name: "Rozpoczynam" }).click();
  await page.waitForURL(/\/egzaminy\/podejscie\/[0-9a-f-]+$/, { timeout: 60_000 });
  await expect(page.getByTestId("exam-timer")).toBeVisible();
  return page.url().split("/").pop()!;
}

test("lista i ekran startowy pokazują instrukcję, a „Rozpoczynam” startuje egzamin", async ({
  page,
}) => {
  await login(page, user);
  await page.waitForURL(/\/egzaminy$/, { timeout: 60_000 });
  await expect(page.getByRole("link", { name: /E2E arkusz/ })).toBeVisible();

  await page.goto(`/egzaminy/${sheetId}`);
  await expect(
    page.getByRole("heading", { name: "Instrukcja dla zdającego" }),
  ).toBeVisible();
  await expect(page.getByText("30 min")).toBeVisible();
  await expect(page.getByText("kalkulator prosty")).toBeVisible();

  const attemptId = await startExam(page);
  const attempt = await attemptFor(user.id, sheetId);
  expect(attempt.id).toBe(attemptId);
  // deadline = start + czas trwania (liczone w bazie)
  const span =
    new Date(attempt.deadline_at!).getTime() - new Date(attempt.started_at).getTime();
  expect(span).toBe(30 * 60_000);
  // żadnych podpowiedzi w trakcie egzaminu
  await expect(
    page.getByText(/Poprawna odpowiedź|Klucz odpowiedzi|Wyjaśnienie/),
  ).toHaveCount(0);
});

test("odświeżenie strony nie resetuje czasu, a odpowiedź z kopii lokalnej wraca", async ({
  page,
}) => {
  page.on("dialog", (dialog) => void dialog.accept()); // ostrzeżenie przy wyjściu ze strony
  await login(page, user);
  await page.goto(`/egzaminy/${sheetId}`);
  await page.getByRole("link", { name: "Wróć do egzaminu" }).click();
  await expect(page.getByTestId("exam-timer")).toBeVisible();

  const before = await remaining(page);
  await page.getByLabel(/malejąca/).check();
  await page.waitForTimeout(3000);

  await page.reload(); // przed autozapisem (5 s) — zostaje kopia w localStorage
  await expect(page.getByTestId("exam-timer")).toBeVisible();
  const after = await remaining(page);

  expect(after).toBeLessThanOrEqual(before - 2); // czas płynął, nie cofnął się
  expect(after).toBeGreaterThan(before - 60); // i nie skoczył
  await expect(page.getByLabel(/malejąca/)).toBeChecked();

  // po autozapisie odpowiedź jest w bazie
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", {
    timeout: 20_000,
  });
  const attempt = await attemptFor(user.id, sheetId);
  const { data: answers } = await admin()
    .from("answers")
    .select("response")
    .eq("attempt_id", attempt.id);
  expect(answers).toHaveLength(1);
  expect(answers![0]!.response).toEqual({ selected: "b" });
});

test("czas jest wspólny dla urządzeń: nowy kontekst widzi ten sam odliczany czas", async ({
  page,
  browser,
}) => {
  await login(page, user);
  await page.goto(`/egzaminy/${sheetId}`);
  await page.getByRole("link", { name: "Wróć do egzaminu" }).click();
  const here = await (async () => {
    await expect(page.getByTestId("exam-timer")).toBeVisible();
    return remaining(page);
  })();

  const other = await browser.newContext({
    storageState: await page.context().storageState(),
  });
  const page2 = await other.newPage();
  await page2.goto(`/egzaminy/podejscie/${(await attemptFor(user.id, sheetId)).id}`);
  await expect(page2.getByTestId("exam-timer")).toBeVisible();
  const there = await remaining(page2);
  expect(Math.abs(there - here)).toBeLessThanOrEqual(15);
  // odpowiedź zapisana na pierwszym urządzeniu jest widoczna na drugim
  await expect(page2.getByLabel(/malejąca/)).toBeChecked();
  await other.close();
});

test("ostrzeżenie przy 10 minutach", async ({ page }) => {
  const attempt = await attemptFor(user.id, sheetId);
  await setDeadline(attempt.id, 9 * 60 + 30);
  await login(page, user, `/egzaminy/podejscie/${attempt.id}`);
  await expect(page.getByTestId("time-warning")).toContainText("10 minut", {
    timeout: 30_000,
  });
});

test("po upływie czasu arkusz oddaje się automatycznie", async ({ page }) => {
  const attempt = await attemptFor(user.id, sheetId);
  await setDeadline(attempt.id, 6); // czas minie za chwilę — jak po długiej pracy
  await login(page, user, `/egzaminy/podejscie/${attempt.id}`);
  await expect(page.getByTestId("exam-timer")).toBeVisible();

  await page.waitForURL(/\/wynik$/, { timeout: 60_000 });
  await expect(
    page.getByText("Czas minął — arkusz został oddany automatycznie."),
  ).toBeVisible();
  await expect(page.getByTestId("score")).toBeVisible();
  const done = await attemptFor(user.id, sheetId);
  expect(done.submitted_at).not.toBeNull();
  // submitted_at nie wychodzi poza deadline
  expect(new Date(done.submitted_at!).getTime()).toBeLessThanOrEqual(
    new Date(done.deadline_at!).getTime(),
  );
});

test("zamknięta karta: po upływie czasu wejście na egzamin kończy się wynikiem, nie nowym czasem", async ({
  page,
}) => {
  await login(page, user, "/egzaminy");
  const attemptId = await startExam(page);
  await page.goto("/egzaminy"); // „zamknięcie karty” w trakcie egzaminu
  await setDeadline(attemptId, -60); // czas minął, gdy karty nie było
  await page.goto(`/egzaminy/podejscie/${attemptId}`);
  await page.waitForURL(/\/wynik$/, { timeout: 60_000 });
  const done = await attemptById(attemptId);
  expect(done.submitted_at).not.toBeNull();
  // arkusz nie wznawia się: „Rozpoczynam” zakłada nowe podejście z pełnym czasem
  await page.goto(`/egzaminy/${sheetId}`);
  await expect(page.getByRole("button", { name: "Rozpoczynam" })).toBeVisible();
});

test("ręczne oddanie: wynik, próg 30% i porównanie z poprzednim podejściem", async ({
  page,
}) => {
  await login(page, user);
  const attemptId = await startExam(page);
  await page.getByLabel(/malejąca/).check();
  await page.getByRole("button", { name: "Oddaj arkusz" }).click();
  await page.getByRole("button", { name: "Oddaję" }).click();
  await page.waitForURL(new RegExp(`/egzaminy/podejscie/${attemptId}/wynik$`), {
    timeout: 60_000,
  });

  await expect(page.getByTestId("score")).toContainText("/ 3");
  await expect(page.getByTestId("pass-status")).toBeVisible(); // PP → jest próg 30%
  await expect(
    page.getByRole("heading", { name: "Porównanie z poprzednimi podejściami" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Wynik per dział" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Czas na zadanie" })).toBeVisible();
});
