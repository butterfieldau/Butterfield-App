---
name: Director design kit
description: How Director screens must be composed and verified
---
Director screens are composed from components/director/kit (theme.ts is the only palette; older Director colour files mirror it). Revenue and average order value come only from the API's shared metrics module.

**Why:** the user approved one unified design and asked for no duplicate pages or one-off styling.

**How to apply:** reuse kit pieces; add to the kit rather than styling a screen locally. The Expo dev server runs with reload disabled, so restart it before checking a change in the browser.
