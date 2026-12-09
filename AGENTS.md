# Workspace Workflow Rules (tizizhishi.blog)

1. **Auto Git Sync (Non-Blocking)**:
   - After completing any user-requested file edit, new article, or configuration change in this repository, ALWAYS run `npm run build` (when code/content changed) followed by `npm run sync` (or `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/git-sync.ps1 -Message "..."`) to commit and push to `https://github.com/rayluna147-cmd/tizizhishi.blog.git`.
   - Always keep Git non-interactive (`GIT_TERMINAL_PROMPT=0`, `GCM_INTERACTIVE=never`, low-speed timeout enabled) so pushes never hang.

2. **Content & SEO Rules**:
   - Never use the word "机场" anywhere in this blog; always use "梯子".
   - Never hardcode a fixed number of brands; add new brands by creating a Markdown file in `src/content/reviews/`.
   - Keep IndexNow key file `public/7a9e4c2b8f1d6a3e5b0c9f4d2e8a1b7c.txt` intact.
