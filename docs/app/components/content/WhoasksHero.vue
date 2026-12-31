<script setup lang="ts">
import { Button, Icon } from "@vite-hub/ui";

// `::whoasks-hero`: the headline and the pitch in the default slot, then one request answered three ways. Each named
// slot (`#people`, `#agents`, `#programs`) holds one answer and sits under a title bar with the `Accept` that asked for it.
const answers = [
  { slot: "people", title: "Accept: text/html" },
  { slot: "agents", title: "Accept: text/markdown" },
  { slot: "programs", title: "Accept: application/json" },
];
</script>

<template>
  <section class="wa-hero">
    <div class="wa-hero-copy">
      <slot />

      <div class="wa-hero-links">
        <Button to="/guide/installation" variant="solid" size="lg">
          Get started
          <template #trailing><Icon name="i-lucide-arrow-right" /></template>
        </Button>
        <Button
          to="https://github.com/words-with-agents/whoasks"
          target="_blank"
          variant="outline"
          size="lg"
        >
          <template #icon><Icon name="i-simple-icons-github" /></template>
          GitHub
        </Button>
      </div>
    </div>

    <div class="wa-term" role="group" aria-label="One request, three answers">
      <template v-for="item in answers" :key="item.slot">
        <div class="wa-term-bar">
          <span class="wa-term-title">{{ item.title }}</span>
        </div>
        <div class="wa-term-code docs-content">
          <slot :name="item.slot" />
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.wa-hero {
  display: grid;
  /* minmax(0, …) so a long line in a code block scrolls inside its frame instead of widening the column. */
  grid-template-columns: minmax(0, 1fr);
  gap: 2.5rem;
  align-items: center;
  width: 100%;
  max-width: 76rem;
  margin-inline: auto;
  padding: 2.5rem 1rem 3.5rem;
}

@media (min-width: 40rem) {
  .wa-hero {
    padding-inline: 1.5rem;
  }
}

@media (min-width: 64rem) {
  .wa-hero {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4rem;
    padding-block: 4.5rem 4rem;
  }
}

.wa-hero-copy > :deep(h1) {
  margin: 0;
  color: var(--ui-text-highlighted);
  font-size: clamp(2.5rem, 6vw, 3.75rem);
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.03em;
  text-wrap: balance;
}

.wa-hero-copy > :deep(p) {
  max-width: 60ch;
  margin-top: 1.25rem;
  color: var(--ui-text-muted);
  font-size: 1.125rem;
  text-wrap: pretty;
}

.wa-hero-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1.75rem;
}

/* One frame, drawn like the docs' code frames: a title bar over each answer. */
.wa-term {
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 2);
  background: var(--ui-bg-muted);
}

.wa-term-bar {
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--ui-border);
}

.wa-term-code + .wa-term-bar {
  border-top: 1px solid var(--ui-border);
}

.wa-term-title {
  color: var(--ui-text-muted);
  font-family: var(--font-mono);
  font-size: 0.75rem;
}

/* The docs give code frames a block margin and a lit top edge; inside this frame a title bar is the only line above. */
.wa-term-code > :deep(*) {
  margin-block: 0;
}

.wa-term-code :deep(:is(.ck, .ct)) {
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.wa-term-code :deep(:is(.ck, .ct))::before {
  display: none;
}

.wa-term .wa-term-code > :deep(div.ck) > pre {
  padding-top: 0.8rem;
}

/* The answers are there to read, not to copy: the copy button and the language label go. */
.wa-term-code :deep(.ck-bar) {
  display: none;
}
</style>
