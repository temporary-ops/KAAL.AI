# KAAL design system

KAAL is a personal assistant that happens to have tools (tasks, focus, energy).
The interface is assistant-first, quiet and monochrome: one typeface, neutral
surfaces, colour only where it carries meaning.

## Principles

1. **The assistant is the home.** Home is a composer. Tools are one click away, not competing for attention.
2. **Monochrome first.** Ink on paper (light) or paper on ink (dark). Colour means something: red = overdue/destructive, amber = warning, green = done/success, blue = informational link. Never decoration.
3. **One typeface, few sizes.** Inter. Weight and size carry hierarchy, not colour or font changes. No italics for decoration, no serif.
4. **Flat, not glassy.** Solid surfaces, 1px borders, soft shadow only on floating things (menus, modals, toasts). No gradients, blur, glow or noise.
5. **Real content only.** No placeholder data. Empty states say what the screen is for and offer the first action.
6. **Both themes, always.** Never hardcode a colour. If it isn't a token, it doesn't ship.

## Tokens

Defined in `src/styles/globals.css` for `[data-theme="light"]` and `[data-theme="dark"]`.
Use the Tailwind class in JSX; use `var(--token)` only in inline styles (charts, dynamic values).

| Purpose | Tailwind | CSS variable |
| --- | --- | --- |
| App background | `bg-bg` | `--bg` |
| Sidebar / quiet band | `bg-bg-subtle` | `--bg-subtle` |
| Card, composer, menu | `bg-surface` | `--surface` |
| Hover, chip, well | `bg-surface-2` | `--surface-2` |
| Pressed, track | `bg-surface-3` | `--surface-3` |
| Hairline | `border-border` | `--border` |
| Stronger line (hover, focus) | `border-border-strong` | `--border-strong` |
| Primary text | `text-fg` | `--fg` |
| Secondary text | `text-fg-muted` | `--fg-muted` |
| Tertiary text, placeholders, meta | `text-fg-subtle` | `--fg-subtle` |
| Primary button | `bg-primary text-primary-fg hover:bg-primary-hover` | `--primary` … |
| Info / link | `text-accent`, `bg-accent-soft` | `--accent` … |
| Success / done | `text-success`, `bg-success-soft` | `--success` … |
| Warning | `text-warning`, `bg-warning-soft` | `--warning` … |
| Danger / overdue | `text-danger`, `bg-danger-soft` | `--danger` … |
| Modal backdrop | `bg-overlay` | `--overlay` |
| Shadows | `shadow-sm` `shadow-md` `shadow-lg` | |

Every text token meets WCAG AA (4.5:1) on `bg`, `bg-subtle`, `surface` and its own `-soft` background in both themes.

**Do not use:** hex colours, `rgba()`, Tailwind palette colours (`gray-500`, `indigo-600`…), arbitrary colour values (`text-[#111]`), `dark:` variants (tokens already switch), `backdrop-blur`, gradients.

## Type

| Use | Classes |
| --- | --- |
| Page title | `text-2xl font-semibold tracking-tight` |
| Hero (Home greeting, timer) | `text-[2rem]`+ `font-semibold tracking-tight` |
| Section heading | `text-sm font-medium text-fg` |
| Group label | `text-xs font-medium text-fg-subtle uppercase tracking-wider` (`<SectionLabel>`) |
| Body | `text-sm` (14px) or `text-[15px]` for reading text |
| Meta | `text-xs text-fg-subtle` (12px is the minimum size) |
| Numbers that change | add `tabular` |

## Shape and spacing

- Radius: controls `rounded-xl`, small controls `rounded-lg`, cards `rounded-2xl`, composer/modals `rounded-3xl`, chips/avatars `rounded-full`.
- Control heights: 32 (`sm`), 40 (`md`), 48 (`lg`). Minimum touch target 36px.
- Page padding comes from `<Page>`; vertical rhythm in multiples of 4 (`gap-2`, `gap-3`, `mb-8`).
- Lists inside a card: `divide-y divide-border`, rows `px-4 py-3`.
- Icons: lucide, 16–18px, `strokeWidth={1.75}`.

## Components (`src/components/kit.tsx`)

`Button` (primary / secondary / ghost / danger; sm / md / lg), `IconButton` (needs `label`),
`Card`, `Page`, `PageHeader`, `SectionLabel`, `EmptyState`, `Input`, `Textarea`, `Field`,
`Switch`, `SettingRow`, `Segmented`, `Badge`, `Callout`, `Kbd`, `Spinner`, `ProgressBar`, `Modal`, and `cn()`.

Screen skeleton:

```tsx
<Page width="md">
  <PageHeader title="Tasks" description="5 open · 2 done today" actions={<Button variant="primary">New task</Button>} />
  …
</Page>
```

One primary button per view. Destructive actions use `variant="danger"` and confirm first.

## Motion

Short and functional: `transition-colors`, `animate-fade-in`, `animate-rise` (menus, cards entering).
No looping or decorative animation. `prefers-reduced-motion` is honoured globally.

## Accessibility

- Every interactive element is a `<button>`, `<a>` or input, keyboard reachable, with a visible focus ring (global `:focus-visible`).
- Icon-only buttons use `IconButton` with a `label`.
- State is never colour alone: pair it with text or an icon.
- Live regions (`role="status"`, `aria-live="polite"`) for streamed text, progress and toasts.

## Voice

KAAL speaks plainly and briefly, in the first person. It is a general personal
assistant: don't assume the user has any particular condition or job. Sentence
case everywhere; no exclamation marks in UI chrome.
