import { type Page, expect, test } from "@playwright/test";

/** Opens the chat and waits for the greeting: nothing is sent before the conversation has started. */
async function openChat(page: Page) {
  await page.goto("/help");
  await page.getByTestId("chat-launcher").click();
  await expect(page.getByTestId("chat-messages")).toContainText("What can I help you with today?");
}

/**
 * Waits for the latest reply to hold `text` and to be complete. The chat does
 * not send while a reply is still arriving, so a test that types its next
 * message on the first words alone can lose it.
 */
async function replyFinished(page: Page, text: string) {
  const reply = page.getByTestId("chat-messages").locator('li[data-role="agent"]').last();
  await expect(reply).toContainText(text);
  await expect(reply).not.toHaveAttribute("data-streaming", "true");
}

test.describe("help page chat", () => {
  test("opens with a greeting, streams a reply and asks to approve a change", async ({ page }) => {
    await page.goto("/help");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Chihozhwa Group");

    await page.getByTestId("chat-launcher").click();
    const dialog = page.getByTestId("chat-dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Chihozhwa Group Support" })).toBeVisible();
    const messages = page.getByTestId("chat-messages");
    await expect(messages).toContainText("What can I help you with today?");
    await expect(page.locator("#chat-input")).toBeFocused();

    // A knowledge question: status first, then the reply streams in.
    await page.locator("#chat-input").fill("How does roaming work abroad?");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("chat-status")).toBeVisible();
    await expect(messages).toContainText("Here's how roaming works with us");
    await expect(messages.getByRole("listitem").last()).toContainText("switch roaming on or off");
    await expect(page.getByTestId("chat-announcer")).toContainText("roaming");

    // Shift+Enter adds a line instead of sending.
    await page.locator("#chat-input").fill("Jane Doe");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("12/03/1985, SW1A 1AA");
    await expect(page.locator("#chat-input")).toHaveValue("Jane Doe\n12/03/1985, SW1A 1AA");
    await page.keyboard.press("Enter");
    await replyFinished(page, "you're verified");

    // A change to the account needs the customer's approval.
    await page.locator("#chat-input").fill("Please turn on roaming");
    await page.keyboard.press("Enter");
    const card = page.getByTestId("confirmation-card");
    await expect(card).toContainText("Turn roaming on");
    // A later reply does not show the same waiting change again.
    await page.locator("#chat-input").fill("How does roaming work abroad?");
    await page.keyboard.press("Enter");
    const latest = messages.locator('li[data-role="agent"]').last();
    await expect(latest).toContainText("switch roaming on or off");
    await expect(latest).not.toHaveAttribute("data-streaming", "true");
    await expect(card).toHaveCount(1);

    await card.getByRole("button", { name: "Approve" }).click();
    await expect(card).toContainText("You approved this change.");
    await expect(messages).toContainText("Roaming is now on");
  });

  test("a change the back end refuses shows its reply, not the button pressed", async ({ page }) => {
    await openChat(page);
    const messages = page.getByTestId("chat-messages");
    await page.locator("#chat-input").fill("Jane Doe, 12/03/1985, SW1A 1AA");
    await page.keyboard.press("Enter");
    await replyFinished(page, "you're verified");

    await page.locator("#chat-input").fill("refuse-test");
    await page.keyboard.press("Enter");
    const card = page.getByTestId("confirmation-card");
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(card).toContainText("This change was not made.");
    await expect(card).not.toContainText("You approved");
    await expect(messages).toContainText("that change couldn't be made: the plan is not available");
    await expect(page.getByText(/Request failed/)).toHaveCount(0);
  });

  test("a reset withdraws the streamed words and the reply is written again", async ({ page }) => {
    await openChat(page);
    const reply = page.getByTestId("chat-messages").locator('li[data-role="agent"]').last();
    await page.locator("#chat-input").fill("reset-test");
    await page.keyboard.press("Enter");

    await expect(reply).toContainText("First draft that is withdrawn.");
    // After the reset and before the turn ends (the mock waits 1.5 s before
    // `done`): the draft is gone while the reply is still streaming.
    await expect(reply).toContainText("Second answer after the reset.");
    expect(await reply.innerText()).not.toContain("First draft");
    await expect(reply).toHaveAttribute("data-streaming", "true");
    // After the turn ends.
    await expect(reply).not.toHaveAttribute("data-streaming", "true");
    expect(await reply.innerText()).toContain("Second answer after the reset.");
    expect(await reply.innerText()).not.toContain("First draft");
  });

  test("markup in a reply is not rendered as live HTML, an image or an outside link", async ({ page }) => {
    await openChat(page);
    const reply = page.getByTestId("chat-messages").locator('li[data-role="agent"]').last();
    await page.locator("#chat-input").fill("markup-test");
    await page.keyboard.press("Enter");
    await expect(reply).toContainText("roaming page");
    await expect(reply).not.toHaveAttribute("data-streaming", "true");
    await expect(reply).toContainText("Plain start.");

    // Raw HTML is dropped: no element from it, and no script ran.
    await expect(reply.locator("#raw-html")).toHaveCount(0);
    await expect(reply.locator("b, script")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __replyScript?: number }).__replyScript)).toBeUndefined();

    // The image is shown as its alt text and never loaded.
    await expect(reply.locator("img")).toHaveCount(0);
    await expect(reply).toContainText("tracker image");

    // Only the same-site link is a link.
    await expect(reply).toContainText("script link");
    await expect(reply).toContainText("off-site link");
    const links = reply.locator("a");
    await expect(links).toHaveCount(1);
    await expect(links.first()).toHaveAttribute("href", "/help#roaming");
    await expect(reply.locator('a[href^="javascript:"], a[href*="evil.example"]')).toHaveCount(0);
  });

  test("a change decided after a new conversation starts stays out of it", async ({ page }) => {
    await openChat(page);
    const messages = page.getByTestId("chat-messages");
    await page.locator("#chat-input").fill("Jane Doe, 12/03/1985, SW1A 1AA");
    await page.keyboard.press("Enter");
    await replyFinished(page, "you're verified");
    await page.locator("#chat-input").fill("Please turn on roaming");
    await page.keyboard.press("Enter");
    const card = page.getByTestId("confirmation-card");
    await expect(card).toBeVisible();

    // Hold the decision's answer until the new conversation has started.
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/confirmations/**", async (route) => {
      await held;
      await route.continue();
    });
    await card.getByRole("button", { name: "Approve" }).click();
    await page.getByRole("button", { name: "Start a new conversation" }).click();
    await expect(messages).toContainText("What can I help you with today?");
    await expect(card).toHaveCount(0);
    const answered = page.waitForResponse("**/confirmations/**");
    release();
    // The old conversation's reply never lands in the new one.
    await answered;
    await page.waitForTimeout(500);
    await expect(messages).not.toContainText("Roaming is now on");
    await expect(messages.locator("li")).toHaveCount(1);
  });

  test("shows a hand-over and keeps the conversation after a reload", async ({ page }) => {
    await openChat(page);
    await page.getByRole("button", { name: "Talk to a person" }).click();
    await expect(page.getByTestId("handover-card")).toContainText("customer care team");

    await page.reload();
    await page.getByTestId("chat-launcher").click();
    await expect(page.getByTestId("chat-messages")).toContainText("Talk to a person");
  });

  test("shows an error and lets the customer try again", async ({ page }) => {
    await openChat(page);
    await page.locator("#chat-input").fill("error-test");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("chat-error")).toBeVisible();
    await expect(page.getByTestId("chat-error").getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("Escape closes the chat", async ({ page }) => {
    await openChat(page);
    await expect(page.getByTestId("chat-dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-dialog")).toBeHidden();
  });

  test("fills the screen on a phone @phone", async ({ page }) => {
    await openChat(page);
    const viewport = page.viewportSize();
    // Wait out the opening transition before measuring.
    await expect(async () => {
      const box = await page.getByTestId("chat-dialog").boundingBox();
      expect(box).toEqual({ x: 0, y: 0, width: viewport?.width, height: viewport?.height });
    }).toPass({ timeout: 5000 });
  });
});
