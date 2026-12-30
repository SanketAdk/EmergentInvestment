/*
 * Runs in the browser before the page's own code. Zod tries whether it may
 * evaluate text as code. Our content security policy never allows that, and each
 * try is an error in the console. Set by name, so that pages without a form do
 * not load Zod for it.
 */
const settings = globalThis as { __zod_globalConfig?: { jitless?: boolean } };
settings.__zod_globalConfig = { ...settings.__zod_globalConfig, jitless: true };

export {};
