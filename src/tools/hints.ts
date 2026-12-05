/**
 * Context-group hints, published on each tool as `_meta.mint` (the mcp-host
 * context-groups contract), built by the shared `mintMeta` from mcp-utils.
 *
 * Every tool here is a `lookup`. MaxPreps is a public directory: each read
 * needs a school or team path the person names, and there is no account to
 * list "my" teams from, so no read can answer "what's on at school?" with only
 * a subject and a date range — none is canonical and none declares a subject.
 */
import { mintMeta } from '@chrischall/mcp-utils/mint';

/** `_meta` for a MaxPreps tool: every tool here is in the `school` domain. */
export const schoolMeta = mintMeta('school');
