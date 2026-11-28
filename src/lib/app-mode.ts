// Build-time switch (see next.config.ts): 'live' = full stack with accounts and a database;
// 'demo' = frontend-only presentation with fictional data kept in the browser.
export const LIVE = process.env.NEXT_PUBLIC_APP_MODE !== 'demo';
