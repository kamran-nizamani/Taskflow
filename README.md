# TaskFlow

This React task manager shares state between a dashboard, calendar and task lists in `src/main.jsx`. Tasks and theme preferences stay in browser local storage. Clearing site data can erase them. If saved tasks cannot be read, TaskFlow leaves the original storage untouched and disables task writes. If a write fails, it keeps the last saved tasks and any open edit form so you can retry without a false success. If a tab tries to save after another tab changed or removed the stored snapshot, TaskFlow blocks that write and asks you to copy any unsaved edits and reload. Use one editing tab at a time: the pre-write check does not merge changes or guarantee atomic simultaneous writes. No server, account, environment variables or database are required.

## Run and deploy

Use Node 22 or 24. Run `npm ci` and `npm run dev`. Run `npm run build` and `npm run preview` to check the bundle. Publish `dist` to a static host.

## Manual checks

1. Complete a daily task due December 31 in Asia/Karachi. Check that January 1 appears on the calendar.
2. Switch between Upcoming, Overdue and All Tasks without changing search and check that the list refreshes. Search and status filters also apply to dashboard and calendar cards. Upcoming and Overdue already restrict tasks to active items; their status choices are hidden. Undated tasks sort after dated tasks.
3. Try completing a dependent task before and after completing its prerequisite. Only the second attempt should succeed. Editing a prerequisite cannot create or join a circular dependency; remove a dependency to repair an older cycle.
4. Cancel deletion and refresh the page. The task should remain.
5. Type comma-separated tags and checklist items, including spaces. Reorder or remove items: unchanged titles keep their status and ID; new or renamed items start unchecked (duplicate titles match in their original order).

Keyboard shortcuts: press `N` to create a task or `/` to focus search when no task or backup dialog is open and you are not typing in a field. These shortcuts do not replace an unsaved editor or interrupt a confirmation. Escape still dismisses the dialog. Task editors, details and delete confirmations make the background inactive, move focus to the dialog and wrap Tab / Shift+Tab within its enabled controls. Closing returns focus to the original trigger, or to New Task if the task is no longer visible. A write conflict that disables the focused action moves focus to an available dialog control.

**Ready Tasks** shows active tasks whose existing direct prerequisite is completed or absent, including overdue, future and undated tasks. The sidebar count is workspace-wide; search and the existing due-date/priority sort apply to the list. Completing a prerequisite reveals its dependents, and reopening it hides them again. Missing (removed) prerequisites follow the existing completion rule and do not block tasks. This is a read-only view until you choose an existing task action; it does not reschedule tasks or calculate a full project plan.

Dates follow the browser's local time. Monthly recurrence keeps the intended day and uses the last day of shorter months (January 31 → February 28/29 → March 31). Changing the due date or repeat rule starts a new series. Date-based views and counts recheck at local midnight, periodically while active and immediately when the tab regains focus or changes visibility. Background browsers can delay timers; returning to the tab refreshes the date without saving, rescheduling tasks or changing the selected calendar month. Run `npm test` for recurrence and task-view regression tests. For Chromium browser tests, run `npx playwright install chromium`, then `npm run test:e2e` (Linux may additionally need `--with-deps`). The Verify TaskFlow workflow runs both test sets; it does not deploy.

## Roadmap

Add optional accounts and database sync. Notifications, AI planning and developer integrations remain future work.


## Local backups

Open **Backup & restore** to download a versioned JSON file of the entire current task workspace (including notes, completed tasks, recurrence references, and checklists). Filters do not affect the backup. The file is private data, not encrypted; keep it somewhere safe. No upload or account is required. Select a valid TaskFlow v1 JSON backup, preview the task counts, then explicitly choose **Replace tasks** to replace the full list. Download your current workspace first. Cancel or invalid/oversized input (4 MiB max) leaves tasks untouched. A failed write or stale-tab conflict leaves saved data unchanged; an unreadable or locked workspace cannot be restored through this flow. Reload after fixing storage access, and do not treat the stale-tab check as an atomic cross-tab transaction. Existing stored checklist items must have distinct nonempty string or safe-integer IDs within each task (numeric and equivalent string IDs cannot alias). An invalid legacy snapshot is locked with its original bytes left untouched, rather than letting one checklist click affect multiple items. Valid zero IDs and reuse of a checklist ID in a different task remain supported. Legacy prerequisite and successor references must also be valid safe-integer or nonempty string IDs (or absent; an empty prerequisite is allowed). Malformed references lock the workspace rather than aliasing another task, suppressing recurrence, or crashing the editor. Missing referenced tasks are still allowed. This is validation, not repair or migration of older malformed data. Theme preferences are not included. New tasks and recurring successors reserve both numeric and equivalent string identities, including existing prerequisite and successor references, so creation after restoration cannot accidentally reuse those IDs in the current snapshot. Numeric zero is a valid restored task ID: a prerequisite referencing it blocks completion until the prerequisite is done, and editing preserves the link.

While the backup dialog is open, keyboard focus stays in its enabled controls and the background workspace is inactive. Closing or restoring returns focus to Backup & restore. This keeps background task actions separate from restore confirmation.
