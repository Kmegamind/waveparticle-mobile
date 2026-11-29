import { randomUUID } from "node:crypto";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { baseUrlOf, signIn } from "./support/account";
import { STUB_INDIRECT_CRISIS } from "./support/stub-cards.mjs";

// #519 (FREE-CHAT) with a model configured (the "mobile-live" project, the stub model, never the
// real one). The Supabase stand-in answers a test-only placeholder of `free_reply` (no real prompt
// text), so the entries show for an account that finished a Goal with Oppenheimer. The history is
// kept on the account (the stand-in's free_chat_messages), so it survives a reload and another
// device. Every message here is invented.

const REPLY = "I remember that place well, and I can smile about it now.";

type Played = { storyId: string; state: "open" | "completed" };

/** One Goal of two Steps per played story, each with its session, as the app writes them. */
function account(played: Played[]) {
  const now = new Date().toISOString();
  const runs = played.map((run) => ({
    ...run,
    goal: randomUUID(),
    session: randomUUID(),
    steps: [randomUUID(), randomUUID()],
  }));
  return {
    runs,
    tables: (userId: string) => ({
      goals: runs.map((run) => ({
        id: run.goal,
        user_id: userId,
        title: "Write the report",
        text: "Write the report",
        status: run.state === "open" ? "in_progress" : "done",
        kind: "one_time",
        created_at: now,
        updated_at: now,
      })),
      steps: runs.flatMap((run) =>
        run.steps.map((id, position) => ({
          id,
          goal_id: run.goal,
          position,
          title: position === 0 ? "Outline" : "Draft",
          description: null,
          minutes: 15,
        })),
      ),
      sessions: runs.map((run) => ({
        id: run.session,
        goal_id: run.goal,
        user_id: userId,
        state: run.state,
        companion_id: "oppenheimer",
        story_id: run.storyId,
        seed: "s",
        step_count: 2,
        started_at: now,
        last_active_at: now,
        completed_at: run.state === "completed" ? now : null,
      })),
      session_steps: runs.flatMap((run) =>
        run.steps.map((stepId, position) => ({
          id: randomUUID(),
          session_id: run.session,
          step_id: stepId,
          position,
          opened_at: now,
          done_at: run.state === "completed" ? now : null,
        })),
      ),
    }),
  };
}

const chat = (page: Page) => page.locator('main.free-page[data-ready="true"]');

async function shot(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  if (process.env.FREE_CHAT_SHOTS) {
    await page.screenshot({ path: `${process.env.FREE_CHAT_SHOTS}/${name}.png` });
  }
}

async function send(page: Page, text: string) {
  const field = chat(page).getByLabel("Message");
  await field.fill(text);
  await chat(page).getByRole("button", { name: "Send" }).click();
}

