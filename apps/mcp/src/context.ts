import type { AccessTokenClaims } from '@datahub/contracts';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { DataHub } from './datahub.js';
import type { Permits } from './permits.js';

/**
 * What every group of tools works with: the MCP server of this request, Data Hub as the User, the User, and what
 * their Permissions let Claude offer them (TR-PL-09).
 */
export interface Context {
  server: McpServer;
  hub: DataHub;
  user: AccessTokenClaims;
  permits: Permits;
  /** The environment it runs in, such as uat or prod: prod shows only the reviewed Learning Cards (DEC-LR-25). */
  environment?: string;
}

/** The MCP App of Data Hub, one page that shows a Resource, a Preview, a publication, the result of a query or an EDA (FR-CL-01). */
export const VIEW_URI = 'ui://datahub/view.html';

/** A show tool: its result opens the MCP App in the conversation (FR-CL-01). */
export const SHOWS = { ui: { resourceUri: VIEW_URI } };

/**
 * A tool only the MCP App calls, never Claude: the buttons of the User to approve a run, send a Request, publish
 * (DEC-CL-07) and mark a result of the EDA Seen (DEC-ED-29), and the rows of a result shown in a card only (FR-CL-28).
 */
export const APP_ONLY = { ui: { resourceUri: VIEW_URI, visibility: ['app'] } };

export const READ = { readOnlyHint: true, openWorldHint: false } as const;
export const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
/** A change others see at once: a Message, a deprecation, a Publication. */
export const SHARE = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } as const;

/** A size in bytes, as the Pre-flight words it. */
export function bytes(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) {
    size /= 1000;
    unit += 1;
  }
  return `${size >= 10 || unit === 0 ? Math.round(size) : size.toFixed(1).replace(/\.0$/, '')} ${units[unit]}`;
}
