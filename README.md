# TaskFlow

This React task manager shares state between a dashboard, calendar and task lists in `src/main.jsx`. Tasks and theme preferences stay in browser local storage. Clearing site data can erase them. No server, account, environment variables or database are required.

## Run and deploy

Use Node 22 or 24. Run `npm install` and `npm run dev`. Run `npm run build` and `npm run preview` to check the bundle. Publish `dist` to a static host.

## Manual checks

1. Complete a daily task due December 31 in Asia/Karachi. Check that January 1 appears on the calendar.
2. Switch between Upcoming, Overdue and All Tasks without changing search and check that the list refreshes.
3. Try completing a dependent task before and after completing its prerequisite. Only the second attempt should succeed.
4. Cancel deletion and refresh the page. The task should remain.

Dates follow the browser's local time. Monthly recurrence keeps the intended day and uses the last day of shorter months (January 31 → February 28/29 → March 31). Changing the due date or repeat rule starts a new series. Reload after midnight if the tab has been idle. Run `npm test` for recurrence regression tests.

## Roadmap

Add browser tests, export and restore, then optional accounts and database sync. Notifications, AI planning and developer integrations remain future work.
