/**
 * Host half of the image annotation bundle.
 *
 * Annotation happens entirely in the browser: the Client module reads the
 * composer's image drafts, draws on an offscreen canvas, and hands the marked-up
 * PNG back to the conversation as a new draft attachment. This Host row exists
 * so the Loader publishes the Client bundle to the page; it owns no state, no
 * routes, and no model-visible tools.
 */
export function apply() {}
