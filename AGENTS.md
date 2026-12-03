# Deployment workflow

The user has authorized requested website edits to be deployed to the live sites as part of completing each task. Do not ask for deployment permission again unless the user changes this preference.

- Complete the requested edit and run checks appropriate to the change before publishing. For application code, run the production build and relevant existing tests.
- Commit the task's changes and push to `origin/main` once validated. Preserve unrelated local work; do not overwrite it or include it without reviewing its scope. Never force-push.
- GitHub repository: `MishAutomotiveGroup/Mishlocksmithwebsite_current`.
- Both Vercel projects deploy from this repository: `mishlocksmithwebsite-current` and `mishlocksmithwebsite-current-wirs`.
- Check the pushed commit's Vercel deployment statuses for both projects and verify the affected live pages where possible. Do not report an edit as live while deployment is pending or failed. Report blockers clearly.
- `scripts/git-auto-sync.ps1` is an existing background fallback, observed syncing about every five minutes. Push completed work explicitly rather than waiting for that interval. Be mindful that the background sync can move the branch during a task; inspect Git status and HEAD before committing.
- Never commit environment files containing secrets, credentials, or generated build output. `.env.local` and `.env.migration.local` are local configuration, not website content to publish.
- A request explicitly limited to a draft, review, local work, or no deployment overrides this default.
