import { expect, test } from "bun:test"
import { App } from "@opencode/core/app"

test("formats app metadata as a user agent", () => {
  expect(App.useragent(App.make({ name: "sdk", version: "1.2.3", channel: "beta" }))).toBe("opencode/beta/1.2.3/sdk")
})

test("presents the upstream version in the user agent when the build has its own version", () => {
  expect(
    App.useragent(
      App.make({
        name: "cli",
        version: "0.0.0-vp-local-202612060513",
        upstreamVersion: "2.4.3",
        channel: "vp-local",
      }),
    ),
  ).toBe("opencode/vp-local/2.4.3/cli")
})
