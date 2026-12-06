import { H3, defineHandler, html } from "h3";
import { whoasks } from "whoasks";
import { middleware } from "whoasks/h3";

const site = whoasks();

export const app: H3 = new H3().use(middleware(site));

app.get(
  "/docs/guide",
  defineHandler(
    () =>
      html`<main>
        <h1>Guide</h1>
        <p>Hello</p>
      </main>`,
  ),
);
