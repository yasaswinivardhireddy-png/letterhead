/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type Action =
  | 'CONFIRM_DETAILS'
  | 'REPLACE_ACCOUNT'
  | 'SET_SCHEDULE'
  | 'UPDATE_PROFILE';

export type Role =
  | 'FINANCE'
  | 'OWNER'
  | 'VIEWER';

export type FrameQueryVariables = Exact<{ [key: string]: never; }>;


export type FrameQuery = { settings: { merchant: { id: string, country: string }, viewer: { name: string, role: Role }, profile: { tradingName: string } } };

export type RecentActivityQueryVariables = Exact<{ [key: string]: never; }>;


export type RecentActivityQuery = { settings: { activity: Array<{ id: string, at: string, actor: string, action: Action, fields: Array<string> }> } };

export const Frame = { name: "Frame", kind: "query", id: "d56443ef1bc1b73e5fc978c1ce4ba3e2d95adcf4194987612a88cbc1e89d64f5" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: FrameQueryVariables) => FrameQuery };
export const RecentActivity = { name: "RecentActivity", kind: "query", id: "bd6063388a166f61b5eb4318ceeee48fda6161f5775802b0c9e1e3f1ef92f6d1" } as { name: string; kind: "query" | "mutation"; id: string; types?: (v: RecentActivityQueryVariables) => RecentActivityQuery };