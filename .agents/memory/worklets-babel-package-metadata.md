---
name: Worklets Babel package metadata
description: Why the Butterfield pnpm workspace extends react-native-worklets package dependencies
---

`react-native-worklets@0.7.4`'s bundled Babel plugin imports `@babel/generator`, `@babel/traverse`, and `@babel/types` without declaring them. In this strict pnpm workspace, adding them only to the app package does not satisfy resolution from the worklets package.

**Why:** the clean production bundle failed while resolving those modules; the build completed after adding them through pnpm's root `packageExtensions`.

**How to apply:** preserve the scoped package extension while this worklets version is installed. If upgrading it, verify the upstream package metadata and remove the extension only after the production bundle passes.