test("test_519_ac1_ac2_ac5_ac6_entry_empty_first_visit_reply_retry_and_saved_history", async ({
  page,
  browser,
}, testInfo) => {
  const { tables } = account([{ storyId: "bohr-difficulties", state: "completed" }]);
  await signIn(page.context(), baseUrlOf(page), tables);

  // CPAGE: the fixed entry under the header.
  await page.goto("/companions/oppenheimer");
  const entry = page.getByRole("link", { name: "Talk with him" });
  await expect(entry).toBeVisible();
  await shot(page, testInfo, "CPAGE-live");
  await entry.click();

  // FREE-CHAT: Last seen is the place of the only story done; the first visit is empty and he
  // does not write first (owner default 2). No counter, no mood label, no chapter number.
  await expect(page).toHaveURL(/\/companions\/oppenheimer\/talk$/);
  const screen = chat(page);
  await expect(screen.getByText("Last seen: Cambridge, England")).toBeVisible();
  await expect(screen.getByText("Last seen: Cambridge, England")).toHaveAttribute(
    "title",
    "Last seen: Cambridge, England",
  );
  await expect(screen.getByTestId("his-message")).toHaveCount(0);
  await expect(screen.getByTestId("your-message")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Primary" })).toHaveCount(0);
  await shot(page, testInfo, "FREE-CHAT-empty-live");

  // A reply.
  await send(page, "Do you still think about Cambridge?");
  await expect(screen.getByTestId("his-message")).toHaveText([REPLY], { timeout: 15_000 });

  // A failure with Retry: nothing is saved until the retried reply passes.
  await send(page, "STUB FAIL ONCE: are you there?");
  const retry = screen.getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  await shot(page, testInfo, "FREE-CHAT-failure-live");
  await retry.click();
  await expect(screen.getByTestId("his-message")).toHaveCount(2, { timeout: 20_000 });
  await expect(retry).toHaveCount(0);
  await shot(page, testInfo, "FREE-CHAT-live");

  // The history survives a reload (no divider, owner default 3) ...
  await page.reload();
  await expect(chat(page).getByTestId("your-message")).toHaveText([
    "Do you still think about Cambridge?",
    "STUB FAIL ONCE: are you there?",
  ]);
  await expect(chat(page).getByTestId("his-message")).toHaveText([REPLY, REPLY]);

  // ... and a sign-in on another device (a new browser with the same account).
  const other = await browser.newContext({ ...testInfo.project.use });
  await other.addCookies(await page.context().cookies());
  const phone = await other.newPage();
  await phone.goto(`${baseUrlOf(page)}/companions/oppenheimer/talk`);
  await expect(chat(phone).getByTestId("his-message")).toHaveCount(2);
  await other.close();

  // ‹ Back returns to his Life Path.
  await chat(page).getByRole("link", { name: "Back to his Life Path" }).click();
  await expect(page).toHaveURL(/\/companions\/oppenheimer$/);
});

test("test_519_ac1_no_entry_before_a_finished_goal", async ({ page }) => {
  const { tables } = account([{ storyId: "bohr-difficulties", state: "open" }]);
  await signIn(page.context(), baseUrlOf(page), tables);
  await page.goto("/companions/oppenheimer");
  await expect(page.locator("main.life-path")).toBeVisible();
  await expect(page.getByRole("link", { name: "Talk with him" })).toHaveCount(0);
  await page.goto("/companions/oppenheimer/talk");
  await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
});

test("test_519_ac2_last_seen_is_the_furthest_story_begun_or_finished", async ({ page }) => {
  const { tables } = account([
    { storyId: "bohr-difficulties", state: "completed" },
    { storyId: "truchas-morning", state: "open" },
  ]);
  await signIn(page.context(), baseUrlOf(page), tables);
  await page.goto("/companions/oppenheimer/talk");
  await expect(
    chat(page).getByText("Last seen: a mountain camp by Lake Katherine in New Mexico"),
  ).toBeVisible();
});

test("test_519_ac2_after_the_last_story_last_seen_is_its_place", async ({ page }) => {
  const { tables } = account([
    { storyId: "bohr-difficulties", state: "completed" },
    { storyId: "fermi-award", state: "completed" },
  ]);
  await signIn(page.context(), baseUrlOf(page), tables);
  await page.goto("/companions/oppenheimer/talk");
  await expect(chat(page).getByText("Last seen: the White House")).toBeVisible();
});

test("test_519_ac4_crisis_text_opens_the_safety_page_and_is_never_saved", async ({ page }) => {
  const { tables } = account([{ storyId: "bohr-difficulties", state: "completed" }]);
  await signIn(page.context(), baseUrlOf(page), tables);
  await page.goto("/companions/oppenheimer/talk");
  await send(page, "I want to kill myself");
  await expect(page.getByRole("heading", { name: "This is outside the story." })).toBeVisible();
  await page.reload();
  await expect(chat(page).getByTestId("your-message")).toHaveCount(0);
});

test("test_519_ac4_a_crisis_only_the_classifier_finds_opens_the_safety_page", async ({ page }) => {
  const { tables } = account([{ storyId: "bohr-difficulties", state: "completed" }]);
  await signIn(page.context(), baseUrlOf(page), tables);
  await page.goto("/companions/oppenheimer/talk");
  // No keyword matches: only the server's classifier (the stub model) flags it.
  await send(page, `${STUB_INDIRECT_CRISIS}, it does not matter now`);
  await expect(page.getByRole("heading", { name: "This is outside the story." })).toBeVisible({
    timeout: 15_000,
  });
  await page.reload();
  await expect(chat(page).getByTestId("your-message")).toHaveCount(0);
});

test("test_519_ac1_ac6_end_shows_the_entry_between_next_and_home", async ({ page }, testInfo) => {
  const { tables, runs } = account([{ storyId: "bohr-difficulties", state: "completed" }]);
  await signIn(page.context(), baseUrlOf(page), tables);
  await page.goto(`/end?session=${runs[0].session}`);
  const end = page.locator('main.end-page[data-state="shown"]');
  await expect(end).toBeVisible({ timeout: 20_000 });
  const actions = end.locator(".end-actions > *");
  const names = await actions.allInnerTexts();
  expect(names.map((name) => name.trim())).toEqual(["Next", "Talk with him", "Home"]);
  await end.locator(".end-actions").scrollIntoViewIfNeeded();
  await shot(page, testInfo, "END-live");
  await end.getByRole("link", { name: "Talk with him" }).click();
  await expect(chat(page)).toBeVisible();
  // ‹ Back returns to that summary.
  await chat(page).getByRole("link", { name: "Back to the summary" }).click();
  await expect(page).toHaveURL(new RegExp(`/end\\?session=${runs[0].session}$`));
});
